"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  enviarRespuesta,
  leerSala,
  suscribirSala,
  type Sala,
} from "@/lib/sala";

function ContenidoEstudiante() {
  const searchParams = useSearchParams();
  const salaParam = (searchParams.get("sala") ?? "").trim().toUpperCase();

  const [codigoInput, setCodigoInput] = useState(salaParam);
  const [salaActiva, setSalaActiva] = useState<string>(salaParam);
  const [sala, setSala] = useState<Sala | null>(null);
  const [cargando, setCargando] = useState(Boolean(salaParam));
  const [errorSala, setErrorSala] = useState("");
  const [respuestaTexto, setRespuestaTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviadaOk, setEnviadaOk] = useState(false);

  useEffect(() => {
    if (!salaActiva) {
      setSala(null);
      setCargando(false);
      return;
    }

    let cancelado = false;
    setCargando(true);
    setErrorSala("");

    const cargar = async () => {
      const datos = await leerSala(salaActiva);
      if (cancelado) return;
      if (!datos) {
        setSala(null);
        setErrorSala(`No se encontró la sala "${salaActiva}".`);
      } else {
        setSala(datos);
      }
      setCargando(false);
    };

    void cargar();

    const desuscribir = suscribirSala(salaActiva, (actualizada) => {
      if (!cancelado && actualizada) {
        setSala(actualizada);
        setErrorSala("");
      }
    });

    return () => {
      cancelado = true;
      desuscribir();
    };
  }, [salaActiva]);

  const handleUnirse = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio = codigoInput.trim().toUpperCase();
    if (!limpio) return;
    setCargando(true);
    setErrorSala("");
    const datos = await leerSala(limpio);
    if (!datos) {
      setCargando(false);
      setErrorSala(`No existe la sala "${limpio}". Revisa el código.`);
      return;
    }
    setSalaActiva(limpio);
    setSala(datos);
    setCargando(false);
  };

  const handleEnviar = async (valorAEnviar: string) => {
    if (!salaActiva || !valorAEnviar.trim() || enviando) return;
    setEnviando(true);
    setEnviadaOk(false);
    const actualizada = await enviarRespuesta(salaActiva, valorAEnviar);
    setEnviando(false);
    if (actualizada) {
      setSala(actualizada);
      setRespuestaTexto("");
      setEnviadaOk(true);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <div className="max-w-xl mx-auto space-y-6">
        <header className="flex items-center justify-between bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div>
            <h1 className="text-xl font-bold">Vista Estudiante</h1>
            {salaActiva && (
              <span className="text-xs font-semibold text-blue-600">
                Sala: {salaActiva}
              </span>
            )}
          </div>
          <Link
            href="/"
            className="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Inicio
          </Link>
        </header>

        {!salaActiva || errorSala ? (
          <form
            onSubmit={handleUnirse}
            className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="text-lg font-semibold">Ingresa el código de sala</h2>
            <input
              type="text"
              maxLength={6}
              value={codigoInput}
              onChange={(e) => setCodigoInput(e.target.value.toUpperCase())}
              placeholder="Ej. YCXX"
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center text-2xl font-bold tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {errorSala && (
              <p className="text-sm text-rose-600 font-medium">{errorSala}</p>
            )}
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700"
            >
              Entrar a la sala
            </button>
          </form>
        ) : cargando ? (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center text-slate-500">
            Cargando sala...
          </div>
        ) : !sala?.pregunta ? (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center space-y-2">
            <p className="font-semibold text-slate-800">
              Conectado a la sala {salaActiva}
            </p>
            <p className="text-sm text-slate-500">
              Esperando a que el docente lance una pregunta...
            </p>
          </div>
        ) : (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                {sala.pregunta.tipo === "nube"
                  ? "Nube de Palabras"
                  : "Opción Múltiple"}
              </span>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  sala.pregunta.abierta
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-200 text-slate-700"
                }`}
              >
                {sala.pregunta.abierta ? "Abierta" : "Cerrada"}
              </span>
            </div>

            <h2 className="text-lg font-bold text-slate-900">
              {sala.pregunta.enunciado}
            </h2>

            {!sala.pregunta.abierta ? (
              <p className="text-sm text-slate-500">
                El docente cerró esta votación.
              </p>
            ) : sala.pregunta.tipo === "nube" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleEnviar(respuestaTexto);
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  value={respuestaTexto}
                  onChange={(e) => {
                    setRespuestaTexto(e.target.value);
                    setEnviadaOk(false);
                  }}
                  placeholder="Escribe una palabra o idea corta..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={enviando || !respuestaTexto.trim()}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {enviando ? "Enviando..." : "Enviar respuesta"}
                </button>
              </form>
            ) : (
              <div className="space-y-2">
                {sala.pregunta.opciones.map((op) => (
                  <button
                    key={op}
                    type="button"
                    disabled={enviando}
                    onClick={() => void handleEnviar(op)}
                    className="w-full text-left py-2.5 px-4 rounded-xl border border-slate-300 text-sm font-medium hover:bg-blue-50 hover:border-blue-400"
                  >
                    {op}
                  </button>
                ))}
              </div>
            )}

            {enviadaOk && (
              <p className="text-sm font-medium text-emerald-600">
                Respuesta enviada
              </p>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function EstudiantePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
          Cargando sala...
        </div>
      }
    >
      <ContenidoEstudiante />
    </Suspense>
  );
}
