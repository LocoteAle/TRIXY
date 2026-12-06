"use client";

import React, { useEffect, useRef, useState } from "react";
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

const DEFIB_ENERGIES = [50, 70, 100, 120, 150, 200, 300, 360];

export default function SimuladorMonitorPage() {
  const [roomCode, setRoomCode] = useState<string>("");
  const [controlUrl, setControlUrl] = useState<string>("");
  const [remoteConnected, setRemoteConnected] = useState(false);
  const [vitals, setVitals] = useState<VitalSigns>(RHYTHM_PRESETS.normal.vitals);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showLocalControls, setShowLocalControls] = useState(false);
  const [alarmMutedSeconds, setAlarmMutedSeconds] = useState<number>(0);
  const [shockFlash, setShockFlash] = useState<boolean>(false);

  // Estado PANI (Inflado realista de ~13 segundos)
  const [nibpCuffPressure, setNibpCuffPressure] = useState<number | null>(null);
  const [nibpPhase, setNibpPhase] = useState<"idle" | "inflating" | "deflating">("idle");

  // Modal Desfibrilador del Estudiante
  const [showDefibModal, setShowDefibModal] = useState<boolean>(false);
  const [chargeProgress, setChargeProgress] = useState<number>(0);
  const [nextShockConverts, setNextShockConverts] = useState<boolean>(true);
  const [defibState, setDefibState] = useState<DefibState>({
    mode: "defib",
    syncMode: false,
    energy: 200,
    charging: false,
    charged: false,
  });

  const ecgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spo2CanvasRef = useRef<HTMLCanvasElement | null>(null);
  const etco2CanvasRef = useRef<HTMLCanvasElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const vitalsRef = useRef<VitalSigns>(vitals);
  const audioEnabledRef = useRef<boolean>(audioEnabled);
  const alarmMutedRef = useRef<number>(alarmMutedSeconds);
  const defibStateRef = useRef<DefibState>(defibState);
  const lastUpdatedAtRef = useRef<number>(0);
  const lastShockCountRef = useRef<number>(0);
  const lastNibpCountRef = useRef<number>(0);
  const chargeTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    vitalsRef.current = vitals;
  }, [vitals]);

  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  useEffect(() => {
    alarmMutedRef.current = alarmMutedSeconds;
  }, [alarmMutedSeconds]);

  useEffect(() => {
    defibStateRef.current = defibState;
  }, [defibState]);

  useEffect(() => {
    if (alarmMutedSeconds <= 0) return;
    const timer = setInterval(() => {
      setAlarmMutedSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [alarmMutedSeconds]);

  useEffect(() => {
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    setRoomCode(code);
    if (typeof window !== "undefined") {
      setControlUrl(`${window.location.origin}/simulador-control?pin=${code}`);
    }
  }, []);

  const getAudioContext = (): AudioContext | null => {
    if (!audioEnabledRef.current) return null;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume();
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  };

  // Sonido REALISTA de bomba neumática PANI (ruido de aire filtrado + pulso suave de diafragma)
  const playRealisticNibpInflate = (durationSec = 7.0) => {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Generar buffer de ruido rosa suave (flujo de aire real sin zumbido eléctrico)
    const bufferSize = Math.floor(ctx.sampleRate * durationSec);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    }

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;

    // Filtro pasa-bajos grave (simula la carcasa cerrada del monitor multiparámetro)
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(145, now);
    filter.frequency.linearRampToValueAtTime(215, now + durationSec);
    filter.Q.setValueAtTime(1.4, now);

    // Modulación suave del pistón de aire (~11 pulsos por segundo, sin frecuencias agudas)
    const pumpLfo = ctx.createOscillator();
    const pumpDepth = ctx.createGain();
    pumpLfo.type = "sine";
    pumpLfo.frequency.setValueAtTime(11.5, now);
    pumpLfo.frequency.linearRampToValueAtTime(8.5, now + durationSec); // Se frena ligeramente al subir presión
    pumpDepth.gain.setValueAtTime(0.08, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.24, now + 0.35);
    masterGain.gain.setValueAtTime(0.24, now + durationSec - 0.3);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    pumpLfo.connect(pumpDepth);
    pumpDepth.connect(masterGain.gain);

    noiseSource.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    noiseSource.start(now);
    pumpLfo.start(now);
    noiseSource.stop(now + durationSec + 0.05);
    pumpLfo.stop(now + durationSec + 0.05);
  };

  // Sonido de válvula de desinflado escalonado PANI ("psss... clic... psss...")
  const playRealisticNibpDeflateStep = (finalRelease = false) => {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = finalRelease ? 0.85 : 0.22;

    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.25;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.setValueAtTime(finalRelease ? 480 : 620, now);
    bandpass.Q.setValueAtTime(0.9, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(finalRelease ? 0.14 : 0.07, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    noise.stop(now + dur + 0.02);
  };

  const playDefibChargeSound = (durationSec = 4.2) => {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const oscMain = ctx.createOscillator();
    const oscHarm = ctx.createOscillator();
    const gain = ctx.createGain();

    oscMain.type = "sine";
    oscMain.frequency.setValueAtTime(240, now);
    oscMain.frequency.exponentialRampToValueAtTime(1880, now + durationSec);

    oscHarm.type = "triangle";
    oscHarm.frequency.setValueAtTime(480, now);
    oscHarm.frequency.exponentialRampToValueAtTime(3760, now + durationSec);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.26, now + durationSec - 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec + 0.05);

    oscMain.connect(gain);
    oscHarm.connect(gain);
    gain.connect(ctx.destination);

    oscMain.start(now);
    oscHarm.start(now);
    oscMain.stop(now + durationSec + 0.06);
    oscHarm.stop(now + durationSec + 0.06);
  };

  const playDefibReadyTone = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1420, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
    gain.gain.setValueAtTime(0.24, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.66);
  };

  const triggerShockEffect = () => {
    setShockFlash(true);
    setTimeout(() => setShockFlash(false), 280);

    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(130, now + 0.22);

    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  };

  // Ciclo PANI realista de ~13 segundos (7s inflando + 6s desinflando escalonado)
  const startNibpMeasurement = () => {
    if (nibpPhase !== "idle") return;
    const targetPeak = Math.max(160, (vitalsRef.current.sys || 120) + 45);
    setNibpPhase("inflating");
    setNibpCuffPressure(25);
    playRealisticNibpInflate(7.0);

    let current = 25;
    const inflateTimer = setInterval(() => {
      current += 10;
      if (current >= targetPeak) {
        clearInterval(inflateTimer);
        setNibpCuffPressure(targetPeak);
        setNibpPhase("deflating");
        playRealisticNibpDeflateStep(false);

        const deflateTimer = setInterval(() => {
          current -= 14;
          if (current <= 42) {
            clearInterval(deflateTimer);
            playRealisticNibpDeflateStep(true);
            setNibpCuffPressure(null);
            setNibpPhase("idle");
          } else {
            playRealisticNibpDeflateStep(false);
            setNibpCuffPressure(current);
          }
        }, 720);
      } else {
        setNibpCuffPressure(current);
      }
    }, 520);
  };

  useEffect(() => {
    if (!defibState.charged || !audioEnabled) return;
    playDefibReadyTone();
    const readyLoop = setInterval(() => {
      playDefibReadyTone();
    }, 1150);
    return () => clearInterval(readyLoop);
  }, [defibState.charged, audioEnabled]);

  const syncDefibToServer = (nextDefib: DefibState, nextVitals?: VitalSigns, shock = false) => {
    if (!roomCode) return;
    fetch("/api/simulador", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: roomCode,
        vitals: nextVitals ?? vitalsRef.current,
        defibState: nextDefib,
        shock,
      }),
    }).catch(() => {});
  };

  const handleSelectDefibMode = (mode: "defib" | "cardioversion") => {
    if (chargeTimerRef.current) clearInterval(chargeTimerRef.current);
    setChargeProgress(0);
    const next: DefibState = {
      ...defibState,
      mode,
      syncMode: mode === "cardioversion",
      energy: mode === "cardioversion" ? 100 : 200,
      charging: false,
      charged: false,
    };
    setDefibState(next);
    syncDefibToServer(next);
  };

  const handleToggleSync = () => {
    const next: DefibState = {
      ...defibState,
      syncMode: !defibState.syncMode,
    };
    setDefibState(next);
    syncDefibToServer(next);
  };

  const handleSelectEnergy = (energy: number) => {
    if (chargeTimerRef.current) clearInterval(chargeTimerRef.current);
    setChargeProgress(0);
    const next: DefibState = {
      ...defibState,
      energy,
      charging: false,
      charged: false,
    };
    setDefibState(next);
    syncDefibToServer(next);
  };

  const handleStudentCharge = () => {
    if (defibState.charging || defibState.charged) return;
    if (!audioEnabled) {
      setAudioEnabled(true);
      audioEnabledRef.current = true;
    }

    const durationMs = 4200;
    const chargingState: DefibState = {
      ...defibState,
      charging: true,
      charged: false,
    };
    setDefibState(chargingState);
    setChargeProgress(0);
    playDefibChargeSound(durationMs / 1000);
    syncDefibToServer(chargingState);

    const startTime = Date.now();
    if (chargeTimerRef.current) clearInterval(chargeTimerRef.current);

    chargeTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setChargeProgress(pct);

      if (pct >= 100) {
        if (chargeTimerRef.current) clearInterval(chargeTimerRef.current);
        const readyState: DefibState = {
          ...defibStateRef.current,
          charging: false,
          charged: true,
        };
        setDefibState(readyState);
        syncDefibToServer(readyState);
      }
    }, 80);
  };

  const handleStudentDisarm = () => {
    if (chargeTimerRef.current) clearInterval(chargeTimerRef.current);
    setChargeProgress(0);
    const disarmed: DefibState = {
      ...defibState,
      charging: false,
      charged: false,
    };
    setDefibState(disarmed);
    syncDefibToServer(disarmed);
  };

  const handleStudentDeliverShock = () => {
    if (!defibState.charged) return;
    triggerShockEffect();

    const resultingVitals = nextShockConverts
      ? { ...RHYTHM_PRESETS.normal.vitals, temp: vitalsRef.current.temp }
      : { ...vitalsRef.current };

    const resetDefib: DefibState = {
      ...defibState,
      charging: false,
      charged: false,
      syncMode: false,
    };

    setChargeProgress(0);
    setDefibState(resetDefib);
    setShowDefibModal(false);
    setVitals(resultingVitals);
    syncDefibToServer(resetDefib, resultingVitals, true);
  };

  useEffect(() => {
    if (!roomCode) return;

    fetch("/api/simulador", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: roomCode,
        vitals: vitalsRef.current,
        nextShockConverts: true,
        defibState: defibStateRef.current,
      }),
    }).catch(() => {});

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/simulador?pin=${roomCode}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();

        if (data.connected && data.updatedAt > lastUpdatedAtRef.current) {
          lastUpdatedAtRef.current = data.updatedAt;
          setRemoteConnected(true);

          if (typeof data.nextShockConverts === "boolean") {
            setNextShockConverts(data.nextShockConverts);
          }

          if (data.nibpTriggerCount > lastNibpCountRef.current) {
            lastNibpCountRef.current = data.nibpTriggerCount;
            startNibpMeasurement();
          }

          if (data.shockCount > lastShockCountRef.current) {
            lastShockCountRef.current = data.shockCount;
          }

          if (data.vitals) {
            setVitals({
              ...data.vitals,
              temp: typeof data.vitals.temp === "number" ? data.vitals.temp : 36.8,
            });
          }
        }
      } catch {
        // Reintentar
      }
    }, 350);

    return () => clearInterval(interval);
  }, [roomCode]);

  const updateLocal = (nextVitals: VitalSigns) => {
    setVitals(nextVitals);
    if (roomCode) {
      fetch("/api/simulador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: roomCode, vitals: nextVitals }),
      }).catch(() => {});
    }
  };

  const playPulseBeep = (spo2Value: number) => {
    const ctx = getAudioContext();
    if (!ctx || spo2Value <= 0) return;

    const now = ctx.currentTime;
    const clampedSpo2 = Math.max(60, Math.min(100, spo2Value));
    const freq = 230 * Math.pow(2, (clampedSpo2 - 60) / 26);

    const oscMain = ctx.createOscillator();
    const oscOver = ctx.createOscillator();
    const masterGain = ctx.createGain();
    const overGain = ctx.createGain();

    oscMain.type = "sine";
    oscMain.frequency.setValueAtTime(freq, now);

    oscOver.type = "triangle";
    oscOver.frequency.setValueAtTime(freq * 2, now);
    overGain.gain.setValueAtTime(0.14, now);

    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.5, now + 0.005);
    masterGain.gain.setValueAtTime(0.5, now + 0.042);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

    oscMain.connect(masterGain);
    oscOver.connect(overGain);
    overGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    oscMain.start(now);
    oscOver.start(now);
    oscMain.stop(now + 0.072);
    oscOver.stop(now + 0.072);
  };

  const playAlarmSequence = (
    notes: { time: number; freq: number; dur: number }[],
    volume: number
  ) => {
    if (alarmMutedRef.current > 0) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    notes.forEach((tone) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = "square";
      osc1.frequency.setValueAtTime(tone.freq, now + tone.time);

      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(tone.freq * 1.004, now + tone.time);

      gain.gain.setValueAtTime(0.001, now + tone.time);
      gain.gain.linearRampToValueAtTime(volume, now + tone.time + 0.008);
      gain.gain.setValueAtTime(volume, now + tone.time + tone.dur - 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + tone.time + tone.dur);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now + tone.time);
      osc2.start(now + tone.time);
      osc1.stop(now + tone.time + tone.dur + 0.01);
      osc2.stop(now + tone.time + tone.dur + 0.01);
    });
  };

  const playWarningAlarm = () => {
    playAlarmSequence(
      [
        { time: 0.0, freq: 1480, dur: 0.13 },
        { time: 0.18, freq: 1480, dur: 0.13 },
        { time: 0.36, freq: 1480, dur: 0.15 },
      ],
      0.28
    );
  };

  const playCriticalAlarm = () => {
    playAlarmSequence(
      [
        { time: 0.0, freq: 1980, dur: 0.11 },
        { time: 0.15, freq: 1980, dur: 0.11 },
        { time: 0.30, freq: 1980, dur: 0.11 },
        { time: 0.52, freq: 2350, dur: 0.11 },
        { time: 0.67, freq: 1980, dur: 0.14 },
      ],
      0.45
    );
  };

  const hasWarningCondition = (v: VitalSigns): boolean => {
    if (isArrestRhythm(v.rhythm)) return false;
    return (
      v.hr > 120 ||
      (v.hr > 0 && v.hr < 50) ||
      (v.spo2 > 0 && v.spo2 < 90) ||
      (v.sys > 0 && v.sys < 90) ||
      v.temp > 38.0 ||
      v.temp < 35.5
    );
  };

  const getEcgSample = (phase: number, rhythm: RhythmType, timeSec: number): number => {
    if (rhythm === "asystole") return Math.sin(timeSec * 1.8) * 1.2;
    if (rhythm === "vfib") {
      return (
        Math.sin(timeSec * 22) * 20 +
        Math.sin(timeSec * 35) * 14 +
        Math.cos(timeSec * 14) * 16
      );
    }
    if (rhythm === "vtach") {
      if (phase < 0.45) return -Math.sin((phase / 0.45) * Math.PI) * 62;
      return Math.sin(((phase - 0.45) / 0.55) * Math.PI) * 28;
    }

    let y = 0;
    if (rhythm === "afib") {
      y += Math.sin(timeSec * 42) * 3 + Math.cos(timeSec * 29) * 2.5;
    } else if (phase > 0.12 && phase < 0.22) {
      y -= Math.sin(((phase - 0.12) / 0.1) * Math.PI) * 10;
    }

    const qrsScale = rhythm === "pea" ? 0.65 : 1;
    if (phase >= 0.26 && phase < 0.28) {
      y += Math.sin(((phase - 0.26) / 0.02) * Math.PI) * 9 * qrsScale;
    } else if (phase >= 0.28 && phase < 0.32) {
      y -= Math.sin(((phase - 0.28) / 0.04) * Math.PI) * 70 * qrsScale;
    } else if (phase >= 0.32 && phase < 0.35) {
      y += Math.sin(((phase - 0.32) / 0.03) * Math.PI) * 17 * qrsScale;
    } else if (phase >= 0.45 && phase < 0.62) {
      y -= Math.sin(((phase - 0.45) / 0.17) * Math.PI) * 17 * qrsScale;
    }
    return y;
  };

  const getSpo2Sample = (phase: number, rhythm: RhythmType, spo2: number): number => {
    if (isArrestRhythm(rhythm) || spo2 <= 0) return 0;
    const ampScale = Math.max(0.35, spo2 / 100);
    const shifted = (phase + 0.65) % 1;
    if (shifted < 0.25) return -Math.sin((shifted / 0.25) * Math.PI) * 40 * ampScale;
    if (shifted >= 0.25 && shifted < 0.55) {
      const decay = (shifted - 0.25) / 0.3;
      const dicrotic = Math.sin(decay * Math.PI * 2) * 4;
      return (-(1 - decay) * 21 - dicrotic) * ampScale;
    }
    return 0;
  };

  const getEtco2Sample = (respPhase: number, etco2: number): number => {
    if (etco2 <= 0) return 0;
    const height = Math.min(58, (etco2 / 45) * 46);
    if (respPhase < 0.45) return 0;
    if (respPhase < 0.52) return -((respPhase - 0.45) / 0.07) * height;
    if (respPhase < 0.92) {
      const slope = ((respPhase - 0.52) / 0.4) * 5;
      return -(height + slope);
    }
    return -((1 - respPhase) / 0.08) * (height + 5);
  };

  useEffect(() => {
    let animationFrameId: number;
    let x = 0;
    let lastTime = performance.now();
    let beatPhase = 0;
    let respPhase = 0;
    let beepTriggeredInBeat = false;
    let criticalAlarmTimer = 0;
    let warningAlarmTimer = 0;
    let afibJitter = 1;

    const ecgCanvas = ecgCanvasRef.current;
    const spo2Canvas = spo2CanvasRef.current;
    const etco2Canvas = etco2CanvasRef.current;
    if (!ecgCanvas || !spo2Canvas || !etco2Canvas) return;

    const ecgCtx = ecgCanvas.getContext("2d");
    const spo2Ctx = spo2Canvas.getContext("2d");
    const etco2Ctx = etco2Canvas.getContext("2d");
    if (!ecgCtx || !spo2Ctx || !etco2Ctx) return;

    let prevEcgY = ecgCanvas.height / 2 + 20;
    let prevSpo2Y = spo2Canvas.height / 2 + 20;
    let prevEtco2Y = etco2Canvas.height - 18;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const current = vitalsRef.current;

      const width = ecgCanvas.width;
      const speed = 145;
      const nextX = x + speed * dt;

      if (current.hr > 0) {
        const effectiveHr = current.rhythm === "afib" ? current.hr * afibJitter : current.hr;
        const beatsPerSec = effectiveHr / 60;
        beatPhase += beatsPerSec * dt;

        if (beatPhase >= 1) {
          beatPhase -= 1;
          beepTriggeredInBeat = false;
          afibJitter = 0.72 + Math.random() * 0.65;
        }

        if (beatPhase >= 0.3 && !beepTriggeredInBeat) {
          beepTriggeredInBeat = true;
          if (!isArrestRhythm(current.rhythm)) {
            playPulseBeep(current.spo2);
          }

          if (
            defibStateRef.current.syncMode &&
            current.rhythm !== "vfib" &&
            current.rhythm !== "asystole" &&
            nextX < width - 10
          ) {
            ecgCtx.fillStyle = "#facc15";
            ecgCtx.beginPath();
            ecgCtx.moveTo(nextX, 22);
            ecgCtx.lineTo(nextX - 5, 11);
            ecgCtx.lineTo(nextX + 5, 11);
            ecgCtx.closePath();
            ecgCtx.fill();
          }
        }
      }

      if (isArrestRhythm(current.rhythm)) {
        warningAlarmTimer = 0;
        criticalAlarmTimer += dt;
        if (criticalAlarmTimer >= 1.55) {
          criticalAlarmTimer = 0;
          playCriticalAlarm();
        }
      } else if (hasWarningCondition(current)) {
        criticalAlarmTimer = 0;
        warningAlarmTimer += dt;
        if (warningAlarmTimer >= 3.2) {
          warningAlarmTimer = 0;
          playWarningAlarm();
        }
      } else {
        criticalAlarmTimer = 0;
        warningAlarmTimer = 0;
      }

      const effectiveRr = current.rr > 0 ? current.rr : current.etco2 > 0 ? 10 : 0;
      if (effectiveRr > 0) {
        respPhase = (respPhase + (effectiveRr / 60) * dt) % 1;
      }

      const ecgCenterY = ecgCanvas.height / 2 + 20;
      const spo2CenterY = spo2Canvas.height / 2 + 20;
      const etco2BaseY = etco2Canvas.height - 16;

      const ecgY = ecgCenterY + getEcgSample(beatPhase, current.rhythm, now / 1000);
      const spo2Y = spo2CenterY + getSpo2Sample(beatPhase, current.rhythm, current.spo2);
      const etco2Y = etco2BaseY + getEtco2Sample(respPhase, current.etco2);

      const clearWidth = 24;
      ecgCtx.clearRect(x, 0, clearWidth, ecgCanvas.height);
      spo2Ctx.clearRect(x, 0, clearWidth, spo2Canvas.height);
      etco2Ctx.clearRect(x, 0, clearWidth, etco2Canvas.height);

      if (nextX < width) {
        ecgCtx.strokeStyle = "#22c55e";
        ecgCtx.lineWidth = 2.8;
        ecgCtx.beginPath();
        ecgCtx.moveTo(x, prevEcgY);
        ecgCtx.lineTo(nextX, ecgY);
        ecgCtx.stroke();

        spo2Ctx.strokeStyle = "#38bdf8";
        spo2Ctx.lineWidth = 2.8;
        spo2Ctx.beginPath();
        spo2Ctx.moveTo(x, prevSpo2Y);
        spo2Ctx.lineTo(nextX, spo2Y);
        spo2Ctx.stroke();

        etco2Ctx.strokeStyle = "#facc15";
        etco2Ctx.lineWidth = 2.8;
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
    if (next) getAudioContext();
  };

  const critical = isArrestRhythm(vitals.rhythm);
  const warning = hasWarningCondition(vitals);
  const tempAlert = vitals.temp > 38.0 || vitals.temp < 35.5;

  return (
    <div className="min-h-screen h-screen bg-black text-white p-3 md:p-4 flex flex-col justify-between font-sans select-none overflow-hidden relative">
      {shockFlash && (
        <div className="fixed inset-0 bg-white/95 z-50 pointer-events-none flex items-center justify-center">
          <span className="text-black font-black text-4xl tracking-widest uppercase">
            ⚡ DESCARGA {defibState.energy}J APLICADA
          </span>
        </div>
      )}

      {/* Barra Superior Compacta */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-950 border border-zinc-800 px-3.5 py-2 rounded-xl shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowQrModal(true)}
            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                remoteConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-400"
              }`}
            />
            <span className="text-xs font-bold text-zinc-300">SALA</span>
            <span className="text-sm font-mono font-black text-amber-400 tracking-wider">
              {roomCode || "----"}
            </span>
            <span className="text-[11px] text-zinc-400 underline ml-1">QR</span>
          </button>

          {critical && (
            <span className="px-3 py-1 bg-red-600 text-white text-xs font-black uppercase tracking-wider rounded-lg animate-pulse">
              ⚠ PARO CARDIORRESPIRATORIO
            </span>
          )}
          {!critical && warning && (
            <span className="px-3 py-1 bg-amber-500 text-black text-xs font-black uppercase tracking-wider rounded-lg animate-pulse">
              ⚠ ALERTA CLÍNICA
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(critical || warning) && audioEnabled && (
            <button
              onClick={() => setAlarmMutedSeconds(alarmMutedSeconds > 0 ? 0 : 120)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                alarmMutedSeconds > 0
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
              }`}
            >
              {alarmMutedSeconds > 0 ? `🔕 ${alarmMutedSeconds}s` : "🔕 Silenciar 2m"}
            </button>
          )}

          <button
            onClick={() => setShowDefibModal(true)}
            className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide transition cursor-pointer ${
              defibState.charged
                ? "bg-red-600 text-white animate-bounce"
                : defibState.charging
                ? "bg-amber-500 text-black animate-pulse"
                : "bg-zinc-800 text-amber-300 border border-amber-500/50 hover:bg-zinc-700"
            }`}
          >
            ⚡{" "}
            {defibState.charged
              ? `DESFIBRILADOR LISTO (${defibState.energy}J)`
              : defibState.charging
              ? `CARGANDO ${chargeProgress}%...`
              : "Desfibrilador"}
          </button>

          <button
            onClick={startNibpMeasurement}
            disabled={nibpPhase !== "idle"}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-rose-950/90 text-rose-200 border border-rose-800/70 hover:bg-rose-900/70 disabled:opacity-50 cursor-pointer"
          >
            {nibpPhase === "idle" ? "🩺 Tomar PANI" : `Mid. PANI (${nibpCuffPressure})...`}
          </button>

          <button
            onClick={() => setShowLocalControls(!showLocalControls)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800 cursor-pointer"
          >
            {showLocalControls ? "Ocultar Ritmos" : "Ritmos"}
          </button>

          <button
            onClick={toggleAudio}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              audioEnabled
                ? "bg-emerald-600 text-white"
                : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
            }`}
          >
            {audioEnabled ? "🔊 Sonido ON" : "🔇 Activar Sonido"}
          </button>
        </div>
      </div>

      {/* MONITOR MULTIPARÁMETRO A PANTALLA COMPLETA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 my-2.5 flex-1 min-h-0">
        <div className="lg:col-span-9 flex flex-col gap-2.5 min-h-0">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 relative overflow-hidden flex-1 flex flex-col justify-center min-h-0">
            <div className="absolute top-2.5 left-4 flex items-center gap-3 text-xs md:text-sm font-mono text-emerald-400">
              <span className="font-black">ECG II</span>
              <span>25 mm/s</span>
              <span className="uppercase text-emerald-300/90 font-semibold">
                [{RHYTHM_PRESETS[vitals.rhythm].label}]
              </span>
              {defibState.syncMode && (
                <span className="px-2 py-0.5 rounded bg-amber-500 text-black font-black text-xs">
                  ▼ SYNC ON
                </span>
              )}
            </div>
            <canvas
              ref={ecgCanvasRef}
              width={900}
              height={165}
              className="w-full h-full max-h-44"
            />
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 relative overflow-hidden flex-1 flex flex-col justify-center min-h-0">
            <div className="absolute top-2.5 left-4 flex items-center gap-3 text-xs md:text-sm font-mono text-sky-400">
              <span className="font-black">PLETH (SpO2)</span>
              <span>ONDA DE PULSO</span>
            </div>
            <canvas
              ref={spo2CanvasRef}
              width={900}
              height={150}
              className="w-full h-full max-h-40"
            />
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 relative overflow-hidden flex-1 flex flex-col justify-center min-h-0">
            <div className="absolute top-2.5 left-4 flex items-center gap-3 text-xs md:text-sm font-mono text-yellow-400">
              <span className="font-black">CAPNOGRAFÍA (ETCO2)</span>
              <span>mmHg</span>
            </div>
            <canvas
              ref={etco2CanvasRef}
              width={900}
              height={145}
              className="w-full h-full max-h-40"
            />
          </div>
        </div>

        {/* Columna Derecha (25%): 5 Módulos Numéricos */}
        <div className="lg:col-span-3 grid grid-cols-2 lg:grid-cols-1 gap-2 min-h-0">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-emerald-400 text-xs font-bold">
              <span>FC (ECG)</span>
              <span>lpm</span>
            </div>
            <div className="text-4xl md:text-5xl xl:text-6xl font-mono font-black text-emerald-400 tracking-tighter leading-none my-auto">
              {vitals.hr > 0 ? vitals.hr : "---"}
            </div>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-sky-400 text-xs font-bold">
              <span>SpO2</span>
              <span>%</span>
            </div>
            <div className="text-4xl md:text-5xl xl:text-6xl font-mono font-black text-sky-400 tracking-tighter leading-none my-auto">
              {vitals.spo2 > 0 ? vitals.spo2 : "---"}
            </div>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-rose-400 text-xs font-bold">
              <span>PANI (NIBP)</span>
              <span>mmHg</span>
            </div>

            {nibpPhase !== "idle" ? (
              <div className="my-auto">
                <div className="text-[11px] font-mono uppercase text-amber-400 animate-pulse font-bold">
                  {nibpPhase === "inflating" ? "INFLANDO..." : "DESINFLANDO..."}
                </div>
                <div className="text-3xl md:text-4xl font-mono font-black text-amber-300">
                  {nibpCuffPressure}
                </div>
              </div>
            ) : (
              <div className="my-auto">
                <div className="text-2xl md:text-3xl xl:text-4xl font-mono font-black text-rose-400 tracking-tight leading-none">
                  {vitals.sys > 0 ? `${vitals.sys}/${vitals.dia}` : "---/---"}
                </div>
                <div className="text-[11px] font-mono text-rose-400/80 mt-1">
                  PAM: {vitals.sys > 0 ? Math.round((vitals.sys + 2 * vitals.dia) / 3) : "--"}
                </div>
              </div>
            )}
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-2.5 flex flex-col justify-between">
            <div className="flex justify-between items-center text-yellow-400 text-xs font-bold">
              <span>ETCO2 / RESP</span>
              <span>mmHg | rpm</span>
            </div>
            <div className="flex items-baseline justify-between my-auto">
              <span className="text-3xl md:text-4xl xl:text-5xl font-mono font-black text-yellow-400 leading-none">
                {vitals.etco2 > 0 ? vitals.etco2 : "--"}
              </span>
              <span className="text-xl md:text-2xl font-mono font-bold text-amber-400">
                {vitals.rr > 0 ? `${vitals.rr} rpm` : "--"}
              </span>
            </div>
          </div>

          <div
            className={`col-span-2 lg:col-span-1 bg-zinc-950 border rounded-2xl px-4 py-2.5 flex flex-col justify-between ${
              tempAlert ? "border-purple-500 animate-pulse" : "border-zinc-800"
            }`}
          >
            <div className="flex justify-between items-center text-purple-400 text-xs font-bold">
              <span>TEMP (T1)</span>
              <span>°C</span>
            </div>
            <div className="flex items-baseline justify-between my-auto">
              <span className="text-3xl md:text-4xl xl:text-5xl font-mono font-black text-purple-400 leading-none">
                {vitals.temp.toFixed(1)}
              </span>
              {vitals.temp > 38.0 && (
                <span className="text-xs font-mono font-black uppercase px-2 py-0.5 rounded bg-purple-600 text-white">
                  FIEBRE
                </span>
              )}
              {vitals.temp < 35.5 && (
                <span className="text-xs font-mono font-black uppercase px-2 py-0.5 rounded bg-sky-600 text-white">
                  HIPOTERMIA
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {showLocalControls && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 shrink-0">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(RHYTHM_PRESETS) as RhythmType[]).map((key) => {
              const preset = RHYTHM_PRESETS[key];
              const active = vitals.rhythm === key;
              return (
                <button
                  key={key}
                  onClick={() => updateLocal(preset.vitals)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition cursor-pointer ${
                    preset.badgeColor
                  } ${active ? "ring-2 ring-white ring-offset-2 ring-offset-zinc-950" : "opacity-85"}`}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL FLOTANTE DEL DESFIBRILADOR DEL ESTUDIANTE */}
      {showDefibModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-40 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-zinc-900 border-2 border-amber-500/60 rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-xl">⚡</span>
                <h2 className="text-lg font-black uppercase tracking-wide text-amber-400">
                  Desfibrilador / Cardioversor Bifásico
                </h2>
              </div>
              <button
                onClick={() => setShowDefibModal(false)}
                className="px-3.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 cursor-pointer"
              >
                Minimizar ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3 bg-black/40 p-4 rounded-2xl border border-zinc-800">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block">
                  1. Modalidad de Terapia
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleSelectDefibMode("defib")}
                    className={`py-3 px-2 rounded-xl text-xs font-black uppercase transition cursor-pointer ${
                      defibState.mode === "defib"
                        ? "bg-red-600 text-white ring-2 ring-white"
                        : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                    }`}
                  >
                    Desfibrilación
                  </button>
                  <button
                    onClick={() => handleSelectDefibMode("cardioversion")}
                    className={`py-3 px-2 rounded-xl text-xs font-black uppercase transition cursor-pointer ${
                      defibState.mode === "cardioversion"
                        ? "bg-amber-500 text-black ring-2 ring-white"
                        : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
                    }`}
                  >
                    Cardioversión
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
                  <span className="text-xs text-zinc-300 font-semibold">
                    Sincronización (Onda R):
                  </span>
                  <button
                    onClick={handleToggleSync}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase cursor-pointer ${
                      defibState.syncMode
                        ? "bg-amber-500 text-black"
                        : "bg-zinc-800 text-zinc-400"
                    }`}
                  >
                    {defibState.syncMode ? "Sincronizada" : "No Sincronizada"}
                  </button>
                </div>
              </div>

              <div className="space-y-3 bg-black/40 p-4 rounded-2xl border border-zinc-800">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    2. Energía (Joules)
                  </span>
                  <span className="text-base font-mono font-black text-amber-400">
                    {defibState.energy} J
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {DEFIB_ENERGIES.map((j) => (
                    <button
                      key={j}
                      onClick={() => handleSelectEnergy(j)}
                      className={`py-2.5 rounded-xl font-mono text-xs font-bold transition cursor-pointer ${
                        defibState.energy === j
                          ? "bg-amber-500 text-black font-black ring-2 ring-white"
                          : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                      }`}
                    >
                      {j}J
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              {defibState.charging && (
                <div className="w-full bg-black rounded-full h-4 overflow-hidden border border-zinc-700">
                  <div
                    className="bg-amber-500 h-full transition-all duration-75"
                    style={{ width: `${chargeProgress}%` }}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                {!defibState.charged ? (
                  <button
                    onClick={handleStudentCharge}
                    disabled={defibState.charging}
                    className={`col-span-2 py-4 rounded-2xl font-black text-base uppercase tracking-wider transition cursor-pointer ${
                      defibState.charging
                        ? "bg-amber-600 text-white animate-pulse"
                        : "bg-amber-500 hover:bg-amber-400 text-black"
                    }`}
                  >
                    {defibState.charging
                      ? `Cargando Capacitor... ${chargeProgress}%`
                      : `3. Cargar ${defibState.energy} Joules`}
                  </button>
                ) : (
                  <>
                    <button
                      onClick={handleStudentDeliverShock}
                      className="py-4 px-4 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-black text-base uppercase tracking-wider animate-pulse shadow-lg shadow-red-950 cursor-pointer"
                    >
                      ⚡ APLICAR DESCARGA ({defibState.energy}J)
                    </button>
                    <button
                      onClick={handleStudentDisarm}
                      className="py-4 px-4 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-sm uppercase cursor-pointer"
                    >
                      Anular Carga
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL QR DE CONEXIÓN PARA EL DOCENTE */}
      {showQrModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-40 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-700 rounded-3xl p-6 max-w-sm w-full text-center space-y-4">
            <h3 className="text-lg font-bold text-white">Enlazar Control Docente</h3>
            <p className="text-xs text-zinc-400">
              Escanea este código QR con la cámara del celular o ingresa el PIN manualmente
            </p>
            {controlUrl && (
              <div className="bg-white p-3 rounded-2xl inline-block mx-auto">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=0&data=${encodeURIComponent(
                    controlUrl
                  )}`}
                  alt="QR Control Docente"
                  className="w-44 h-44"
                />
              </div>
            )}
            <div className="text-2xl font-mono font-black text-amber-400 tracking-widest">
              PIN: {roomCode}
            </div>
            <button
              onClick={() => setShowQrModal(false)}
              className="w-full py-3 rounded-xl bg-emerald-600 font-bold text-sm text-white cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
