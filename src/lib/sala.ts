"use client";

import { supabase } from "@/lib/supabase";

export type TipoPregunta = "nube" | "opcion";

export type PreguntaActiva = {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: string[];
  abierta: boolean;
  reseteadaEn?: number;
};

export type Respuesta = {
  id: string;
  nombre: string;
  valor: string;
  ts: number;
  slideId?: string;
};

export type SlidePregunta = {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: string[];
  abierta: boolean;
  respuestas: Respuesta[];
  reseteadaEn?: number;
};

export type PreguntaHistorial = {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: string[];
  respuestas: Respuesta[];
  cerradaEn: number;
};

export type Sala = {
  codigo: string;
  titulo: string;
  docenteId: string | null;
  creadaEn: number;
  pregunta: PreguntaActiva | null;
  respuestas: Respuesta[];
  historialPreguntas: PreguntaHistorial[];
  slides: SlidePregunta[];
  slideIndex: number;
};

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

function generarCodigoAleatorio(longitud = 4): string {
  let codigo = "";
  for (let i = 0; i < longitud; i++) {
    const idx = Math.floor(Math.random() * LETRAS.length);
    codigo += LETRAS[idx];
  }
  return codigo;
}

function extraerSlidesYActiva(
  rawPregunta: Record<string, unknown> | null,
  respuestasEnTabla: Respuesta[]
): {
  preguntaActual: PreguntaActiva | null;
  slides: SlidePregunta[];
  slideIndex: number;
  historialPreguntas: PreguntaHistorial[];
} {
  const historialPreguntas: PreguntaHistorial[] = Array.isArray(
    rawPregunta?._historial
  )
    ? (rawPregunta._historial as PreguntaHistorial[])
    : [];

  let slides: SlidePregunta[] = Array.isArray(rawPregunta?._slides)
    ? (rawPregunta._slides as SlidePregunta[]).map((s) => {
        const sId = String(
          s.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        );
        return {
          id: sId,
          tipo: (s.tipo as TipoPregunta) ?? "nube",
          enunciado: String(s.enunciado ?? ""),
          opciones: Array.isArray(s.opciones) ? (s.opciones as string[]) : [],
          abierta: s.abierta !== false,
          respuestas: Array.isArray(s.respuestas)
            ? (s.respuestas as Respuesta[]).map((r) => ({
                ...r,
                slideId: r.slideId ?? sId,
              }))
            : [],
          reseteadaEn:
            typeof s.reseteadaEn === "number" ? s.reseteadaEn : undefined,
        };
      })
    : [];

  let slideIndex =
    typeof rawPregunta?._slideIndex === "number" ? rawPregunta._slideIndex : -1;

  if (slides.length === 0 && rawPregunta && rawPregunta.enunciado) {
    const idUnico = String(rawPregunta.id ?? `${Date.now()}`);
    slides = [
      {
        id: idUnico,
        tipo: (rawPregunta.tipo as TipoPregunta) ?? "nube",
        enunciado: String(rawPregunta.enunciado ?? ""),
        opciones: Array.isArray(rawPregunta.opciones)
          ? (rawPregunta.opciones as string[])
          : [],
        abierta: Boolean(rawPregunta.abierta),
        respuestas: respuestasEnTabla.map((r) => ({ ...r, slideId: idUnico })),
        reseteadaEn:
          typeof rawPregunta.reseteadaEn === "number"
            ? rawPregunta.reseteadaEn
            : undefined,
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
        abierta: activa.abierta,
        reseteadaEn: rondaSlide,
      },
      slides,
      slideIndex,
      historialPreguntas,
    };
  }

  return {
    preguntaActual: null,
    slides: [],
    slideIndex: -1,
    historialPreguntas,
  };
}

function construirPayloadPregunta(
  preguntaActual: PreguntaActiva | null,
  slides: SlidePregunta[],
  slideIndex: number,
  historialPreguntas: PreguntaHistorial[]
) {
  return {
    ...(preguntaActual ?? {}),
    _slides: slides,
    _slideIndex: slideIndex,
    _historial: historialPreguntas,
  };
}

