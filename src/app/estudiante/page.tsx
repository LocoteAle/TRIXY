"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  conectarPresenciaSala,
  enviarRespuesta,
  leerSala,
  suscribirSala,
  type Sala,
} from "@/lib/sala";

function limpiarClavesPregunta(salaCodigo: string, preguntaId: string) {
  const prefijo = `trixy_resp_${salaCodigo}_${preguntaId}`;
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const clave = localStorage.key(i);
    if (clave && clave.startsWith(prefijo)) {
      localStorage.removeItem(clave);
    }
  }
}

function obtenerParticipanteId(): string {
  if (typeof window === "undefined") return "est-ssr";
  const clave = "trixy_participante_id";
  let existente = sessionStorage.getItem(clave);
  if (!existente) {
    existente = `est-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(clave, existente);
  }
  return existente;
}

function evaluarAcierto(
  respuestasElegidas: string[],
  opcionesCorrectas?: string[]
): boolean | null {
  if (!opcionesCorrectas || opcionesCorrectas.length === 0) return null;
  const elegidasNorm = respuestasElegidas
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  if (elegidasNorm.length === 0) return null;

  const correctasSet = new Set(
    opcionesCorrectas.map((c) => c.trim().toLowerCase())
  );

  if (elegidasNorm.length > 1) {
    return (
      elegidasNorm.length === correctasSet.size &&
      elegidasNorm.every((item) => correctasSet.has(item))
    );
  }

  return correctasSet.has(elegidasNorm[0]);
}

function ContenidoEstudiante() {
  const searchParams = useSearchParams();
  const salaParam = (searchParams.get("sala") ?? "").trim().toUpperCase();

  const [codigoInput, setCodigoInput] = useState(salaParam);
  const [salaActiva, setSalaActiva] = useState<string>(salaParam);
  const [sala, setSala] = useState<Sala | null>(null);
  const [cargando, setCargando] = useState(Boolean(salaParam));
  const [sincronizando, setSincronizando] = useState(false);
  const [errorSala, setErrorSala] = useState("");
  const [respuestaTexto, setRespuestaTexto] = useState("");
  const [seleccionadas, setSeleccionadas] = useState<string[]>([]);
  const [comentarioTexto, setComentarioTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [yaRespondio, setYaRespondio] = useState(false);
  const [respuestaGuardada, setRespuestaGuardada] = useState("");
  const [listaGuardada, setListaGuardada] = useState<string[]>([]);

  const refrescarSalaManual = useCallback(async () => {
    if (!salaActiva) return;
    setSincronizando(true);
    try {
      const datos = await leerSala(salaActiva);
      if (datos) {
        setSala(datos);
        setErrorSala("");
      }
    } finally {
      setSincronizando(false);
    }
  }, [salaActiva]);

  useEffect(() => {
    if (!salaActiva) {
      setSala(null);
      setCargando(false);
      return;
    }

    let cancelado = false;
    setCargando(true);
    setErrorSala("");
    const participanteId = obtenerParticipanteId();

    const cargar = async (mostrarCarga = false) => {
      if (mostrarCarga && !cancelado) setCargando(true);
      const datos = await leerSala(salaActiva);
      if (cancelado) return;
      if (!datos) {
        setSala(null);
        setErrorSala(`No se encontró la sala "${salaActiva}".`);
      } else {
        setSala(datos);
        setErrorSala("");
      }
      setCargando(false);
    };

    void cargar(true);

    // Presencia en memoria (no escribe en la tabla salas)
    const desconectarPresencia = conectarPresenciaSala(
      salaActiva,
      participanteId
    );

    // Suscripción en tiempo real a cambios de pregunta/slide
    const desuscribir = suscribirSala(salaActiva, (actualizada) => {
      if (!cancelado && actualizada) {
        setSala(actualizada);
        setErrorSala("");
      }
    });

    // Respaldo de sincronización suave (solo lectura)
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void cargar(false);
      }
    }, 3000);

    // Sincronización inmediata al desbloquear el celular o volver a la pestaña
    const alVolverVisible = () => {
      if (document.visibilityState === "visible") {
        void cargar(false);
      }
    };
    const alEnfocar = () => {
      void cargar(false);
    };

    document.addEventListener("visibilitychange", alVolverVisible);
    window.addEventListener("focus", alEnfocar);

    return () => {
      cancelado = true;
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alVolverVisible);
      window.removeEventListener("focus", alEnfocar);
      desconectarPresencia();
      desuscribir();
    };
  }, [salaActiva]);

  useEffect(() => {
    const preguntaId = sala?.pregunta?.id;
    if (!salaActiva || !preguntaId || sala?.esperandoQr) {
      setYaRespondio(false);
      setRespuestaGuardada("");
      setListaGuardada([]);
      setSeleccionadas([]);
      setComentarioTexto("");
      return;
    }

    const rondaId = sala?.pregunta?.reseteadaEn ?? 0;
    const claveActual = `trixy_resp_${salaActiva}_${preguntaId}_${rondaId}`;

    if (sala.respuestas.length === 0) {
      limpiarClavesPregunta(salaActiva, preguntaId);
      setYaRespondio(false);
      setRespuestaGuardada("");
      setListaGuardada([]);
      setRespuestaTexto("");
      setSeleccionadas([]);
      setComentarioTexto("");
      return;
    }

    const guardada = localStorage.getItem(claveActual);
    if (guardada !== null) {
      setYaRespondio(true);
      setRespuestaGuardada(guardada);
      try {
        const parsed = JSON.parse(
          localStorage.getItem(`${claveActual}_lista`) ?? "[]"
        );
        setListaGuardada(
          Array.isArray(parsed) && parsed.length > 0 ? parsed : [guardada]
        );
      } catch {
        setListaGuardada([guardada]);
      }
    } else {
      setYaRespondio(false);
      setRespuestaGuardada("");
      setListaGuardada([]);
      setRespuestaTexto("");
      setSeleccionadas([]);
      setComentarioTexto("");
    }
  }, [
    salaActiva,
    sala?.esperandoQr,
    sala?.pregunta?.id,
    sala?.pregunta?.reseteadaEn,
    sala?.respuestas.length,
  ]);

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

  const alternarSeleccionMultiple = (opcion: string) => {
    setSeleccionadas((prev) =>
      prev.includes(opcion)
        ? prev.filter((item) => item !== opcion)
        : [...prev, opcion]
    );
  };

  const handleEnviar = async (
    valorAEnviar: string,
    listaMultiple?: string[]
  ) => {
    const preguntaId = sala?.pregunta?.id;
    const tieneLista = listaMultiple && listaMultiple.length > 0;
    if (
      !salaActiva ||
      !preguntaId ||
      (!valorAEnviar.trim() && !tieneLista) ||
      enviando ||
      yaRespondio ||
      sala?.esperandoQr
    ) {
      return;
    }

    const rondaId = sala?.pregunta?.reseteadaEn ?? 0;
    const listaFinal = tieneLista
      ? listaMultiple.map((v) => v.trim()).filter(Boolean)
      : [valorAEnviar.trim()];
    const resumenVisible = listaFinal.join(", ");

    setEnviando(true);
    const actualizada = await enviarRespuesta(
      salaActiva,
      listaFinal[0],
      "Estudiante",
      tieneLista ? listaFinal : undefined,
      comentarioTexto
    );
    setEnviando(false);

    if (actualizada) {
      const clave = `trixy_resp_${salaActiva}_${preguntaId}_${rondaId}`;
      localStorage.setItem(clave, resumenVisible);
      localStorage.setItem(`${clave}_lista`, JSON.stringify(listaFinal));
      setSala(actualizada);
      setRespuestaTexto("");
      setSeleccionadas([]);
      setComentarioTexto("");
      setRespuestaGuardada(resumenVisible);
      setListaGuardada(listaFinal);
      setYaRespondio(true);
    }
  };

  const permiteComentarios = Boolean(sala?.pregunta?.config?.permitirComentarios);
  const permiteMultiples = Boolean(sala?.pregunta?.config?.respuestasMultiples);

  const resultadoAcierto = useMemo(() => {
    if (!yaRespondio || !sala?.pregunta) return null;
    return evaluarAcierto(
      listaGuardada.length > 0 ? listaGuardada : [respuestaGuardada],
      sala.pregunta.opcionesCorrectas
    );
  }, [yaRespondio, sala?.pregunta, listaGuardada, respuestaGuardada]);

  return (
    <main className="min-h-screen bg-white text-[#14284b] flex flex-col justify-between">
      <header className="w-full max-w-xl mx-auto px-5 pt-4 pb-3 border-b border-slate-100 space-y-2.5">
        <div className="flex justify-center">
          <Link href="/" className="inline-flex items-center justify-center">
            <img
              src="/logo-trixy.png"
              alt="TRIXY MENTOR"
              className="h-20 sm:h-24 w-auto object-contain mix-blend-multiply"
            />
          </Link>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-slate-50">
          {salaActiva && !errorSala ? (
            <>
              <span className="text-xs font-extrabold tracking-widest uppercase px-3 py-1 rounded-lg bg-[#14284b]/10 text-[#14284b]">
                Sala {salaActiva}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={sincronizando}
                  onClick={() => void refrescarSalaManual()}
                  className="text-xs font-semibold text-[#14284b] hover:text-[#7a1c2e] px-2 py-1"
                >
                  {sincronizando ? "Sincronizando..." : "Actualizar"}
                </button>
                <button
                  type="button"
                  onClick={handleCambiarSala}
                  className="text-xs font-semibold text-slate-600 hover:text-[#7a1c2e] px-2 py-1"
                >
                  Salir
                </button>
              </div>
            </>
          ) : (
            <Link
              href="/"
              className="text-xs font-semibold text-slate-600 hover:text-[#14284b] ml-auto"
            >
              Inicio
            </Link>
          )}
        </div>
      </header>

      <section className="w-full max-w-xl mx-auto px-5 pt-5 pb-8 flex-1 flex flex-col justify-start">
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
        ) : sala?.esperandoQr ? (
          <div className="bg-slate-50 p-8 rounded-2xl border border-slate-200 text-center space-y-3">
            <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#14284b]/10 text-[#14284b]">
              {sala?.titulo || `Sala ${salaActiva}`}
            </span>
            <h2 className="text-xl font-extrabold text-[#14284b]">
              ¡Ya estás dentro de la clase!
            </h2>
            <p className="text-sm text-slate-600 max-w-sm mx-auto">
              El docente está en la pantalla de ingreso. Espera a que inicie las preguntas.
            </p>
            <div className="pt-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#7a1c2e]">
              <span className="w-2 h-2 rounded-full bg-[#7a1c2e] animate-pulse" />
              Esperando al docente...
            </div>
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
              Espera a que el docente muestre la pregunta o las preguntas.
            </p>
            <div className="pt-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#7a1c2e]">
              <span className="w-2 h-2 rounded-full bg-[#7a1c2e] animate-pulse" />
              Esperando al docente...
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {sala.titulo && (
              <div className="text-center">
                <span className="text-xs font-semibold text-slate-500">
                  {sala.titulo}
                </span>
              </div>
            )}

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <span className="text-xs font-bold uppercase tracking-wider text-[#7a1c2e]">
                  {sala.pregunta.tipo === "nube"
                    ? "Nube de Palabras"
                    : sala.pregunta.tipo === "test"
                    ? "Tipo Test"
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

              <h2 className="text-xl font-extrabold text-[#14284b] leading-snug">
                {sala.pregunta.enunciado}
              </h2>

              {yaRespondio ? (
                resultadoAcierto === true ? (
                  <div className="rounded-xl bg-emerald-50 border-2 border-emerald-500 p-5 space-y-2 text-center">
                    <div className="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto font-black text-xl shadow-xs">
                      ✓
                    </div>
                    <p className="text-base font-extrabold text-emerald-800">
                      ¡Respuesta correcta!
                    </p>
                    {respuestaGuardada && (
                      <p className="text-xs text-emerald-900">
                        Elegiste:{" "}
                        <span className="font-bold">“{respuestaGuardada}”</span>
                      </p>
                    )}
                    <p className="text-xs text-emerald-700/90 pt-1">
                      Espera a que el docente proyecte los resultados o pase a la siguiente pregunta.
                    </p>
                  </div>
                ) : resultadoAcierto === false ? (
                  <div className="rounded-xl bg-rose-50 border-2 border-rose-500 p-5 space-y-2 text-center">
                    <div className="w-11 h-11 rounded-full bg-rose-600 text-white flex items-center justify-center mx-auto font-black text-xl shadow-xs">
                      ×
                    </div>
                    <p className="text-base font-extrabold text-rose-800">
                      Respuesta incorrecta
                    </p>
                    {respuestaGuardada && (
                      <p className="text-xs text-rose-900">
                        Elegiste:{" "}
                        <span className="font-bold">“{respuestaGuardada}”</span>
                      </p>
                    )}
                    {sala.pregunta.opcionesCorrectas &&
                      sala.pregunta.opcionesCorrectas.length > 0 && (
                        <p className="text-xs font-semibold text-emerald-800 bg-white/90 border border-emerald-200 rounded-lg px-3 py-1.5 inline-block">
                          Correcta:{" "}
                          <span className="font-extrabold">
                            {sala.pregunta.opcionesCorrectas.join(", ")}
                          </span>
                        </p>
                      )}
                    <p className="text-xs text-rose-700/90 pt-1">
                      Espera a que el docente continúe con la clase.
                    </p>
                  </div>
                ) : (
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
                )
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
                  {permiteComentarios && (
                    <input
                      type="text"
                      value={comentarioTexto}
                      onChange={(e) => setComentarioTexto(e.target.value)}
                      placeholder="Comentario opcional para explicar tu respuesta..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs text-[#14284b] focus:bg-white focus:outline-none focus:border-[#7a1c2e] transition"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={enviando || !respuestaTexto.trim()}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#7a1c2e] hover:bg-[#5e1322] text-white text-sm font-bold transition disabled:opacity-50"
                  >
                    {enviando ? "Enviando..." : "Enviar respuesta"}
                  </button>
                </form>
              ) : permiteMultiples ? (
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-indigo-700">
                    Selecciona una o más opciones y luego envía tu respuesta:
                  </p>
                  <div className="space-y-2.5">
                    {sala.pregunta.opciones.map((op, index) => {
                      const letra = String.fromCharCode(65 + index);
                      const marcada = seleccionadas.includes(op);
                      return (
                        <button
                          key={op}
                          type="button"
                          disabled={enviando}
                          onClick={() => alternarSeleccionMultiple(op)}
                          className={`w-full text-left py-3 px-4 rounded-xl border-2 text-sm font-semibold text-[#14284b] flex items-center justify-between gap-3 transition disabled:opacity-50 ${
                            marcada
                              ? "border-[#7a1c2e] bg-[#7a1c2e]/5"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 transition ${
                                marcada
                                  ? "bg-[#7a1c2e] text-white"
                                  : "bg-[#14284b]/10 text-[#14284b]"
                              }`}
                            >
                              {letra}
                            </span>
                            <span>{op}</span>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center text-xs font-black shrink-0 ${
                              marcada
                                ? "bg-[#7a1c2e] border-[#7a1c2e] text-white"
                                : "border-slate-300 text-transparent"
                            }`}
                          >
                            ✓
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {permiteComentarios && (
                    <input
                      type="text"
                      value={comentarioTexto}
                      onChange={(e) => setComentarioTexto(e.target.value)}
                      placeholder="Comentario opcional para explicar tu elección..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs text-[#14284b] focus:bg-white focus:outline-none focus:border-[#7a1c2e] transition"
                    />
                  )}

                  <button
                    type="button"
                    disabled={enviando || seleccionadas.length === 0}
                    onClick={() => void handleEnviar("", seleccionadas)}
                    className="w-full py-3.5 px-4 rounded-xl bg-[#7a1c2e] hover:bg-[#5e1322] text-white text-sm font-bold transition disabled:opacity-50"
                  >
                    {enviando
                      ? "Enviando..."
                      : `Enviar respuestas (${seleccionadas.length})`}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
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

                  {permiteComentarios && (
                    <input
                      type="text"
                      value={comentarioTexto}
                      onChange={(e) => setComentarioTexto(e.target.value)}
                      placeholder="Comentario opcional (se enviará al elegir una opción)..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs text-[#14284b] focus:bg-white focus:outline-none focus:border-[#7a1c2e] transition"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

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
