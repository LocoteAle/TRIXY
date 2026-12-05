export type TemaId = "institucional" | "clinico" | "congreso" | "noche";

export interface TemaVisual {
  id: TemaId;
  nombre: string;
  descripcion: string;
  esOscuro: boolean;
  // Fondos principales
  bgPagina: string;
  bgTarjeta: string;
  bordeTarjeta: string;
  // Tipografía
  textoPrincipal: string;
  textoSecundario: string;
  textoApagado: string;
  // Botones y acentos
  botonPrimario: string;
  botonPrimarioTexto: string;
  badgeSala: string;
  acentoHex: string;
  // Paleta de barras y nube de palabras (6 colores vibrantes y legibles)
  paletaGraficas: string[];
}

export const TEMAS_TRIXY: Record<TemaId, TemaVisual> = {
  institucional: {
    id: "institucional",
    nombre: "Trixy Institucional",
    descripcion: "Elegante, académico y equilibrado",
    esOscuro: false,
    bgPagina: "bg-gradient-to-br from-[#f8f7f4] via-[#ffffff] to-[#eef2f6]",
    bgTarjeta: "bg-white/95 shadow-xl shadow-slate-900/5",
    bordeTarjeta: "border-slate-200/90",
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
      "#0d9488",
      "#d97706",
      "#4f46e5",
      "#e11d48",
    ],
  },
  clinico: {
    id: "clinico",
    nombre: "Clínico & Ciencia",
    descripcion: "Limpio y luminoso para salud y simposios",
    esOscuro: false,
    bgPagina: "bg-gradient-to-br from-[#f0fdfa] via-[#ffffff] to-[#e0f2fe]",
    bgTarjeta: "bg-white/95 shadow-xl shadow-teal-900/5",
    bordeTarjeta: "border-teal-100",
    textoPrincipal: "text-slate-900",
    textoSecundario: "text-slate-600",
    textoApagado: "text-slate-400",
    botonPrimario: "bg-[#0d9488] hover:bg-[#0f766e] shadow-md shadow-teal-600/25",
    botonPrimarioTexto: "text-white",
    badgeSala: "bg-[#0284c7] text-white",
    acentoHex: "#0d9488",
    paletaGraficas: [
      "#0d9488",
      "#0284c7",
      "#2563eb",
      "#059669",
      "#6366f1",
      "#0891b2",
    ],
  },
  congreso: {
    id: "congreso",
    nombre: "Congreso Vibrante",
    descripcion: "Dinámico y de alto impacto visual",
    esOscuro: false,
    bgPagina: "bg-gradient-to-br from-[#eef2ff] via-[#fdf2f8] to-[#fffbeb]",
    bgTarjeta: "bg-white/95 shadow-xl shadow-indigo-950/8",
    bordeTarjeta: "border-indigo-100",
    textoPrincipal: "text-slate-900",
    textoSecundario: "text-slate-600",
    textoApagado: "text-slate-400",
    botonPrimario: "bg-gradient-to-r from-[#4f46e5] to-[#e11d48] hover:opacity-95 shadow-md shadow-indigo-500/25",
    botonPrimarioTexto: "text-white",
    badgeSala: "bg-[#4f46e5] text-white",
    acentoHex: "#4f46e5",
    paletaGraficas: [
      "#4f46e5",
      "#e11d48",
      "#d97706",
      "#0d9488",
      "#7c3aed",
      "#2563eb",
    ],
  },
  noche: {
    id: "noche",
    nombre: "Noche Ejecutiva",
    descripcion: "Contraste alto ideal para auditorios oscuros",
    esOscuro: true,
    bgPagina: "bg-gradient-to-b from-[#0b1120] via-[#0f172a] to-[#090e1a]",
    bgTarjeta: "bg-slate-900/95 shadow-2xl shadow-black/40",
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
      "#fb7185",
    ],
  },
};

export function obtenerTema(id?: string | null): TemaVisual {
  if (id && id in TEMAS_TRIXY) {
    return TEMAS_TRIXY[id as TemaId];
  }
  return TEMAS_TRIXY.institucional;
}