async function armarSalaCompleta(codigo: string): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  if (!codigoLimpio) return null;

  const { data: filaSala, error: errSala } = await supabase
    .from("salas")
    .select("codigo, titulo, docente_id, creada_en, pregunta")
    .eq("codigo", codigoLimpio)
    .maybeSingle();

  if (errSala || !filaSala) return null;

  const { data: filasResp } = await supabase
    .from("respuestas")
    .select("id, nombre, valor, creada_en")
    .eq("sala_codigo", codigoLimpio)
    .order("creada_en", { ascending: true });

  const respuestasTabla: Respuesta[] = (filasResp ?? []).map(
    (r: Record<string, unknown>) => ({
      id: String(r.id),
      nombre: String(r.nombre ?? "Estudiante"),
      valor: String(r.valor ?? ""),
      ts: r.creada_en ? new Date(String(r.creada_en)).getTime() : Date.now(),
    })
  );

  const rawPregunta =
    (filaSala.pregunta as Record<string, unknown> | null) ?? null;

  const { preguntaActual, slides, slideIndex, historialPreguntas } =
    extraerSlidesYActiva(rawPregunta, respuestasTabla);

  const activaSlide = slides[slideIndex];
  const respuestasActivas = activaSlide ? activaSlide.respuestas ?? [] : [];

  return {
    codigo: String(filaSala.codigo),
    titulo: String(filaSala.titulo ?? `Clase ${filaSala.codigo}`),
    docenteId: filaSala.docente_id ? String(filaSala.docente_id) : null,
    creadaEn: filaSala.creada_en
      ? new Date(String(filaSala.creada_en)).getTime()
      : Date.now(),
    pregunta: preguntaActual,
    respuestas: respuestasActivas,
    historialPreguntas,
    slides,
    slideIndex,
  };
}

export async function listarSalasDocente(docenteId: string): Promise<Sala[]> {
  const { data, error } = await supabase
    .from("salas")
    .select("codigo, titulo, docente_id, creada_en, pregunta")
    .eq("docente_id", docenteId)
    .order("creada_en", { ascending: false });

  if (error || !data) return [];

  return data.map((fila: Record<string, unknown>) => {
    const rawPregunta =
      (fila.pregunta as Record<string, unknown> | null) ?? null;
    const { preguntaActual, slides, slideIndex, historialPreguntas } =
      extraerSlidesYActiva(rawPregunta, []);

    return {
      codigo: String(fila.codigo),
      titulo: String(fila.titulo ?? `Clase ${fila.codigo}`),
      docenteId: fila.docente_id ? String(fila.docente_id) : null,
      creadaEn: fila.creada_en
        ? new Date(String(fila.creada_en)).getTime()
        : Date.now(),
      pregunta: preguntaActual,
      respuestas: [],
      historialPreguntas,
      slides,
      slideIndex,
    };
  });
}

export async function crearSala(
  titulo?: string,
  docenteId?: string
): Promise<Sala> {
  const tituloFinal = titulo?.trim() || "Clase sin título";
  const payloadInicial = construirPayloadPregunta(null, [], -1, []);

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
        docente_id: docenteId ?? null,
        pregunta: payloadInicial,
      });

      if (!error) {
        return {
          codigo,
          titulo: tituloFinal,
          docenteId: docenteId ?? null,
          creadaEn: Date.now(),
          pregunta: null,
          respuestas: [],
          historialPreguntas: [],
          slides: [],
          slideIndex: -1,
        };
      }
    }
  }

  const respaldo = generarCodigoAleatorio(4);
  await supabase.from("salas").upsert({
    codigo: respaldo,
    titulo: tituloFinal,
    docente_id: docenteId ?? null,
    pregunta: payloadInicial,
  });
  return {
    codigo: respaldo,
    titulo: tituloFinal,
    docenteId: docenteId ?? null,
    creadaEn: Date.now(),
    pregunta: null,
    respuestas: [],
    historialPreguntas: [],
    slides: [],
    slideIndex: -1,
  };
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
  opciones: string[] = []
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual || !enunciado.trim()) return null;

  const nuevoSlide: SlidePregunta = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tipo,
    enunciado: enunciado.trim(),
    opciones: tipo === "opcion" ? opciones : [],
    abierta: true,
    respuestas: [],
  };

  const slidesActualizados = [...actual.slides, nuevoSlide];
  const nuevoIndice = actual.slideIndex >= 0 ? actual.slideIndex : 0;
  const activa = slidesActualizados[nuevoIndice];

  const preguntaActiva: PreguntaActiva = {
    id: activa.id,
    tipo: activa.tipo,
    enunciado: activa.enunciado,
    opciones: activa.opciones,
    abierta: activa.abierta,
    reseteadaEn: activa.reseteadaEn,
  };

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActiva,
        slidesActualizados,
        nuevoIndice,
        actual.historialPreguntas
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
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
    idx === actual.slideIndex ? { ...s, respuestas: actual.respuestas } : s
  );

  const destino = slidesConRespaldo[nuevoIndice];

  const preguntaActiva: PreguntaActiva = {
    id: destino.id,
    tipo: destino.tipo,
    enunciado: destino.enunciado,
    opciones: destino.opciones,
    abierta: destino.abierta,
    reseteadaEn: destino.reseteadaEn,
  };

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActiva,
        slidesConRespaldo,
        nuevoIndice,
        actual.historialPreguntas
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    pregunta: preguntaActiva,
    respuestas: destino.respuestas ?? [],
    slides: slidesConRespaldo,
    slideIndex: nuevoIndice,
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
        pregunta: construirPayloadPregunta(null, [], -1, actual.historialPreguntas),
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
    abierta: destino.abierta,
    reseteadaEn: destino.reseteadaEn,
  };

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaActiva,
        restantes,
        nuevoIndice,
        actual.historialPreguntas
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
}

