"use client";

import React, { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { RhythmType, VitalSigns, RHYTHM_PRESETS } from "@/lib/simulador";
import type { RealtimeChannel } from "@supabase/supabase-js";

export default function SimuladorControlPage() {
  const [pinInput, setPinInput] = useState("");
  const [connectedPin, setConnectedPin] = useState<string | null>(null);
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [instantMode, setInstantMode] = useState(true);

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
    if (!channelRef.current) return;
    channelRef.current.send({
      type: "broadcast",
      event: "update-vitals",
      payload: { vitals: nextVitals },
    });
  };

  const updateVital = (updated: VitalSigns) => {
    setVitals(updated);
    if (instantMode) {
      broadcastVitals(updated);
    }
  };

  const handlePreset = (rhythm: RhythmType) => {
    const next = { ...RHYTHM_PRESETS[rhythm].vitals };
    setVitals(next);
    broadcastVitals(next);
  };

  const adjustValue = (key: keyof Omit<VitalSigns, "rhythm">, delta: number, min: number, max: number) => {
    const nextVal = Math.max(min, Math.min(max, vitals[key] + delta));
    updateVital({ ...vitals, [key]: nextVal });
  };

  // Pantalla de ingreso de PIN
  if (!connectedPin) {
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-5">
          <div className="text-center space-y-1">
            <span className="px-2.5 py-1 text-xs font-bold uppercase bg-emerald-500/20 text-emerald-400 rounded">
              TRIXY CLINICAL REMOTE
            </span>
            <h1 className="text-xl font-bold pt-2">Control Remoto Docente</h1>
            <p className="text-xs text-zinc-400">
              Ingresa el PIN de 4 dígitos que aparece en la pantalla del monitor
            </p>
          </div>

          <input
            type="tel"
            maxLength={4}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
            placeholder="Ej: 4821"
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

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 pb-24 max-w-lg mx-auto space-y-5 select-none">
      {/* Cabecera */}
      <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 p-3 rounded-xl">
        <div>
          <span className="text-xs text-zinc-400 block">Sala Conectada</span>
          <span className="font-mono font-bold text-lg text-amber-400">PIN #{connectedPin}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setInstantMode(!instantMode)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              instantMode ? "bg-emerald-600/30 text-emerald-300 border border-emerald-500/40" : "bg-zinc-800 text-zinc-400"
            }`}
          >
            {instantMode ? "⚡ En Vivo" : "⏸ Manual"}
          </button>
          <button
            onClick={() => setConnectedPin(null)}
            className="px-3 py-1.5 rounded-lg text-xs bg-zinc-800 text-zinc-300"
          >
            Salir
          </button>
        </div>
      </div>

      {/* Escenarios / Ritmos Cardíacos */}
      <div className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
          1. Ritmo Cardíaco / Escenario Rápido
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(RHYTHM_PRESETS) as RhythmType[]).map((key) => {
            const preset = RHYTHM_PRESETS[key];
            const active = vitals.rhythm === key;
            return (
              <button
                key={key}
                onClick={() => handlePreset(key)}
                className={`p-3 rounded-xl text-left text-xs font-bold text-white transition ${
                  preset.badgeColor
                } ${active ? "ring-2 ring-white" : "opacity-80"}`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ajustes Finos de Signos Vitales */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
          2. Ajuste Fino de Parámetros
        </h2>

        {/* Frecuencia Cardíaca */}
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-bold text-emerald-400">Frecuencia Cardíaca (FC)</span>
            <span className="font-mono text-xl font-bold text-emerald-400">{vitals.hr} lpm</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => adjustValue("hr", -5, 0, 240)} className="w-11 h-10 bg-zinc-800 rounded-lg font-bold text-lg">-5</button>
            <input
              type="range"
              min={0}
              max={240}
              value={vitals.hr}
              onChange={(e) => updateVital({ ...vitals, hr: Number(e.target.value) })}
              className="flex-1 accent-emerald-500"
            />
            <button onClick={() => adjustValue("hr", 5, 0, 240)} className="w-11 h-10 bg-zinc-800 rounded-lg font-bold text-lg">+5</button>
          </div>
        </div>

        {/* Saturación SpO2 */}
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-sm font-bold text-sky-400">Saturación (SpO2)</span>
            <span className="font-mono text-xl font-bold text-sky-400">{vitals.spo2}%</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => adjustValue("spo2", -2, 0, 100)} className="w-11 h-10 bg-zinc-800 rounded-lg font-bold text-lg">-2</button>
            <input
              type="range"
              min={0}
              max={100}
              value={vitals.spo2}
              onChange={(e) => updateVital({ ...vitals, spo2: Number(e.target.value) })}
              className="flex-1 accent-sky-500"
            />
            <button onClick={() => adjustValue("spo2", 2, 0, 100)} className="w-11 h-10 bg-zinc-800 rounded-lg font-bold text-lg">+2</button>
          </div>
        </div>

        {/* Presión Arterial */}
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm font-bold text-rose-400">Presión Arterial (PANI)</span>
            <span className="font-mono text-xl font-bold text-rose-400">
              {vitals.sys}/{vitals.dia} mmHg
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-[11px] text-zinc-400 block mb-1">Sistólica ({vitals.sys})</span>
              <div className="flex gap-1.5">
                <button onClick={() => adjustValue("sys", -5, 0, 250)} className="flex-1 py-2 bg-zinc-800 rounded-lg font-bold">-5</button>
                <button onClick={() => adjustValue("sys", 5, 0, 250)} className="flex-1 py-2 bg-zinc-800 rounded-lg font-bold">+5</button>
              </div>
            </div>
            <div>
              <span className="text-[11px] text-zinc-400 block mb-1">Diastólica ({vitals.dia})</span>
              <div className="flex gap-1.5">
                <button onClick={() => adjustValue("dia", -5, 0, 160)} className="flex-1 py-2 bg-zinc-800 rounded-lg font-bold">-5</button>
                <button onClick={() => adjustValue("dia", 5, 0, 160)} className="flex-1 py-2 bg-zinc-800 rounded-lg font-bold">+5</button>
              </div>
            </div>
          </div>
        </div>

        {/* Capnografía ETCO2 y Respiración */}
        <div className="bg-zinc-900 border border-zinc-800 p-3.5 rounded-xl space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm font-bold text-yellow-400">ETCO2 & Respiración</span>
            <span className="font-mono text-base font-bold text-yellow-400">
              {vitals.etco2} mmHg | {vitals.rr} rpm
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-[11px] text-zinc-400 block mb-1">ETCO2 ({vitals.etco2})</span>
              <div className="flex gap-1.5">
                <button onClick={() => adjustValue("etco2", -2, 0, 90)} className="flex-1 py-2 bg-zinc-800 rounded-lg font-bold">-2</button>
                <button onClick={() => adjustValue("etco2", 2, 0, 90)} className="flex-1 py-2 bg-zinc-800 rounded-lg font-bold">+2</button>
              </div>
            </div>
            <div>
              <span className="text-[11px] text-zinc-400 block mb-1">Resp ({vitals.rr} rpm)</span>
              <div className="flex gap-1.5">
                <button onClick={() => adjustValue("rr", -2, 0, 50)} className="flex-1 py-2 bg-zinc-800 rounded-lg font-bold">-2</button>
                <button onClick={() => adjustValue("rr", 2, 0, 50)} className="flex-1 py-2 bg-zinc-800 rounded-lg font-bold">+2</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Botón fijo inferior si desactiva modo instantáneo */}
      {!instantMode && (
        <div className="fixed bottom-4 left-4 right-4 max-w-lg mx-auto">
          <button
            onClick={() => broadcastVitals(vitals)}
            className="w-full py-4 rounded-xl bg-emerald-600 font-bold text-base shadow-lg shadow-emerald-950"
          >
            Enviar Cambios al Monitor
          </button>
        </div>
      )}
    </div>
  );
}
