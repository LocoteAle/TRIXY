"use client";

import React, { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { RhythmType, VitalSigns, RHYTHM_PRESETS } from "@/lib/simulador";
import type { RealtimeChannel } from "@supabase/supabase-js";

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
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [showDefibMenu, setShowDefibMenu] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);

  useEffect(() => {
    if (!connectedPin) return;

    const channel = supabase.channel(`sim-room-${connectedPin}`, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "sync-state" }, ({ payload }) => {
        if (payload?.vitals) {
          setVitals(payload.vitals);
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          channel.send({
            type: "broadcast",
            event: "remote-ping",
            payload: {},
          });
        }
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [connectedPin]);

  const broadcastVitals = (nextVitals: VitalSigns) => {
    setVitals(nextVitals);
    if (!channelRef.current) return;
    channelRef.current.send({
      type: "broadcast",
      event: "update-vitals",
      payload: { vitals: nextVitals },
    });
  };

  const handleShockOutcome = (success: boolean) => {
    const nextVitals = success
      ? { ...RHYTHM_PRESETS.normal.vitals }
      : { ...vitals };
    setVitals(nextVitals);
    setShowDefibMenu(false);

    if (!channelRef.current) return;
    channelRef.current.send({
      type: "broadcast",
      event: "defib-shock",
      payload: { vitals: nextVitals },
    });
  };

  const handlePreset = (rhythm: RhythmType) => {
    setShowDefibMenu(false);
    broadcastVitals({ ...RHYTHM_PRESETS[rhythm].vitals });
  };

  const adjustValue = (
    key: keyof Omit<VitalSigns, "rhythm">,
    delta: number,
    min: number,
    max: number
  ) => {
    const nextVal = Math.max(min, Math.min(max, vitals[key] + delta));
    broadcastVitals({ ...vitals, [key]: nextVal });
  };

  // Pantalla de ingreso de PIN
  if (!connectedPin) {
    return (
      <div className="h-dvh bg-zinc-950 text-white flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <TrixyIcon className="h-14 w-14 text-white" />
            <span className="px-2.5 py-0.5 text-[11px] font-bold uppercase bg-emerald-500/20 text-emerald-400 rounded">
              TRIXY CLINICAL REMOTE
            </span>
            <h1 className="text-xl font-bold">Control Remoto Docente</h1>
            <p className="text-xs text-zinc-400">
              Ingresa el PIN de 4 dígitos que aparece en la pantalla del monitor
            </p>
          </div>

          <input
            type="tel"
            maxLength={4}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
            placeholder="0000"
            className="w-full text-center text-3xl font-mono font-bold tracking-[0.4em] bg-black border border-zinc-700 rounded-xl py-3 text-amber-400 focus:outline-none focus:border-emerald-500"
          />

          <button
            disabled={pinInput.length !== 4}
            onClick={() => setConnectedPin(pinInput)}
            className="w-full py-3.5 rounded-xl font-bold text-base bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 transition cursor-pointer"
          >
            Conectar al Monitor
          </button>
        </div>
      </div>
    );
  }

  const isShockable = RHYTHM_PRESETS[vitals.rhythm].isShockable;

  return (
    <div className="h-dvh overflow-hidden bg-zinc-950 text-white px-3 py-2.5 max-w-md mx-auto flex flex-col justify-between select-none">
      {/* 1. Cabecera Compacta + Mini Monitor en Vivo */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-xl">
          <div className="flex items-center gap-2">
            <TrixyIcon className="h-6 w-6 text-white shrink-0" />
            <span className="font-mono font-extrabold text-sm text-amber-400">
              PIN #{connectedPin}
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <button
            onClick={() => setConnectedPin(null)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-800 text-zinc-300"
          >
            Salir
          </button>
        </div>

        {/* Barra de lectura rápida */}
        <div className="grid grid-cols-4 gap-1.5 bg-black border border-zinc-800 rounded-xl px-2 py-1.5 text-center font-mono">
          <div>
            <span className="text-[9px] text-emerald-400 block font-bold">FC</span>
            <span className="text-sm font-extrabold text-emerald-400">
              {vitals.hr > 0 ? vitals.hr : "---"}
            </span>
          </div>
          <div>
            <span className="text-[9px] text-sky-400 block font-bold">SpO2</span>
            <span className="text-sm font-extrabold text-sky-400">
              {vitals.spo2 > 0 ? `${vitals.spo2}%` : "---"}
            </span>
          </div>
          <div>
            <span className="text-[9px] text-rose-400 block font-bold">PANI</span>
            <span className="text-sm font-extrabold text-rose-400">
              {vitals.sys > 0 ? `${vitals.sys}/${vitals.dia}` : "---"}
            </span>
          </div>
          <div>
            <span className="text-[9px] text-yellow-400 block font-bold">ETCO2</span>
            <span className="text-sm font-extrabold text-yellow-400">
              {vitals.etco2 > 0 ? vitals.etco2 : "--"}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Selector de Ritmos en cuadrícula */}
      <div className="space-y-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
          Ritmo Cardíaco
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(RHYTHM_PRESETS) as RhythmType[]).map((key) => {
            const preset = RHYTHM_PRESETS[key];
            const active = vitals.rhythm === key;
            return (
              <button
                key={key}
                onClick={() => handlePreset(key)}
                className={`py-2 px-2.5 rounded-lg text-left text-[11px] font-bold text-white truncate transition ${
                  preset.badgeColor
                } ${active ? "ring-2 ring-white" : "opacity-80"}`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Ajustes Finos en cuadrícula compacta 2x2 */}
      <div className="space-y-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 block">
          Ajuste Rápido de Parámetros
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {/* FC */}
          <div className="bg-zinc-900 border border-zinc-800 p-2 rounded-xl">
            <div className="flex justify-between text-[11px] font-bold text-emerald-400 mb-1.5">
              <span>FC</span>
              <span className="font-mono">{vitals.hr} lpm</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => adjustValue("hr", -5, 0, 240)}
                className="py-2 bg-zinc-800 active:bg-zinc-700 rounded-lg font-bold text-sm"
              >
                -5
              </button>
              <button
                onClick={() => adjustValue("hr", 5, 0, 240)}
                className="py-2 bg-zinc-800 active:bg-zinc-700 rounded-lg font-bold text-sm"
              >
                +5
              </button>
            </div>
          </div>

          {/* SpO2 */}
          <div className="bg-zinc-900 border border-zinc-800 p-2 rounded-xl">
            <div className="flex justify-between text-[11px] font-bold text-sky-400 mb-1.5">
              <span>SpO2</span>
              <span className="font-mono">{vitals.spo2}%</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => adjustValue("spo2", -2, 0, 100)}
                className="py-2 bg-zinc-800 active:bg-zinc-700 rounded-lg font-bold text-sm"
              >
                -2%
              </button>
              <button
                onClick={() => adjustValue("spo2", 2, 0, 100)}
                className="py-2 bg-zinc-800 active:bg-zinc-700 rounded-lg font-bold text-sm"
              >
                +2%
              </button>
            </div>
          </div>

          {/* Presión Arterial */}
          <div className="bg-zinc-900 border border-zinc-800 p-2 rounded-xl">
            <div className="flex justify-between text-[11px] font-bold text-rose-400 mb-1.5">
              <span>PA</span>
              <span className="font-mono">
                {vitals.sys}/{vitals.dia}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => {
                  const nextSys = Math.max(0, vitals.sys - 10);
                  const nextDia = Math.max(0, vitals.dia - 5);
                  broadcastVitals({ ...vitals, sys: nextSys, dia: nextDia });
                }}
                className="py-2 bg-zinc-800 active:bg-zinc-700 rounded-lg font-bold text-xs"
              >
                -10/5
              </button>
              <button
                onClick={() => {
                  const nextSys = Math.min(250, vitals.sys + 10);
                  const nextDia = Math.min(160, vitals.dia + 5);
                  broadcastVitals({ ...vitals, sys: nextSys, dia: nextDia });
                }}
                className="py-2 bg-zinc-800 active:bg-zinc-700 rounded-lg font-bold text-xs"
              >
                +10/5
              </button>
            </div>
          </div>

          {/* ETCO2 / Respiración */}
          <div className="bg-zinc-900 border border-zinc-800 p-2 rounded-xl">
            <div className="flex justify-between text-[11px] font-bold text-yellow-400 mb-1.5">
              <span>CO2 | FR</span>
              <span className="font-mono">
                {vitals.etco2} | {vitals.rr}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => adjustValue("etco2", -3, 0, 90)}
                className="py-2 bg-zinc-800 active:bg-zinc-700 rounded-lg font-bold text-xs"
              >
                CO2 -3
              </button>
              <button
                onClick={() => adjustValue("etco2", 3, 0, 90)}
                className="py-2 bg-zinc-800 active:bg-zinc-700 rounded-lg font-bold text-xs"
              >
                CO2 +3
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Barra Inferior Fija: Desfibrilador / Cardioversión */}
      <div>
        {!showDefibMenu ? (
          <button
            onClick={() => setShowDefibMenu(true)}
            className={`w-full py-3 rounded-xl font-black text-sm tracking-wide uppercase transition ${
              isShockable
                ? "bg-red-600 text-white animate-pulse shadow-lg shadow-red-950"
                : "bg-zinc-800 text-zinc-200 border border-zinc-700"
            }`}
          >
            ⚡ Aplicar Descarga / Desfibrilar
          </button>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => handleShockOutcome(true)}
              className="py-2.5 px-2 rounded-xl bg-emerald-600 font-bold text-xs text-white"
            >
              ✓ Exitosa (Sinusal)
            </button>
            <button
              onClick={() => handleShockOutcome(false)}
              className="py-2.5 px-2 rounded-xl bg-red-600 font-bold text-xs text-white"
            >
              ✕ Fallida (Sigue)
            </button>
            <button
              onClick={() => setShowDefibMenu(false)}
              className="py-2.5 px-2 rounded-xl bg-zinc-800 font-bold text-xs text-zinc-300"
            >
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
