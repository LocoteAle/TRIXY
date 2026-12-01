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
  const [yaRespondio, setYaRespondio] = useState(false);
  const [respuestaGuardada, setRespuestaGuardada] = useState("");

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

  // Verifica en el navegador si el estudiante ya respondió ESTA pregunta específica
  useEffect(() => {
    const preguntaId = sala?.pregunta?.id;
    if (!salaActiva || !preguntaId) {
      setYaRespondio(false);
      setRespuestaGuardada("");
      return;
    }

    const clave = `trixy_resp_${salaActiva}_${preguntaId}`;
    const guardada = localStorage.getItem(clave);
    if (guardada !== null) {
      setYaRespondio(true);
      setRespuestaGuardada(guardada);
    } else {
      setYaRespondio(false);
      setRespuestaGuardada("");
      setRespuestaTexto("");
    }
  }, [salaActiva, sala?.pregunta?.id]);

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

  const handleCambiarSala = () => {
    setSalaActiva("");
    setSala(null);
    setCodigoInput("");
    setErrorSala("");
  };

  const handleEnviar = async (valorAEnviar: string) => {
    const preguntaId = sala?.pregunta?.id;
    if (
      !salaActiva ||
      !preguntaId ||
      !valorAEnviar.trim() ||
      enviando ||
      yaRespondio
    ) {
      return;
    }

    setEnviando(true);
    const actualizada = await enviarRespuesta(salaActiva, valorAEnviar);
    setEnviando(false);

    if (actualizada) {
      const clave = `trixy_resp_${salaActiva}_${preguntaId}`;
      localStorage.setItem(clave, valorAEnviar.trim());
      setSala(actualizada);
      setRespuestaTexto("");
      setRespuestaGuardada(valorAEnviar.trim());
      setYaRespondio(true);
    }
  };

  return (
    <main className="min-h-screen bg-white text-[#14284b] flex flex-col justify-between">
      {/* Encabezado institucional */}
      <header className="w-full max-w-2xl mx-auto px-5 py-4 flex items-center justify-between border-b border-slate-100">
        <Link href="/" className="flex items-center gap-2.5">
          <img
            src="/logo-trixy.png"
            alt="TRIXY MENTOR"
            className="h-10 w-auto object-contain mix-blend-multiply"
          />
          <div>
            <span className="font-extrabold tracking-wide text-base text-[#14284b] block leading-tight">
              TRIXY MENTOR
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7a1c2e]">
              Aula Estudiante
            </span>
          </div>
        </Link>

        {salaActiva && !errorSala ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold tracking-widest uppercase px-3 py-1 rounded-lg bg-[#14284b]/10 text-[#14284b]">
              Sala {salaActiva}
            </span>
            <button
              type="button"
              onClick={handleCambiarSala}
              className="text-xs font-semibold text-slate-500 hover:text-[#7a1c2e] px-2 py-1"
            >
              Salir
            </button>
          </div>
        ) : (
          <Link
            href="/"
            className="text-xs font-semibold text-slate-600 hover:text-[#14284b]"
          >
            Inicio
          </Link>
        )}
      </header>

      {/* Contenido principal */}
      <section className="w-full max-w-xl mx-auto px-5 py-8 flex-1 flex flex-col justify-center">
        {!salaActiva || errorSala ? (
          <div className="space-y-6">
            <div className="text-center space-y-2">
              <span className="inline-block bg-[#7a1c2e]/10 text-[#7a1c2e] text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full">
                Participación en Vivo
              </span>
              <h1 className="text-2xl font-extrabold text-[#14284b]">
                Únete a tu clase
              </h1>
              <p className="text-sm text-slate-600">
                Escribe el código de 4 letras proyectado por tu docente.
              </p>
            </div>

            <form
              onSubmit={handleUnirse}
              className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
            >
              <input
                type="text"
                maxLength={6}
                value={codigoInput}
                onChange={(e) => setCodigoInput(e.target.value.toUpperCase())}
                placeholder="EJ. ABCD"
                className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-center text-3xl font-black tracking-[0.25em] uppercase text-[#14284b] placeholder:text-slate-300 focus:outline-none focus:border-[#7a1c2e] transition"
              />
              {errorSala && (
                <p className="text-xs text-rose-600 font-semibold bg-rose-50 p-2.5 rounded-lg text-center">
                  {errorSala}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-3.5 px-4 rounded-xl bg-[#7a1c2e] hover:bg-[#5e1322] text-white font-bold text-sm tracking-wide transition shadow-sm"
              >
                Entrar a la clase
              </button>
            </form>
          </div>
        ) : cargando ? (
          <div className="bg-slate-50 p-8 rounded-2xl border border-slate-200 text-center space-y-2">
            <div className="w-8 h-8 border-4 border-[#14284b]/20 border-t-[#7a1c2e] rounded-full animate-spin mx-auto" />
            <p className="text-sm font-semibold text-[#14284b] pt-2">
              Conectando con la sala {salaActiva}...
            </p>
          </div>
        ) : !sala?.pregunta ? (
          <div className="bg-slate-50 p-8 rounded-2xl border border-slate-200 text-center space-y-3">
            <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#14284b]/10 text-[#14284b]">
              {sala?.titulo || `Sala ${salaActiva}`}
            </span>
            <h2 className="text-xl font-extrabold text-[#14284b]">
              ¡Ya estás dentro de la clase!
            </h2>
            <p className="text-sm text-slate-600 max-w-sm mx-auto">
              Mantén esta pantalla abierta. En cuanto el docente lance una pregunta, aparecerá aquí automáticamente.
            </p>
            <div className="pt-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#7a1c2e]">
              <span className="w-2 h-2 rounded-full bg-[#7a1c2e] animate-pulse" />
              Esperando actividad...
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Nombre de la clase */}
            {sala.titulo && (
              <div className="text-center">
                <span className="text-xs font-semibold text-slate-500">
                  {sala.titulo}
                </span>
              </div>
            )}

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
              {/* Etiqueta de tipo y estado */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <span className="text-xs font-bold uppercase tracking-wider text-[#7a1c2e]">
                  {sala.pregunta.tipo === "nube"
                    ? "Nube de Palabras"
                    : "Opción Múltiple"}
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    sala.pregunta.abierta
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {sala.pregunta.abierta ? "En curso" : "Cerrada"}
                </span>
              </div>

              {/* Enunciado */}
              <h2 className="text-xl font-extrabold text-[#14284b] leading-snug">
                {sala.pregunta.enunciado}
              </h2>

              {/* Estado de respuesta o formulario */}
              {yaRespondio ? (
                <div className="rounded-xl bg-[#14284b]/5 border border-[#14284b]/15 p-5 space-y-2 text-center">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto font-bold text-lg">
                    ✓
                  </div>
                  <p className="text-base font-extrabold text-[#14284b]">
                    Respuesta registrada
                  </p>
                  {respuestaGuardada && (
                    <p className="text-xs text-slate-600">
                      Tu aporte:{" "}
                      <span className="font-bold text-[#7a1c2e]">
                        “{respuestaGuardada}”
                      </span>
                    </p>
                  )}
                  <p className="text-xs text-slate-500 pt-1">
                    Espera a que el docente proyecte los resultados o pase a la siguiente pregunta.
                  </p>
                </div>
              ) : !sala.pregunta.abierta ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center">
                  <p className="text-sm font-semibold text-slate-600">
                    El docente cerró la recepción de respuestas para esta pregunta.
                  </p>
                </div>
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
                    onChange={(e) => setRespuestaTexto(e.target.value)}
                    placeholder="Escribe una palabra o concepto corto..."
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-[#14284b] focus:outline-none focus:border-[#7a1c2e] transition"
                  />
                  <button
                    type="submit"
                    disabled={enviando || !respuestaTexto.trim()}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#7a1c2e] hover:bg-[#5e1322] text-white text-sm font-bold transition disabled:opacity-50"
                  >
                    {enviando ? "Enviando..." : "Enviar respuesta"}
                  </button>
                </form>
              ) : (
                <div className="space-y-2.5">
                  {sala.pregunta.opciones.map((op, index) => {
                    const letra = String.fromCharCode(65 + index);
                    return (
                      <button
                        key={op}
                        type="button"
                        disabled={enviando}
                        onClick={() => void handleEnviar(op)}
                        className="w-full text-left py-3 px-4 rounded-xl border-2 border-slate-200 hover:border-[#7a1c2e] hover:bg-[#7a1c2e]/5 text-sm font-semibold text-[#14284b] flex items-center gap-3 transition disabled:opacity-50 group"
                      >
                        <span className="w-7 h-7 rounded-lg bg-[#14284b]/10 group-hover:bg-[#7a1c2e] group-hover:text-white text-[#14284b] text-xs font-extrabold flex items-center justify-center shrink-0 transition">
                          {letra}
                        </span>
                        <span>{op}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Pie de página */}
      <footer className="text-center py-4 px-5 text-xs text-slate-400 border-t border-slate-100">
        TRIXY MENTOR · Aula Interactiva en Tiempo Real
      </footer>
    </main>
  );
}

export default function EstudiantePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white text-[#14284b] text-sm font-semibold">
          Cargando sala...
        </div>
      }
    >
      <ContenidoEstudiante />
    </Suspense>
  );
}
