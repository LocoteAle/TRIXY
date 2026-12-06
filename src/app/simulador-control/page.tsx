"use client";

import React, { useEffect, useState } from "react";
import { RhythmType, VitalSigns, RHYTHM_PRESETS } from "@/lib/simulador";

function TrixyIcon({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg
      viewBox="24 18 52 64"
      className={className}
      fill="currentColor"
      aria-label="TRIXY Mentor"
    >
      <path d="M26.8 20.5 L41.5 33 H36.5 L30.8 28.2 V33 H26.8 Z" />
      <path d="M73.2 20.5 L58.5 33 H63.5 L69.2 28.2 V33 H73.2 Z" />
      <path d="M26.8 34.8 H73.2 V51 L65.2 43 H69.2 V38.6 H30.8 V43 H34.8 L26.8 51 Z" />
      <path d="M42.6 44.5 L48.5 38.6 H50.8 V79.5 L42.6 71.5 Z" />
      <path d="M52.8 44.5 H58.6 V65.5 L52.8 71.2 Z" />
    </svg>
  );
}

export default function SimuladorControlPage() {
  const [pinInput, setPinInput] = useState("");
  const [connectedPin, setConnectedPin] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [showDefibMenu, setShowDefibMenu] = useState(false);

  // Sincronizar estado inicial al conectar el PIN
  useEffect(() => {
    if (!connectedPin) return;

    const syncInitial = async () => {
      try {
        const res = await fetch(`/api/simulador?pin=${connectedPin}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setOnline(true);
          if (data.vitals) setVitals(data.vitals);
        }
      } catch {
        setOnline(false);
      }
    };

    syncInitial();
  }, [connectedPin]);

  const sendToMonitor = async (nextVitals: VitalSigns, shock = false) => {
    setVitals(nextVitals);
    if (!connectedPin) return;

    try {
      const res = await fetch("/api/simulador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: connectedPin,
          vitals: nextVitals,
          shock,
        }),
      });
      if (res.ok) setOnline(true);
    } catch {
      setOnline(false);
    }
  };

  const handleShockOutcome = (success: boolean) => {
    const nextVitals = success
      ? { ...RHYTHM_PRESETS.normal.vitals }
      : { ...vitals };
    setShowDefibMenu(false);
    sendToMonitor(nextVitals, true);
  };

  const handlePreset = (rhythm: RhythmType) => {
    setShowDefibMenu(false);
    sendToMonitor({ ...RHYTHM_PRESETS[rhythm].vitals }, false);
  };

  const adjustValue = (
    key: keyof Omit<VitalSigns, "rhythm">,
    delta: number,
    min: number,
    max: number
  ) => {
    const nextVal = Math.max(min, Math.min(max, vitals[key] + delta));
    sendToMonitor({ ...vitals, [key]: nextVal }, false);
  };

  // Pantalla de ingreso de PIN
  if (!connectedPin) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col justify-center p-5">
        <div className="w-full max-w-md mx-auto bg-zinc-900 border border-zinc-800 rounded-3xl p-7 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <TrixyIcon className="h-16 w-16 text-white" />
            <span className="px-3 py-1 text-xs font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 rounded-full">
              TRIXY CLINICAL REMOTE
            </span>
            <h1 className="text-2xl font-bold">Control Remoto Docente</h1>
            <p className="text-sm text-zinc-400">
              Ingresa el PIN de 4 dígitos que aparece en la pantalla del monitor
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
            Conectar al Monitor
          </button>
        </div>
      </div>
    );
  }

  const isShockable = RHYTHM_PRESETS[vitals.rhythm].isShockable;

  return (
    <div className="min-h-screen bg-zinc-950 text-white px-4 py-4 pb-12 w-full space-y-4 select-none">
      {/* 1. Cabecera a Ancho Completo */}
      <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 px-4 py-3 rounded-2xl">
        <div className="flex items-center gap-2.5">
          <TrixyIcon className="h-7 w-7 text-white shrink-0" />
          <span className="font-mono font-extrabold text-base text-amber-400">
            SALA #{connectedPin}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
              online
                ? "bg-emerald-500/20 text-emerald-400"
                : "bg-zinc-800 text-zinc-400"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                online ? "bg-emerald-400 animate-pulse" : "bg-zinc-500"
              }`}
            />
            {online ? "Conectado" : "Listo"}
          </span>
        </div>

        <button
          onClick={() => setConnectedPin(null)}
          className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-zinc-800 text-zinc-200 active:bg-zinc-700"
        >
          Salir
        </button>
      </div>

      {/* 2. Monitor Espejo Grande */}
      <div className="grid grid-cols-4 gap-2 bg-black border border-zinc-800 rounded-2xl p-3 text-center font-mono">
        <div>
          <span className="text-[11px] text-emerald-400 block font-bold">FC</span>
          <span className="text-xl font-extrabold text-emerald-400">
            {vitals.hr > 0 ? vitals.hr : "---"}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-sky-400 block font-bold">SpO2</span>
          <span className="text-xl font-extrabold text-sky-400">
            {vitals.spo2 > 0 ? `${vitals.spo2}%` : "---"}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-rose-400 block font-bold">PANI</span>
          <span className="text-lg font-extrabold text-rose-400">
            {vitals.sys > 0 ? `${vitals.sys}/${vitals.dia}` : "---"}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-yellow-400 block font-bold">ETCO2</span>
          <span className="text-xl font-extrabold text-yellow-400">
            {vitals.etco2 > 0 ? vitals.etco2 : "--"}
          </span>
        </div>
      </div>

      {/* 3. Botón de Desfibrilar Accesible Arriba */}
      <div>
        {!showDefibMenu ? (
          <button
            onClick={() => setShowDefibMenu(true)}
            className={`w-full py-4 rounded-2xl font-black text-sm tracking-wide uppercase transition active:scale-[0.99] ${
              isShockable
                ? "bg-red-600 text-white animate-pulse shadow-lg shadow-red-950"
                : "bg-zinc-900 text-zinc-200 border border-zinc-700"
            }`}
          >
            ⚡ Aplicar Descarga / Desfibrilar
          </button>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => handleShockOutcome(true)}
              className="py-3.5 px-2 rounded-2xl bg-emerald-600 font-bold text-xs text-white"
            >
              ✓ Exitosa (Sinusal)
            </button>
            <button
              onClick={() => handleShockOutcome(false)}
              className="py-3.5 px-2 rounded-2xl bg-red-600 font-bold text-xs text-white"
            >
              ✕ Fallida (Sigue)
            </button>
            <button
              onClick={() => setShowDefibMenu(false)}
              className="py-3.5 px-2 rounded-2xl bg-zinc-800 font-bold text-xs text-zinc-300"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>

      {/* 4. Ritmos Cardíacos */}
      <div className="space-y-2">
        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block">
          Ritmos Cardíacos
        </span>
        <div className="grid grid-cols-2 gap-2.5">
          {(Object.keys(RHYTHM_PRESETS) as RhythmType[]).map((key) => {
            const preset = RHYTHM_PRESETS[key];
            const active = vitals.rhythm === key;
            return (
              <button
                key={key}
                onClick={() => handlePreset(key)}
                className={`py-4 px-3.5 rounded-2xl text-left text-sm font-bold text-white transition active:scale-[0.98] ${
                  preset.badgeColor
                } ${active ? "ring-2 ring-white ring-offset-2 ring-offset-zinc-950" : "opacity-85"}`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Ajuste Fino de Valores (con scroll natural hacia abajo) */}
      <div className="space-y-2.5 pt-1">
        <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block">
          Ajuste Fino de Parámetros
        </span>

        {/* FC */}
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-emerald-400 block">Frecuencia Cardíaca</span>
            <span className="font-mono text-2xl font-extrabold text-white">{vitals.hr} lpm</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => adjustValue("hr", -5, 0, 240)}
              className="w-16 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
            >
              -5
            </button>
            <button
              onClick={() => adjustValue("hr", 5, 0, 240)}
              className="w-16 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
            >
              +5
            </button>
          </div>
        </div>

        {/* SpO2 */}
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-sky-400 block">Saturación SpO2</span>
            <span className="font-mono text-2xl font-extrabold text-white">{vitals.spo2}%</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => adjustValue("spo2", -2, 0, 100)}
              className="w-16 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
            >
              -2%
            </button>
            <button
              onClick={() => adjustValue("spo2", 2, 0, 100)}
              className="w-16 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
            >
              +2%
            </button>
          </div>
        </div>

        {/* Presión Arterial */}
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-rose-400 block">Presión Arterial</span>
            <span className="font-mono text-2xl font-extrabold text-white">
              {vitals.sys}/{vitals.dia}
            </span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() =>
                sendToMonitor({
                  ...vitals,
                  sys: Math.max(0, vitals.sys - 10),
                  dia: Math.max(0, vitals.dia - 5),
                })
              }
              className="w-16 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-xs"
            >
              -10/5
            </button>
            <button
              onClick={() =>
                sendToMonitor({
                  ...vitals,
                  sys: Math.min(250, vitals.sys + 10),
                  dia: Math.min(160, vitals.dia + 5),
                })
              }
              className="w-16 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-xs"
            >
              +10/5
            </button>
          </div>
        </div>

        {/* Capnografía */}
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-yellow-400 block">Capnografía ETCO2</span>
            <span className="font-mono text-2xl font-extrabold text-white">
              {vitals.etco2} mmHg
            </span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => adjustValue("etco2", -3, 0, 90)}
              className="w-16 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
            >
              -3
            </button>
            <button
              onClick={() => adjustValue("etco2", 3, 0, 90)}
              className="w-16 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
            >
              +3
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
