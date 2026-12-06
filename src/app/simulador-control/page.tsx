"use client";

import React, { useEffect, useState } from "react";
import { RhythmType, VitalSigns, RHYTHM_PRESETS } from "@/lib/simulador";

type ActiveModal = null | "hr" | "spo2" | "bp" | "resp" | "defib";

const ENERGY_LEVELS = [2, 5, 10, 20, 50, 100, 150, 200];

export default function SimuladorControlPage() {
  const [pinInput, setPinInput] = useState("");
  const [connectedPin, setConnectedPin] = useState<string | null>(null);
  const [online, setOnline] = useState(false);
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  // Estado del desfibrilador en el control
  const [energy, setEnergy] = useState<number>(200);
  const [charging, setCharging] = useState<boolean>(false);
  const [charged, setCharged] = useState<boolean>(false);
  const [syncMode, setSyncMode] = useState<boolean>(false);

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

  // Sincronizar estado inicial al conectar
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

  const sendToMonitor = async (
    nextVitals: VitalSigns,
    options?: {
      shock?: boolean;
      triggerNibp?: boolean;
      defibOverride?: {
        energy: number;
        charging: boolean;
        charged: boolean;
        syncMode: boolean;
      };
    }
  ) => {
    setVitals(nextVitals);
    if (!connectedPin) return;

    const currentDefib = options?.defibOverride ?? {
      energy,
      charging,
      charged,
      syncMode,
    };

    try {
      const res = await fetch("/api/simulador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: connectedPin,
          vitals: nextVitals,
          shock: options?.shock ?? false,
          triggerNibp: options?.triggerNibp ?? false,
          defibState: currentDefib,
        }),
      });
      if (res.ok) setOnline(true);
    } catch {
      setOnline(false);
    }
  };

  const handleChargeDefib = () => {
    if (charging || charged) return;
    setCharging(true);
    setCharged(false);

    sendToMonitor(vitals, {
      defibOverride: { energy, charging: true, charged: false, syncMode },
    });

    setTimeout(() => {
      setCharging(false);
      setCharged(true);
      sendToMonitor(vitals, {
        defibOverride: { energy, charging: false, charged: true, syncMode },
      });
    }, 2200);
  };

  const handleDisarmDefib = () => {
    setCharging(false);
    setCharged(false);
    sendToMonitor(vitals, {
      defibOverride: { energy, charging: false, charged: false, syncMode },
    });
  };

  const handleDeliverShock = (convertToSinus: boolean) => {
    const nextVitals = convertToSinus
      ? { ...RHYTHM_PRESETS.normal.vitals }
      : { ...vitals };

    setCharging(false);
    setCharged(false);
    setActiveModal(null);

    sendToMonitor(nextVitals, {
      shock: true,
      defibOverride: { energy, charging: false, charged: false, syncMode: false },
    });
    setSyncMode(false);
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
    const nextVal = Math.max(min, Math.min(max, vitals[key] + delta));
    sendToMonitor({ ...vitals, [key]: nextVal });
  };

  const setExactValue = (key: keyof Omit<VitalSigns, "rhythm">, value: number) => {
    sendToMonitor({ ...vitals, [key]: value });
  };

  // Pantalla de conexión manual (por si no usó QR)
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

  const isShockable = RHYTHM_PRESETS[vitals.rhythm].isShockable;

  return (
    <div className="min-h-screen bg-zinc-950 text-white px-4 py-4 pb-12 w-full max-w-lg mx-auto space-y-4 select-none">
      {/* 1. Cabecera Limpia */}
      <div className="flex items-center justify-between bg-zinc-900 border border-zinc-800 px-4 py-3 rounded-2xl">
        <div className="flex items-center gap-2.5">
          <span className="font-mono font-extrabold text-base text-amber-400">
            SALA #{connectedPin}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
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
          className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-zinc-800 text-zinc-200 active:bg-zinc-700"
        >
          Salir
        </button>
      </div>

      {/* 2. Tarjetas Interactivas de Parámetros (Tocar para abrir ventana de ajuste) */}
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block mb-2">
          Toca un parámetro para ajustar sus valores:
        </span>
        <div className="grid grid-cols-2 gap-2.5">
          {/* Tarjeta FC */}
          <button
            onClick={() => setActiveModal("hr")}
            className="bg-zinc-900 border border-zinc-800 active:border-emerald-500 rounded-2xl p-3.5 text-left transition flex flex-col justify-between"
          >
            <div className="flex justify-between items-center w-full">
              <span className="text-xs font-bold text-emerald-400">FC (ECG)</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                Ajustar ⚙
              </span>
            </div>
            <div className="text-3xl font-mono font-extrabold text-emerald-400 mt-1">
              {vitals.hr} <span className="text-xs font-normal text-zinc-400">lpm</span>
            </div>
          </button>

          {/* Tarjeta SpO2 */}
          <button
            onClick={() => setActiveModal("spo2")}
            className="bg-zinc-900 border border-zinc-800 active:border-sky-500 rounded-2xl p-3.5 text-left transition flex flex-col justify-between"
          >
            <div className="flex justify-between items-center w-full">
              <span className="text-xs font-bold text-sky-400">SpO2</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                Ajustar ⚙
              </span>
            </div>
            <div className="text-3xl font-mono font-extrabold text-sky-400 mt-1">
              {vitals.spo2}
              <span className="text-base font-normal text-zinc-400">%</span>
            </div>
          </button>

          {/* Tarjeta PANI */}
          <button
            onClick={() => setActiveModal("bp")}
            className="bg-zinc-900 border border-zinc-800 active:border-rose-500 rounded-2xl p-3.5 text-left transition flex flex-col justify-between"
          >
            <div className="flex justify-between items-center w-full">
              <span className="text-xs font-bold text-rose-400">PANI (PA)</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                Ajustar ⚙
              </span>
            </div>
            <div className="text-2xl font-mono font-extrabold text-rose-400 mt-1">
              {vitals.sys}/{vitals.dia}
            </div>
          </button>

          {/* Tarjeta ETCO2 / FR */}
          <button
            onClick={() => setActiveModal("resp")}
            className="bg-zinc-900 border border-zinc-800 active:border-yellow-500 rounded-2xl p-3.5 text-left transition flex flex-col justify-between"
          >
            <div className="flex justify-between items-center w-full">
              <span className="text-xs font-bold text-yellow-400">ETCO2 | FR</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                Ajustar ⚙
              </span>
            </div>
            <div className="text-2xl font-mono font-extrabold text-yellow-400 mt-1">
              {vitals.etco2} <span className="text-sm text-amber-400">| {vitals.rr} rpm</span>
            </div>
          </button>
        </div>
      </div>

      {/* 3. Botones de Acción Clínica: Desfibrilador y Ciclo PANI */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={() => setActiveModal("defib")}
          className={`py-4 px-3 rounded-2xl font-black text-xs tracking-wide uppercase transition active:scale-[0.98] ${
            charged
              ? "bg-red-600 text-white animate-bounce"
              : isShockable
              ? "bg-red-600 text-white animate-pulse"
              : "bg-zinc-900 text-white border border-zinc-700"
          }`}
        >
          ⚡ Desfibrilador ({energy}J)
        </button>

        <button
          onClick={handleTriggerNibp}
          className="py-4 px-3 rounded-2xl font-bold text-xs tracking-wide uppercase bg-rose-950/70 text-rose-200 border border-rose-800/70 active:scale-[0.98] transition"
        >
          🩺 Inflar PANI Ahora
        </button>
      </div>

      {/* 4. Selector de Ritmos / Escenarios */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block">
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

      {/* ================= VENTANAS MODALES DE CONFIGURACIÓN ================= */}
      {activeModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-700 rounded-3xl p-5 space-y-5 shadow-2xl">
            {/* Modal: Frecuencia Cardíaca (de 1 en 1 y de 5 en 5) */}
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

                {/* Ajuste fino de 1 en 1 y 5 en 5 */}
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

            {/* Modal: SpO2 */}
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

            {/* Modal: Presión Arterial (Sistólica y Diastólica independientes + Inflar PANI) */}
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

                <button
                  onClick={handleTriggerNibp}
                  className="w-full py-3.5 rounded-2xl bg-rose-600 font-bold text-sm text-white"
                >
                  🩺 Iniciar Ciclo de Inflado PANI en Monitor
                </button>
              </>
            )}

            {/* Modal: Capnografía y Frecuencia Respiratoria */}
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

            {/* Modal: Desfibrilador Bifásico Completo */}
            {activeModal === "defib" && (
              <>
                <div className="flex justify-between items-center">
                  <h2 className="text-lg font-black text-red-400">⚡ Desfibrilador Bifásico</h2>
                  <button
                    onClick={() => setActiveModal(null)}
                    className="px-3 py-1 rounded-xl bg-zinc-800 text-xs font-bold"
                  >
                    Cerrar
                  </button>
                </div>

                {/* Paso 1: Selector de Energía (Joules) */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-xs font-bold text-zinc-400">
                      1. Selección de Energía:
                    </span>
                    <button
                      onClick={() => {
                        const nextSync = !syncMode;
                        setSyncMode(nextSync);
                        sendToMonitor(vitals, {
                          defibOverride: { energy, charging, charged, syncMode: nextSync },
                        });
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-black ${
                        syncMode
                          ? "bg-amber-500 text-black"
                          : "bg-zinc-800 text-zinc-300 border border-zinc-700"
                      }`}
                    >
                      {syncMode ? "SYNC: ACTIVADO" : "SYNC: OFF"}
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {ENERGY_LEVELS.map((j) => (
                      <button
                        key={j}
                        onClick={() => {
                          setEnergy(j);
                          setCharged(false);
                          sendToMonitor(vitals, {
                            defibOverride: { energy: j, charging: false, charged: false, syncMode },
                          });
                        }}
                        className={`py-2.5 rounded-xl font-mono font-bold text-xs ${
                          energy === j
                            ? "bg-amber-500 text-black font-black"
                            : "bg-zinc-800 text-zinc-200"
                        }`}
                      >
                        {j} J
                      </button>
                    ))}
                  </div>
                </div>

                {/* Paso 2: Botón Cargar */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleChargeDefib}
                    disabled={charging || charged}
                    className={`py-4 rounded-2xl font-black text-sm uppercase transition ${
                      charging
                        ? "bg-amber-600 text-white animate-pulse"
                        : charged
                        ? "bg-emerald-700 text-white"
                        : "bg-amber-500 text-black active:scale-95"
                    }`}
                  >
                    {charging
                      ? "Cargando..."
                      : charged
                      ? `✓ Cargado (${energy}J)`
                      : `2. Cargar ${energy}J`}
                  </button>

                  <button
                    onClick={handleDisarmDefib}
                    disabled={!charging && !charged}
                    className="py-4 rounded-2xl font-bold text-xs uppercase bg-zinc-800 text-zinc-300 disabled:opacity-40"
                  >
                    Anular Carga
                  </button>
                </div>

                {/* Paso 3: Descarga (Se habilita solo cuando está cargado) */}
                {charged ? (
                  <div className="space-y-2 pt-1 border-t border-zinc-800">
                    <span className="text-xs font-bold text-red-400 block text-center uppercase">
                      3. Equipo Listo — Elige respuesta del paciente tras descarga:
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => handleDeliverShock(true)}
                        className="py-4 px-2 rounded-2xl bg-emerald-600 font-black text-xs text-white animate-pulse"
                      >
                        ⚡ DESCARGA + REVIERTE A SINUSAL
                      </button>
                      <button
                        onClick={() => handleDeliverShock(false)}
                        className="py-4 px-2 rounded-2xl bg-red-600 font-black text-xs text-white animate-pulse"
                      >
                        ⚡ DESCARGA + PERSISTE ARRITMIA
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-3 text-center text-xs text-zinc-500 bg-black/50 rounded-xl border border-zinc-800">
                    Carga el desfibrilador para habilitar el disparo de {energy} Joules
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
