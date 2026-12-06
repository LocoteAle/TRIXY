export type RhythmType =
  | "normal"
  | "tachycardia"
  | "bradycardia"
  | "afib"
  | "vtach"
  | "vfib"
  | "pea"
  | "asystole";

export interface VitalSigns {
  rhythm: RhythmType;
  hr: number;      // Frecuencia Cardíaca (lpm)
  spo2: number;    // Saturación O2 (%)
  sys: number;     // Presión Sistólica (mmHg)
  dia: number;     // Presión Diastólica (mmHg)
  rr: number;      // Frecuencia Respiratoria (rpm)
  etco2: number;   // Capnografía (mmHg)
}

export const RHYTHM_PRESETS: Record<
  RhythmType,
  { label: string; shortLabel: string; vitals: VitalSigns; badgeColor: string; isShockable?: boolean }
> = {
  normal: {
    label: "Ritmo Sinusal Normal",
    shortLabel: "Sinusal Normal",
    vitals: { rhythm: "normal", hr: 76, spo2: 98, sys: 120, dia: 80, rr: 16, etco2: 38 },
    badgeColor: "bg-emerald-600 hover:bg-emerald-500",
  },
  tachycardia: {
    label: "Taquicardia Sinusal (Shock / Dolor)",
    shortLabel: "Taquicardia",
    vitals: { rhythm: "tachycardia", hr: 142, spo2: 92, sys: 84, dia: 50, rr: 28, etco2: 28 },
    badgeColor: "bg-amber-600 hover:bg-amber-500",
  },
  bradycardia: {
    label: "Bradicardia Extrema",
    shortLabel: "Bradicardia",
    vitals: { rhythm: "bradycardia", hr: 36, spo2: 88, sys: 76, dia: 44, rr: 10, etco2: 32 },
    badgeColor: "bg-orange-600 hover:bg-orange-500",
  },
  afib: {
    label: "Fibrilación Auricular Rápida",
    shortLabel: "Fib. Auricular",
    vitals: { rhythm: "afib", hr: 134, spo2: 94, sys: 105, dia: 68, rr: 22, etco2: 35 },
    badgeColor: "bg-yellow-600 hover:bg-yellow-500",
  },
  vtach: {
    label: "Taquicardia Ventricular (Sin Pulso)",
    shortLabel: "TV sin pulso",
    vitals: { rhythm: "vtach", hr: 185, spo2: 0, sys: 0, dia: 0, rr: 0, etco2: 12 },
    badgeColor: "bg-rose-600 hover:bg-rose-500",
    isShockable: true,
  },
  vfib: {
    label: "Fibrilación Ventricular (Paro)",
    shortLabel: "Fib. Ventricular",
    vitals: { rhythm: "vfib", hr: 0, spo2: 0, sys: 0, dia: 0, rr: 0, etco2: 10 },
    badgeColor: "bg-red-600 hover:bg-red-500",
    isShockable: true,
  },
  pea: {
    label: "Actividad Eléctrica Sin Pulso (AESP)",
    shortLabel: "AESP (Paro)",
    vitals: { rhythm: "pea", hr: 44, spo2: 0, sys: 0, dia: 0, rr: 0, etco2: 11 },
    badgeColor: "bg-purple-700 hover:bg-purple-600",
  },
  asystole: {
    label: "Asistolia (Línea Plana)",
    shortLabel: "Asistolia",
    vitals: { rhythm: "asystole", hr: 0, spo2: 0, sys: 0, dia: 0, rr: 0, etco2: 0 },
    badgeColor: "bg-zinc-700 hover:bg-zinc-600",
  },
};

export function isArrestRhythm(rhythm: RhythmType): boolean {
  return rhythm === "vfib" || rhythm === "vtach" || rhythm === "pea" || rhythm === "asystole";
}
