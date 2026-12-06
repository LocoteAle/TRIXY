"use client";

import React, { useEffect, useRef, useState } from "react";
import { RhythmType, VitalSigns, RHYTHM_PRESETS, isArrestRhythm } from "@/lib/simulador";

type ActiveModal = null | "hr" | "spo2" | "bp" | "resp" | "temp";

interface StudentDefibStatus {
  mode: "defib" | "cardioversion";
  syncMode: boolean;
  energy: number;
  charging: boolean;
  charged: boolean;
}

export default function SimuladorControlPage() {
  const [pinInput, setPinInput] = useState("");
  const [connectedPin, setConnectedPin] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  const [nextShockConverts, setNextShockConverts] = useState<boolean>(true);
  const [studentDefib, setStudentDefib] = useState<StudentDefibStatus>({
    mode: "defib",
    syncMode: false,
    energy: 200,
    charging: false,
    charged: false,
  });

  // Canvas del monitor espejo en vivo para el docente
  const mirrorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vitalsRef = useRef<VitalSigns>(vitals);

  useEffect(() => {
    vitalsRef.current = vitals;
  }, [vitals]);

  // Detectar ?pin=XXXX automáticamente al escanear QR
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlPin = params.get("pin");
    if (urlPin && /^\d{4}$/.test(urlPin)) {
      setPinInput(urlPin);
      setConnectedPin(urlPin);
    }
  }, []);

  // Polling continuo de telemetría
  useEffect(() => {
    if (!connectedPin) return;

    const pollRoom = async () => {
      try {
        const res = await fetch(`/api/simulador?pin=${connectedPin}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setOnline(true);
          if (data.vitals) {
            setVitals({
              ...data.vitals,
              temp: typeof data.vitals.temp === "number" ? data.vitals.temp : 36.8,
            });
          }
          if (data.defibState) setStudentDefib(data.defibState);
        }
      } catch {
        setOnline(false);
      }
    };

    pollRoom();
    const interval = setInterval(pollRoom, 650);
    return () => clearInterval(interval);
  }, [connectedPin]);

  // Animación en vivo de las curvas ECG, SpO2 y ETCO2 en la pantalla del docente (estilo Simpl)
  useEffect(() => {
    if (!connectedPin) return;
    const canvas = mirrorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let x = 0;
    let lastTime = performance.now();
    let beatPhase = 0;
    let respPhase = 0;
    let afibJitter = 1;

    let prevEcg = 30;
    let prevSpo2 = 75;
    let prevEtco2 = 115;

    const renderMirror = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const v = vitalsRef.current;
      const w = canvas.width;
      const speed = 115;
      const nextX = x + speed * dt;

      if (v.hr > 0) {
        const effHr = v.rhythm === "afib" ? v.hr * afibJitter : v.hr;
        beatPhase += (effHr / 60) * dt;
        if (beatPhase >= 1) {
          beatPhase -= 1;
          afibJitter = 0.75 + Math.random() * 0.55;
        }
      }

      const effRr = v.rr > 0 ? v.rr : v.etco2 > 0 ? 10 : 0;
      if (effRr > 0) {
        respPhase = (respPhase + (effRr / 60) * dt) % 1;
      }

      // Calcular ECG
      let ecgOffset = 0;
      if (v.rhythm === "asystole") ecgOffset = Math.sin(now / 500) * 0.8;
      else if (v.rhythm === "vfib")
        ecgOffset = Math.sin(now / 45) * 9 + Math.cos(now / 30) * 7;
      else if (v.rhythm === "vtach")
        ecgOffset = beatPhase < 0.45 ? -Math.sin((beatPhase / 0.45) * Math.PI) * 20 : 8;
      else {
        if (beatPhase >= 0.28 && beatPhase < 0.33)
          ecgOffset = -Math.sin(((beatPhase - 0.28) / 0.05) * Math.PI) * 22;
        else if (beatPhase >= 0.45 && beatPhase < 0.6)
          ecgOffset = -Math.sin(((beatPhase - 0.45) / 0.15) * Math.PI) * 6;
      }

      // Calcular SpO2
      let spo2Offset = 0;
      if (!isArrestRhythm(v.rhythm) && v.spo2 > 0) {
        const sh = (beatPhase + 0.65) % 1;
        if (sh < 0.3) spo2Offset = -Math.sin((sh / 0.3) * Math.PI) * 16;
      }

      // Calcular ETCO2
      let etco2Offset = 0;
      if (v.etco2 > 0 && respPhase >= 0.45) {
        etco2Offset = -Math.min(20, (v.etco2 / 45) * 16);
      }

      const ecgY = 30 + ecgOffset;
      const spo2Y = 75 + spo2Offset;
      const etco2Y = 115 + etco2Offset;

      ctx.clearRect(x, 0, 18, canvas.height);

      if (nextX < w) {
        ctx.lineWidth = 2;

        ctx.strokeStyle = "#22c55e";
        ctx.beginPath();
        ctx.moveTo(x, prevEcg);
        ctx.lineTo(nextX, ecgY);
        ctx.stroke();

        ctx.strokeStyle = "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(x, prevSpo2);
        ctx.lineTo(nextX, spo2Y);
        ctx.stroke();

        ctx.strokeStyle = "#facc15";
        ctx.beginPath();
        ctx.moveTo(x, prevEtco2);
        ctx.lineTo(nextX, etco2Y);
        ctx.stroke();
      }

      x = nextX >= w ? 0 : nextX;
      prevEcg = ecgY;
      prevSpo2 = spo2Y;
      prevEtco2 = etco2Y;

      animId = requestAnimationFrame(renderMirror);
    };

    animId = requestAnimationFrame(renderMirror);
    return () => cancelAnimationFrame(animId);
  }, [connectedPin]);

  const sendToMonitor = async (
    nextVitals: VitalSigns,
    options?: {
      triggerNibp?: boolean;
      overrideConverts?: boolean;
    }
  ) => {
    setVitals(nextVitals);
    if (!connectedPin) return;

    const convertsValue =
      typeof options?.overrideConverts === "boolean"
        ? options.overrideConverts
        : nextShockConverts;

    try {
      const res = await fetch("/api/simulador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: connectedPin,
          vitals: nextVitals,
          triggerNibp: options?.triggerNibp ?? false,
          nextShockConverts: convertsValue,
        }),
      });
      if (res.ok) setOnline(true);
    } catch {
      setOnline(false);
    }
  };

  const handleToggleShockOutcome = (converts: boolean) => {
    setNextShockConverts(converts);
    sendToMonitor(vitals, { overrideConverts: converts });
  };

  const handleTriggerNibp = () => {
    sendToMonitor(vitals, { triggerNibp: true });
  };

  const handlePreset = (rhythm: RhythmType) => {
    sendToMonitor({ ...RHYTHM_PRESETS[rhythm].vitals });
  };

  const adjustValue = (
    key: keyof Omit<VitalSigns, "rhythm">,
    delta: number,
    min: number,
    max: number
  ) => {
    const raw = vitals[key] + delta;
    const rounded = key === "temp" ? Math.round(raw * 10) / 10 : Math.round(raw);
    const nextVal = Math.max(min, Math.min(max, rounded));
    sendToMonitor({ ...vitals, [key]: nextVal });
  };

  const setExactValue = (key: keyof Omit<VitalSigns, "rhythm">, value: number) => {
    sendToMonitor({ ...vitals, [key]: value });
  };

  if (!connectedPin) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col justify-center p-5">
        <div className="w-full max-w-md mx-auto bg-zinc-900 border border-zinc-800 rounded-3xl p-7 space-y-6">
          <div className="text-center space-y-2">
            <span className="px-3 py-1 text-xs font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 rounded-full">
              VitalSim Pro • Control Docente
            </span>
            <h1 className="text-2xl font-bold pt-2">Conectar al Monitor</h1>
            <p className="text-sm text-zinc-400">
              Escanea el código QR del monitor o ingresa el PIN de 4 dígitos
            </p>
          </div>

          <input
            type="tel"
            inputMode="numeric"
            maxLength={4}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
            placeholder="0000"
            className="w-full text-center text-4xl font-mono font-bold tracking-[0.45em] bg-black border-2 border-zinc-700 rounded-2xl py-4 text-amber-400 focus:outline-none focus:border-emerald-500"
          />

          <button
            disabled={pinInput.length !== 4}
            onClick={() => setConnectedPin(pinInput)}
            className="w-full py-4 rounded-2xl font-bold text-base bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-40 transition cursor-pointer"
          >
            Conectar Sala
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white px-3.5 py-3.5 pb-12 w-full max-w-lg mx-auto space-y-3.5 select-none">
      {/* 1. Cabecera */}
      <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 rounded-2xl">
        <div className="flex items-center gap-2.5">
          <span className="font-mono font-extrabold text-sm text-amber-400">
            SALA #{connectedPin}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              online ? "bg-emerald-500/20 text-emerald-400" : "bg-zinc-800 text-zinc-400"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                online ? "bg-emerald-400 animate-pulse" : "bg-zinc-500"
              }`}
            />
            {online ? "En línea" : "Listo"}
          </span>
        </div>

        <button
          onClick={() => setConnectedPin(null)}
          className="px-3 py-1 rounded-xl text-xs font-bold bg-zinc-800 text-zinc-200 active:bg-zinc-700"
        >
          Salir
        </button>
      </div>

      {/* 2. MONITOR EN VIVO ESTILO SIMPL (Curvas a la izquierda + Números tocables a la derecha) */}
      <div className="bg-black border-2 border-zinc-800 rounded-2xl p-2.5 grid grid-cols-12 gap-2 shadow-xl">
        {/* Curvas en movimiento */}
        <div className="col-span-7 flex flex-col justify-between relative">
          <div className="text-[10px] font-mono text-emerald-400 font-bold uppercase truncate">
            {RHYTHM_PRESETS[vitals.rhythm].label}
          </div>
          <canvas
            ref={mirrorCanvasRef}
            width={240}
            height={130}
            className="w-full h-32 rounded-lg bg-zinc-950/70"
          />
          <button
            onClick={handleTriggerNibp}
            className="mt-1.5 w-full py-1.5 rounded-lg bg-rose-950/90 border border-rose-800/70 text-rose-200 text-[11px] font-bold uppercase active:scale-[0.98]"
          >
            🩺 Inflar PANI
          </button>
        </div>

        {/* Números Tocables (Abren ventana modal de ajuste) */}
        <div className="col-span-5 flex flex-col justify-between gap-1.5 font-mono">
          <button
            onClick={() => setActiveModal("hr")}
            className="bg-zinc-950 border border-zinc-800 active:border-emerald-500 rounded-xl px-2.5 py-1 text-left"
          >
            <span className="text-[9px] text-emerald-400 font-bold block">FC (lpm) ⚙</span>
            <span className="text-2xl font-black text-emerald-400 leading-none">
              {vitals.hr > 0 ? vitals.hr : "---"}
            </span>
          </button>

          <button
            onClick={() => setActiveModal("spo2")}
            className="bg-zinc-950 border border-zinc-800 active:border-sky-500 rounded-xl px-2.5 py-1 text-left"
          >
            <span className="text-[9px] text-sky-400 font-bold block">SpO2 (%) ⚙</span>
            <span className="text-2xl font-black text-sky-400 leading-none">
              {vitals.spo2 > 0 ? vitals.spo2 : "---"}
            </span>
          </button>

          <button
            onClick={() => setActiveModal("bp")}
            className="bg-zinc-950 border border-zinc-800 active:border-rose-500 rounded-xl px-2.5 py-1 text-left"
          >
            <span className="text-[9px] text-rose-400 font-bold block">PANI ⚙</span>
            <span className="text-base font-black text-rose-400 leading-none">
              {vitals.sys > 0 ? `${vitals.sys}/${vitals.dia}` : "---/---"}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() => setActiveModal("resp")}
              className="bg-zinc-950 border border-zinc-800 active:border-yellow-500 rounded-xl px-2 py-1 text-left"
            >
              <span className="text-[8px] text-yellow-400 font-bold block">CO2/FR</span>
              <span className="text-xs font-black text-yellow-400">
                {vitals.etco2}|{vitals.rr}
              </span>
            </button>

            <button
              onClick={() => setActiveModal("temp")}
              className="bg-zinc-950 border border-zinc-800 active:border-purple-500 rounded-xl px-2 py-1 text-left"
            >
              <span className="text-[8px] text-purple-400 font-bold block">TEMP</span>
              <span className="text-xs font-black text-purple-400">
                {vitals.temp.toFixed(1)}°
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Desenlace Programado del Desfibrilador + Telemetría del Estudiante */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Respuesta a Descarga del Estudiante:
          </span>
          <span className="text-[11px] font-mono text-amber-400">
            {studentDefib.mode === "cardioversion" ? "Cardiov." : "Desfib."}{" "}
            {studentDefib.syncMode ? "[SYNC]" : "[ASYNC]"} • {studentDefib.energy}J
          </span>
        </div>

        {(studentDefib.charging || studentDefib.charged) && (
          <div
            className={`px-3 py-1.5 rounded-xl text-xs font-black text-center uppercase ${
              studentDefib.charged
                ? "bg-red-600 text-white animate-pulse"
                : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
            }`}
          >
            {studentDefib.charged
              ? `⚡ Estudiante cargó ${studentDefib.energy}J (Listo)`
              : `⏳ Estudiante cargando ${studentDefib.energy}J...`}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => handleToggleShockOutcome(true)}
            className={`py-2.5 px-2 rounded-xl text-xs font-bold transition ${
              nextShockConverts
                ? "bg-emerald-600 text-white ring-2 ring-white"
                : "bg-zinc-800 text-zinc-400"
            }`}
          >
            ✓ Positiva (Revierte a Sinusal)
          </button>
          <button
            onClick={() => handleToggleShockOutcome(false)}
            className={`py-2.5 px-2 rounded-xl text-xs font-bold transition ${
              !nextShockConverts
                ? "bg-red-600 text-white ring-2 ring-white"
                : "bg-zinc-800 text-zinc-400"
            }`}
          >
            ✕ Negativa (Persiste)
          </button>
        </div>
      </div>

      {/* 4. Selector de Ritmos / Escenarios */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block">
          Ritmos Cardíacos
        </span>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(RHYTHM_PRESETS) as RhythmType[]).map((key) => {
            const preset = RHYTHM_PRESETS[key];
            const active = vitals.rhythm === key;
            return (
              <button
                key={key}
                onClick={() => handlePreset(key)}
                className={`py-3.5 px-3 rounded-2xl text-left text-sm font-bold text-white transition active:scale-[0.98] ${
                  preset.badgeColor
                } ${active ? "ring-2 ring-white ring-offset-2 ring-offset-zinc-950" : "opacity-85"}`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= VENTANAS MODALES DE CONFIGURACIÓN ================= */}
      {activeModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-700 rounded-3xl p-5 space-y-5 shadow-2xl">
            {activeModal === "hr" && (
              <>
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-bold text-emerald-400">Frecuencia Cardíaca</h2>
                  <button
                    onClick={() => setActiveModal(null)}
                    className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold"
                  >
                    Listo ✓
                  </button>
                </div>

                <div className="text-center py-2 bg-black rounded-2xl border border-zinc-800">
                  <span className="text-5xl font-mono font-black text-emerald-400">
                    {vitals.hr}
                  </span>
                  <span className="text-sm text-zinc-400 ml-2">lpm</span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={240}
                  value={vitals.hr}
                  onChange={(e) => setExactValue("hr", Number(e.target.value))}
                  className="w-full accent-emerald-500 h-2 bg-zinc-800 rounded-lg"
                />

                <div className="grid grid-cols-4 gap-2">
                  <button
                    onClick={() => adjustValue("hr", -5, 0, 240)}
                    className="py-3.5 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-sm"
                  >
                    -5
                  </button>
                  <button
                    onClick={() => adjustValue("hr", -1, 0, 240)}
                    className="py-3.5 bg-emerald-950 border border-emerald-700 active:bg-emerald-900 rounded-xl font-black text-base text-emerald-300"
                  >
                    -1
                  </button>
                  <button
                    onClick={() => adjustValue("hr", 1, 0, 240)}
                    className="py-3.5 bg-emerald-950 border border-emerald-700 active:bg-emerald-900 rounded-xl font-black text-base text-emerald-300"
                  >
                    +1
                  </button>
                  <button
                    onClick={() => adjustValue("hr", 5, 0, 240)}
                    className="py-3.5 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-sm"
                  >
                    +5
                  </button>
                </div>
              </>
            )}

            {activeModal === "spo2" && (
              <>
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-bold text-sky-400">Saturación de Oxígeno</h2>
                  <button
                    onClick={() => setActiveModal(null)}
                    className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold"
                  >
                    Listo ✓
                  </button>
                </div>

                <div className="text-center py-2 bg-black rounded-2xl border border-zinc-800">
                  <span className="text-5xl font-mono font-black text-sky-400">
                    {vitals.spo2}%
                  </span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={100}
                  value={vitals.spo2}
                  onChange={(e) => setExactValue("spo2", Number(e.target.value))}
                  className="w-full accent-sky-500 h-2 bg-zinc-800 rounded-lg"
                />

                <div className="grid grid-cols-4 gap-2">
                  <button
                    onClick={() => adjustValue("spo2", -5, 0, 100)}
                    className="py-3.5 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-sm"
                  >
                    -5%
                  </button>
                  <button
                    onClick={() => adjustValue("spo2", -1, 0, 100)}
                    className="py-3.5 bg-sky-950 border border-sky-700 rounded-xl font-black text-base text-sky-300"
                  >
                    -1%
                  </button>
                  <button
                    onClick={() => adjustValue("spo2", 1, 0, 100)}
                    className="py-3.5 bg-sky-950 border border-sky-700 rounded-xl font-black text-base text-sky-300"
                  >
                    +1%
                  </button>
                  <button
                    onClick={() => adjustValue("spo2", 5, 0, 100)}
                    className="py-3.5 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-sm"
                  >
                    +5%
                  </button>
                </div>
              </>
            )}

            {activeModal === "bp" && (
              <>
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-bold text-rose-400">Presión Arterial (PANI)</h2>
                  <button
                    onClick={() => setActiveModal(null)}
                    className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold"
                  >
                    Listo ✓
                  </button>
                </div>

                <div className="text-center py-2 bg-black rounded-2xl border border-zinc-800">
                  <span className="text-4xl font-mono font-black text-rose-400">
                    {vitals.sys}/{vitals.dia}
                  </span>
                  <span className="text-xs text-zinc-400 ml-2">mmHg</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <span className="text-xs text-zinc-400 block mb-1">
                      Sistólica: {vitals.sys} mmHg
                    </span>
                    <div className="grid grid-cols-4 gap-2">
                      <button
                        onClick={() => adjustValue("sys", -10, 0, 260)}
                        className="py-3 bg-zinc-800 rounded-xl font-bold text-xs"
                      >
                        -10
                      </button>
                      <button
                        onClick={() => adjustValue("sys", -1, 0, 260)}
                        className="py-3 bg-rose-950 border border-rose-800 rounded-xl font-bold text-sm text-rose-200"
                      >
                        -1
                      </button>
                      <button
                        onClick={() => adjustValue("sys", 1, 0, 260)}
                        className="py-3 bg-rose-950 border border-rose-800 rounded-xl font-bold text-sm text-rose-200"
                      >
                        +1
                      </button>
                      <button
                        onClick={() => adjustValue("sys", 10, 0, 260)}
                        className="py-3 bg-zinc-800 rounded-xl font-bold text-xs"
                      >
                        +10
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="text-xs text-zinc-400 block mb-1">
                      Diastólica: {vitals.dia} mmHg
                    </span>
                    <div className="grid grid-cols-4 gap-2">
                      <button
                        onClick={() => adjustValue("dia", -5, 0, 180)}
                        className="py-3 bg-zinc-800 rounded-xl font-bold text-xs"
                      >
                        -5
                      </button>
                      <button
                        onClick={() => adjustValue("dia", -1, 0, 180)}
                        className="py-3 bg-rose-950 border border-rose-800 rounded-xl font-bold text-sm text-rose-200"
                      >
                        -1
                      </button>
                      <button
                        onClick={() => adjustValue("dia", 1, 0, 180)}
                        className="py-3 bg-rose-950 border border-rose-800 rounded-xl font-bold text-sm text-rose-200"
                      >
                        +1
                      </button>
                      <button
                        onClick={() => adjustValue("dia", 5, 0, 180)}
                        className="py-3 bg-zinc-800 rounded-xl font-bold text-xs"
                      >
                        +5
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeModal === "resp" && (
              <>
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-bold text-yellow-400">ETCO2 y Respiración</h2>
                  <button
                    onClick={() => setActiveModal(null)}
                    className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold"
                  >
                    Listo ✓
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="bg-black p-3 rounded-2xl border border-zinc-800">
                    <div className="flex justify-between text-xs text-yellow-400 font-bold mb-2">
                      <span>ETCO2 (Capnografía)</span>
                      <span className="text-lg font-mono">{vitals.etco2} mmHg</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <button
                        onClick={() => adjustValue("etco2", -5, 0, 95)}
                        className="py-3 bg-zinc-800 rounded-xl font-bold text-xs"
                      >
                        -5
                      </button>
                      <button
                        onClick={() => adjustValue("etco2", -1, 0, 95)}
                        className="py-3 bg-yellow-950 border border-yellow-700 rounded-xl font-bold text-sm text-yellow-300"
                      >
                        -1
                      </button>
                      <button
                        onClick={() => adjustValue("etco2", 1, 0, 95)}
                        className="py-3 bg-yellow-950 border border-yellow-700 rounded-xl font-bold text-sm text-yellow-300"
                      >
                        +1
                      </button>
                      <button
                        onClick={() => adjustValue("etco2", 5, 0, 95)}
                        className="py-3 bg-zinc-800 rounded-xl font-bold text-xs"
                      >
                        +5
                      </button>
                    </div>
                  </div>

                  <div className="bg-black p-3 rounded-2xl border border-zinc-800">
                    <div className="flex justify-between text-xs text-amber-400 font-bold mb-2">
                      <span>Frecuencia Respiratoria</span>
                      <span className="text-lg font-mono">{vitals.rr} rpm</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <button
                        onClick={() => adjustValue("rr", -4, 0, 60)}
                        className="py-3 bg-zinc-800 rounded-xl font-bold text-xs"
                      >
                        -4
                      </button>
                      <button
                        onClick={() => adjustValue("rr", -1, 0, 60)}
                        className="py-3 bg-amber-950 border border-amber-700 rounded-xl font-bold text-sm text-amber-300"
                      >
                        -1
                      </button>
                      <button
                        onClick={() => adjustValue("rr", 1, 0, 60)}
                        className="py-3 bg-amber-950 border border-amber-700 rounded-xl font-bold text-sm text-amber-300"
                      >
                        +1
                      </button>
                      <button
                        onClick={() => adjustValue("rr", 4, 0, 60)}
                        className="py-3 bg-zinc-800 rounded-xl font-bold text-xs"
                      >
                        +4
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeModal === "temp" && (
              <>
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-bold text-purple-400">Temperatura Corporal</h2>
                  <button
                    onClick={() => setActiveModal(null)}
                    className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold"
                  >
                    Listo ✓
                  </button>
                </div>

                <div className="text-center py-2 bg-black rounded-2xl border border-zinc-800">
                  <span className="text-5xl font-mono font-black text-purple-400">
                    {vitals.temp.toFixed(1)}
                  </span>
                  <span className="text-sm text-zinc-400 ml-2">°C</span>
                </div>

                <input
                  type="range"
                  min={32.0}
                  max={42.0}
                  step={0.1}
                  value={vitals.temp}
                  onChange={(e) => setExactValue("temp", Number(e.target.value))}
                  className="w-full accent-purple-500 h-2 bg-zinc-800 rounded-lg"
                />

                <div className="grid grid-cols-4 gap-2">
                  <button
                    onClick={() => adjustValue("temp", -0.5, 32.0, 42.0)}
                    className="py-3.5 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-sm"
                  >
                    -0.5°
                  </button>
                  <button
                    onClick={() => adjustValue("temp", -0.1, 32.0, 42.0)}
                    className="py-3.5 bg-purple-950 border border-purple-700 active:bg-purple-900 rounded-xl font-black text-base text-purple-300"
                  >
                    -0.1°
                  </button>
                  <button
                    onClick={() => adjustValue("temp", 0.1, 32.0, 42.0)}
                    className="py-3.5 bg-purple-950 border border-purple-700 active:bg-purple-900 rounded-xl font-black text-base text-purple-300"
                  >
                    +0.1°
                  </button>
                  <button
                    onClick={() => adjustValue("temp", 0.5, 32.0, 42.0)}
                    className="py-3.5 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-sm"
                  >
                    +0.5°
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
