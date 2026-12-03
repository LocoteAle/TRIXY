"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  agregarSlide,
  cerrarPregunta,
  CONFIG_DEFECTO,
  crearSala,
  editarSlideSala,
  eliminarSala,
  eliminarSlide,
  establecerEstadoQrSala,
  leerSala,
  listarSalasDocente,
  resetearRespuestas,
  seleccionarSlide,
  suscribirSala,
  type ConfigPregunta,
  type Sala,
  type TipoPregunta,
  type TipoVisualizacion,
} from "@/lib/sala";

type BorradorEleccion = {
  id: string;
  texto: string;
  correcta: boolean;
};

type ModoMetricas = "ambos" | "conteo" | "porcentaje";

interface ReconocimientoVozInstancia {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((evento: {
    resultIndex: number;
    results: ArrayLike<{
      isFinal: boolean;
      0: { transcript: string };
    }>;
  }) => void) | null;
  onerror: ((evento: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type ConstructorReconocimientoVoz = new () => ReconocimientoVozInstancia;

const PALETA_DONUT = [
  "#7a1c2e",
  "#14284b",
  "#2563eb",
  "#0d9488",
  "#d97706",
  "#7c3aed",
];

function limpiarTextoVisible(texto: string): string {
  return texto
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]);([A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/g, "$1Ñ$2");
}

function crearEleccionesIniciales(conCorrectaPorDefecto = false): BorradorEleccion[] {
  return [
    { id: "el-1", texto: "", correcta: conCorrectaPorDefecto },
    { id: "el-2", texto: "", correcta: false },
  ];
}

function IconoMicrofono({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10v1a7 7 0 0 0 14 0v-1" />
      <line x1="12" y1="18" x2="12" y2="22" />
      <line x1="8" y1="22" x2="16" y2="22" />
    </svg>
  );
}

export default function DocentePage() {
  // Autenticación
  const [usuario, setUsuario] = useState<User | null>(null);
  const [verificandoAuth, setVerificandoAuth] = useState(true);
  const [modoRegistro, setModoRegistro] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorAuth, setErrorAuth] = useState("");
  const [mensajeAuth, setMensajeAuth] = useState("");
  const [enviandoAuth, setEnviandoAuth] = useState(false);

  // Historial de clases
  const [historial, setHistorial] = useState<Sala[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [tituloNuevaClase, setTituloNuevaClase] = useState("");
  const [creandoClase, setCreandoClase] = useState(false);
  const [eliminandoCodigo, setEliminandoCodigo] = useState<string | null>(null);
  const [abriendoCodigo, setAbriendoCodigo] = useState<string | null>(null);

  // Clase activa, presentación y slides
  const [sala, setSala] = useState<Sala | null>(null);
  const [modoPresentacion, setModoPresentacion] = useState(false);
  const [slideVista, setSlideVista] = useState<number>(-1);
  const [indiceEditando, setIndiceEditando] = useState<number | null>(null);
  const [tipo, setTipo] = useState<TipoPregunta>("opcion");
  const [enunciado, setEnunciado] = useState("");
  const [objetivoVoz, setObjetivoVoz] = useState<string | null>(null);
  const [avisoVoz, setAvisoVoz] = useState("");
  const [elecciones, setElecciones] = useState<BorradorEleccion[]>(() =>
    crearEleccionesIniciales(false)
  );
  const [configNueva, setConfigNueva] = useState<ConfigPregunta>(CONFIG_DEFECTO);
  const [modoMetricasNueva, setModoMetricasNueva] = useState<ModoMetricas>("porcentaje");
  const [modoMetricasVista, setModoMetricasVista] = useState<ModoMetricas>("porcentaje");
  const [visualizacionVista, setVisualizacionVista] =
    useState<TipoVisualizacion>("barras");
  const [revelarTest, setRevelarTest] = useState(false);
  const [guardandoSlide, setGuardandoSlide] = useState(false);
  const [reseteando, setReseteando] = useState(false);
  const [avisoSala, setAvisoSala] = useState("");
  const [copiadoEnlace, setCopiadoEnlace] = useState(false);
  const [mostrarQrModal, setMostrarQrModal] = useState(false);
  const [origen, setOrigen] = useState("");

  const presentacionRef = useRef<HTMLDivElement | null>(null);
  const bloqueoRealtimeHastaRef = useRef<number>(0);
  const reconocimientoRef = useRef<ReconocimientoVozInstancia | null>(null);
  const objetivoVozRef = useRef<string | null>(null);
  const baseTextoVozRef = useRef<string>("");

  const detenerDictado = useCallback(() => {
    const inst = reconocimientoRef.current;
    reconocimientoRef.current = null;
    objetivoVozRef.current = null;
    setObjetivoVoz(null);
    if (inst) {
      try {
        inst.stop();
      } catch {
        // Ignorar si ya estaba detenido
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      detenerDictado();
    };
  }, [detenerDictado]);

  const limpiarFormularioPregunta = useCallback(
    (tipoPorDefecto: TipoPregunta = "opcion") => {
      detenerDictado();
      setIndiceEditando(null);
      setTipo(tipoPorDefecto);
      setEnunciado("");
      setAvisoVoz("");
      setElecciones(crearEleccionesInicial
