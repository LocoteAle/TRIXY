export type TemaId = "institucional" | "clinico" | "congreso" | "noche";

export interface TemaVisual {
  id: TemaId;
  nombre: string;
  descripcion: string;
  esOscuro: boolean;
  bgPagina: string;
  bgTarjeta: string;
  bordeTarjeta: string;
  textoPrincipal: string;
  textoSecundario: string;
  textoApagado: string;
  botonPrimario: string;
  botonPrimarioTexto: string;
  badgeSala: string;
  acentoHex: string;
  paletaGraficas: string[];
}

export const TEMAS_TRIXY: Record<TemaId, TemaVisual> = {
  institucional: {
    id: "institucional",
    nombre: "Trixy Institucional",
    descripcion: "Editorial, académico y elegante",
    esOscuro: false,
    bgPagina: "bg-gradient-to-br from-[#f3efe6] via-[#f9f7f2] to-[#e4eaf2]",
    bgTarjeta: "bg-white/95 shadow-2xl shadow-[#14284b]/10",
    bordeTarjeta: "border-[#14284b]/15",
    textoPrincipal: "text-[#14284b]",
    textoSecundario: "text-slate-600",
    textoApagado: "text-slate-400",
    botonPrimario: "bg-[#7a1c2e] hover:bg-[#912237] shadow-md shadow-[#7a1c2e]/25",
    botonPrimarioTexto: "text-white",
    badgeSala: "bg-[#14284b] text-white",
    acentoHex: "#7a1c2e",
    paletaGraficas: [
      "#7a1c2e",
      "#14284b",
      "#0f766e",
      "#b45309",
      "#4338ca",
      "#be123c",
    ],
  },
  clinico: {
    id: "clinico",
    nombre: "Clínico & Ciencia",
    descripcion: "Atmósfera médica luminosa y moderna",
    esOscuro: false,
    bgPagina: "bg-gradient-to-br from-[#ccfbf1] via-[#e0f2fe] to-[#f0fdf4]",
    bgTarjeta: "bg-white/95 shadow-2xl shadow-teal-950/10",
    bordeTarjeta: "border-teal-300/70",
    textoPrincipal: "text-[#0f2942]",
    textoSecundario: "text-slate-700",
    textoApagado: "text-slate-500",
    botonPrimario: "bg-[#0d9488] hover:bg-[#0f766e] shadow-md shadow-teal-600/25",
    botonPrimarioTexto: "text-white",
    badgeSala: "bg-[#0284c7] text-white",
    acentoHex: "#0d9488",
    paletaGraficas: [
      "#0d9488",
      "#0284c7",
      "#1d4ed8",
      "#059669",
      "#4f46e5",
      "#0891b2",
    ],
  },
  congreso: {
    id: "congreso",
    nombre: "Congreso Vibrante",
    descripcion: "Alto impacto visual para auditorios y eventos",
    esOscuro: true,
    bgPagina: "bg-gradient-to-br from-[#1e1b4b] via-[#311042] to-[#4c0519]",
    bgTarjeta: "bg-[#13112e]/90 backdrop-blur-md shadow-2xl shadow-black/50",
    bordeTarjeta: "border-indigo-400/25",
    textoPrincipal: "text-white",
    textoSecundario: "text-indigo-200",
    textoApagado: "text-indigo-300/70",
    botonPrimario:
      "bg-gradient-to-r from-[#6366f1] to-[#ec4899] hover:opacity-95 shadow-lg shadow-pink-500/30",
    botonPrimarioTexto: "text-white",
    badgeSala: "bg-indigo-500 text-white",
    acentoHex: "#f43f5e",
    paletaGraficas: [
      "#38bdf8",
      "#fb7185",
      "#fbbf24",
      "#34d399",
      "#c084fc",
      "#f97316",
    ],
  },
  noche: {
    id: "noche",
    nombre: "Noche Ejecutiva",
    descripcion: "Contraste profundo para salas con poca luz",
    esOscuro: true,
    bgPagina: "bg-gradient-to-b from-[#090d16] via-[#0f172a] to-[#060911]",
    bgTarjeta: "bg-slate-900/95 shadow-2xl shadow-black/60",
    bordeTarjeta: "border-slate-800",
    textoPrincipal: "text-white",
    textoSecundario: "text-slate-300",
    textoApagado: "text-slate-500",
    botonPrimario: "bg-[#e11d48] hover:bg-[#f43f5e] shadow-md shadow-rose-600/30",
    botonPrimarioTexto: "text-white",
    badgeSala: "bg-[#7a1c2e] text-white",
    acentoHex: "#e11d48",
    paletaGraficas: [
      "#f43f5e",
      "#38bdf8",
      "#34d399",
      "#fbbf24",
      "#a78bfa",
      "#fb923c",
    ],
  },
};

export function obtenerTema(id?: string | null): TemaVisual {
  if (id && id in TEMAS_TRIXY) {
    return TEMAS_TRIXY[id as TemaId];
  }
  return TEMAS_TRIXY.institucional;
}
