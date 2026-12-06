"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [showDefibMenu, setShowDefibMenu] = useState(false);
  const [activeTab, setActiveTab] = useState<"ritmos" | "ajustes">("ritmos");

  const channelRef = useRef<RealtimeChannel | null>(null);

  const connectToRoom = useCallback((pin: string) => {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    setIsSubscribed(false);

    const channel = supabase.channel(`trixy-sim-${pin}`, {
      config: {
        broadcast: { ack: false, self: false },
      },
    });

    channel
      .on("broadcast", { event: "sync-state" }, (msg) => {
        const next = msg?.payload?.vitals;
        if (next) {
          setVitals(next);
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setIsSubscribed(true);
          channel.send({
            type: "broadcast",
            event: "remote-ping",
            payload: {},
          });
        } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setIsSubscribed(false);
        }
      });

    channelRef.current = channel;
  }, []);

  useEffect(() => {
    if (!connectedPin) return;
    connectToRoom(connectedPin);

    // Reconectar automáticamente si iOS suspende la pestaña al bloquear pantalla
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && connectedPin) {
        connectToRoom(connectedPin);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [connectedPin, connectToRoom]);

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
      <div className="min-h-dvh bg-zinc-950 text-white flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-3xl p-7 space-y-6 shadow-2xl">
          <div className="flex flex-col items-center text-center space-y-3">
            <TrixyIcon className="h-16 w-16 text-white" />
            <span className="px-3 py-1 text-xs font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 rounded-full">
              TRIXY CLINICAL REMOTE
            </span>
            <h1 className="text-2xl font-bold">Control Remoto Docente</h1>
            <p className="text-sm text-zinc-400">
              Ingresa el PIN de 4 dígitos que aparece arriba a la izquierda en el monitor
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
    <div className="min-h-dvh bg-zinc-950 text-white px-4 py-3 max-w-md mx-auto flex flex-col justify-between gap-3 select-none">
      {/* 1. Cabecera + Estado de Conexión + Monitor Espejo */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 px-3.5 py-2.5 rounded-2xl">
          <div className="flex items-center gap-2.5">
            <TrixyIcon className="h-7 w-7 text-white shrink-0" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-extrabold text-sm text-amber-400">
                  SALA #{connectedPin}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isSubscribed
                      ? "bg-emerald-500/20 text-emerald-400"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSubscribed ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                    }`}
                  />
                  {isSubscribed ? "En línea" : "Conectando..."}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => connectToRoom(connectedPin)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-zinc-800 text-zinc-300 active:bg-zinc-700"
              title="Reconectar"
            >
              ↻
            </button>
            <button
              onClick={() => setConnectedPin(null)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-zinc-800 text-zinc-300 active:bg-zinc-700"
            >
              Salir
            </button>
          </div>
        </div>

        {/* Espejo en vivo de signos vitales */}
        <div className="grid grid-cols-4 gap-2 bg-black border border-zinc-800 rounded-2xl p-2.5 text-center font-mono">
          <div>
            <span className="text-[10px] text-emerald-400 block font-bold">FC</span>
            <span className="text-lg font-extrabold text-emerald-400">
              {vitals.hr > 0 ? vitals.hr : "---"}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-sky-400 block font-bold">SpO2</span>
            <span className="text-lg font-extrabold text-sky-400">
              {vitals.spo2 > 0 ? `${vitals.spo2}%` : "---"}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-rose-400 block font-bold">PANI</span>
            <span className="text-base font-extrabold text-rose-400">
              {vitals.sys > 0 ? `${vitals.sys}/${vitals.dia}` : "---"}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-yellow-400 block font-bold">ETCO2</span>
            <span className="text-lg font-extrabold text-yellow-400">
              {vitals.etco2 > 0 ? vitals.etco2 : "--"}
            </span>
          </div>
        </div>

        {/* Selector de Vista (Pestañas amplias) */}
        <div className="grid grid-cols-2 gap-2 bg-zinc-900 p-1 rounded-2xl border border-zinc-800">
          <button
            onClick={() => setActiveTab("ritmos")}
            className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition ${
              activeTab === "ritmos"
                ? "bg-emerald-600 text-white shadow"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            1. Ritmos / Escenarios
          </button>
          <button
            onClick={() => setActiveTab("ajustes")}
            className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition ${
              activeTab === "ajustes"
                ? "bg-emerald-600 text-white shadow"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            2. Ajustar Valores
          </button>
        </div>
      </div>

      {/* 2. Contenido Principal Amplio y Cómodo */}
      <div className="flex-1 flex flex-col justify-center">
        {activeTab === "ritmos" ? (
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
        ) : (
          <div className="space-y-2.5">
            {/* FC */}
            <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-emerald-400 block">Frecuencia Cardíaca</span>
                <span className="font-mono text-xl font-extrabold text-white">{vitals.hr} lpm</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => adjustValue("hr", -5, 0, 240)}
                  className="w-14 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
                >
                  -5
                </button>
                <button
                  onClick={() => adjustValue("hr", 5, 0, 240)}
                  className="w-14 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
                >
                  +5
                </button>
              </div>
            </div>

            {/* SpO2 */}
            <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-sky-400 block">Saturación SpO2</span>
                <span className="font-mono text-xl font-extrabold text-white">{vitals.spo2}%</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => adjustValue("spo2", -2, 0, 100)}
                  className="w-14 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
                >
                  -2%
                </button>
                <button
                  onClick={() => adjustValue("spo2", 2, 0, 100)}
                  className="w-14 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
                >
                  +2%
                </button>
              </div>
            </div>

            {/* Presión Arterial */}
            <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-rose-400 block">Presión Arterial</span>
                <span className="font-mono text-xl font-extrabold text-white">
                  {vitals.sys}/{vitals.dia} mmHg
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    broadcastVitals({
                      ...vitals,
                      sys: Math.max(0, vitals.sys - 10),
                      dia: Math.max(0, vitals.dia - 5),
                    })
                  }
                  className="w-14 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-xs"
                >
                  -10/5
                </button>
                <button
                  onClick={() =>
                    broadcastVitals({
                      ...vitals,
                      sys: Math.min(250, vitals.sys + 10),
                      dia: Math.min(160, vitals.dia + 5),
                    })
                  }
                  className="w-14 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-xs"
                >
                  +10/5
                </button>
              </div>
            </div>

            {/* Capnografía */}
            <div className="bg-zinc-900 border border-zinc-800 p-3 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-yellow-400 block">Capnografía ETCO2</span>
                <span className="font-mono text-xl font-extrabold text-white">
                  {vitals.etco2} mmHg
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => adjustValue("etco2", -3, 0, 90)}
                  className="w-14 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
                >
                  -3
                </button>
                <button
                  onClick={() => adjustValue("etco2", 3, 0, 90)}
                  className="w-14 h-12 bg-zinc-800 active:bg-zinc-700 rounded-xl font-bold text-base"
                >
                  +3
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Desfibrilador Fijo Abajo */}
      <div>
        {!showDefibMenu ? (
          <button
            onClick={() => setShowDefibMenu(true)}
            className={`w-full py-4 rounded-2xl font-black text-sm tracking-wide uppercase transition active:scale-[0.99] ${
              isShockable
                ? "bg-red-600 text-white animate-pulse shadow-lg shadow-red-950"
                : "bg-zinc-800 text-zinc-200 border border-zinc-700"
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
    </div>
  );
}
