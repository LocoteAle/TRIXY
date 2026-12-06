"use client";

import React, { useEffect, useRef, useState } from "react";

type RhythmType = "normal" | "tachycardia" | "bradycardia" | "vfib" | "asystole";

interface VitalSigns {
  rhythm: RhythmType;
  hr: number;      // Frecuencia Cardíaca (lpm)
  spo2: number;    // Saturación de Oxígeno (%)
  sys: number;     // Presión Sistólica
  dia: number;     // Presión Diastólica
  rr: number;      // Frecuencia Respiratoria (rpm)
}

const PRESETS: Record<RhythmType, { label: string; vitals: VitalSigns; color: string }> = {
  normal: {
    label: "Sinusal Normal (Estable)",
    vitals: { rhythm: "normal", hr: 75, spo2: 98, sys: 120, dia: 80, rr: 16 },
    color: "bg-emerald-600 hover:bg-emerald-500",
  },
  tachycardia: {
    label: "Taquicardia (Shock / Estrés)",
    vitals: { rhythm: "tachycardia", hr: 145, spo2: 91, sys: 85, dia: 50, rr: 28 },
    color: "bg-amber-600 hover:bg-amber-500",
  },
  bradycardia: {
    label: "Bradicardia Severa",
    vitals: { rhythm: "bradycardia", hr: 38, spo2: 88, sys: 78, dia: 45, rr: 10 },
    color: "bg-orange-600 hover:bg-orange-500",
  },
  vfib: {
    label: "Fibrilación Ventricular (Paro)",
    vitals: { rhythm: "vfib", hr: 0, spo2: 0, sys: 0, dia: 0, rr: 0 },
    color: "bg-red-600 hover:bg-red-500",
  },
  asystole: {
    label: "Asistolia (Línea Plana)",
    vitals: { rhythm: "asystole", hr: 0, spo2: 0, sys: 0, dia: 0, rr: 0 },
    color: "bg-zinc-700 hover:bg-zinc-600",
  },
};

