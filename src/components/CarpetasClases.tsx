"use client";

import { useState } from "react";

type Props = {
  carpetas: string[];
  carpetaAbierta: string | null;
  conteoPorCarpeta: Record<string, number>;
  onAbrirCarpeta: (carpeta: string | null) => void;
  onCrearCarpeta: (nombre: string) => void;
  onSoltarClaseEnCarpeta: (codigoClase: string, carpetaDestino: string) => void;
};

export function CarpetasClases({
  carpetas,
  carpetaAbierta,
  conteoPorCarpeta,
  onAbrirCarpeta,
  onCrearCarpeta,
  onSoltarClaseEnCarpeta,
}: Props) {
  const [creando, setCreando] = useState(false);
  const [nombreNueva, setNombreNueva] = useState("");
  const [carpetaSobreArrastre, setCarpetaSobreArrastre] = useState<string | null>(
    null
  );

  const handleConfirmar = (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = nombreNueva.trim();
    if (!limpio) return;
    onCrearCarpeta(limpio);
    setNombreNueva("");
    setCreando(false);
  };

  // Vista cuando ya entraste dentro de una carpeta
  if (carpetaAbierta) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-2xs">
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            onClick={() => onAbrirCarpeta(null)}
            className="font-bold text-slate-500 hover:text-[#14284b] transition"
          >
            ← Mis clases
          </button>
          <span className="text-slate-300">/</span>
          <span className="font-extrabold text-[#14284b] inline-flex items-center gap-1.5">
            <span>📁</span>
            <span>{carpetaAbierta}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => onAbrirCarpeta(null)}
          className="text-xs font-bold text-[#7a1c2e] hover:bg-[#7a1c2e]/10 px-3 py-1.5 rounded-xl transition"
        >
          Ver todas las carpetas
        </button>
      </div>
    );
  }

  // Vista principal: carpetas como tarjetas visuales + botón Nueva carpeta
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Carpetas ({carpetas.length})
        </h2>

        {!creando && (
          <button
            type="button"
            onClick={() => setCreando(true)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#14284b] transition"
          >
            + Nueva carpeta
          </button>
        )}
      </div>

      {creando && (
        <form
          onSubmit={handleConfirmar}
          className="bg-white border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center gap-2 shadow-2xs"
        >
          <span className="text-base pl-1">📁</span>
          <input
            type="text"
            autoFocus
            value={nombreNueva}
            onChange={(e) => setNombreNueva(e.target.value)}
            placeholder="Nombre de la carpeta (ej. Psicología Médica UCEBOL)"
            className="flex-1 min-w-[200px] rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#7a1c2e] px-3 py-2 text-sm font-semibold text-[#14284b] focus:outline-none"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#14284b] text-white text-xs font-bold hover:bg-[#0d1b33]"
          >
            Crear carpeta
          </button>
          <button
            type="button"
            onClick={() => {
              setCreando(false);
              setNombreNueva("");
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>
        </form>
      )}

      {carpetas.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {carpetas.map((carp) => {
            const total = conteoPorCarpeta[carp] ?? 0;
            const recibiendoArrastre = carpetaSobreArrastre === carp;

            return (
              <button
                key={carp}
                type="button"
                onClick={() => onAbrirCarpeta(carp)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (carpetaSobreArrastre !== carp) {
                    setCarpetaSobreArrastre(carp);
                  }
                }}
                onDragLeave={() => {
                  if (carpetaSobreArrastre === carp) {
                    setCarpetaSobreArrastre(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setCarpetaSobreArrastre(null);
                  const codigo = e.dataTransfer.getData("text/codigo-clase");
                  if (codigo) {
                    onSoltarClaseEnCarpeta(codigo, carp);
                  }
                }}
                className={`text-left p-4 rounded-2xl border transition flex items-center justify-between gap-3 group ${
                  recibiendoArrastre
                    ? "border-2 border-[#7a1c2e] bg-[#7a1c2e]/8 scale-[1.01]"
                    : "border-slate-200 bg-white hover:border-[#14284b]/40 hover:shadow-xs"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#14284b]/8 group-hover:bg-[#14284b] group-hover:text-white text-lg flex items-center justify-center shrink-0 transition">
                    📁
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#14284b] truncate">
                      {carp}
                    </p>
                    <p className="text-xs text-slate-500">
                      {total} {total === 1 ? "clase" : "clases"}
                    </p>
                  </div>
                </div>

                <span className="text-xs font-bold text-slate-400 group-hover:text-[#14284b] transition">
                  →
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
