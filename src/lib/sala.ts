"use client";

import { supabase } from "@/lib/supabase";
import type { TemaId } from "@/lib/temas";

export type TipoPregunta = "nube" | "opcion" | "test";
export type TipoVisualizacion = "barras" | "donut" | "nube";

export type ConfigPregunta = {
  visualizacion: TipoVisualizacion;
  respuestasMultiples: boolean;
  permitirComentarios: boolean;
  modoMetricas?: "ambos" | "conteo" | "porcentaje";
};

export const CONFIG_DEFECTO: ConfigPregunta = {
  visualizacion: "barras",
  respuestasMultiples: false,
  permitirComentarios: false,
};

export type PreguntaActiva = {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: string[];
  opcionesCorrectas?: string[];
  config?: ConfigPregunta;
  abierta: boolean;
  reseteadaEn?: number;
  palabrasOcultas?: string[];
  comentariosOcultos?: string[];
  revelarTest?: boolean;
};

export type Respuesta = {
  id: string;
  nombre: string;
  valor: string;
  valores?: string[];
  comentario?: string;
  ts: number;
  slideId?: string;
};

export type SlidePregunta = {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: string[];
  opcionesCorrectas?: string[];
  config?: ConfigPregunta;
  abierta: boolean;
  respuestas: Respuesta[];
  reseteadaEn?: number;
  palabrasOcultas?: string[];
  comentariosOcultos?: string[];
  revelarTest?: boolean;
};

export type PreguntaHistorial = {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: string[];
  opcionesCorrectas?: string[];
  config?: ConfigPregunta;
  respuestas: Respuesta[];
  cerradaEn: number;
};

export type Sala = {
  codigo: string;
  titulo: string;
  carpeta: string;
  docenteId: string | null;
  creadaEn: number;
  controlToken: string;
  tema: TemaId;
  pregunta: PreguntaActiva | null;
  respuestas: Respuesta[];
  historialPreguntas: PreguntaHistorial[];
  slides: SlidePregunta[];
  slideIndex: number;
  esperandoQr: boolean;
  participantesConectados: number;
};

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const SEPARADOR_COMENTARIO = " ||COMENTARIO|| ";
export const CARPETA_DEFECTO = "";

function generarCodigoAleatorio(longitud = 4): string {
  let codigo = "";
  for (let i = 0; i < longitud; i++) {
    const idx = Math.floor(Math.random() * LETRAS.length);
    codigo += LETRAS[idx];
  }
  return codigo;
}

