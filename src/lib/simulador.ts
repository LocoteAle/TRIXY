export type RhythmType =
  | "normal"
  | "sinus_tach"
  | "sinus_brady"
  | "afib"
  | "vtach"
  | "vfib"
  | "pea"
  | "asystole";

export interface VitalSigns {
  rhythm: RhythmType;
  hr: number;
  spo2: number;
  sys: number;
  dia: number;
  etco2: number;
  rr: number;
  temp: number;
}

export interface RhythmPreset {
  label: string;
  shortLabel: string;
  badgeColor: string;
  isShockable: boolean;
  vitals: VitalSigns;
}

export const RHYTHM_PRESETS: Record<RhythmType, RhythmPreset> = {
  normal: {
    label: "Ritmo Sinusal Normal",
    shortLabel: "Sinusal Normal",
    badgeColor: "bg-emerald-600 hover:bg-emerald-500",
    isShockable: false,
    vitals: { rhythm: "normal", hr: 75, spo2: 98, sys: 120, dia: 80, etco2: 38, rr: 14, temp: 36.8 },
  },
  sinus_tach: {
    label: "Taquicardia Sinusal",
    shortLabel: "Taquicardia",
    badgeColor: "bg-amber-600 hover:bg-amber-500",
    isShockable: false,
    vitals: { rhythm: "sinus_tach", hr: 138, spo2: 94, sys: 105, dia: 68, etco2: 32, rr: 24, temp: 38.4 },
  },
  sinus_brady: {
    label: "Bradicardia Sinusal",
    shortLabel: "Bradicardia",
    badgeColor: "bg-orange-600 hover:bg-orange-500",
    isShockable: false,
    vitals: { rhythm: "sinus_brady", hr: 42, spo2: 92, sys: 88, dia: 54, etco2: 34, rr: 12, temp: 35.9 },
  },
  afib: {
    label: "Fibrilación Auricular",
    shortLabel: "Fib. Auricular",
    badgeColor: "bg-yellow-600 hover:bg-yellow-500",
    isShockable: false,
    vitals: { rhythm: "afib", hr: 146, spo2: 91, sys: 96, dia: 62, etco2: 33, rr: 22, temp: 37.1 },
  },
  vtach: {
    label: "TV sin Pulso",
    shortLabel: "TV sin pulso",
    badgeColor: "bg-rose-600 hover:bg-rose-500",
    isShockable: true,
    vitals: { rhythm: "vtach", hr: 185, spo2: 0, sys: 0, dia: 0, etco2: 12, rr: 0, temp: 36.5 },
  },
  vfib: {
    label: "Fibrilación Ventricular",
    shortLabel: "Fib. Ventricular",
    badgeColor: "bg-red-600 hover:bg-red-500",
    isShockable: true,
    vitals: { rhythm: "vfib", hr: 0, spo2: 0, sys: 0, dia: 0, etco2: 10, rr: 0, temp: 36.4 },
  },
  pea: {
    label: "Actividad Eléctrica sin Pulso",
    shortLabel: "AESP (Paro)",
    badgeColor: "bg-purple-600 hover:bg-purple-500",
    isShockable: false,
    vitals: { rhythm: "pea", hr: 52, spo2: 0, sys: 0, dia: 0, etco2: 11, rr: 0, temp: 35.4 },
  },
  asystole: {
    label: "Asistolia",
    shortLabel: "Asistolia",
    badgeColor: "bg-zinc-700 hover:bg-zinc-600",
    isShockable: false,
    vitals: { rhythm: "asystole", hr: 0, spo2: 0, sys: 0, dia: 0, etco2: 0, rr: 0, temp: 35.2 },
  },
};

export function isArrestRhythm(rhythm: RhythmType): boolean {
  return rhythm === "vtach" || rhythm === "vfib" || rhythm === "pea" || rhythm === "asystole";
}
