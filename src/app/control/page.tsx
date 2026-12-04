"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import {
  alternarComentarioOcultoSala,
  alternarPalabraOcultaSala,
  alternarRevelarTestSala,
  cerrarPregunta,
  conectarPresenciaSala,
  establecerEstadoQrSala,
  leerSala,
  seleccionarSlide,
  suscribirSala,
  type Sala,
} from "@/lib/sala";

function limpiarTextoVisible(texto: string): string {
  return texto
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]);([A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/g, "$1Ñ$2");
}

function ControlRemotoContenido() {
  const searchParams = useSearchParams();
  const codigoParam = (searchParams.get("sala") ?? "").trim().toUpperCase();
  const tokenParam = (searchParams.get("token") ?? "").trim();

  const [sala, setSala] = useState<Sala | null>(null);
  const [cargando, setCargando] = useState(true);
  const [conectadosVivo, setConectadosVivo] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!codigoParam) {
      setCargando(false);
      return;
    }

    let activo = true;
    leerSala(codigoParam).then((datos) => {
      if (activo) {
        setSala(datos);
        setCargando(false);
      }
    });

    const desconectarPresencia = conectarPresenciaSala(
      codigoParam,
      null,
      (total) => {
        if (activo) setConectadosVivo(total);
      }
    );

    const desuscribir = suscribirSala(codigoParam, (actualizada) => {
      if (activo && actualizada) {
        setSala(actualizada);
      }
    });

    return () => {
      activo = false;
      desconectarPresencia();
      desuscribir();
    };
  }, [codigoParam]);

  const autorizado = useMemo(() => {
    if (!sala) return false;
    if (!sala.controlToken) return false;
    return tokenParam.length > 0 && tokenParam === sala.controlToken;
  }, [sala, tokenParam]);

  const palabrasAgrupadas = useMemo(() => {
    if (!sala?.pregunta || sala.pregunta.tipo !== "nube") return [];
    const ocultasSet = new Set(sala.pregunta.palabrasOcultas ?? []);
    const mapa = new Map<
      string,
      { texto: string; cantidad: number; oculta: boolean }
    >();

    for (let i = sala.respuestas.length - 1; i >= 0; i--) {
      const limpio = limpiarTextoVisible(sala.respuestas[i].valor)
        .replace(/\s+/g, " ")
        .trim();
      if (!limpio) continue;
      const texto = limpio.charAt(0).toUpperCase() + limpio.slice(1);
      const clave = texto.toLowerCase();
      const prev = mapa.get(clave);
      if (!prev) {
        mapa.set(clave, {
          texto,
          cantidad: 1,
          oculta: ocultasSet.has(clave),
        });
      } else {
        prev.cantidad += 1;
      }
    }

    return Array.from(mapa.entries()).map(([clave, info]) => ({
      clave,
      ...info,
    }));
  }, [sala]);

  const comentarios = useMemo(() => {
    if (!sala?.respuestas) return [];
    const ocultosSet = new Set(sala.pregunta?.comentariosOcultos ?? []);
    return sala.respuestas
      .filter((r) => Boolean(r.comentario && r.comentario.trim()))
      .map((r) => ({
        ...r,
        oculto: ocultosSet.has(r.id),
      }));
  }, [sala]);

  const conteoOpciones = useMemo(() => {
    if (!sala?.pregunta || sala.pregunta.tipo === "nube") return [];
    const correctasSet = new Set(
      (sala.pregunta.opcionesCorrectas ?? []).map((c) => c.trim().toLowerCase())
    );
    const base = sala.pregunta.opciones.map((op) => ({
      opcion: limpiarTextoVisible(op),
      votos: 0,
      esCorrecta: correctasSet.has(op.trim().toLowerCase()),
    }));
    for (const r of sala.respuestas) {
      const hallado = base.find(
        (b) =>
          b.opcion.toLowerCase() ===
          limpiarTextoVisible(r.valor.trim()).toLowerCase()
      );
      if (hallado) hallado.votos += 1;
    }
    return base;
  }, [sala]);

  const irAnterior = useCallback(async () => {
    if (!sala || ocupado) return;
    if (sala.esperandoQr) return;
    setOcupado(true);
    try {
      if (sala.slideIndex <= 0) {
        const res = await establecerEstadoQrSala(sala.codigo, true);
        if (res) setSala(res);
      } else {
        const res = await seleccionarSlide(sala.codigo, sala.slideIndex - 1);
        if (res) setSala(res);
      }
    } finally {
      setOcupado(false);
    }
  }, [sala, ocupado]);

  const irSiguiente = useCallback(async () => {
    if (!sala || ocupado || sala.slides.length === 0) return;
    setOcupado(true);
    try {
      if (sala.esperandoQr) {
        const destino = sala.slideIndex >= 0 ? sala.slideIndex : 0;
        const res = await seleccionarSlide(sala.codigo, destino);
        if (res) setSala(res);
        return;
      }
      if (sala.slideIndex < sala.slides.length - 1) {
        const res = await seleccionarSlide(sala.codigo, sala.slideIndex + 1);
        if (res) setSala(res);
      }
    } finally {
      setOcupado(false);
    }
  }, [sala, ocupado]);

  const alternarQr = useCallback(async () => {
    if (!sala || ocupado) return;
    setOcupado(true);
    try {
      const res = await establecerEstadoQrSala(sala.codigo, !sala.esperandoQr);
      if (res) setSala(res);
    } finally {
      setOcupado(false);
    }
  }, [sala, ocupado]);

  const handleCerrarVotacion = useCallback(async () => {
    if (!sala || ocupado || !sala.pregunta?.abierta) return;
    setOcupado(true);
    try {
      const res = await cerrarPregunta(sala.codigo);
      if (res) setSala(res);
    } finally {
      setOcupado(false);
    }
  }, [sala, ocupado]);

  const handleRevelarTest = useCallback(async () => {
    if (!sala || ocupado) return;
    setOcupado(true);
    try {
      const res = await alternarRevelarTestSala(sala.codigo);
      if (res) setSala(res);
    } finally {
      setOcupado(false);
    }
  }, [sala, ocupado]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.targetTouches[0];
    if (!t) return;
    touchStartX.current = t.clientX;
    touchStartY.current = t.clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const t = e.changedTouches[0];
    if (!t) return;

    const deltaX = touchStartX.current - t.clientX;
    const deltaY = touchStartY.current - t.clientY;

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 48) {
      if (deltaX > 0) {
        void irSiguiente();
      } else {
        void irAnterior();
      }
    }

    touchStartX.current = null;
    touchStartY.current = null;
  };

  if (cargando) {
    return (
      <main className="h-[100dvh] bg-[#0b1120] text-white flex items-center justify-center p-6">
        <p className="text-sm font-semibold text-slate-300">
          Conectando control remoto...
        </p>
      </main>
    );
  }

  if (!codigoParam || !sala || !autorizado) {
    return (
      <main className="h-[100dvh] bg-[#0b1120] text-white flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-3">
          <span className="inline-block px-3 py-1 rounded-full bg-rose-500/15 text-rose-400 text-xs font-extrabold uppercase tracking-wider">
            Acceso restringido
          </span>
          <h1 className="text-lg font-extrabold">Control remoto no válido</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            Escanea el código QR de <strong>Control</strong> desde la pantalla
            docente de tu computadora para vincular tu teléfono.
          </p>
        </div>
      </main>
    );
  }

  const totalSlides = sala.slides.length;
  const indiceActual = sala.slideIndex;
  const esQr = sala.esperandoQr;
  const puedeAnterior = !esQr;
  const puedeSiguiente =
    totalSlides > 0 && (esQr || indiceActual < totalSlides - 1);
  const tieneClaveTest = (sala.pregunta?.opcionesCorrectas?.length ?? 0) > 0;
  const totalVotos = conteoOpciones.reduce((a, b) => a + b.votos, 0);

  return (
    <main className="h-[100dvh] w-full overflow-hidden bg-gradient-to-b from-[#0b1120] via-[#0f172a] to-[#090e1a] text-white flex flex-col justify-between px-3.5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] select-none">
      {/* CABECERA CON LOGO TRIXY MENTOR */}
      <header className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800/90 rounded-2xl px-3.5 py-2.5 shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white flex items-center justify-center p-1 shrink-0 shadow-2xs">
            <img
              src="/logo-trixy.png"
              alt="TRIXY MENTOR"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black tracking-widest uppercase px-1.5 py-0.5 rounded-md bg-[#7a1c2e] text-white">
                {sala.codigo}
              </span>
              <span className="text-[11px] font-extrabold tracking-wide text-slate-400 uppercase">
                TRIXY
              </span>
            </div>
            <p className="text-xs font-bold text-slate-200 truncate mt-0.5">
              {limpiarTextoVisible(sala.titulo)}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{conectadosVivo}</span>
        </div>
      </header>

      {/* ÁREA CENTRAL DESLIZABLE (GESTOS IZQUIERDA / DERECHA) */}
      <section
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 min-h-0 my-2.5 flex flex-col gap-2.5 touch-pan-y"
      >
        <div className="flex-1 min-h-0 bg-slate-900/95 border border-slate-800 rounded-3xl p-4 flex flex-col justify-between overflow-y-auto shadow-md">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-800 text-slate-300">
                {esQr
                  ? "QR de ingreso"
                  : totalSlides > 0
                  ? `Pregunta ${indiceActual + 1} de ${totalSlides}`
                  : "Sin preguntas"}
              </span>

              {!esQr && sala.pregunta && (
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                    sala.pregunta.abierta
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {sala.pregunta.abierta ? "En vivo" : "Cerrada"} ·{" "}
                  {sala.respuestas.length} resp.
                </span>
              )}
            </div>

            {esQr ? (
              <div className="py-8 text-center space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-[#7a1c2e]/20 border border-[#7a1c2e]/40 text-rose-300 flex items-center justify-center mx-auto text-xl font-black">
                  QR
                </div>
                <p className="text-base font-extrabold text-white">
                  Proyectando código de ingreso
                </p>
                <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
                  Desliza hacia la izquierda o pulsa{" "}
                  <strong className="text-white">Iniciar →</strong> para lanzar
                  la primera pregunta.
                </p>
              </div>
            ) : !sala.pregunta ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Esta clase aún no tiene preguntas creadas.
              </p>
            ) : (
              <div className="space-y-3">
                <h1 className="text-[15px] font-extrabold text-white leading-snug">
                  {limpiarTextoVisible(sala.pregunta.enunciado)}
                </h1>

                {sala.pregunta.tipo !== "nube" && (
                  <div className="space-y-1.5">
                    {conteoOpciones.map((op) => {
                      const pct =
                        totalVotos > 0
                          ? Math.round((op.votos / totalVotos) * 100)
                          : 0;
                      const resaltar =
                        Boolean(sala.pregunta?.revelarTest) && op.esCorrecta;
                      return (
                        <div
                          key={op.opcion}
                          className={`rounded-xl border px-3 py-2 space-y-1 ${
                            resaltar
                              ? "border-emerald-500 bg-emerald-500/15"
                              : "border-slate-800 bg-slate-950/70"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-200 truncate">
                              {resaltar ? "✓ " : ""}
                              {op.opcion}
                            </span>
                            <span className="font-black text-white tabular-nums shrink-0">
                              {pct}% ({op.votos})
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full rounded-full transition-all duration-300 ${
                                resaltar ? "bg-emerald-400" : "bg-[#e11d48]"
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {sala.pregunta.tipo === "nube" && (
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Toca una palabra para ocultarla en vivo
                    </span>

                    {palabrasAgrupadas.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        Esperando palabras de los estudiantes...
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {palabrasAgrupadas.map((p) => (
                          <button
                            key={p.clave}
                            type="button"
                            onClick={() =>
                              void alternarPalabraOcultaSala(
                                sala.codigo,
                                p.clave
                              ).then((res) => res && setSala(res))
                            }
                            className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                              p.oculta
                                ? "bg-rose-950/50 border-rose-800/70 text-rose-300 line-through opacity-75"
                                : "bg-slate-800/90 border-slate-700 text-white active:scale-95"
                            }`}
                          >
                            <span>{p.texto}</span>
                            <span className="text-[10px] px-1.5 rounded-full bg-black/30">
                              {p.cantidad}
                            </span>
                            <span className="text-[10px]">
                              {p.oculta ? "👁️‍🗨️" : "✕"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {comentarios.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-800">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Comentarios ({comentarios.length}) · Toca para ocultar
                    </span>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {comentarios.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            void alternarComentarioOcultoSala(
                              sala.codigo,
                              c.id
                            ).then((res) => res && setSala(res))
                          }
                          className={`w-full text-left px-2.5 py-1.5 rounded-xl border text-xs transition ${
                            c.oculto
                              ? "bg-rose-950/40 border-rose-800/60 text-rose-300 line-through opacity-70"
                              : "bg-slate-950/70 border-slate-800 text-slate-200"
                          }`}
                        >
                          “{limpiarTextoVisible(c.comentario ?? "")}”
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <p className="text-[10px] text-slate-500 text-center pt-2 shrink-0">
            ⇄ Desliza izquierda o derecha para cambiar diapositiva
          </p>
        </div>

        {/* ACCIONES SECUNDARIAS COMPACTAS */}
        <div className="grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            disabled={ocupado}
            onClick={() => void alternarQr()}
            className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition ${
              esQr
                ? "bg-amber-400 text-slate-950 border-amber-300"
                : "bg-slate-900/90 border-slate-800 text-slate-200 active:bg-slate-800"
            }`}
          >
            {esQr ? "Ocultar QR" : "Mostrar QR"}
          </button>

          {!esQr && sala.pregunta?.abierta ? (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void handleCerrarVotacion()}
              className="py-2.5 px-3 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-extrabold active:bg-rose-600/30 transition"
            >
              Cerrar votación
            </button>
          ) : !esQr && tieneClaveTest ? (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void handleRevelarTest()}
              className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition ${
                sala.pregunta?.revelarTest
                  ? "bg-emerald-400 text-slate-950 border-emerald-300"
                  : "bg-slate-900/90 border-slate-800 text-emerald-300"
              }`}
            >
              {sala.pregunta?.revelarTest
                ? "Ocultar respuesta"
                : "Revelar respuesta"}
            </button>
          ) : (
            <div className="py-2.5 px-3 rounded-xl bg-slate-900/50 border border-slate-800/60 text-center text-[11px] font-semibold text-slate-500 flex items-center justify-center">
              Votación cerrada
            </div>
          )}
        </div>
      </section>

      {/* DOCK INFERIOR FIJO: ANTERIOR · INDICADOR · SIGUIENTE */}
      <footer className="bg-slate-900/95 border border-slate-800 rounded-2xl p-1.5 flex items-center justify-between gap-2 shrink-0 shadow-lg">
        <button
          type="button"
          disabled={!puedeAnterior || ocupado}
          onClick={() => void irAnterior()}
          className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.97] disabled:opacity-30 text-white font-extrabold text-xs transition shrink-0"
        >
          ← Anterior
        </button>

        <div className="flex items-center justify-center gap-1.5 overflow-hidden px-1">
          {totalSlides > 0 && totalSlides <= 8 ? (
            sala.slides.map((s, idx) => {
              const activo = !esQr && idx === indiceActual;
              return (
                <span
                  key={s.id}
                  className={`h-1.5 rounded-full transition-all ${
                    activo
                      ? "w-4 bg-[#e11d48]"
                      : "w-1.5 bg-slate-700"
                  }`}
                />
              );
            })
          ) : (
            <span className="text-[11px] font-bold text-slate-400 tabular-nums">
              {esQr ? "QR" : `${indiceActual + 1} / ${totalSlides}`}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!puedeSiguiente || ocupado}
          onClick={() => void irSiguiente()}
          className="px-4 py-2.5 rounded-xl bg-[#7a1c2e] hover:bg-[#912237] active:scale-[0.97] disabled:opacity-30 text-white font-extrabold text-xs transition shadow-md shadow-[#7a1c2e]/30 shrink-0"
        >
          {esQr ? "Iniciar →" : "Siguiente →"}
        </button>
      </footer>
    </main>
  );
}

export default function ControlRemotoPage() {
  return (
    <Suspense
      fallback={
        <main className="h-[100dvh] bg-[#0b1120] text-white flex items-center justify-center">
          Cargando control...
        </main>
      }
    >
      <ControlRemotoContenido />
    </Suspense>
  );
}
