"use client";

import React, { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  RhythmType,
  VitalSigns,
  RHYTHM_PRESETS,
  isArrestRhythm,
} from "@/lib/simulador";

export default function SimuladorMonitorPage() {
  const [roomCode, setRoomCode] = useState<string>("");
  const [remoteConnected, setRemoteConnected] = useState(false);
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [showLocalControls, setShowLocalControls] = useState(true);

  const ecgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spo2CanvasRef = useRef<HTMLCanvasElement | null>(null);
  const etco2CanvasRef = useRef<HTMLCanvasElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const vitalsRef = useRef<VitalSigns>(vitals);
  const audioEnabledRef = useRef<boolean>(audioEnabled);

  useEffect(() => {
    vitalsRef.current = vitals;
  }, [vitals]);

  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  // Generar PIN aleatorio de 4 dígitos al cargar
  useEffect(() => {
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    setRoomCode(code);
  }, []);

  // Escuchar cambios en tiempo real desde el celular del docente (Supabase Broadcast)
  useEffect(() => {
    if (!roomCode) return;

    const channel = supabase.channel(`sim-room-${roomCode}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "update-vitals" }, ({ payload }) => {
        if (payload?.vitals) {
          setVitals(payload.vitals);
          setRemoteConnected(true);
        }
      })
      .on("broadcast", { event: "remote-ping" }, () => {
        setRemoteConnected(true);
        // Responder enviando el estado actual al celular
        channel.send({
          type: "broadcast",
          event: "sync-state",
          payload: { vitals: vitalsRef.current },
        });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomCode]);

  // Audio Hospitalario Realista (Timbre Piezoeléctrico + Potencia Real de Sala)
  const playPulseBeep = (spo2Value: number) => {
    if (!audioEnabledRef.current || spo2Value <= 0) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();

      const now = ctx.currentTime;

      // Curva de frecuencia real de monitores multiparámetro (Mindray / Philips)
      const clampedSpo2 = Math.max(60, Math.min(100, spo2Value));
      const freq = 320 * Math.pow(2, (clampedSpo2 - 60) / 26);

      // Oscilador principal (cuerpo del sonido)
      const oscMain = ctx.createOscillator();
      // Segundo oscilador octava arriba muy sutil (brillo de bocina piezoeléctrica hospitalaria)
      const oscHarmonic = ctx.createOscillator();

      const mainGain = ctx.createGain();
      const harmGain = ctx.createGain();
      const masterGain = ctx.createGain();

      oscMain.type = "sine";
      oscMain.frequency.setValueAtTime(freq, now);

      oscHarmonic.type = "triangle";
      oscHarmonic.frequency.setValueAtTime(freq * 2, now);

      // Potencia alta y clara (0.55 en lugar de 0.08)
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.linearRampToValueAtTime(0.55, now + 0.006);
      masterGain.gain.setValueAtTime(0.55, now + 0.045);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      mainGain.gain.setValueAtTime(0.85, now);
      harmGain.gain.setValueAtTime(0.18, now);

      oscMain.connect(mainGain);
      oscHarmonic.connect(harmGain);
      mainGain.connect(masterGain);
      harmGain.connect(masterGain);
      masterGain.connect(ctx.destination);

      oscMain.start(now);
      oscHarmonic.start(now);
      oscMain.stop(now + 0.08);
      oscHarmonic.stop(now + 0.08);
    } catch {
      // Ignorar si no hay interacción previa
    }
  };

  const playCriticalAlarm = () => {
    if (!audioEnabledRef.current) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();

      const now = ctx.currentTime;

      // Alarma penetrante de prioridad alta tipo monitor Mindray/Edan (patrón 3+2 tonos agudos)
      const pattern = [
        { time: 0.0, freq: 1960, dur: 0.11 },
        { time: 0.15, freq: 1960, dur: 0.11 },
        { time: 0.30, freq: 1960, dur: 0.11 },
        { time: 0.52, freq: 2350, dur: 0.11 },
        { time: 0.67, freq: 1960, dur: 0.14 },
      ];

      pattern.forEach((tone) => {
        const osc = ctx.createOscillator();
        const subOsc = ctx.createOscillator();
        const gain = ctx.createGain();

        // Onda cuadrada + diente de sierra filtrada = timbre buzzer clínico estruendoso
        osc.type = "square";
        osc.frequency.setValueAtTime(tone.freq, now + tone.time);

        subOsc.type = "sawtooth";
        subOsc.frequency.setValueAtTime(tone.freq / 2, now + tone.time);

        gain.gain.setValueAtTime(0.001, now + tone.time);
        gain.gain.linearRampToValueAtTime(0.45, now + tone.time + 0.008);
        gain.gain.setValueAtTime(0.45, now + tone.time + tone.dur - 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + tone.time + tone.dur);

        osc.connect(gain);
        subOsc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + tone.time);
        subOsc.start(now + tone.time);
        osc.stop(now + tone.time + tone.dur + 0.01);
        subOsc.stop(now + tone.time + tone.dur + 0.01);
      });
    } catch {
      // Ignorar
    }
  };

  // Curvas matemáticas médicas
  const getEcgSample = (phase: number, rhythm: RhythmType, timeSec: number): number => {
    if (rhythm === "asystole") {
      return Math.sin(timeSec * 1.8) * 1.2;
    }
    if (rhythm === "vfib") {
      return (
        Math.sin(timeSec * 22) * 17 +
        Math.sin(timeSec * 35) * 12 +
        Math.cos(timeSec * 14) * 14
      );
    }
    if (rhythm === "vtach") {
      // Complejos QRS anchos, rápidos y monomórficos
      if (phase < 0.45) {
        return -Math.sin((phase / 0.45) * Math.PI) * 52;
      }
      return Math.sin(((phase - 0.45) / 0.55) * Math.PI) * 24;
    }

    let y = 0;
    // En Fibrilación Auricular no hay onda P definida, hay ondas f finas
    if (rhythm === "afib") {
      y += Math.sin(timeSec * 42) * 2.5 + Math.cos(timeSec * 29) * 2;
    } else if (phase > 0.12 && phase < 0.22) {
      y -= Math.sin(((phase - 0.12) / 0.1) * Math.PI) * 8;
    }

    // Complejo QRS (en AESP es ligeramente más ancho y de menor voltaje)
    const qrsScale = rhythm === "pea" ? 0.65 : 1;
    if (phase >= 0.26 && phase < 0.28) {
      y += Math.sin(((phase - 0.26) / 0.02) * Math.PI) * 7 * qrsScale;
    } else if (phase >= 0.28 && phase < 0.32) {
      y -= Math.sin(((phase - 0.28) / 0.04) * Math.PI) * 58 * qrsScale;
    } else if (phase >= 0.32 && phase < 0.35) {
      y += Math.sin(((phase - 0.32) / 0.03) * Math.PI) * 14 * qrsScale;
    } else if (phase >= 0.45 && phase < 0.62) {
      y -= Math.sin(((phase - 0.45) / 0.17) * Math.PI) * 14 * qrsScale;
    }
    return y;
  };

  const getSpo2Sample = (phase: number, rhythm: RhythmType, spo2: number): number => {
    if (isArrestRhythm(rhythm) || spo2 <= 0) return 0;
    const ampScale = Math.max(0.35, spo2 / 100);
    const shifted = (phase + 0.65) % 1;
    if (shifted < 0.25) {
      return -Math.sin((shifted / 0.25) * Math.PI) * 32 * ampScale;
    }
    if (shifted >= 0.25 && shifted < 0.55) {
      const decay = (shifted - 0.25) / 0.3;
      const dicrotic = Math.sin(decay * Math.PI * 2) * 3.5;
      return (-(1 - decay) * 17 - dicrotic) * ampScale;
    }
    return 0;
  };

  const getEtco2Sample = (respPhase: number, etco2: number): number => {
    if (etco2 <= 0) return 0;
    const height = Math.min(48, (etco2 / 45) * 38);
    // Meseta alveolar rectangular característica de la capnografía
    if (respPhase < 0.45) return 0; // Inspiración (línea base 0)
    if (respPhase < 0.52) {
      // Subida espiratoria rápida
      return -((respPhase - 0.45) / 0.07) * height;
    }
    if (respPhase < 0.92) {
      // Meseta alveolar con ligera pendiente ascendente
      const slope = ((respPhase - 0.52) / 0.4) * 4;
      return -(height + slope);
    }
    // Caída inspiratoria rápida
    return -((1 - respPhase) / 0.08) * (height + 4);
  };

  // Motor Gráfico 60 FPS
  useEffect(() => {
    let animationFrameId: number;
    let x = 0;
    let lastTime = performance.now();
    let beatPhase = 0;
    let respPhase = 0;
    let beepTriggeredInBeat = false;
    let alarmTimer = 0;
    let afibJitter = 1;

    const ecgCanvas = ecgCanvasRef.current;
    const spo2Canvas = spo2CanvasRef.current;
    const etco2Canvas = etco2CanvasRef.current;
    if (!ecgCanvas || !spo2Canvas || !etco2Canvas) return;

    const ecgCtx = ecgCanvas.getContext("2d");
    const spo2Ctx = spo2Canvas.getContext("2d");
    const etco2Ctx = etco2Canvas.getContext("2d");
    if (!ecgCtx || !spo2Ctx || !etco2Ctx) return;

    let prevEcgY = ecgCanvas.height / 2 + 16;
    let prevSpo2Y = spo2Canvas.height / 2 + 16;
    let prevEtco2Y = etco2Canvas.height - 16;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const current = vitalsRef.current;

      const width = ecgCanvas.width;
      const speed = 135;
      const nextX = x + speed * dt;

      if (current.hr > 0) {
        const effectiveHr = current.rhythm === "afib" ? current.hr * afibJitter : current.hr;
        const beatsPerSec = effectiveHr / 60;
        beatPhase += beatsPerSec * dt;

        if (beatPhase >= 1) {
          beatPhase -= 1;
          beepTriggeredInBeat = false;
          // Irregularidad RR realista en Fibrilación Auricular
          afibJitter = 0.72 + Math.random() * 0.65;
        }

        if (beatPhase >= 0.3 && !beepTriggeredInBeat) {
          beepTriggeredInBeat = true;
          if (!isArrestRhythm(current.rhythm)) {
            playPulseBeep(current.spo2);
          }
        }
      }

      if (isArrestRhythm(current.rhythm)) {
        alarmTimer += dt;
        if (alarmTimer >= 1.6) {
          alarmTimer = 0;
          playCriticalAlarm();
        }
      } else {
        alarmTimer = 0;
      }

      // Ciclo respiratorio para capnografía (si está intubado con RCP puede haber ETCO2 aún con RR=0)
      const effectiveRr = current.rr > 0 ? current.rr : current.etco2 > 0 ? 10 : 0;
      if (effectiveRr > 0) {
        respPhase = (respPhase + (effectiveRr / 60) * dt) % 1;
      }

      const ecgCenterY = ecgCanvas.height / 2 + 16;
      const spo2CenterY = spo2Canvas.height / 2 + 16;
      const etco2BaseY = etco2Canvas.height - 14;

      const ecgY = ecgCenterY + getEcgSample(beatPhase, current.rhythm, now / 1000);
      const spo2Y = spo2CenterY + getSpo2Sample(beatPhase, current.rhythm, current.spo2);
      const etco2Y = etco2BaseY + getEtco2Sample(respPhase, current.etco2);

      const clearWidth = 22;
      ecgCtx.clearRect(x, 0, clearWidth, ecgCanvas.height);
      spo2Ctx.clearRect(x, 0, clearWidth, spo2Canvas.height);
      etco2Ctx.clearRect(x, 0, clearWidth, etco2Canvas.height);

      if (nextX < width) {
        // ECG (Verde)
        ecgCtx.strokeStyle = "#22c55e";
        ecgCtx.lineWidth = 2.4;
        ecgCtx.beginPath();
        ecgCtx.moveTo(x, prevEcgY);
        ecgCtx.lineTo(nextX, ecgY);
        ecgCtx.stroke();

        // SpO2 (Cian)
        spo2Ctx.strokeStyle = "#38bdf8";
        spo2Ctx.lineWidth = 2.4;
        spo2Ctx.beginPath();
        spo2Ctx.moveTo(x, prevSpo2Y);
        spo2Ctx.lineTo(nextX, spo2Y);
        spo2Ctx.stroke();

        // ETCO2 (Amarillo)
        etco2Ctx.strokeStyle = "#facc15";
        etco2Ctx.lineWidth = 2.4;
        etco2Ctx.beginPath();
        etco2Ctx.moveTo(x, prevEtco2Y);
        etco2Ctx.lineTo(nextX, etco2Y);
        etco2Ctx.stroke();
      }

      x = nextX >= width ? 0 : nextX;
      prevEcgY = ecgY;
      prevSpo2Y = spo2Y;
      prevEtco2Y = etco2Y;

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  const toggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    if (next) {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      audioCtxRef.current.resume();
    }
  };

  const critical = isArrestRhythm(vitals.rhythm);

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-3 md:p-5 flex flex-col justify-between font-sans select-none">
      {/* Barra Superior */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="px-2.5 py-1 text-xs font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded">
            TRIXY CLINICAL SIM
          </span>
          <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-700 px-3 py-1 rounded-lg">
            <span className="text-xs text-zinc-400">PIN Control Remoto:</span>
            <span className="text-base font-mono font-extrabold text-amber-400 tracking-widest">
              {roomCode || "----"}
            </span>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                remoteConnected ? "bg-emerald-500 animate-pulse" : "bg-zinc-600"
              }`}
              title={remoteConnected ? "Celular conectado" : "Esperando celular"}
            />
          </div>
          <span className="text-xs text-zinc-500 hidden md:inline">
            Abrir en celular: <strong className="text-zinc-300">/simulador-control</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {critical && (
            <span className="px-3 py-1 bg-red-600 text-white text-xs font-bold uppercase tracking-widest rounded animate-pulse">
              ⚠ ALARMA CRÍTICA
            </span>
          )}
          <button
            onClick={() => setShowLocalControls(!showLocalControls)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700 cursor-pointer"
          >
            {showLocalControls ? "Ocultar Botones" : "Mostrar Botones"}
          </button>
          <button
            onClick={toggleAudio}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              audioEnabled
                ? "bg-emerald-600 text-white"
                : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            }`}
          >
            {audioEnabled ? "🔊 Sonido Activo" : "🔇 Activar Sonido"}
          </button>
        </div>
      </div>

      {/* Monitor Multiparámetro */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 my-3 flex-1">
        {/* Ondas (3 columnas) */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          {/* ECG */}
          <div className="bg-black border border-zinc-800 rounded-xl p-2.5 relative overflow-hidden flex-1 flex flex-col justify-center">
            <div className="absolute top-2 left-3 flex items-center gap-3 text-xs font-mono text-emerald-400">
              <span className="font-bold">ECG II</span>
              <span>25 mm/s</span>
              <span className="uppercase text-emerald-300/80">
                [{RHYTHM_PRESETS[vitals.rhythm].label}]
              </span>
            </div>
            <canvas ref={ecgCanvasRef} width={760} height={125} className="w-full h-28" />
          </div>

          {/* SpO2 */}
          <div className="bg-black border border-zinc-800 rounded-xl p-2.5 relative overflow-hidden flex-1 flex flex-col justify-center">
            <div className="absolute top-2 left-3 flex items-center gap-3 text-xs font-mono text-sky-400">
              <span className="font-bold">PLETH (SpO2)</span>
              <span>PULSO</span>
            </div>
            <canvas ref={spo2CanvasRef} width={760} height={110} className="w-full h-24" />
          </div>

          {/* Capnografía ETCO2 */}
          <div className="bg-black border border-zinc-800 rounded-xl p-2.5 relative overflow-hidden flex-1 flex flex-col justify-center">
            <div className="absolute top-2 left-3 flex items-center gap-3 text-xs font-mono text-yellow-400">
              <span className="font-bold">CAPNOGRAFÍA (ETCO2)</span>
              <span>mmHg</span>
            </div>
            <canvas ref={etco2CanvasRef} width={760} height={105} className="w-full h-24" />
          </div>
        </div>

        {/* Números (1 columna) */}
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
          {/* FC */}
          <div className="bg-black border border-zinc-800 rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-emerald-400 text-xs font-bold">
              <span>FC (ECG)</span>
              <span>lpm</span>
            </div>
            <div className="text-4xl md:text-5xl font-mono font-bold text-emerald-400 tracking-tighter">
              {vitals.hr > 0 ? vitals.hr : "---"}
            </div>
          </div>

          {/* SpO2 */}
          <div className="bg-black border border-zinc-800 rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-sky-400 text-xs font-bold">
              <span>SpO2</span>
              <span>%</span>
            </div>
            <div className="text-4xl md:text-5xl font-mono font-bold text-sky-400 tracking-tighter">
              {vitals.spo2 > 0 ? vitals.spo2 : "---"}
            </div>
          </div>

          {/* PANI */}
          <div className="bg-black border border-zinc-800 rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-rose-400 text-xs font-bold">
              <span>PANI (PA)</span>
              <span>mmHg</span>
            </div>
            <div className="text-2xl md:text-3xl font-mono font-bold text-rose-400 tracking-tight">
              {vitals.sys > 0 ? `${vitals.sys}/${vitals.dia}` : "---/---"}
            </div>
            <div className="text-xs font-mono text-rose-400/70">
              PAM: {vitals.sys > 0 ? Math.round((vitals.sys + 2 * vitals.dia) / 3) : "--"}
            </div>
          </div>

          {/* ETCO2 y RESP */}
          <div className="bg-black border border-zinc-800 rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-yellow-400 text-xs font-bold">
              <span>ETCO2 / RESP</span>
              <span>mmHg | rpm</span>
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-3xl md:text-4xl font-mono font-bold text-yellow-400">
                {vitals.etco2 > 0 ? vitals.etco2 : "--"}
              </span>
              <span className="text-2xl font-mono font-bold text-amber-400">
                {vitals.rr > 0 ? `${vitals.rr} rpm` : "--"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Controles locales opcionales (se pueden ocultar cuando se proyecta) */}
      {showLocalControls && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(RHYTHM_PRESETS) as RhythmType[]).map((key) => {
              const preset = RHYTHM_PRESETS[key];
              const active = vitals.rhythm === key;
              return (
                <button
                  key={key}
                  onClick={() => setVitals(preset.vitals)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition cursor-pointer ${
                    preset.badgeColor
                  } ${active ? "ring-2 ring-white ring-offset-2 ring-offset-zinc-900" : "opacity-85"}`}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