function generarTokenControl(): string {
  return `${Math.random().toString(36).slice(2, 10)}${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

function normalizarTema(raw: unknown): TemaId {
  if (
    raw === "institucional" ||
    raw === "clinico" ||
    raw === "congreso" ||
    raw === "noche"
  ) {
    return raw;
  }
  return "institucional";
}

function normalizarCarpeta(raw: unknown): string {
  const txt = typeof raw === "string" ? raw.trim() : "";
  if (!txt || txt.toLowerCase() === "general") return "";
  return txt;
}

function normalizarListaStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => String(v ?? "").trim()).filter(Boolean);
}

function normalizarConfig(
  rawConfig: unknown,
  tipo: TipoPregunta
): ConfigPregunta {
  const obj =
    rawConfig && typeof rawConfig === "object"
      ? (rawConfig as Record<string, unknown>)
      : {};
  const visValida =
    obj.visualizacion === "barras" ||
    obj.visualizacion === "donut" ||
    obj.visualizacion === "nube"
      ? obj.visualizacion
      : tipo === "nube"
      ? "nube"
      : "barras";

  const modoValido =
    obj.modoMetricas === "ambos" ||
    obj.modoMetricas === "conteo" ||
    obj.modoMetricas === "porcentaje"
      ? obj.modoMetricas
      : undefined;

  return {
    visualizacion: visValida,
    respuestasMultiples: Boolean(obj.respuestasMultiples),
    permitirComentarios: Boolean(obj.permitirComentarios),
    ...(modoValido ? { modoMetricas: modoValido } : {}),
  };
}

function serializarValorConComentario(valor: string, comentario?: string): string {
  const limpio = valor.trim();
  const com = comentario?.trim();
  if (!com) return limpio;
  return `${limpio}${SEPARADOR_COMENTARIO}${com}`;
}

function deserializarValorDB(rawValor: string): {
  valor: string;
  comentario?: string;
} {
  if (rawValor.includes(SEPARADOR_COMENTARIO)) {
    const [parteValor, parteComentario] = rawValor.split(SEPARADOR_COMENTARIO);
    return {
      valor: (parteValor ?? "").trim(),
      comentario: (parteComentario ?? "").trim() || undefined,
    };
  }
  return { valor: rawValor.trim() };
}

function clonarRespuestasDeSlide(lista: unknown, slideId: string): Respuesta[] {
  if (!Array.isArray(lista)) return [];
  const limpias: Respuesta[] = [];

  for (const r of lista) {
    const item =
      r && typeof r === "object" ? (r as Record<string, unknown>) : {};
    if (typeof item.slideId !== "string" || item.slideId !== slideId) {
      continue;
    }

    limpias.push({
      id: String(
        item.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      ),
      nombre: String(item.nombre ?? "Estudiante"),
      valor: String(item.valor ?? ""),
      valores: Array.isArray(item.valores)
        ? item.valores.map((v) => String(v))
        : undefined,
      comentario:
        typeof item.comentario === "string" && item.comentario.trim()
          ? item.comentario
          : undefined,
      ts: typeof item.ts === "number" ? item.ts : Date.now(),
      slideId,
    });
  }

  return limpias;
}

function extraerSlidesYActiva(
  rawPregunta: Record<string, unknown> | null,
  respuestasEnTabla: Respuesta[]
): {
  preguntaActual: PreguntaActiva | null;
  slides: SlidePregunta[];
  slideIndex: number;
  historialPreguntas: PreguntaHistorial[];
  esperandoQr: boolean;
  controlToken: string;
  tema: TemaId;
} {
  const historialPreguntas: PreguntaHistorial[] = Array.isArray(
    rawPregunta?._historial
  )
    ? (rawPregunta._historial as PreguntaHistorial[])
    : [];

  const esperandoQr = Boolean(rawPregunta?._esperandoQr);
  const controlToken =
    typeof rawPregunta?._controlToken === "string" &&
    rawPregunta._controlToken.trim()
      ? rawPregunta._controlToken.trim()
      : "";
  const tema = normalizarTema(rawPregunta?._tema);

  let slides: SlidePregunta[] = Array.isArray(rawPregunta?._slides)
    ? (rawPregunta._slides as Record<string, unknown>[]).map((s) => {
        const sId = String(
          s.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        );
        const sTipo = (s.tipo as TipoPregunta) ?? "nube";
        return {
          id: sId,
          tipo: sTipo,
          enunciado: String(s.enunciado ?? ""),
          opciones: Array.isArray(s.opciones) ? (s.opciones as string[]) : [],
          opcionesCorrectas: Array.isArray(s.opcionesCorrectas)
            ? (s.opcionesCorrectas as string[])
            : [],
          config: normalizarConfig(s.config, sTipo),
          abierta: s.abierta !== false,
          respuestas: clonarRespuestasDeSlide(s.respuestas, sId),
          reseteadaEn:
            typeof s.reseteadaEn === "number" ? s.reseteadaEn : undefined,
          palabrasOcultas: normalizarListaStrings(s.palabrasOcultas),
          comentariosOcultos: normalizarListaStrings(s.comentariosOcultos),
          revelarTest: Boolean(s.revelarTest),
        };
      })
    : [];

  let slideIndex =
    typeof rawPregunta?._slideIndex === "number" ? rawPregunta._slideIndex : -1;

  if (slides.length === 0 && rawPregunta && rawPregunta.enunciado) {
    const idUnico = String(rawPregunta.id ?? `${Date.now()}`);
    const pTipo = (rawPregunta.tipo as TipoPregunta) ?? "nube";
    slides = [
      {
        id: idUnico,
        tipo: pTipo,
        enunciado: String(rawPregunta.enunciado ?? ""),
        opciones: Array.isArray(rawPregunta.opciones)
          ? (rawPregunta.opciones as string[])
          : [],
        opcionesCorrectas: Array.isArray(rawPregunta.opcionesCorrectas)
          ? (rawPregunta.opcionesCorrectas as string[])
          : [],
        config: normalizarConfig(rawPregunta.config, pTipo),
        abierta: Boolean(rawPregunta.abierta),
        respuestas: respuestasEnTabla.map((r) => ({ ...r, slideId: idUnico })),
        reseteadaEn:
          typeof rawPregunta.reseteadaEn === "number"
            ? rawPregunta.reseteadaEn
            : undefined,
        palabrasOcultas: normalizarListaStrings(rawPregunta.palabrasOcultas),
        comentariosOcultos: normalizarListaStrings(
          rawPregunta.comentariosOcultos
        ),
        revelarTest: Boolean(rawPregunta.revelarTest),
      },
    ];
    slideIndex = 0;
  }

  if (slides.length > 0) {
    if (slideIndex < 0 || slideIndex >= slides.length) {
      slideIndex = 0;
    }
    const activa = slides[slideIndex];
    const rondaGlobal =
      typeof rawPregunta?.reseteadaEn === "number"
        ? rawPregunta.reseteadaEn
        : undefined;
    const rondaSlide = activa.reseteadaEn ?? rondaGlobal;

    return {
      preguntaActual: {
        id: activa.id,
        tipo: activa.tipo,
        enunciado: activa.enunciado,
        opciones: activa.opciones,
        opcionesCorrectas: activa.opcionesCorrectas ?? [],
        config: normalizarConfig(activa.config, activa.tipo),
        abierta: activa.abierta,
        reseteadaEn: rondaSlide,
        palabrasOcultas: activa.palabrasOcultas ?? [],
        comentariosOcultos: activa.comentariosOcultos ?? [],
        revelarTest: Boolean(activa.revelarTest),
      },
      slides,
      slideIndex,
      historialPreguntas,
      esperandoQr,
      controlToken,
      tema,
    };
  }

  return {
    preguntaActual: null,
    slides: [],
    slideIndex: -1,
    historialPreguntas,
    esperandoQr,
    controlToken,
    tema,
  };
}

function construirPayloadPregunta(
  preguntaActual: PreguntaActiva | null,
  slides: SlidePregunta[],
  slideIndex: number,
  historialPreguntas: PreguntaHistorial[],
  esperandoQr = false,
  controlToken = "",
  tema: TemaId = "institucional"
) {
  return {
    ...(preguntaActual ?? {}),
    _slides: slides,
    _slideIndex: slideIndex,
    _historial: historialPreguntas,
    _esperandoQr: esperandoQr,
    _tema: tema,
    ...(controlToken ? { _controlToken: controlToken } : {}),
  };
}

async function armarSalaCompleta(codigo: string): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  if (!codigoLimpio) return null;

  const { data: filaSala, error: errSala } = await supabase
    .from("salas")
    .select("codigo, titulo, carpeta, docente_id, creada_en, pregunta")
    .eq("codigo", codigoLimpio)
    .maybeSingle();

  if (errSala || !filaSala) return null;

  const rawPregunta =
    (filaSala.pregunta as Record<string, unknown> | null) ?? null;

  const tieneSlidesGuardados =
    Array.isArray(rawPregunta?._slides) &&
    (rawPregunta._slides as unknown[]).length > 0;

  let respuestasTabla: Respuesta[] = [];
  if (!tieneSlidesGuardados) {
    const { data: filasResp } = await supabase
      .from("respuestas")
      .select("id, nombre, valor, creada_en")
      .eq("sala_codigo", codigoLimpio)
      .order("creada_en", { ascending: true });

    respuestasTabla = (filasResp ?? []).map((r: Record<string, unknown>) => {
      const parsed = deserializarValorDB(String(r.valor ?? ""));
      return {
        id: String(r.id),
        nombre: String(r.nombre ?? "Estudiante"),
        valor: parsed.valor,
        comentario: parsed.comentario,
        ts: r.creada_en ? new Date(String(r.creada_en)).getTime() : Date.now(),
      };
    });
  }

  const {
    preguntaActual,
    slides,
    slideIndex,
    historialPreguntas,
    esperandoQr,
    controlToken,
    tema,
  } = extraerSlidesYActiva(rawPregunta, respuestasTabla);

  const activaSlide = slides[slideIndex];
  const respuestasActivas = activaSlide
    ? clonarRespuestasDeSlide(activaSlide.respuestas, activaSlide.id)
    : [];

  return {
    codigo: String(filaSala.codigo),
    titulo: String(filaSala.titulo ?? `Clase ${filaSala.codigo}`),
    carpeta: normalizarCarpeta(filaSala.carpeta),
    docenteId: filaSala.docente_id ? String(filaSala.docente_id) : null,
    creadaEn: filaSala.creada_en
      ? new Date(String(filaSala.creada_en)).getTime()
      : Date.now(),
    controlToken,
    tema,
    pregunta: preguntaActual,
    respuestas: respuestasActivas,
    historialPreguntas,
    slides,
    slideIndex,
    esperandoQr,
    participantesConectados: 0,
  };
}

export async function cambiarTemaSala(
  codigo: string,
  nuevoTema: TemaId
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual) return null;

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        actual.pregunta,
        actual.slides,
        actual.slideIndex,
        actual.historialPreguntas,
        actual.esperandoQr,
        actual.controlToken,
        nuevoTema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return { ...actual, tema: nuevoTema };
}

export async function asegurarTokenControlSala(
  codigo: string
): Promise<string | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual) return null;

  if (actual.controlToken) {
    return actual.controlToken;
  }

  const nuevoToken = generarTokenControl();
  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        actual.pregunta,
        actual.slides,
        actual.slideIndex,
        actual.historialPreguntas,
        actual.esperandoQr,
        nuevoToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return nuevoToken;
}

export function conectarPresenciaSala(
  codigo: string,
  participanteId: string | null,
  onConteo?: (total: number) => void
): () => void {
  const codigoLimpio = codigo.trim().toUpperCase();
  if (!codigoLimpio) return () => {};

  const canal = supabase.channel(`presencia-${codigoLimpio}`, {
    config: {
      presence: {
        key: participanteId || `visor-${Math.random().toString(36).slice(2, 8)}`,
      },
    },
  });

  const actualizarConteo = () => {
    if (!onConteo) return;
    const estado = canal.presenceState();
    let totalEstudiantes = 0;
    for (const entradas of Object.values(estado)) {
      const lista = entradas as Array<{ rol?: string }>;
      if (lista.some((item) => item.rol === "estudiante")) {
        totalEstudiantes += 1;
      }
    }
    onConteo(totalEstudiantes);
  };

  canal
    .on("presence", { event: "sync" }, actualizarConteo)
    .on("presence", { event: "join" }, actualizarConteo)
    .on("presence", { event: "leave" }, actualizarConteo)
    .subscribe(async (status) => {
      if (status === "SUBSCRIBED" && participanteId) {
        await canal.track({
          rol: "estudiante",
          id: participanteId,
          ts: Date.now(),
        });
      }
    });

  return () => {
    void supabase.removeChannel(canal);
  };
}

export async function establecerEstadoQrSala(
  codigo: string,
  esperandoQr: boolean
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual) return null;

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        actual.pregunta,
        actual.slides,
        actual.slideIndex,
        actual.historialPreguntas,
        esperandoQr,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    esperandoQr,
  };
}

export async function listarSalasDocente(docenteId: string): Promise<Sala[]> {
  const { data, error } = await supabase
    .from("salas")
    .select("codigo, titulo, carpeta, docente_id, creada_en, pregunta")
    .eq("docente_id", docenteId)
    .order("creada_en", { ascending: false });

  if (error || !data) return [];

  return data.map((fila: Record<string, unknown>) => {
    const rawPregunta =
      (fila.pregunta as Record<string, unknown> | null) ?? null;
    const {
      preguntaActual,
      slides,
      slideIndex,
      historialPreguntas,
      esperandoQr,
      controlToken,
      tema,
    } = extraerSlidesYActiva(rawPregunta, []);

    return {
      codigo: String(fila.codigo),
      titulo: String(fila.titulo ?? `Clase ${fila.codigo}`),
      carpeta: normalizarCarpeta(fila.carpeta),
      docenteId: fila.docente_id ? String(fila.docente_id) : null,
      creadaEn: fila.creada_en
        ? new Date(String(fila.creada_en)).getTime()
        : Date.now(),
      controlToken,
      tema,
      pregunta: preguntaActual,
      respuestas: [],
      historialPreguntas,
      slides,
      slideIndex,
      esperandoQr,
      participantesConectados: 0,
    };
  });
}

export async function crearSala(
  titulo?: string,
  docenteId?: string,
  carpeta?: string
): Promise<Sala> {
  const tituloFinal = titulo?.trim() || "Clase sin título";
  const carpetaFinal = normalizarCarpeta(carpeta);
  const controlToken = generarTokenControl();
  const payloadInicial = construirPayloadPregunta(
    null,
    [],
    -1,
    [],
    false,
    controlToken,
    "institucional"
  );

  for (let intento = 0; intento < 8; intento++) {
    const codigo = generarCodigoAleatorio(4);
    const { data: existente } = await supabase
      .from("salas")
      .select("codigo")
      .eq("codigo", codigo)
      .maybeSingle();

    if (!existente) {
      const { error } = await supabase.from("salas").insert({
        codigo,
        titulo: tituloFinal,
        carpeta: carpetaFinal,
        docente_id: docenteId ?? null,
        pregunta: payloadInicial,
      });

      if (!error) {
        return {
          codigo,
          titulo: tituloFinal,
          carpeta: carpetaFinal,
          docenteId: docenteId ?? null,
          creadaEn: Date.now(),
          controlToken,
          tema: "institucional",
          pregunta: null,
          respuestas: [],
          historialPreguntas: [],
          slides: [],
          slideIndex: -1,
          esperandoQr: false,
          participantesConectados: 0,
        };
      }
    }
  }

  const respaldo = generarCodigoAleatorio(4);
  await supabase.from("salas").upsert({
    codigo: respaldo,
    titulo: tituloFinal,
    carpeta: carpetaFinal,
    docente_id: docenteId ?? null,
    pregunta: payloadInicial,
  });
  return {
    codigo: respaldo,
    titulo: tituloFinal,
    carpeta: carpetaFinal,
    docenteId: docenteId ?? null,
    creadaEn: Date.now(),
    controlToken,
    tema: "institucional",
    pregunta: null,
    respuestas: [],
    historialPreguntas: [],
    slides: [],
    slideIndex: -1,
    esperandoQr: false,
    participantesConectados: 0,
  };
}

export async function moverSalaACarpeta(
  codigo: string,
  nuevaCarpeta: string
): Promise<boolean> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const carpetaFinal = normalizarCarpeta(nuevaCarpeta);
  if (!codigoLimpio) return false;

  const { error } = await supabase
    .from("salas")
    .update({ carpeta: carpetaFinal })
    .eq("codigo", codigoLimpio);

  return !error;
}

export async function eliminarSala(codigo: string): Promise<boolean> {
  const codigoLimpio = codigo.trim().toUpperCase();
  if (!codigoLimpio) return false;

  await supabase.from("respuestas").delete().eq("sala_codigo", codigoLimpio);
  const { error } = await supabase
    .from("salas")
    .delete()
    .eq("codigo", codigoLimpio);

  return !error;
}

export async function leerSala(codigo: string): Promise<Sala | null> {
  return armarSalaCompleta(codigo);
}

export async function agregarSlide(
  codigo: string,
  tipo: TipoPregunta,
  enunciado: string,
  opciones: string[] = [],
  opcionesCorrectas: string[] = [],
  config: ConfigPregunta = CONFIG_DEFECTO
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual || !enunciado.trim()) return null;

  const tieneOpciones = tipo === "opcion" || tipo === "test";
  const configNormalizada = normalizarConfig(config, tipo);

  const nuevoSlide: SlidePregunta = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tipo,
    enunciado: enunciado.trim(),
    opciones: tieneOpciones ? opciones : [],
    opcionesCorrectas: tieneOpciones ? opcionesCorrectas : [],
    config: configNormalizada,
    abierta: true,
    respuestas: [],
    palabrasOcultas: [],
    comentariosOcultos: [],
    revelarTest: false,
  };

  const slidesActualizados = [...actual.slides, nuevoSlide];
  const nuevoIndice = actual.slideIndex >= 0 ? actual.slideIndex : 0;
  const activa = slidesActualizados[nuevoIndice];

  const preguntaActiva: PreguntaActiva = {
    id: activa.id,
    tipo: activa.tipo,
    enunciado: activa.enunciado,
    opciones: activa.opciones,
    opcionesCorrectas: activa.opcionesCorrectas ?? [],
    config: normalizarConfig(activa.config, activa.tipo),
    abierta: activa.abierta,
    reseteadaEn: activa.reseteadaEn,
    palabrasOcultas: activa.palabrasOcultas ?? [],
    comentariosOcultos: activa.comentariosOcultos ?? [],
    revelarTest: Boolean(activa.revelarTest),
  };

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActiva,
        slidesActualizados,
        nuevoIndice,
        actual.historialPreguntas,
        actual.esperandoQr,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
}

export async function editarSlideSala(
  codigo: string,
  indiceAEditar: number,
  datos: {
    tipo: TipoPregunta;
    enunciado: string;
    opciones: string[];
    opcionesCorrectas: string[];
    config: ConfigPregunta;
  }
): Promise<{ sala: Sala | null; errorMsg?: string }> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual) return { sala: null, errorMsg: "No se encontró la sala." };
  if (indiceAEditar < 0 || indiceAEditar >= actual.slides.length) {
    return { sala: actual, errorMsg: "Índice de pregunta fuera de rango." };
  }

  const tieneOpciones = datos.tipo === "opcion" || datos.tipo === "test";
  const configNormalizada = normalizarConfig(datos.config, datos.tipo);

  const slidesActualizados = actual.slides.map((s, idx) => {
    const respuestasPropias = clonarRespuestasDeSlide(s.respuestas, s.id);
    if (idx !== indiceAEditar) {
      return { ...s, respuestas: respuestasPropias };
    }
    const cambioDeTipo = s.tipo !== datos.tipo;
    return {
      ...s,
      tipo: datos.tipo,
      enunciado: datos.enunciado.trim(),
      opciones: tieneOpciones ? datos.opciones : [],
      opcionesCorrectas: datos.tipo === "test" ? datos.opcionesCorrectas : [],
      config: configNormalizada,
      respuestas: cambioDeTipo ? [] : respuestasPropias,
    };
  });

  const indiceActivo =
    actual.slideIndex >= 0 && actual.slideIndex < slidesActualizados.length
      ? actual.slideIndex
      : 0;
  const slideActiva = slidesActualizados[indiceActivo];

  const preguntaActiva: PreguntaActiva = {
    id: slideActiva.id,
    tipo: slideActiva.tipo,
    enunciado: slideActiva.enunciado,
    opciones: slideActiva.opciones,
    opcionesCorrectas: slideActiva.opcionesCorrectas ?? [],
    config: normalizarConfig(slideActiva.config, slideActiva.tipo),
    abierta: slideActiva.abierta,
    reseteadaEn: slideActiva.reseteadaEn,
    palabrasOcultas: slideActiva.palabrasOcultas ?? [],
    comentariosOcultos: slideActiva.comentariosOcultos ?? [],
    revelarTest: Boolean(slideActiva.revelarTest),
  };

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActiva,
        slidesActualizados,
        indiceActivo,
        actual.historialPreguntas,
        actual.esperandoQr,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) {
    return { sala: null, errorMsg: error.message };
  }

  const refrescada = await armarSalaCompleta(codigoLimpio);
  return { sala: refrescada };
}

export async function seleccionarSlide(
  codigo: string,
  nuevoIndice: number
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual || actual.slides.length === 0) return actual;
  if (nuevoIndice < 0 || nuevoIndice >= actual.slides.length) return actual;

  const slidesConRespaldo = actual.slides.map((s, idx) =>
    idx === actual.slideIndex
      ? {
          ...s,
          respuestas: clonarRespuestasDeSlide(actual.respuestas, s.id),
        }
      : { ...s, respuestas: clonarRespuestasDeSlide(s.respuestas, s.id) }
  );

  const destino = slidesConRespaldo[nuevoIndice];
  const respuestasDestino = clonarRespuestasDeSlide(
    destino.respuestas,
    destino.id
  );

  const preguntaActiva: PreguntaActiva = {
    id: destino.id,
    tipo: destino.tipo,
    enunciado: destino.enunciado,
    opciones: destino.opciones,
    opcionesCorrectas: destino.opcionesCorrectas ?? [],
    config: normalizarConfig(destino.config, destino.tipo),
    abierta: destino.abierta,
    reseteadaEn: destino.reseteadaEn,
    palabrasOcultas: destino.palabrasOcultas ?? [],
    comentariosOcultos: destino.comentariosOcultos ?? [],
    revelarTest: Boolean(destino.revelarTest),
  };

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActiva,
        slidesConRespaldo,
        nuevoIndice,
        actual.historialPreguntas,
        false,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    pregunta: preguntaActiva,
    respuestas: respuestasDestino,
    slides: slidesConRespaldo,
    slideIndex: nuevoIndice,
    esperandoQr: false,
  };
}

export async function eliminarSlide(
  codigo: string,
  indiceAEliminar: number
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual || indiceAEliminar < 0 || indiceAEliminar >= actual.slides.length) {
    return actual;
  }

  const restantes = actual.slides.filter((_, idx) => idx !== indiceAEliminar);

  if (restantes.length === 0) {
    const { error } = await supabase
      .from("salas")
      .update({
        pregunta: construirPayloadPregunta(
          null,
          [],
          -1,
          actual.historialPreguntas,
          actual.esperandoQr,
          actual.controlToken,
          actual.tema
        ),
      })
      .eq("codigo", codigoLimpio);
    if (error) return null;
    return armarSalaCompleta(codigoLimpio);
  }

  const nuevoIndice = Math.min(actual.slideIndex, restantes.length - 1);
  const destino = restantes[nuevoIndice];

  const preguntaActiva: PreguntaActiva = {
    id: destino.id,
    tipo: destino.tipo,
    enunciado: destino.enunciado,
    opciones: destino.opciones,
    opcionesCorrectas: destino.opcionesCorrectas ?? [],
    config: normalizarConfig(destino.config, destino.tipo),
    abierta: destino.abierta,
    reseteadaEn: destino.reseteadaEn,
    palabrasOcultas: destino.palabrasOcultas ?? [],
    comentariosOcultos: destino.comentariosOcultos ?? [],
    revelarTest: Boolean(destino.revelarTest),
  };

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActiva,
        restantes,
        nuevoIndice,
        actual.historialPreguntas,
        actual.esperandoQr,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
}

export async function reordenarSlides(
  codigo: string,
  origenIdx: number,
  destinoIdx: number
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual) return null;

  const total = actual.slides.length;
  if (
    origenIdx < 0 ||
    origenIdx >= total ||
    destinoIdx < 0 ||
    destinoIdx >= total ||
    origenIdx === destinoIdx
  ) {
    return actual;
  }

  const slidesNormalizados = actual.slides.map((s) => ({
    ...s,
    respuestas: clonarRespuestasDeSlide(s.respuestas, s.id),
  }));

  const copia = [...slidesNormalizados];
  const [movida] = copia.splice(origenIdx, 1);
  copia.splice(destinoIdx, 0, movida);

  let nuevoIndiceActivo = actual.slideIndex;
  if (actual.slideIndex === origenIdx) {
    nuevoIndiceActivo = destinoIdx;
  } else if (origenIdx < actual.slideIndex && destinoIdx >= actual.slideIndex) {
    nuevoIndiceActivo = actual.slideIndex - 1;
  } else if (origenIdx > actual.slideIndex && destinoIdx <= actual.slideIndex) {
    nuevoIndiceActivo = actual.slideIndex + 1;
  }

  if (nuevoIndiceActivo < 0 || nuevoIndiceActivo >= copia.length) {
    nuevoIndiceActivo = 0;
  }

  const activa = copia[nuevoIndiceActivo];
  const preguntaActiva: PreguntaActiva = {
    id: activa.id,
    tipo: activa.tipo,
    enunciado: activa.enunciado,
    opciones: activa.opciones,
    opcionesCorrectas: activa.opcionesCorrectas ?? [],
    config: normalizarConfig(activa.config, activa.tipo),
    abierta: activa.abierta,
    reseteadaEn: activa.reseteadaEn,
    palabrasOcultas: activa.palabrasOcultas ?? [],
    comentariosOcultos: activa.comentariosOcultos ?? [],
    revelarTest: Boolean(activa.revelarTest),
  };

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActiva,
        copia,
        nuevoIndiceActivo,
        actual.historialPreguntas,
        actual.esperandoQr,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    pregunta: preguntaActiva,
    respuestas: clonarRespuestasDeSlide(activa.respuestas, activa.id),
    slides: copia,
    slideIndex: nuevoIndiceActivo,
    esperandoQr: false,
  };
}

export async function lanzarPregunta(
  codigo: string,
  tipo: TipoPregunta,
  enunciado: string,
  opciones: string[] = [],
  opcionesCorrectas: string[] = [],
  config: ConfigPregunta = CONFIG_DEFECTO
): Promise<Sala | null> {
  const conSlide = await agregarSlide(
    codigo,
    tipo,
    enunciado,
    opciones,
    opcionesCorrectas,
    config
  );
  if (!conSlide) return null;
  return seleccionarSlide(codigo, conSlide.slides.length - 1);
}

export async function cerrarPregunta(codigo: string): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual?.pregunta) return actual;

  const revelarAuto = (actual.pregunta.opcionesCorrectas?.length ?? 0) > 0;
  const cerrada: PreguntaActiva = {
    ...actual.pregunta,
    abierta: false,
    revelarTest: revelarAuto ? true : actual.pregunta.revelarTest,
  };

  const slidesActualizados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex
      ? {
          ...s,
          abierta: false,
          revelarTest: revelarAuto ? true : s.revelarTest,
          respuestas: clonarRespuestasDeSlide(actual.respuestas, s.id),
        }
      : { ...s, respuestas: clonarRespuestasDeSlide(s.respuestas, s.id) }
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        cerrada,
        slidesActualizados,
        actual.slideIndex,
        actual.historialPreguntas,
        false,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
}

export async function alternarRevelarTestSala(
  codigo: string,
  revelar?: boolean
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual?.pregunta) return actual;

  const nuevoValor =
    typeof revelar === "boolean" ? revelar : !Boolean(actual.pregunta.revelarTest);

  const preguntaActualizada: PreguntaActiva = {
    ...actual.pregunta,
    revelarTest: nuevoValor,
  };

  const slidesActualizados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex ? { ...s, revelarTest: nuevoValor } : s
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActualizada,
        slidesActualizados,
        actual.slideIndex,
        actual.historialPreguntas,
        actual.esperandoQr,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    pregunta: preguntaActualizada,
    slides: slidesActualizados,
  };
}

export async function alternarPalabraOcultaSala(
  codigo: string,
  clavePalabra: string
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const clave = clavePalabra.trim().toLowerCase();
  if (!clave) return null;

  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual?.pregunta) return actual;

  const prevOcultas = actual.pregunta.palabrasOcultas ?? [];
  const existe = prevOcultas.includes(clave);
  const nuevasOcultas = existe
    ? prevOcultas.filter((p) => p !== clave)
    : [...prevOcultas, clave];

  const preguntaActualizada: PreguntaActiva = {
    ...actual.pregunta,
    palabrasOcultas: nuevasOcultas,
  };

  const slidesActualizados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex ? { ...s, palabrasOcultas: nuevasOcultas } : s
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActualizada,
        slidesActualizados,
        actual.slideIndex,
        actual.historialPreguntas,
        actual.esperandoQr,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    pregunta: preguntaActualizada,
    slides: slidesActualizados,
  };
}

export async function alternarComentarioOcultoSala(
  codigo: string,
  respuestaId: string
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const idLimpio = respuestaId.trim();
  if (!idLimpio) return null;

  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual?.pregunta) return actual;

  const prevOcultos = actual.pregunta.comentariosOcultos ?? [];
  const existe = prevOcultos.includes(idLimpio);
  const nuevosOcultos = existe
    ? prevOcultos.filter((id) => id !== idLimpio)
    : [...prevOcultos, idLimpio];

  const preguntaActualizada: PreguntaActiva = {
    ...actual.pregunta,
    comentariosOcultos: nuevosOcultos,
  };

  const slidesActualizados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex ? { ...s, comentariosOcultos: nuevosOcultos } : s
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActualizada,
        slidesActualizados,
        actual.slideIndex,
        actual.historialPreguntas,
        actual.esperandoQr,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    pregunta: preguntaActualizada,
    slides: slidesActualizados,
  };
}

export async function resetearRespuestas(codigo: string): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  if (!codigoLimpio) return null;

  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual) return null;

  await supabase.from("respuestas").delete().eq("sala_codigo", codigoLimpio);

  const marcaReseteo = Date.now();

  const preguntaReabierta: PreguntaActiva | null = actual.pregunta
    ? {
        ...actual.pregunta,
        abierta: true,
        reseteadaEn: marcaReseteo,
        palabrasOcultas: [],
        comentariosOcultos: [],
        revelarTest: false,
      }
    : null;

  const slidesReseteados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex
      ? {
          ...s,
          abierta: true,
          respuestas: [],
          reseteadaEn: marcaReseteo,
          palabrasOcultas: [],
          comentariosOcultos: [],
          revelarTest: false,
        }
      : { ...s, respuestas: clonarRespuestasDeSlide(s.respuestas, s.id) }
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaReabierta,
        slidesReseteados,
        actual.slideIndex,
        actual.historialPreguntas,
        false,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    pregunta: preguntaReabierta,
    respuestas: [],
    slides: slidesReseteados,
    esperandoQr: false,
  };
}

export async function enviarRespuesta(
  codigo: string,
  valor: string,
  nombre = "Estudiante",
  valoresSeleccionados?: string[],
  comentario?: string
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const limpia = valor.trim();
  const comentarioLimpio = comentario?.trim() || undefined;
  if (!limpia && (!valoresSeleccionados || valoresSeleccionados.length === 0)) {
    return null;
  }

  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual?.pregunta || !actual.pregunta.abierta || actual.esperandoQr) {
    return actual;
  }

  const slideActiva = actual.slides[actual.slideIndex];
  const slideIdActual = slideActiva?.id ?? actual.pregunta.id;

  const listaValores =
    valoresSeleccionados && valoresSeleccionados.length > 0
      ? valoresSeleccionados.map((v) => v.trim()).filter(Boolean)
      : [limpia];

  const nuevasRespuestas: Respuesta[] = listaValores.map((val, i) => ({
    id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
    nombre: nombre.trim() || "Estudiante",
    valor: val,
    valores: listaValores.length > 1 ? listaValores : undefined,
    comentario: i === 0 ? comentarioLimpio : undefined,
    ts: Date.now() + i,
    slideId: slideIdActual,
  }));

  for (let i = 0; i < listaValores.length; i++) {
    await supabase.from("respuestas").insert({
      sala_codigo: codigoLimpio,
      nombre: nombre.trim() || "Estudiante",
      valor: serializarValorConComentario(
        listaValores[i],
        i === 0 ? comentarioLimpio : undefined
      ),
    });
  }

  const baseSlide = clonarRespuestasDeSlide(
    slideActiva?.respuestas ?? actual.respuestas,
    slideIdActual
  );
  const respuestasDelSlide = [...baseSlide, ...nuevasRespuestas];

  const slidesActualizados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex
      ? { ...s, respuestas: respuestasDelSlide }
      : { ...s, respuestas: clonarRespuestasDeSlide(s.respuestas, s.id) }
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        actual.pregunta,
        slidesActualizados,
        actual.slideIndex,
        actual.historialPreguntas,
        false,
        actual.controlToken,
        actual.tema
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    respuestas: respuestasDelSlide,
    slides: slidesActualizados,
  };
}

export function suscribirSala(
  codigo: string,
  onCambio: (sala: Sala | null) => void
): () => void {
  const codigoLimpio = codigo.trim().toUpperCase();
  let activo = true;

  const refrescar = async () => {
    if (!activo) return;
    const actualizada = await armarSalaCompleta(codigoLimpio);
    if (activo) onCambio(actualizada);
  };

  const canal = supabase
    .channel(`sala-${codigoLimpio}-${Math.random().toString(36).slice(2, 6)}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "salas",
        filter: `codigo=eq.${codigoLimpio}`,
      },
      () => {
        void refrescar();
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "respuestas",
        filter: `sala_codigo=eq.${codigoLimpio}`,
      },
      () => {
        void refrescar();
      }
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        void refrescar();
      }
    });

  return () => {
    activo = false;
    void supabase.removeChannel(canal);
  };
}
