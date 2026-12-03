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
      setElecciones(crearEleccionesIniciales(tipoPorDefecto === "test"));
      setConfigNueva({
        ...CONFIG_DEFECTO,
        visualizacion: tipoPorDefecto === "nube" ? "nube" : "barras",
        respuestasMultiples: false,
      });
      setModoMetricasNueva("porcentaje");
    },
    [detenerDictado]
  );

  const iniciarEdicionSlide = useCallback(
    (indice: number) => {
      if (!sala || indice < 0 || indice >= sala.slides.length) return;
      const target = sala.slides[indice];
      detenerDictado();
      setAvisoSala("");
      setAvisoVoz("");
      setIndiceEditando(indice);
      setTipo(target.tipo);
      setEnunciado(target.enunciado);

      const correctasSet = new Set(
        (target.opcionesCorrectas ?? []).map((c) => c.trim().toLowerCase())
      );

      if (target.tipo === "nube") {
        setElecciones(crearEleccionesIniciales(false));
      } else if (target.opciones && target.opciones.length > 0) {
        setElecciones(
          target.opciones.map((op, i) => ({
            id: `el-edit-${i}-${Date.now()}`,
            texto: op,
            correcta:
              target.tipo === "test"
                ? correctasSet.has(op.trim().toLowerCase())
                : false,
          }))
        );
      } else {
        setElecciones(crearEleccionesIniciales(target.tipo === "test"));
      }

      const cfg = (target.config ?? CONFIG_DEFECTO) as ConfigPregunta;
      setConfigNueva({
        visualizacion:
          target.tipo === "nube" ? "nube" : cfg.visualizacion ?? "barras",
        respuestasMultiples:
          target.tipo === "nube" ? false : Boolean(cfg.respuestasMultiples),
        permitirComentarios: Boolean(cfg.permitirComentarios),
      });
      if (
        cfg.modoMetricas === "ambos" ||
        cfg.modoMetricas === "conteo" ||
        cfg.modoMetricas === "porcentaje"
      ) {
        setModoMetricasNueva(cfg.modoMetricas);
      } else {
        setModoMetricasNueva("porcentaje");
      }
    },
    [sala, detenerDictado]
  );

  const iniciarDictadoEnObjetivo = useCallback(
    (objetivo: string, textoActual: string) => {
      if (typeof window === "undefined") return;
      const win = window as unknown as {
        SpeechRecognition?: ConstructorReconocimientoVoz;
        webkitSpeechRecognition?: ConstructorReconocimientoVoz;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (!SpeechRec) {
        setAvisoVoz("Tu navegador no soporta dictado por voz. Puedes escribir aquí.");
        return;
      }

      try {
        const instancia = new SpeechRec();
        instancia.lang = "es-BO";
        instancia.continuous = false;
        instancia.interimResults = true;

        objetivoVozRef.current = objetivo;
        baseTextoVozRef.current = textoActual.trim();

        instancia.onresult = (evento) => {
          let transcripcion = "";
          for (let i = 0; i < evento.results.length; i++) {
            transcripcion += evento.results[i][0]?.transcript ?? "";
          }
          const limpio = transcripcion.trim();
          if (!limpio) return;
          const capitalizado = limpio.charAt(0).toUpperCase() + limpio.slice(1);
          const resultado = baseTextoVozRef.current
            ? `${baseTextoVozRef.current} ${capitalizado}`
            : capitalizado;

          if (objetivo === "enunciado") {
            setEnunciado(resultado);
          } else {
            setElecciones((prev) =>
              prev.map((el) => (el.id === objetivo ? { ...el, texto: resultado } : el))
            );
          }
        };

        instancia.onerror = (evento) => {
          reconocimientoRef.current = null;
          objetivoVozRef.current = null;
          setObjetivoVoz(null);
          if (evento?.error === "not-allowed") {
            setAvisoVoz("Permite el acceso al micrófono en tu navegador para dictar.");
          } else if (evento?.error !== "no-speech" && evento?.error !== "aborted") {
            setAvisoVoz("No se pudo capturar el audio. Intenta de nuevo.");
          }
        };

        instancia.onend = () => {
          reconocimientoRef.current = null;
          objetivoVozRef.current = null;
          setObjetivoVoz(null);
        };

        reconocimientoRef.current = instancia;
        setObjetivoVoz(objetivo);
        instancia.start();
      } catch {
        reconocimientoRef.current = null;
        objetivoVozRef.current = null;
        setObjetivoVoz(null);
        setAvisoVoz("No se pudo iniciar el micrófono.");
      }
    },
    []
  );

  const alternarDictadoPregunta = useCallback(() => {
    setAvisoVoz("");
    const estabaActivoAqui = objetivoVoz === "enunciado";
    detenerDictado();
    if (!estabaActivoAqui) {
      iniciarDictadoEnObjetivo("enunciado", enunciado);
    }
  }, [objetivoVoz, detenerDictado, iniciarDictadoEnObjetivo, enunciado]);

  const alternarDictadoEleccion = useCallback(
    (id: string, textoActual: string) => {
      setAvisoVoz("");
      const estabaActivoAqui = objetivoVoz === id;
      detenerDictado();
      if (!estabaActivoAqui) {
        iniciarDictadoEnObjetivo(id, textoActual);
      }
    },
    [objetivoVoz, detenerDictado, iniciarDictadoEnObjetivo]
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigen(window.location.origin);
    }

    supabase.auth.getUser().then(({ data }) => {
      setUsuario(data.user ?? null);
      setVerificandoAuth(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUsuario(session?.user ?? null);
      if (!session?.user) {
        setSala(null);
        setHistorial([]);
        setModoPresentacion(false);
        setIndiceEditando(null);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!usuario) return;
    let cancelado = false;
    setCargandoHistorial(true);

    listarSalasDocente(usuario.id).then((lista) => {
      if (!cancelado) {
        setHistorial(lista);
        setCargandoHistorial(false);
      }
    });

    return () => {
      cancelado = true;
    };
  }, [usuario]);

  useEffect(() => {
    if (!sala?.codigo) return;
    const desuscribir = suscribirSala(sala.codigo, (salaActualizada) => {
      if (!salaActualizada) return;
      if (Date.now() < bloqueoRealtimeHastaRef.current) {
        setSala((prev) =>
          prev
            ? {
                ...prev,
                respuestas: salaActualizada.respuestas,
                participantesConectados: salaActualizada.participantesConectados,
                slides: prev.slides.map((s, idx) =>
                  idx === prev.slideIndex
                    ? { ...s, respuestas: salaActualizada.respuestas }
                    : s
                ),
              }
            : salaActualizada
        );
        return;
      }
      setSala(salaActualizada);
    });
    return () => desuscribir();
  }, [sala?.codigo]);

  useEffect(() => {
    setRevelarTest(false);
    const guardada = (sala?.pregunta?.config as ConfigPregunta | undefined)?.modoMetricas;
    if (guardada === "ambos" || guardada === "conteo" || guardada === "porcentaje") {
      setModoMetricasVista(guardada);
    } else {
      setModoMetricasVista("porcentaje");
    }

    if (sala?.pregunta?.tipo === "nube") {
      setVisualizacionVista("nube");
    } else {
      setVisualizacionVista(sala?.pregunta?.config?.visualizacion ?? "barras");
    }
  }, [
    sala?.pregunta?.id,
    sala?.pregunta?.tipo,
    sala?.pregunta?.config?.visualizacion,
    sala?.slideIndex,
  ]);

  const cambiarTipoPregunta = (nuevoTipo: TipoPregunta) => {
    if (objetivoVoz && objetivoVoz !== "enunciado") {
      detenerDictado();
    }
    setTipo(nuevoTipo);
    setElecciones((prev) =>
      prev.map((el, idx) => ({
        ...el,
        correcta: nuevoTipo === "test" ? idx === 0 : false,
      }))
    );
    setConfigNueva((prev) => ({
      ...prev,
      visualizacion: nuevoTipo === "nube" ? "nube" : "barras",
      respuestasMultiples: nuevoTipo === "nube" ? false : prev.respuestasMultiples,
    }));
  };

  const activarPresentacion = useCallback(() => {
    detenerDictado();
    setIndiceEditando(null);
    setAvisoSala("");
    setMostrarQrModal(false);
    setModoPresentacion(true);
    setSlideVista(-1);
    bloqueoRealtimeHastaRef.current = Date.now() + 1800;

    if (sala?.codigo) {
      setSala((prev) => (prev ? { ...prev, esperandoQr: true } : prev));
      void establecerEstadoQrSala(sala.codigo, true).then((actualizada) => {
        if (actualizada) setSala(actualizada);
      });
    }

    if (typeof document !== "undefined" && !document.fullscreenElement) {
      const target = presentacionRef.current ?? document.documentElement;
      void target.requestFullscreen?.().catch(() => {});
    }
  }, [sala?.codigo, detenerDictado]);

  const salirPresentacion = useCallback(() => {
    setAvisoSala("");
    setModoPresentacion(false);
    setSala((actual) => {
      if (actual && actual.slides.length > 0) {
        setSlideVista(actual.slideIndex >= 0 ? actual.slideIndex : 0);
      }
      return actual;
    });

    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const salirDeClase = use