export default function SimuladorTestPage() {
  const [vitals, setVitals] = useState<VitalSigns>(PRESETS.normal.vitals);
  const [audioEnabled, setAudioEnabled] = useState(false);

  const ecgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spo2CanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vitalsRef = useRef<VitalSigns>(vitals);
  const audioEnabledRef = useRef<boolean>(audioEnabled);

  useEffect(() => {
    vitalsRef.current = vitals;
  }, [vitals]);

  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  // Sintetizador de sonido médico (Web Audio API)
  const playBeep = (spo2Value: number, isAlarm = false) => {
    if (!audioEnabledRef.current) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      // El tono baja proporcionalmente si cae la saturación de oxígeno (como en monitores reales)
      const baseFreq = isAlarm ? 880 : Math.max(300, 400 + (spo2Value - 70) * 14);
      osc.type = isAlarm ? "sawtooth" : "sine";
      osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);

      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (isAlarm ? 0.35 : 0.12));

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + (isAlarm ? 0.35 : 0.12));
    } catch {
      // Ignorar bloqueo de autoplay antes de interacción
    }
  };

  // Función matemática para generar la curva P-QRS-T del ECG
  const getEcgSample = (phase: number, rhythm: RhythmType, timeSec: number): number => {
    if (rhythm === "asystole") {
      return Math.sin(timeSec * 2) * 1.5; // Pequeña deriva basal realista
    }
    if (rhythm === "vfib") {
      // Caos eléctrico irregular típico de Fibrilación Ventricular
      return (
        Math.sin(timeSec * 23) * 18 +
        Math.sin(timeSec * 37) * 12 +
        Math.cos(timeSec * 13) * 15
      );
    }

    // Ritmos organizados (Normal, Taquicardia, Bradicardia)
    // phase va de 0 a 1 dentro de cada latido
    let y = 0;
    // Onda P (despolarización auricular)
    if (phase > 0.12 && phase < 0.22) {
      const pPhase = (phase - 0.12) / 0.1;
      y -= Math.sin(pPhase * Math.PI) * 8;
    }
    // Onda Q
    else if (phase >= 0.26 && phase < 0.28) {
      const qPhase = (phase - 0.26) / 0.02;
      y += Math.sin(qPhase * Math.PI) * 7;
    }
    // Onda R (pico alto principal)
    else if (phase >= 0.28 && phase < 0.32) {
      const rPhase = (phase - 0.28) / 0.04;
      y -= Math.sin(rPhase * Math.PI) * 58;
    }
    // Onda S
    else if (phase >= 0.32 && phase < 0.35) {
      const sPhase = (phase - 0.32) / 0.03;
      y += Math.sin(sPhase * Math.PI) * 14;
    }
    // Onda T (repolarización ventricular)
    else if (phase >= 0.45 && phase < 0.62) {
      const tPhase = (phase - 0.45) / 0.17;
      y -= Math.sin(tPhase * Math.PI) * 14;
    }
    return y;
  };

  // Función matemática para onda de pulso (Pletismografía SpO2)
  const getSpo2Sample = (phase: number, rhythm: RhythmType): number => {
    if (rhythm === "vfib" || rhythm === "asystole") return 0;
    // La onda de pulso aparece ligeramente retrasada respecto al QRS (~0.35)
    const shifted = (phase + 0.65) % 1;
    if (shifted < 0.25) {
      return -Math.sin((shifted / 0.25) * Math.PI) * 34;
    }
    if (shifted >= 0.25 && shifted < 0.55) {
      // Muesca dicrótica característica del pulso arterial
      const decay = (shifted - 0.25) / 0.3;
      const dicrotic = Math.sin(decay * Math.PI * 2) * 4;
      return -(1 - decay) * 18 - dicrotic;
    }
    return 0;
  };

  // Motor de animación a 60 FPS en Canvas
  useEffect(() => {
    let animationFrameId: number;
    let x = 0;
    let lastTime = performance.now();
    let beatPhase = 0;
    let beepTriggeredInBeat = false;
    let alarmTimer = 0;

    const ecgCanvas = ecgCanvasRef.current;
    const spo2Canvas = spo2CanvasRef.current;
    if (!ecgCanvas || !spo2Canvas) return;

    const ecgCtx = ecgCanvas.getContext("2d");
    const spo2Ctx = spo2Canvas.getContext("2d");
    if (!ecgCtx || !spo2Ctx) return;

    let prevEcgY = ecgCanvas.height / 2 + 15;
    let prevSpo2Y = spo2Canvas.height / 2 + 15;

    const render = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      const current = vitalsRef.current;

      const width = ecgCanvas.width;
      const speed = 135; // píxeles por segundo
      const nextX = x + speed * dt;

      // Calcular avance del latido
      if (current.hr > 0) {
        const beatsPerSec = current.hr / 60;
        beatPhase += beatsPerSec * dt;
        if (beatPhase >= 1) {
          beatPhase -= 1;
          beepTriggeredInBeat = false;
        }
        // Disparar sonido exactamente en el pico R (phase ~ 0.30)
        if (beatPhase >= 0.3 && !beepTriggeredInBeat) {
          beepTriggeredInBeat = true;
          playBeep(current.spo2, false);
        }
      } else {
        // Alarma crítica cada 1.2s en paro
        alarmTimer += dt;
        if (alarmTimer >= 1.2) {
          alarmTimer = 0;
          playBeep(0, true);
        }
      }

      const ecgCenterY = ecgCanvas.height / 2 + 18;
      const spo2CenterY = spo2Canvas.height / 2 + 18;

      const ecgY = ecgCenterY + getEcgSample(beatPhase, current.rhythm, now / 1000);
      const spo2Y = spo2CenterY + getSpo2Sample(beatPhase, current.rhythm);

      // Borrar franja delante del cursor (efecto barrido clásico de hospital)
      const clearWidth = 22;
      ecgCtx.clearRect(x, 0, clearWidth, ecgCanvas.height);
      spo2Ctx.clearRect(x, 0, clearWidth, spo2Canvas.height);

      // Dibujar línea ECG (Verde fosforescente)
      ecgCtx.strokeStyle = "#22c55e";
      ecgCtx.lineWidth = 2.5;
      ecgCtx.lineCap = "round";
      ecgCtx.beginPath();
      if (nextX < width) {
        ecgCtx.moveTo(x, prevEcgY);
        ecgCtx.lineTo(nextX, ecgY);
        ecgCtx.stroke();
      }

      // Dibujar línea SpO2 (Cian)
      spo2Ctx.strokeStyle = "#38bdf8";
      spo2Ctx.lineWidth = 2.5;
      spo2Ctx.lineCap = "round";
      spo2Ctx.beginPath();
      if (nextX < width) {
        spo2Ctx.moveTo(x, prevSpo2Y);
        spo2Ctx.lineTo(nextX, spo2Y);
        spo2Ctx.stroke();
      }

      if (nextX >= width) {
        x = 0;
      } else {
        x = nextX;
      }

      prevEcgY = ecgY;
      prevSpo2Y = spo2Y;

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  const toggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    if (next) {
      // Inicializar AudioContext en el clic del usuario
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      audioCtxRef.current.resume();
    }
  };

  const isCritical = vitals.rhythm === "vfib" || vitals.rhythm === "asystole";

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-6 flex flex-col justify-between font-sans select-none">
      {/* Barra Superior */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-3">
        <div className="flex items-center gap-3">
          <span className="px-2.5 py-1 text-xs font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded">
            TRIXY CLINICAL SIM
          </span>
          <span className="text-sm text-zinc-400">Paciente: Adulto / Emergencia Prehospitalaria</span>
        </div>

        <div className="flex items-center gap-3">
          {isCritical && (
            <span className="px-3 py-1 bg-red-600 text-white text-xs font-bold uppercase tracking-widest rounded animate-pulse">
              ⚠ ALARMA CRÍTICA: PARO CARDÍACO
            </span>
          )}
          <button
            onClick={toggleAudio}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
              audioEnabled
                ? "bg-emerald-600 text-white"
                : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            }`}
          >
            {audioEnabled ? "🔊 Sonido Activo" : "🔇 Activar Sonido"}
          </button>
        </div>
      </div>

      {/* Pantalla Principal del Monitor Multiparámetro */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 my-4 flex-1">
        {/* Columna Izquierda (3/4): Ondas en Tiempo Real */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          {/* Canal ECG */}
          <div className="bg-black border border-zinc-800 rounded-xl p-3 relative overflow-hidden flex-1 flex flex-col justify-center">
            <div className="absolute top-2 left-3 flex items-center gap-4 text-xs font-mono text-emerald-400">
              <span className="font-bold">ECG II</span>
              <span>25 mm/s</span>
              <span className="uppercase text-emerald-300/80">[{PRESETS[vitals.rhythm].label}]</span>
            </div>
            <canvas ref={ecgCanvasRef} width={750} height={150} className="w-full h-36" />
          </div>

          {/* Canal Pletismografía SpO2 */}
          <div className="bg-black border border-zinc-800 rounded-xl p-3 relative overflow-hidden flex-1 flex flex-col justify-center">
            <div className="absolute top-2 left-3 flex items-center gap-4 text-xs font-mono text-sky-400">
              <span className="font-bold">PLETH (SpO2)</span>
              <span>PULSO</span>
            </div>
            <canvas ref={spo2CanvasRef} width={750} height={130} className="w-full h-32" />
          </div>
        </div>

        {/* Columna Derecha (1/4): Valores Numéricos Grandes */}
        <div className="flex flex-col gap-3">
          {/* Frecuencia Cardíaca */}
          <div className="bg-black border border-zinc-800 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex justify-between items-center text-emerald-400 text-xs font-bold">
              <span>FC (ECG)</span>
              <span>lpm</span>
            </div>
            <div className="text-5xl md:text-6xl font-mono font-bold text-emerald-400 tracking-tighter my-1">
              {vitals.hr > 0 ? vitals.hr : "---"}
            </div>
          </div>

          {/* Saturación de Oxígeno */}
          <div className="bg-black border border-zinc-800 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex justify-between items-center text-sky-400 text-xs font-bold">
              <span>SpO2</span>
              <span>%</span>
            </div>
            <div className="text-5xl md:text-6xl font-mono font-bold text-sky-400 tracking-tighter my-1">
              {vitals.spo2 > 0 ? vitals.spo2 : "---"}
            </div>
          </div>

          {/* Presión Arterial No Invasiva (PANI) */}
          <div className="bg-black border border-zinc-800 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex justify-between items-center text-rose-400 text-xs font-bold">
              <span>PANI (PA)</span>
              <span>mmHg</span>
            </div>
            <div className="text-3xl md:text-4xl font-mono font-bold text-rose-400 tracking-tight my-1">
              {vitals.sys > 0 ? `${vitals.sys}/${vitals.dia}` : "---/---"}
            </div>
            <div className="text-xs font-mono text-rose-400/70">
              PAM: {vitals.sys > 0 ? Math.round((vitals.sys + 2 * vitals.dia) / 3) : "--"}
            </div>
          </div>

          {/* Frecuencia Respiratoria */}
          <div className="bg-black border border-zinc-800 rounded-xl p-4 flex flex-col justify-between">
            <div className="flex justify-between items-center text-amber-400 text-xs font-bold">
              <span>RESP</span>
              <span>rpm</span>
            </div>
            <div className="text-4xl font-mono font-bold text-amber-400 tracking-tight my-1">
              {vitals.rr > 0 ? vitals.rr : "--"}
            </div>
          </div>
        </div>
      </div>

      {/* Panel de Control Rápido (Simulando lo que luego irá en el celular del Docente) */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-3">
          Panel de Control Docente (Prueba de Escenarios)
        </p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(PRESETS) as RhythmType[]).map((key) => {
            const preset = PRESETS[key];
            const active = vitals.rhythm === key;
            return (
              <button
                key={key}
                onClick={() => setVitals(preset.vitals)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold text-white transition cursor-pointer ${
                  preset.color
                } ${active ? "ring-2 ring-white ring-offset-2 ring-offset-zinc-900" : "opacity-85"}`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
