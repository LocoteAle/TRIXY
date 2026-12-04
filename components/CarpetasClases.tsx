"use client";

import { useState } from "react";
import { CARPETA_DEFECTO } from "@/lib/sala";

type Props = {
  carpetas: string[];
  carpetaActiva: string;
  conteoPorCarpeta: Record<string, number>;
  totalClases: number;
  onSeleccionarCarpeta: (carpeta: string) => void;
  onCrearCarpeta: (nombre: string) => void;
};

export function CarpetasClases({
  carpetas,
  carpetaActiva,
  conteoPorCarpeta,
  totalClases,
  onSeleccionarCarpeta,
  onCrearCarpeta,
}: Props) {
  const [creando, setCreando] = useState(false);
  const [nombreNueva, setNombreNueva] = useState("");

  const handleConfirmar = (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = nombreNueva.trim();
    if (!limpio) return;
    onCrearCarpeta(limpio);
    setNombreNueva("");
    setCreando(false);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
          Carpetas por materia o institución
        </span>

        {!creando && (
          <button
            type="button"
            onClick={() => setCreando(true)}
            className="text-xs font-bold text-[#7a1c2e] hover:bg-[#7a1c2e]/10 px-2.5 py-1 rounded-lg transition"
          >
            + Nueva carpeta
          </button>
        )}
      </div>

      {creando && (
        <form onSubmit={handleConfirmar} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            autoFocus
            value={nombreNueva}
            onChange={(e) => setNombreNueva(e.target.value)}
            placeholder="Ej. UCEBOL · Psicología Médica"
            className="flex-1 min-w-[200px] rounded-xl border border-[#7a1c2e] bg-slate-50 focus:bg-white px-3 py-1.5 text-xs font-semibold text-[#14284b] focus:outline-none"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl bg-[#14284b] text-white text-xs font-bold hover:bg-[#0d1b33]"
          >
            Crear
          </button>
          <button
            type="button"
            onClick={() => {
              setCreando(false);
              setNombreNueva("");
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            Cancelar
          </button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSeleccionarCarpeta("TODAS")}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-1.5 ${
            carpetaActiva === "TODAS"
              ? "bg-[#14284b] text-white border-[#14284b]"
              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
          }`}
        >
          <span>Todas</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              carpetaActiva === "TODAS"
                ? "bg-white/20 text-white"
                : "bg-slate-200 text-slate-700"
            }`}
          >
            {totalClases}
          </span>
        </button>

        {carpetas.map((carp) => {
          const activa = carpetaActiva === carp;
          const cantidad = conteoPorCarpeta[carp] ?? 0;
          return (
            <button
              key={carp}
              type="button"
              onClick={() => onSeleccionarCarpeta(carp)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition inline-flex items-center gap-1.5 ${
                activa
                  ? "bg-[#7a1c2e] text-white border-[#7a1c2e]"
                  : "bg-white text-[#14284b] border-slate-200 hover:bg-slate-50"
              }`}
            >
              <span>📁 {carp || CARPETA_DEFECTO}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  activa
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {cantidad}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
