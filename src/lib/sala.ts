"use client";

import { supabase } from "@/lib/supabase";

export type TipoPregunta = "nube" | "opcion";

export type PreguntaActiva = {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: string[];
  abierta: boolean;
};

export type Respuesta = {
  id: string;
  nombre: string;
  valor: string;
  ts: number;
};

export type Sala = {
  codigo: string;
  creadaEn: number;
  pregunta: PreguntaActiva | null;
  respuestas: Respuesta[];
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

async function armarSalaCompleta(codigo: string): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  if (!codigoLimpio) return null;

  const { data: filaSala, error: errSala } = await supabase
    .from("salas")
    .select("codigo, creada_en, pregunta")
    .eq("codigo", codigoLimpio)
    .maybeSingle();

  if (errSala || !filaSala) return null;

  const { data: filasResp } = await supabase
    .from("respuestas")
    .select("id, nombre, valor, creada_en")
    .eq("sala_codigo", codigoLimpio)
    .order("creada_en", { ascending: true });

  const respuestas: Respuesta[] = (filasResp ?? []).map((r: Record<string, unknown>) => ({
    id: String(r.id),
    nombre: String(r.nombre ?? "Estudiante"),
    valor: String(r.valor ?? ""),
    ts: r.creada_en ? new Date(String(r.creada_en)).getTime() : Date.now(),
  }));

  return {
    codigo: String(filaSala.codigo),
    creadaEn: filaSala.creada_en
      ? new Date(String(filaSala.creada_en)).getTime()
      : Date.now(),
    pregunta: (filaSala.pregunta as PreguntaActiva | null) ?? null,
    respuestas,
  };
}

export async function crearSala(): Promise<Sala> {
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
        pregunta: null,
      });

      if (!error) {
        return {
          codigo,
          creadaEn: Date.now(),
          pregunta: null,
          respuestas: [],
        };
      }
    }
  }

  const respaldo = generarCodigoAleatorio(4);
  await supabase.from("salas").upsert({ codigo: respaldo, pregunta: null });
  return {
    codigo: respaldo,
    creadaEn: Date.now(),
    pregunta: null,
    respuestas: [],
  };
}

export async function leerSala(codigo: string): Promise<Sala | null> {
  return armarSalaCompleta(codigo);
}

export async function lanzarPregunta(
  codigo: string,
  tipo: TipoPregunta,
  enunciado: string,
  opciones: string[] = []
): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const pregunta: PreguntaActiva = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tipo,
    enunciado: enunciado.trim(),
    opciones: tipo === "opcion" ? opciones : [],
    abierta: true,
  };

  await supabase.from("respuestas").delete().eq("sala_codigo", codigoLimpio);

  const { error } = await supabase
    .from("salas")
    .upsert({ codigo: codigoLimpio, pregunta });

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
}

export async function cerrarPregunta(codigo: string): Promise<Sala | null> {
  const codigoLimpio = codigo.trim().toUpperCase();
  const actual = await armarSalaCompleta(codigoLimpio);
  if (!actual?.pregunta) return actual;

  const cerrada: PreguntaActiva = {
    ...actual.pregunta,
    abierta: false,
  };

  const { error } = await supabase
    .from("salas")
    .update({ pregunta: cerrada })
    .eq("codigo", codigoLimpio);

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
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

  const { error } = await supabase.from("respuestas").insert({
    sala_codigo: codigoLimpio,
    nombre: nombre.trim() || "Estudiante",
    valor: limpia,
  });

  if (error) return null;
  return armarSalaCompleta(codigoLimpio);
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

