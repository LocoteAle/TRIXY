"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  RhythmType,
  VitalSigns,
  RHYTHM_PRESETS,
  isArrestRhythm,
} from "@/lib/simulador";

interface DefibState {
  mode: "defib" | "cardioversion";
  syncMode: boolean;
  energy: number;
  charging: boolean;
  charged: boolean;
}

type ControlTab = "rhythms" | "vitals" | "defib";

function ControlDocenteContent() {
  const searchParams = useSearchParams();
  const [pinInput, setPinInput] = useState("");
  const [connectedPin, setConnectedPin] = useState<string | null>(null);
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [nextShockConverts, setNextShockConverts] = useState<boolean>(true);
  const [defibState, setDefibState] = useState<DefibState>({
    mode: "defib",
    syncMode: false,
    energy: 200,
    charging: false,
    charged: false,
  });
  const [shockCount, setShockCount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<ControlTab>("rhythms");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [isSending, setIsSending] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vitalsRef = useRef<VitalSigns>(vitals);

  useEffect(() => {
    vitalsRef.current = vitals;
  }, [vitals]);

  useEffect(() => {
    const urlPin = searchParams.get("pin");
    if (urlPin && urlPin.length === 4) {
      setPinInput(urlPin);
      connectToRoom(urlPin);
    }
  }, [searchParams]);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(""), 1800);
  };

  const connectToRoom = async (pin: string) => {
    try {
      const res = await fetch(`/api/simulador?pin=${pin}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setConnectedPin(pin);
      if (data.vitals) {
        setVitals({
          ...data.vitals,
          temp: typeof data.vitals.temp === "number" ? data.vitals.temp : 36.8,
        });
      }
      if (typeof data.nextShockConverts === "boolean") {
        setNextShockConverts(data.nextShockConverts);
      }
      if (data.defibState) {
        setDefibState(data.defibState);
      }
      if (typeof data.shockCount === "number") {
        setShockCount(data.shockCount);
      }
    } catch {
      showToast("Error de conexión");
    }
  };

  useEffect(() => {
    if (!connectedPin) return;
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/simulador?pin=${connectedPin}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (data.defibState) setDefibState(data.defibState);
        if (typeof data.shockCount === "number" && data.shockCount > shockCount) {
          setShockCount(data.shockCount);
          if (data.vitals) setVitals(data.vitals);
          showToast("⚡ Estudiante aplicó descarga");
        }
      } catch {
        // Reintentar
      }
    }, 600);

    return () => clearInterval(poll);
  }, [connectedPin, shockCount]);

  // Mini-monitor ECG en vivo del docente
  useEffect(() => {
    if (!connectedPin) return;
    let animationFrameId: number;
    let x = 0;
    let lastTime = performance.now();
    let beatPhase = 0;
    let afibJitter = 1;

    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let prevY = canvas.height / 2 + 8;

    const getSample = (phase: number, rhythm: RhythmType, timeSec: number): number => {
      if (rhythm === "asystole") return Math.sin(timeSec * 1.8) * 1;
      if (rhythm === "vfib") {
        return Math.sin(timeSec * 22) * 14 + Math.cos(timeSec * 14) * 10;
      }
      if (rhythm === "vtach") {
        if (phase < 0.45) return -Math.sin((phase / 0.45) * Math.PI) * 34;
        return Math.sin(((phase - 0.45) / 0.55) * Math.PI) * 16;
      }
      let y = 0;
      if (rhythm === "afib") y += Math.sin(timeSec * 42) * 2;
      else if (phase > 0.12 && phase < 0.22) {
        y -= Math.sin(((phase - 0.12) / 0.1) * Math.PI) * 6;
      }
      const scale = rhythm === "pea" ? 0.65 : 1;
      if (phase >= 0.28 && phase < 0.32) {
        y -= Math.sin(((phase - 0.28) / 0.04) * Math.PI) * 38 * scale;
      } else if (phase >= 0.45 && phase < 0.62) {
        y -= Math.sin(((phase - 0.45) / 0.17) * Math.PI) * 10 * scale;
      }
      return y;
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const current = vitalsRef.current;
      const width = canvas.width;
      const nextX = x + 125 * dt;

      if (current.hr > 0) {
        const effHr = current.rhythm === "afib" ? current.hr * afibJitter : current.hr;
        beatPhase += (effHr / 60) * dt;
        if (beatPhase >= 1) {
          beatPhase -= 1;
          afibJitter = 0.72 + Math.random() * 0.65;
        }
      }

      const centerY = canvas.height / 2 + 8;
      const y = centerY + getSample(beatPhase, current.rhythm, now / 1000);

      ctx.clearRect(x, 0, 18, canvas.height);
      if (nextX < width) {
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x, prevY);
        ctx.lineTo(nextX, y);
        ctx.stroke();
      }

      x = nextX >= width ? 0 : nextX;
      prevY = y;
      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, [connectedPin]);

  const sendUpdate = async (
    nextVitals: VitalSigns,
    options?: {
      shockOutcome?: boolean;
      triggerNibp?: boolean;
      toast?: string;
    }
  ) => {
    if (!connectedPin) return;
    setIsSending(true);
    try {
      await fetch("/api/simulador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: connectedPin,
          vitals: nextVitals,
          nextShockConverts: options?.shockOutcome ?? nextShockConverts,
          triggerNibp: options?.triggerNibp ?? false,
        }),
      });
      if (options?.toast) showToast(options.toast);
    } catch {
      showToast("Error al enviar");
    } finally {
      setIsSending(false);
    }
  };

  const handleSelectRhythm = (rhythmKey: RhythmType) => {
    const preset = RHYTHM_PRESETS[rhythmKey].vitals;
    const updated: VitalSigns = { ...preset, temp: vitals.temp };
    setVitals(updated);
    sendUpdate(updated, { toast: `✓ ${RHYTHM_PRESETS[rhythmKey].shortLabel}` });
  };

  const adjustVital = (field: keyof VitalSigns, delta: number, min: number, max: number, decimals = 0) => {
    const raw = Number(vitals[field]) + delta;
    const clamped = Math.max(min, Math.min(max, Number(raw.toFixed(decimals))));
    setVitals({ ...vitals, [field]: clamped });
  };

  // Pantalla de acceso PIN
  if (!connectedPin) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 max-w-sm w-full space-y-5 text-center">
          <div>
            <span className="text-xs uppercase tracking-widest text-amber-400 font-bold">
              Control Docente
            </span>
            <h1 className="text-xl font-bold mt-1">Conectar al Monitor</h1>
          </div>

          <input
            type="tel"
            maxLength={4}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
            placeholder="0000"
            className="w-full text-center text-4xl font-mono font-black tracking-[0.4em] bg-zinc-950 border border-zinc-700 rounded-2xl py-3.5 text-amber-400 focus:outline-none focus:border-emerald-500"
          />

          <button
            onClick={() => pinInput.length === 4 && connectToRoom(pinInput)}
            disabled={pinInput.length !== 4}
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-bold text-base transition cursor-pointer"
          >
            Vincular Sala
          </button>
        </div>
      </div>
    );
  }

  const arrest = isArrestRhythm(vitals.rhythm);

  return (
    <div className="min-h-screen h-screen bg-zinc-950 text-white p-2.5 flex flex-col font-sans select-none overflow-hidden">
      {/* Barra superior compacta */}
      <header className="flex items-center justify-between bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-xl shrink-0 mb-2">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold text-zinc-400">SALA</span>
          <span className="text-sm font-mono font-black text-amber-400">{connectedPin}</span>
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
              arrest ? "bg-red-600 text-white" : "bg-zinc-800 text-emerald-400"
            }`}
          >
            {RHYTHM_PRESETS[vitals.rhythm].shortLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {statusMessage && (
            <span className="text-xs font-bold text-emerald-400 bg-emerald-950/90 border border-emerald-700/50 px-2.5 py-0.5 rounded-lg">
              {statusMessage}
            </span>
          )}
          <button
            onClick={() => setConnectedPin(null)}
            className="text-xs text-zinc-400 hover:text-white bg-zinc-800 px-2.5 py-1 rounded-lg cursor-pointer"
          >
            Salir
          </button>
        </div>
      </header>

      {/* DISEÑO HORIZONTAL DIVIDIDO: Izquierda Monitor en Vivo (5 cols) | Derecha Controles Táctiles (7 cols) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 flex-1 min-h-0">
        {/* MITAD IZQUIERDA: Vista amplia del Monitor del Estudiante + Botones Rápidos */}
        <div className="md:col-span-5 bg-black border border-zinc-800 rounded-2xl p-3 flex flex-col justify-between gap-2 min-h-0">
          {/* Trazado ECG en vivo amplio */}
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2 relative flex-1 min-h-[95px] flex flex-col justify-center">
            <div className="flex justify-between items-center text-[11px] font-mono text-emerald-400 mb-1">
              <span className="font-bold">MONITOR EN VIVO • ECG II</span>
              <span>{defibState.energy}J {defibState.syncMode ? "• SINC" : ""}</span>
            </div>
            <canvas
              ref={previewCanvasRef}
              width={480}
              height={110}
              className="w-full h-full max-h-28"
            />
          </div>

          {/* 5 Parámetros visibles de un vistazo */}
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="bg-zinc-950 border border-zinc-800/90 rounded-xl py-1.5 px-2">
              <span className="text-[10px] font-bold text-emerald-400 block">FC</span>
              <span className="text-2xl font-mono font-black text-emerald-400 leading-tight">
                {vitals.hr > 0 ? vitals.hr : "---"}
              </span>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/90 rounded-xl py-1.5 px-2">
              <span className="text-[10px] font-bold text-yellow-400 block">SpO2</span>
              <span className="text-2xl font-mono font-black text-yellow-400 leading-tight">
                {vitals.spo2 > 0 ? `${vitals.spo2}%` : "---"}
              </span>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/90 rounded-xl py-1.5 px-2">
              <span className="text-[10px] font-bold text-rose-400 block">PANI</span>
              <span className="text-lg font-mono font-black text-rose-400 leading-tight">
                {vitals.sys > 0 ? `${vitals.sys}/${vitals.dia}` : "---/---"}
              </span>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/90 rounded-xl py-1.5 px-2">
              <span className="text-[10px] font-bold text-zinc-300 block">etCO2</span>
              <span className="text-xl font-mono font-black text-white leading-tight">
                {vitals.etco2 > 0 ? vitals.etco2 : "--"}
              </span>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/90 rounded-xl py-1.5 px-2">
              <span className="text-[10px] font-bold text-sky-400 block">FR</span>
              <span className="text-xl font-mono font-black text-sky-400 leading-tight">
                {vitals.rr > 0 ? vitals.rr : "--"}
              </span>
            </div>
            <div className="bg-zinc-950 border border-zinc-800/90 rounded-xl py-1.5 px-2">
              <span className="text-[10px] font-bold text-purple-400 block">TEMP</span>
              <span className="text-xl font-mono font-black text-purple-400 leading-tight">
                {vitals.temp.toFixed(1)}°
              </span>
            </div>
          </div>

          {/* Botones de disparo inmediato siempre accesibles */}
          <div className="grid grid-cols-2 gap-2 shrink-0">
            <button
              onClick={() => sendUpdate(vitals, { triggerNibp: true, toast: "🩺 Tomando PANI..." })}
              className="py-3 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 text-rose-200 font-bold text-xs active:scale-95 transition cursor-pointer"
            >
              🩺 Tomar PANI
            </button>
            <button
              onClick={() => sendUpdate(vitals, { toast: "✓ Parámetros aplicados" })}
              disabled={isSending}
              className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs active:scale-95 transition cursor-pointer"
            >
              {isSending ? "Enviando..." : "⚡ Aplicar Cambios"}
            </button>
          </div>
        </div>

        {/* MITAD DERECHA: Controles Táctiles Amplios */}
        <div className="md:col-span-7 bg-zinc-900 border border-zinc-800 rounded-2xl p-2.5 flex flex-col justify-between min-h-0">
          {/* Pestañas grandes fáciles de tocar */}
          <div className="grid grid-cols-3 gap-1.5 bg-zinc-950 p-1 rounded-xl shrink-0 mb-2">
            <button
              onClick={() => setActiveTab("rhythms")}
              className={`py-2.5 rounded-lg text-xs font-black uppercase tracking-wide transition cursor-pointer ${
                activeTab === "rhythms"
                  ? "bg-emerald-600 text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              1. Ritmos
            </button>
            <button
              onClick={() => setActiveTab("vitals")}
              className={`py-2.5 rounded-lg text-xs font-black uppercase tracking-wide transition cursor-pointer ${
                activeTab === "vitals"
                  ? "bg-emerald-600 text-white"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              2. Signos Vitales
            </button>
            <button
              onClick={() => setActiveTab("defib")}
              className={`py-2.5 rounded-lg text-xs font-black uppercase tracking-wide transition cursor-pointer ${
                activeTab === "defib"
                  ? "bg-amber-500 text-black"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              3. Desfibrilador
            </button>
          </div>

          {/* CONTENIDO DE LA PESTAÑA ACTIVA */}
          <div className="flex-1 overflow-y-auto pr-0.5">
            {activeTab === "rhythms" && (
              <div className="grid grid-cols-2 gap-2 h-full">
                {(Object.keys(RHYTHM_PRESETS) as RhythmType[]).map((key) => {
                  const preset = RHYTHM_PRESETS[key];
                  const active = vitals.rhythm === key;
                  return (
                    <button
                      key={key}
                      onClick={() => handleSelectRhythm(key)}
                      className={`px-3 py-3 rounded-xl text-left border transition active:scale-95 cursor-pointer flex items-center justify-between ${
                        active
                          ? "bg-zinc-800 border-emerald-400 ring-1 ring-emerald-400"
                          : "bg-zinc-950 border-zinc-800 hover:border-zinc-600"
                      }`}
                    >
                      <span className="text-xs sm:text-sm font-bold text-white leading-snug">
                        {preset.label}
                      </span>
                      <span className={`w-3 h-3 rounded-full shrink-0 ml-2 ${preset.badgeColor}`} />
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === "vitals" && (
              <div className="space-y-2">
                {/* Fila FC */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-emerald-400 block">FC (lpm)</span>
                    <span className="text-xl font-mono font-black text-emerald-400">{vitals.hr}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => adjustVital("hr", -10, 0, 240)} className="w-11 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">-10</button>
                    <button onClick={() => adjustVital("hr", -1, 0, 240)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-sm cursor-pointer">-1</button>
                    <button onClick={() => adjustVital("hr", 1, 0, 240)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-sm cursor-pointer">+1</button>
                    <button onClick={() => adjustVital("hr", 10, 0, 240)} className="w-11 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">+10</button>
                  </div>
                </div>

                {/* Fila SpO2 */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-yellow-400 block">SpO2 (%)</span>
                    <span className="text-xl font-mono font-black text-yellow-400">{vitals.spo2}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => adjustVital("spo2", -5, 0, 100)} className="w-11 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">-5</button>
                    <button onClick={() => adjustVital("spo2", -1, 0, 100)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-sm cursor-pointer">-1</button>
                    <button onClick={() => adjustVital("spo2", 1, 0, 100)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-sm cursor-pointer">+1</button>
                    <button onClick={() => adjustVital("spo2", 5, 0, 100)} className="w-11 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">+5</button>
                  </div>
                </div>

                {/* Fila PANI (Sistólica / Diastólica) */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-rose-400 block">PANI (Sist/Diast)</span>
                    <span className="text-xl font-mono font-black text-rose-400">{vitals.sys}/{vitals.dia}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setVitals({ ...vitals, sys: Math.max(0, vitals.sys - 10), dia: Math.max(0, vitals.dia - 5) })}
                      className="px-3 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer"
                    >
                      -10/-5
                    </button>
                    <button
                      onClick={() => setVitals({ ...vitals, sys: Math.min(260, vitals.sys + 10), dia: Math.min(160, vitals.dia + 5) })}
                      className="px-3 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer"
                    >
                      +10/+5
                    </button>
                  </div>
                </div>

                {/* Fila etCO2 y FR */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-zinc-300 block">etCO2</span>
                      <span className="text-lg font-mono font-black text-white">{vitals.etco2}</span>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => adjustVital("etco2", -2, 0, 90)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">-2</button>
                      <button onClick={() => adjustVital("etco2", 2, 0, 90)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">+2</button>
                    </div>
                  </div>

                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-sky-400 block">FR (rpm)</span>
                      <span className="text-lg font-mono font-black text-sky-400">{vitals.rr}</span>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => adjustVital("rr", -2, 0, 50)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">-2</button>
                      <button onClick={() => adjustVital("rr", 2, 0, 50)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">+2</button>
                    </div>
                  </div>
                </div>

                {/* Fila Temperatura */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-purple-400 block">Temperatura (°C)</span>
                    <span className="text-xl font-mono font-black text-purple-400">{vitals.temp.toFixed(1)} °C</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => adjustVital("temp", -0.5, 32, 42, 1)} className="w-11 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">-0.5</button>
                    <button onClick={() => adjustVital("temp", -0.1, 32, 42, 1)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">-0.1</button>
                    <button onClick={() => adjustVital("temp", 0.1, 32, 42, 1)} className="w-10 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">+0.1</button>
                    <button onClick={() => adjustVital("temp", 0.5, 32, 42, 1)} className="w-11 h-10 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold text-xs cursor-pointer">+0.5</button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "defib" && (
              <div className="space-y-3 h-full flex flex-col justify-between">
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2">
                  <span className="text-xs font-bold text-zinc-300 block">
                    Estado en pantalla del estudiante:
                  </span>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-zinc-900 rounded-lg p-2">
                      <span className="text-[10px] text-zinc-400 block">Energía</span>
                      <span className="text-lg font-mono font-black text-emerald-400">{defibState.energy}J</span>
                    </div>
                    <div className="bg-zinc-900 rounded-lg p-2">
                      <span className="text-[10px] text-zinc-400 block">Modo</span>
                      <span className="text-sm font-bold text-sky-400">{defibState.syncMode ? "SINC ON" : "Manual"}</span>
                    </div>
                    <div className="bg-zinc-900 rounded-lg p-2">
                      <span className="text-[10px] text-zinc-400 block">Estado</span>
                      <span className={`text-sm font-bold ${defibState.charged ? "text-red-400 animate-pulse" : "text-zinc-300"}`}>
                        {defibState.charged ? "CARGADO" : defibState.charging ? "Cargando..." : "En espera"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-2">
                  <span className="text-xs font-bold text-amber-400 block">
                    Respuesta clínica tras la descarga del estudiante:
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => {
                        setNextShockConverts(true);
                        sendUpdate(vitals, { shockOutcome: true, toast: "✓ Próxima descarga convierte a Sinusal" });
                      }}
                      className={`py-3.5 px-3 rounded-xl font-bold text-xs border transition cursor-pointer ${
                        nextShockConverts
                          ? "bg-emerald-600/20 border-emerald-500 text-emerald-300"
                          : "bg-zinc-900 border-zinc-800 text-zinc-400"
                      }`}
                    >
                      ✓ Convierte a Ritmo Sinusal
                    </button>
                    <button
                      onClick={() => {
                        setNextShockConverts(false);
                        sendUpdate(vitals, { shockOutcome: false, toast: "⚠ Descarga refractaria" });
                      }}
                      className={`py-3.5 px-3 rounded-xl font-bold text-xs border transition cursor-pointer ${
                        !nextShockConverts
                          ? "bg-red-600/20 border-red-500 text-red-300"
                          : "bg-zinc-900 border-zinc-800 text-zinc-400"
                      }`}
                    >
                      ✕ No responde (Refractario)
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SimuladorControlPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center">
          Cargando panel docente...
        </div>
      }
    >
      <ControlDocenteContent />
    </Suspense>
  );
}