export async function lanzarPregunta(
  codigo: string,
  tipo: TipoPregunta,
  enunciado: string,
  opciones: string[] = []
): Promise<Sala | null> {
  const conSlide = await agregarSlide(codigo, tipo, enunciado, opciones);
  if (!conSlide) return null;
  return seleccionarSlide(codigo, conSlide.slides.length - 1);
}

export async function cerrarPregunta(codigo: string): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual?.pregunta) return actual;

  const cerrada: PreguntaActiva = {
    ...actual.pregunta,
    abierta: false,
  };

  const slidesActualizados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex
      ? { ...s, abierta: false, respuestas: actual.respuestas }
      : s
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        cerrada,
        slidesActualizados,
        actual.slideIndex,
        actual.historialPreguntas
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
}

export async function resetearRespuestas(codigo: string): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  if (!codigoLimpio) return null;

  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual) return null;

  const marcaReseteo = Date.now();
  await supabase.from("respuestas").delete().eq("sala_codigo", codigoLimpio);

  const preguntaReabierta: PreguntaActiva | null = actual.pregunta
    ? { ...actual.pregunta, abierta: true, reseteadaEn: marcaReseteo }
    : null;

  const slidesReseteados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex
      ? { ...s, abierta: true, respuestas: [], reseteadaEn: marcaReseteo }
      : s
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        preguntaReabierta,
        slidesReseteados,
        actual.slideIndex,
        actual.historialPreguntas
      ),
    })
    .eq("codigo", codigoLimpio);

  if (error) return null;

  return {
    ...actual,
    pregunta: preguntaReabierta,
    respuestas: [],
    slides: slidesReseteados,
  };
}

export async function enviarRespuesta(
  codigo: string,
  valor: string,
  nombre = "Estudiante"
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const limpia = valor.trim();
  if (!limpia) return null;

  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual?.pregunta || !actual.pregunta.abierta) return actual;

  const slideActiva = actual.slides[actual.slideIndex];
  const slideIdActual = slideActiva?.id ?? actual.pregunta.id;

  const nuevaRespuesta: Respuesta = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    nombre: nombre.trim() || "Estudiante",
    valor: limpia,
    ts: Date.now(),
    slideId: slideIdActual,
  };

  await supabase.from("respuestas").insert({
    sala_codigo: codigoLimpio,
    nombre: nuevaRespuesta.nombre,
    valor: limpia,
  });

  const respuestasDelSlide = [
    ...(slideActiva?.respuestas ?? actual.respuestas),
    nuevaRespuesta,
  ];

  const slidesActualizados = actual.slides.map((s, idx) =>
    idx === actual.slideIndex ? { ...s, respuestas: respuestasDelSlide } : s
  );

  const { error } = await supabase
    .from("salas")
    .update({
      pregunta: construirPayloadPregunta(
        actual.pregunta,
        slidesActualizados,
        actual.slideIndex,
        actual.historialPreguntas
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
    .channel(`sala-${codigoLimpio}`)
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
    .subscribe();

  return () => {
    activo = false;
    void supabase.removeChannel(canal);
  };
}
