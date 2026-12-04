"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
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
    const mapa = new Map<string, { texto: string; cantidad: number; oculta: boolean }>();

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
    setOcupado(true);
    try {
      if (sala.esperandoQr) return;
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

  if (cargando) {
    return (
      <main className="min-h-screen bg-[#0f172a] text-white flex items-center justify-center p-6">
        <p className="text-sm font-semibold text-slate-300">
          Conectando control remoto...
        </p>
      </main>
    );
  }

  if (!codigoParam || !sala || !autorizado) {
    return (
      <main className="min-h-screen bg-[#0f172a] text-white flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-3">
          <span className="inline-block px-3 py-1 rounded-full bg-rose-500/15 text-rose-400 text-xs font-extrabold uppercase tracking-wider">
            Acceso restringido
          </span>
          <h1 className="text-lg font-extrabold">Control remoto no válido</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            Escanea el código QR de <strong>Control remoto</strong> desde la pantalla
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
    <main className="min-h-screen bg-[#0f172a] text-white flex flex-col justify-between p-4 pb-6 select-none">
      {/* CABECERA COMPACTA */}
      <header className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-black tracking-widest uppercase px-2 py-0.5 rounded-md bg-[#7a1c2e] text-white">
              {sala.codigo}
            </span>
            <span className="text-xs font-bold text-slate-300 truncate">
              {limpiarTextoVisible(sala.titulo)}
            </span>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-extrabold shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          {conectadosVivo}
        </div>
      </header>

      {/* CUERPO CENTRAL: ESTADO + RESULTADOS + MODERACIÓN */}
      <section className="flex-1 my-4 space-y-4 overflow-y-auto">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-800 text-slate-300">
              {esQr
                ? "Pantalla QR de ingreso"
                : totalSlides > 0
                ? `Pregunta ${indiceActual + 1} de ${totalSlides}`
                : "Sin preguntas"}
            </span>

            {!esQr && sala.pregunta && (
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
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
            <div className="py-6 text-center space-y-1.5">
              <p className="text-base font-extrabold text-white">
                Mostrando QR en el proyector
              </p>
              <p className="text-xs text-slate-400">
                Pulsa <strong>Siguiente →</strong> cuando quieras pasar a la
                primera pregunta.
              </p>
            </div>
          ) : !sala.pregunta ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              Esta clase aún no tiene preguntas creadas.
            </p>
          ) : (
            <div className="space-y-3">
              <h1 className="text-base font-extrabold text-white leading-snug">
                {limpiarTextoVisible(sala.pregunta.enunciado)}
              </h1>

              {/* VISTA RÁPIDA DE BARRAS / TEST */}
              {sala.pregunta.tipo !== "nube" && (
                <div className="space-y-2 pt-1">
                  {conteoOpciones.map((op) => {
                    const pct =
                      totalVotos > 0 ? Math.round((op.votos / totalVotos) * 100) : 0;
                    const resaltar =
                      Boolean(sala.pregunta?.revelarTest) && op.esCorrecta;
                    return (
                      <div
                        key={op.opcion}
                        className={`rounded-xl border px-3 py-2 space-y-1 ${
                          resaltar
                            ? "border-emerald-500 bg-emerald-500/15"
                            : "border-slate-800 bg-slate-950/60"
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
                            className={`h-full rounded-full ${
                              resaltar ? "bg-emerald-400" : "bg-[#e11d48]"
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* MODERACIÓN EN VIVO DE NUBE DE PALABRAS */}
              {sala.pregunta.tipo === "nube" && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Toca una palabra para ocultarla en vivo
                    </span>
                  </div>

                  {palabrasAgrupadas.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3 text-center">
                      Esperando palabras de los estudiantes...
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {palabrasAgrupadas.map((p) => (
                        <button
                          key={p.clave}
                          type="button"
                          onClick={() =>
                            void alternarPalabraOcultaSala(sala.codigo, p.clave).then(
                              (res) => res && setSala(res)
                            )
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                            p.oculta
                              ? "bg-rose-950/50 border-rose-800/70 text-rose-300 line-through opacity-75"
                              : "bg-slate-800 border-slate-700 text-white active:scale-95"
                          }`}
                        >
                          <span>{p.texto}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/30">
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

              {/* MODERACIÓN EN VIVO DE COMENTARIOS */}
              {comentarios.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Comentarios ({comentarios.length}) · Toca para ocultar
                  </span>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {comentarios.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          void alternarComentarioOcultoSala(sala.codigo, c.id).then(
                            (res) => res && setSala(res)
                          )
                        }
                        className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition ${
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

        {/* ACCIONES RÁPIDAS DE DIAPOSITIVA */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={ocupado}
            onClick={() => void alternarQr()}
            className={`py-3 px-3 rounded-2xl border text-xs font-extrabold transition ${
              esQr
                ? "bg-amber-500 text-slate-950 border-amber-400"
                : "bg-slate-900 border-slate-800 text-slate-200 active:bg-slate-800"
            }`}
          >
            {esQr ? "Ocultar QR" : "Mostrar QR"}
          </button>

          {!esQr && sala.pregunta?.abierta ? (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void handleCerrarVotacion()}
              className="py-3 px-3 rounded-2xl bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-extrabold active:bg-rose-600/30 transition"
            >
              Cerrar votación
            </button>
          ) : !esQr && tieneClaveTest ? (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void handleRevelarTest()}
              className={`py-3 px-3 rounded-2xl border text-xs font-extrabold transition ${
                sala.pregunta?.revelarTest
                  ? "bg-emerald-500 text-slate-950 border-emerald-400"
                  : "bg-slate-900 border-slate-800 text-emerald-300"
              }`}
            >
              {sala.pregunta?.revelarTest ? "Ocultar respuesta" : "Revelar respuesta"}
            </button>
          ) : (
            <div className="py-3 px-3 rounded-2xl bg-slate-900/50 border border-slate-800/60 text-center text-[11px] font-semibold text-slate-500 flex items-center justify-center">
              Votación cerrada
            </div>
          )}
        </div>
      </section>

      {/* BOTONERA PRINCIPAL DE NAVEGACIÓN (PULGARES) */}
      <footer className="grid grid-cols-2 gap-3 pt-1">
        <button
          type="button"
          disabled={!puedeAnterior || ocupado}
          onClick={() => void irAnterior()}
          className="py-4 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] disabled:opacity-35 text-white font-extrabold text-base transition"
        >
          ← Anterior
        </button>

        <button
          type="button"
          disabled={!puedeSiguiente || ocupado}
          onClick={() => void irSiguiente()}
          className="py-4 px-4 rounded-2xl bg-[#7a1c2e] hover:bg-[#912237] active:scale-[0.98] disabled:opacity-35 text-white font-extrabold text-base transition shadow-lg shadow-[#7a1c2e]/30"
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
        <main className="min-h-screen bg-[#0f172a] text-white flex items-center justify-center">
          Cargando control...
        </main>
      }
    >
      <ControlRemotoContenido />
    </Suspense>
  );
}
