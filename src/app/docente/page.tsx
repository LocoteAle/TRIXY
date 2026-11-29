"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  cerrarPregunta,
  crearSala,
  lanzarPregunta,
  leerSala,
  suscribirSala,
  type Sala,
  type TipoPregunta,
} from "@/lib/sala";

export default function DocentePage() {
  const [sala, setSala] = useState<Sala | null>(null);
  const [cargando, setCargando] = useState(true);
  const [tipo, setTipo] = useState<TipoPregunta>("nube");
  const [enunciado, setEnunciado] = useState("");
  const [opcionesTexto, setOpcionesTexto] = useState("Opción A\nOpción B\nOpción C");
  const [origen, setOrigen] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigen(window.location.origin);
    }

    let cancelado = false;
    let desuscribir: (() => void) | null = null;

    const iniciar = async () => {
      const guardada =
        typeof window !== "undefined"
          ? window.localStorage.getItem("trixy_ultima_sala")
          : null;

      let actual: Sala | null = null;
      if (guardada) {
        actual = await leerSala(guardada);
      }
      if (!actual) {
        actual = await crearSala();
      }

      if (cancelado) return;
      setSala(actual);
      setCargando(false);

      if (typeof window !== "undefined") {
        window.localStorage.setItem("trixy_ultima_sala", actual.codigo);
      }

      desuscribir = suscribirSala(actual.codigo, (salaActualizada) => {
        if (!cancelado && salaActualizada) {
          setSala(salaActualizada);
        }
      });
    };

    void iniciar();

    return () => {
      cancelado = true;
      if (desuscribir) desuscribir();
    };
  }, []);

  const enlaceEstudiante = useMemo(() => {
    if (!sala) return "";
    const ruta = `/estudiante?sala=${sala.codigo}`;
    return origen ? `${origen}${ruta}` : ruta;
  }, [sala, origen]);

  const qrUrl = useMemo(() => {
    if (!enlaceEstudiante) return "";
    return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
      enlaceEstudiante
    )}`;
  }, [enlaceEstudiante]);

  const handleNuevaSala = async () => {
    setCargando(true);
    const nueva = await crearSala();
    setSala(nueva);
    setCargando(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("trixy_ultima_sala", nueva.codigo);
    }
  };

  const handleLanzar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sala || !enunciado.trim()) return;

    const opciones =
      tipo === "opcion"
        ? opcionesTexto
            .split(/\r?\n|,/)
            .map((op) => op.trim())
            .filter(Boolean)
        : [];

    if (tipo === "opcion" && opciones.length < 2) return;

    const actualizada = await lanzarPregunta(
      sala.codigo,
      tipo,
      enunciado,
      opciones
    );
    if (actualizada) {
      setSala(actualizada);
      setEnunciado("");
    }
  };

  const handleCerrar = async () => {
    if (!sala) return;
    const actualizada = await cerrarPregunta(sala.codigo);
    if (actualizada) setSala(actualizada);
  };

  const conteoPalabras = useMemo(() => {
    if (!sala?.pregunta) return [];
    const mapa = new Map<string, number>();
    for (const r of sala.respuestas) {
      const clave = r.valor.trim();
      if (!clave) continue;
      mapa.set(clave, (mapa.get(clave) ?? 0) + 1);
    }
    return Array.from(mapa.entries()).sort((a, b) => b[1] - a[1]);
  }, [sala]);

  const conteoOpciones = useMemo(() => {
    if (!sala?.pregunta || sala.pregunta.tipo !== "opcion") return [];
    const base = sala.pregunta.opciones.map((op) => ({
      opcion: op,
      votos: 0,
    }));
    for (const r of sala.respuestas) {
      const hallado = base.find(
        (item) => item.opcion.toLowerCase() === r.valor.trim().toLowerCase()
      );
      if (hallado) {
        hallado.votos += 1;
      } else {
        base.push({ opcion: r.valor.trim(), votos: 1 });
      }
    }
    return base;
  }, [sala]);

  if (cargando || !sala) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-700">
        Conectando sala con Supabase...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold">Panel del Docente</h1>
            <p className="text-sm text-slate-500">
              Sincronizado en tiempo real con Supabase
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleNuevaSala}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium hover:bg-slate-100"
            >
              Generar nueva sala
            </button>
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
            >
              Volver al inicio
            </Link>
          </div>
        </header>

        <section className="grid md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center space-y-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Código de sala
            </span>
            <div className="text-5xl font-black tracking-widest text-blue-600">
              {sala.codigo}
            </div>
            {qrUrl && (
              <img
                src={qrUrl}
                alt={`QR de la sala ${sala.codigo}`}
                className="w-44 h-44 rounded-xl border border-slate-200 p-2 bg-white"
              />
            )}
            <div className="text-xs text-slate-500 break-all">
              Enlace directo:{" "}
              <Link
                href={`/estudiante?sala=${sala.codigo}`}
                target="_blank"
                className="text-blue-600 underline"
              >
                {enlaceEstudiante}
              </Link>
            </div>
          </div>

          <form
            onSubmit={handleLanzar}
            className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="text-lg font-semibold">Lanzar actividad en vivo</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTipo("nube")}
                className={`py-2 px-3 rounded-xl text-sm font-medium border ${
                  tipo === "nube"
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Nube de Palabras
              </button>
              <button
                type="button"
                onClick={() => setTipo("opcion")}
                className={`py-2 px-3 rounded-xl text-sm font-medium border ${
                  tipo === "opcion"
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Opción Múltiple
              </button>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Pregunta para los estudiantes
              </label>
              <input
                type="text"
                value={enunciado}
                onChange={(e) => setEnunciado(e.target.value)}
                placeholder="Ej. ¿Qué tema repasamos hoy?"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {tipo === "opcion" && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Opciones (una por línea)
                </label>
                <textarea
                  rows={3}
                  value={opcionesTexto}
                  onChange={(e) => setOpcionesTexto(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
              >
                Lanzar pregunta
              </button>
              {sala.pregunta?.abierta && (
                <button
                  type="button"
                  onClick={handleCerrar}
                  className="py-2.5 px-4 rounded-xl border border-rose-300 text-rose-600 text-sm font-semibold hover:bg-rose-50"
                >
                  Cerrar votación
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              Resultados en vivo ({sala.respuestas.length} respuestas)
            </h2>
            {sala.pregunta && (
              <span
                className={`text-xs font-semibold px-3 py-1 rounded-full ${
                  sala.pregunta.abierta
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {sala.pregunta.abierta ? "Recibiendo respuestas" : "Votación cerrada"}
              </span>
            )}
          </div>

          {!sala.pregunta ? (
            <p className="text-sm text-slate-500">
              Aún no lanzaste ninguna pregunta en esta sala.
            </p>
          ) : (
            <>
              <p className="text-base font-medium text-slate-800">
                {sala.pregunta.enunciado}
              </p>

              {sala.pregunta.tipo === "nube" ? (
                conteoPalabras.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Esperando palabras de los estudiantes...
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {conteoPalabras.map(([palabra, cantidad]) => (
                      <span
                        key={palabra}
                        style={{
                          fontSize: `${Math.min(36, 15 + cantidad * 4)}px`,
                        }}
                        className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 font-bold border border-blue-200"
                      >
                        {palabra}{" "}
                        <span className="text-xs font-normal text-blue-500">
                          ({cantidad})
                        </span>
                      </span>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-2 pt-2">
                  {conteoOpciones.map((item) => {
                    const pct =
                      sala.respuestas.length > 0
                        ? Math.round((item.votos / sala.respuestas.length) * 100)
                        : 0;
                    return (
                      <div key={item.opcion} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium">{item.opcion}</span>
                          <span className="text-slate-500">
                            {item.votos} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full bg-blue-600 transition-all"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
