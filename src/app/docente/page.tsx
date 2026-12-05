"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { CarpetasClases } from "@/components/CarpetasClases";
import {
  agregarSlide,
  alternarComentarioOcultoSala,
  alternarPalabraOcultaSala,
  alternarRevelarTestSala,
  asegurarTokenControlSala,
  cambiarTemaSala,
  cerrarPregunta,
  conectarPresenciaSala,
  CONFIG_DEFECTO,
  crearSala,
  editarSlideSala,
  eliminarSala,
  eliminarSlide,
  establecerEstadoQrSala,
  leerSala,
  listarSalasDocente,
  moverSalaACarpeta,
  reordenarSlides,
  resetearRespuestas,
  seleccionarSlide,
  suscribirSala,
  type ConfigPregunta,
  type Sala,
  type TipoPregunta,
  type TipoVisualizacion,
} from "@/lib/sala";
import { obtenerTema, TEMAS_TRIXY, type TemaId } from "@/lib/temas";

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

const LIMITE_PALABRAS_NUBE = 50;
const ANGULO_AUREO = 2.399963229728653;

function limpiarTextoVisible(texto: string): string {
  return texto
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]);([A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/g, "$1Ñ$2");
}

function formatearEtiquetaNube(texto: string): string {
  const limpio = limpiarTextoVisible(texto).replace(/\s+/g, " ").trim();
  if (!limpio) return "";
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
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

function IconoLapiz({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

async function persistirTituloSalaEnSupabase(
  codigo: string,
  nuevoTitulo: string
): Promise<boolean> {
  const resDirecta = await supabase
    .from("salas")
    .update({ titulo: nuevoTitulo })
    .eq("codigo", codigo);

  return !resDirecta.error;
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

  // Historial y carpetas estilo Drive
  const [historial, setHistorial] = useState<Sala[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [carpetasExtra, setCarpetasExtra] = useState<string[]>([]);
  const [carpetaAbierta, setCarpetaAbierta] = useState<string | null>(null);
  const [moviendoCodigo, setMoviendoCodigo] = useState<string | null>(null);
  const [tituloNuevaClase, setTituloNuevaClase] = useState("");
  const [creandoClase, setCreandoClase] = useState(false);
  const [eliminandoCodigo, setEliminandoCodigo] = useState<string | null>(null);
  const [abriendoCodigo, setAbriendoCodigo] = useState<string | null>(null);

  // Edición rápida del nombre
  const [editandoNombreCodigo, setEditandoNombreCodigo] = useState<string | null>(null);
  const [borradorNombreClase, setBorradorNombreClase] = useState("");
  const [guardandoNombreCodigo, setGuardandoNombreCodigo] = useState<string | null>(null);
  const [avisoListaClases, setAvisoListaClases] = useState("");

  // Clase activa, presentación, control remoto y slides
  const [sala, setSala] = useState<Sala | null>(null);
  const [conectadosVivo, setConectadosVivo] = useState<number>(0);
  const [modoPresentacion, setModoPresentacion] = useState(false);
  const [slideVista, setSlideVista] = useState<number>(-1);
  const [indiceEditando, setIndiceEditando] = useState<number | null>(null);
  const [indiceArrastrando, setIndiceArrastrando] = useState<number | null>(null);
  const [indiceDestinoArrastre, setIndiceDestinoArrastre] = useState<number | null>(null);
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
  const [mostrarControlModal, setMostrarControlModal] = useState(false);
  const [copiadoControl, setCopiadoControl] = useState(false);
  const [origen, setOrigen] = useState("");

  const presentacionRef = useRef<HTMLDivElement | null>(null);
  const bloqueoRealtimeHastaRef = useRef<number>(0);
  const reconocimientoRef = useRef<ReconocimientoVozInstancia | null>(null);
  const objetivoVozRef = useRef<string | null>(null);
  const baseTextoVozRef = useRef<string>("");

  const temaActivo = useMemo(() => obtenerTema(sala?.tema), [sala?.tema]);

  const handleCambiarTema = async (nuevoTema: TemaId) => {
    if (!sala || sala.tema === nuevoTema) return;
    bloqueoRealtimeHastaRef.current = Date.now() + 1800;
    setSala((prev) => (prev ? { ...prev, tema: nuevoTema } : prev));
    const actualizada = await cambiarTemaSala(sala.codigo, nuevoTema);
    if (actualizada) setSala(actualizada);
  };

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

  const carpetasDisponibles = useMemo(() => {
    const setCarpetas = new Set<string>();
    for (const c of carpetasExtra) {
      if (c.trim() && c.trim().toLowerCase() !== "general") {
        setCarpetas.add(c.trim());
      }
    }
    for (const item of historial) {
      const carp = item.carpeta?.trim() ?? "";
      if (carp && carp.toLowerCase() !== "general") {
        setCarpetas.add(carp);
      }
    }
    return Array.from(setCarpetas);
  }, [carpetasExtra, historial]);

  const conteoPorCarpeta = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const c of carpetasDisponibles) mapa[c] = 0;
    for (const item of historial) {
      const carp = item.carpeta?.trim() ?? "";
      if (carp && carp.toLowerCase() !== "general") {
        mapa[carp] = (mapa[carp] ?? 0) + 1;
      }
    }
    return mapa;
  }, [carpetasDisponibles, historial]);

  const clasesVisibles = useMemo(() => {
    if (carpetaAbierta) {
      return historial.filter(
        (item) => (item.carpeta?.trim() ?? "") === carpetaAbierta
      );
    }
    return historial.filter((item) => {
      const carp = item.carpeta?.trim() ?? "";
      return !carp || carp.toLowerCase() === "general";
    });
  }, [historial, carpetaAbierta]);

  const handleCrearCarpeta = (nombre: string) => {
    const limpio = nombre.trim();
    if (!limpio || limpio.toLowerCase() === "general") return;
    setCarpetasExtra((prev) => (prev.includes(limpio) ? prev : [...prev, limpio]));
  };

  const handleMoverClaseCarpeta = async (codigo: string, nuevaCarpeta: string) => {
    setMoviendoCodigo(null);
    setHistorial((prev) =>
      prev.map((item) =>
        item.codigo === codigo ? { ...item, carpeta: nuevaCarpeta } : item
      )
    );
    const ok = await moverSalaACarpeta(codigo, nuevaCarpeta);
    if (!ok) {
      setAvisoListaClases("No se pudo mover la clase de carpeta en Supabase.");
    }
  };

  const iniciarEdicionNombreClase = (codigo: string, tituloActual: string) => {
    setAvisoListaClases("");
    setAvisoSala("");
    setEditandoNombreCodigo(codigo);
    setBorradorNombreClase(limpiarTextoVisible(tituloActual));
  };

  const cancelarEdicionNombreClase = () => {
    setEditandoNombreCodigo(null);
    setBorradorNombreClase("");
    setAvisoListaClases("");
  };

  const guardarNombreClase = async (codigo: string) => {
    const limpio = borradorNombreClase.trim();
    if (!limpio) {
      setAvisoListaClases("El nombre de la clase no puede estar vacío.");
      setAvisoSala("El nombre de la clase no puede estar vacío.");
      return;
    }

    setAvisoListaClases("");
    setAvisoSala("");
    setGuardandoNombreCodigo(codigo);

    setHistorial((prev) =>
      prev.map((item) =>
        item.codigo === codigo ? { ...item, titulo: limpio } : item
      )
    );
    setSala((prev) =>
      prev && prev.codigo === codigo ? { ...prev, titulo: limpio } : prev
    );
    setEditandoNombreCodigo(null);
    setBorradorNombreClase("");

    try {
      const guardado = await persistirTituloSalaEnSupabase(codigo, limpio);
      if (!guardado) {
        const msg =
          "Nombre actualizado en pantalla, pero no se pudo confirmar el guardado en la base de datos.";
        setAvisoListaClases(msg);
        setAvisoSala(msg);
      }
    } finally {
      setGuardandoNombreCodigo(null);
    }
  };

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
    if (!sala?.codigo || sala.controlToken) return;
    void asegurarTokenControlSala(sala.codigo).then((token) => {
      if (token) {
        setSala((prev) => (prev ? { ...prev, controlToken: token } : prev));
      }
    });
  }, [sala?.codigo, sala?.controlToken]);

  useEffect(() => {
    if (!sala?.codigo) {
      setConectadosVivo(0);
      return;
    }

    const desconectarPresencia = conectarPresenciaSala(
      sala.codigo,
      null,
      (total) => {
        setConectadosVivo(total);
      }
    );

    const desuscribir = suscribirSala(sala.codigo, (salaActualizada) => {
      if (!salaActualizada) return;
      if (Date.now() < bloqueoRealtimeHastaRef.current) {
        setSala((prev) =>
          prev
            ? {
                ...prev,
                respuestas: salaActualizada.respuestas,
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
      setSlideVista(
        salaActualizada.esperandoQr ? -1 : salaActualizada.slideIndex
      );
      setRevelarTest(Boolean(salaActualizada.pregunta?.revelarTest));
    });

    return () => {
      desconectarPresencia();
      desuscribir();
    };
  }, [sala?.codigo]);

  useEffect(() => {
    setRevelarTest(Boolean(sala?.pregunta?.revelarTest));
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
    sala?.pregunta?.revelarTest,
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
    cancelarEdicionNombreClase();
    setIndiceEditando(null);
    setAvisoSala("");
    setMostrarQrModal(false);
    setMostrarControlModal(false);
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

  const salirDeClase = useCallback(() => {
    detenerDictado();
    cancelarEdicionNombreClase();
    setIndiceEditando(null);
    setMostrarQrModal(false);
    setMostrarControlModal(false);
    setModoPresentacion(false);
    setAvisoSala("");
    setSala(null);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, [detenerDictado]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && modoPresentacion) {
        setModoPresentacion(false);
        setSala((actual) => {
          if (actual && actual.slides.length > 0) {
            setSlideVista(actual.slideIndex >= 0 ? actual.slideIndex : 0);
          }
          return actual;
        });
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [modoPresentacion]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorAuth("");
    setMensajeAuth("");
    setEnviandoAuth(true);

    if (modoRegistro) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorAuth(error.message);
      } else if (!data.session) {
        setMensajeAuth("Cuenta creada. Revisa tu correo para confirmar o inicia sesión.");
        setModoRegistro(false);
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorAuth("Correo o contraseña incorrectos.");
      }
    }
    setEnviandoAuth(false);
  };

  const handleCerrarSesion = async () => {
    salirDeClase();
    await supabase.auth.signOut();
    setHistorial([]);
  };

  const handleCrearClase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuario || !tituloNuevaClase.trim()) return;
    setCreandoClase(true);

    const nueva = await crearSala(
      tituloNuevaClase.trim(),
      usuario.id,
      carpetaAbierta ?? ""
    );
    setHistorial((prev) => [nueva, ...prev]);
    setTituloNuevaClase("");
    setCreandoClase(false);
  };

  const handleEliminarClase = async (
    e: React.MouseEvent,
    codigo: string,
    titulo: string
  ) => {
    e.stopPropagation();
    const confirmado = window.confirm(
      `¿Eliminar la clase "${limpiarTextoVisible(titulo)}" (${codigo})? Se borrarán todas sus preguntas y respuestas.`
    );
    if (!confirmado) return;

    setEliminandoCodigo(codigo);
    const ok = await eliminarSala(codigo);
    if (ok) {
      setHistorial((prev) => prev.filter((item) => item.codigo !== codigo));
      if (editandoNombreCodigo === codigo) {
        cancelarEdicionNombreClase();
      }
    }
    setEliminandoCodigo(null);
  };

  const handleEditarClase = async (codigo: string) => {
    cancelarEdicionNombreClase();
    setAvisoSala("");
    setIndiceEditando(null);
    setAbriendoCodigo(codigo);
    try {
      const completa = await leerSala(codigo);
      if (completa) {
        setMostrarQrModal(false);
        setMostrarControlModal(false);
        setModoPresentacion(false);
        setSlideVista(
          completa.slides.length > 0 ? Math.max(0, completa.slideIndex) : -1
        );
        setSala(completa);
      }
    } finally {
      setAbriendoCodigo(null);
    }
  };

  const handleComenzarClase = async (codigo: string) => {
    cancelarEdicionNombreClase();
    setAvisoSala("");
    setIndiceEditando(null);
    setAbriendoCodigo(codigo);

    if (typeof document !== "undefined" && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }

    try {
      const completa = await leerSala(codigo);
      if (completa) {
        bloqueoRealtimeHastaRef.current = Date.now() + 1800;
        const conQr = await establecerEstadoQrSala(codigo, true);
        setMostrarQrModal(false);
        setMostrarControlModal(false);
        setSlideVista(-1);
        setModoPresentacion(true);
        setSala(conQr ?? { ...completa, esperandoQr: true });
      }
    } finally {
      setAbriendoCodigo(null);
    }
  };

  const enlaceEstudiante = useMemo(() => {
    if (!sala) return "";
    const ruta = `/estudiante?sala=${sala.codigo}`;
    return origen ? `${origen}${ruta}` : ruta;
  }, [sala, origen]);

  const enlaceControlRemoto = useMemo(() => {
    if (!sala || !sala.controlToken) return "";
    const ruta = `/control?sala=${sala.codigo}&token=${sala.controlToken}`;
    return origen ? `${origen}${ruta}` : ruta;
  }, [sala, origen]);

  const copiarEnlaceEstudiante = useCallback(() => {
    if (!enlaceEstudiante || typeof navigator === "undefined") return;
    void navigator.clipboard?.writeText(enlaceEstudiante).then(() => {
      setCopiadoEnlace(true);
      window.setTimeout(() => setCopiadoEnlace(false), 1800);
    });
  }, [enlaceEstudiante]);

  const copiarEnlaceControl = useCallback(() => {
    if (!enlaceControlRemoto || typeof navigator === "undefined") return;
    void navigator.clipboard?.writeText(enlaceControlRemoto).then(() => {
      setCopiadoControl(true);
      window.setTimeout(() => setCopiadoControl(false), 1800);
    });
  }, [enlaceControlRemoto]);

  const qrUrl = useMemo(() => {
    if (!enlaceEstudiante) return "";
    return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&ecc=H&data=${encodeURIComponent(
      enlaceEstudiante
    )}`;
  }, [enlaceEstudiante]);

  const qrControlUrl = useMemo(() => {
    if (!enlaceControlRemoto) return "";
    return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&ecc=M&data=${encodeURIComponent(
      enlaceControlRemoto
    )}`;
  }, [enlaceControlRemoto]);

  const agregarFilaEleccion = () => {
    setElecciones((prev) => [
      ...prev,
      {
        id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        texto: "",
        correcta: false,
      },
    ]);
  };

  const actualizarTextoEleccion = (id: string, texto: string) => {
    setElecciones((prev) =>
      prev.map((el) => (el.id === id ? { ...el, texto } : el))
    );
  };

  const quitarFilaEleccion = (id: string) => {
    if (objetivoVoz === id) {
      detenerDictado();
    }
    setElecciones((prev) => {
      if (prev.length <= 2) return prev;
      return prev.filter((el) => el.id !== id);
    });
  };

  const handleGuardarPregunta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sala || !enunciado.trim()) return;

    detenerDictado();

    const esCerrada = tipo === "opcion" || tipo === "test";
    const eleccionesValidas = esCerrada
      ? elecciones.filter((el) => el.texto.trim().length > 0)
      : [];

    if (esCerrada && eleccionesValidas.length < 2) {
      setAvisoSala("Escribe al menos 2 opciones de respuesta.");
      return;
    }

    const opcionesLimpias = eleccionesValidas.map((el) => el.texto.trim());
    const correctasLimpias =
      tipo === "test"
        ? eleccionesValidas
            .filter((el) => el.correcta)
            .map((el) => el.texto.trim())
        : [];

    if (tipo === "test" && correctasLimpias.length === 0) {
      setAvisoSala("Marca al menos una opción correcta para la pregunta Tipo test.");
      return;
    }

    setAvisoSala("");
    setAvisoVoz("");
    setGuardandoSlide(true);

    const configConMetricas: ConfigPregunta = {
      ...configNueva,
      visualizacion: tipo === "nube" ? "nube" : configNueva.visualizacion,
      respuestasMultiples:
        tipo === "nube" ? false : configNueva.respuestasMultiples,
      modoMetricas: modoMetricasNueva,
    };

    try {
      if (
        indiceEditando !== null &&
        indiceEditando >= 0 &&
        indiceEditando < sala.slides.length
      ) {
        const indiceAEditar = indiceEditando;
        bloqueoRealtimeHastaRef.current = Date.now() + 2000;
        limpiarFormularioPregunta(tipo);

        const resultado = await editarSlideSala(sala.codigo, indiceAEditar, {
          tipo,
          enunciado: enunciado.trim(),
          opciones: esCerrada ? opcionesLimpias : [],
          opcionesCorrectas: correctasLimpias,
          config: configConMetricas,
        });

        if (resultado.sala) {
          setSala(resultado.sala);
          setHistorial((prev) =>
            prev.map((h) =>
              h.codigo === resultado.sala?.codigo ? resultado.sala : h
            )
          );
        } else {
          setAvisoSala(
            resultado.errorMsg
              ? `No se pudo guardar la edición: ${resultado.errorMsg}`
              : "No se pudo guardar la edición en la base de datos."
          );
        }
        return;
      }

      const actualizada = await agregarSlide(
        sala.codigo,
        tipo,
        enunciado.trim(),
        opcionesLimpias,
        correctasLimpias,
        configConMetricas
      );
      if (actualizada) {
        setSala(actualizada);
        setSlideVista(actualizada.slideIndex >= 0 ? actualizada.slideIndex : 0);
        limpiarFormularioPregunta(tipo);
        setHistorial((prev) =>
          prev.map((h) => (h.codigo === actualizada.codigo ? actualizada : h))
        );
      } else {
        setAvisoSala("No se pudo guardar la pregunta. Revisa la conexión con Supabase.");
      }
    } finally {
      setGuardandoSlide(false);
    }
  };

  const cambiarSlideInstantaneo = useCallback(
    (nuevoIndice: number) => {
      if (!sala) return;
      setAvisoSala("");

      if (modoPresentacion && nuevoIndice < 0) {
        bloqueoRealtimeHastaRef.current = Date.now() + 1800;
        setSlideVista(-1);
        setSala((prev) => (prev ? { ...prev, esperandoQr: true } : prev));
        void establecerEstadoQrSala(sala.codigo, true).then((actualizada) => {
          if (actualizada) setSala(actualizada);
        });
        return;
      }

      if (nuevoIndice < 0 || nuevoIndice >= sala.slides.length) return;

      const slideDestino = sala.slides[nuevoIndice];
      bloqueoRealtimeHastaRef.current = Date.now() + 1800;
      setSlideVista(nuevoIndice);

      setSala((prev) => {
        if (!prev) return prev;
        const slidesConRespaldo = prev.slides.map((s, idx) =>
          idx === prev.slideIndex ? { ...s, respuestas: prev.respuestas } : s
        );
        return {
          ...prev,
          slideIndex: nuevoIndice,
          slides: slidesConRespaldo,
          esperandoQr: false,
          pregunta: {
            id: slideDestino.id,
            tipo: slideDestino.tipo,
            enunciado: slideDestino.enunciado,
            opciones: slideDestino.opciones,
            opcionesCorrectas: slideDestino.opcionesCorrectas ?? [],
            config: slideDestino.config ?? CONFIG_DEFECTO,
            abierta: slideDestino.abierta,
            reseteadaEn: slideDestino.reseteadaEn,
            palabrasOcultas: slideDestino.palabrasOcultas ?? [],
            comentariosOcultos: slideDestino.comentariosOcultos ?? [],
            revelarTest: Boolean(slideDestino.revelarTest),
          },
          respuestas: slideDestino.respuestas ?? [],
        };
      });

      void seleccionarSlide(sala.codigo, nuevoIndice).then((actualizada) => {
        if (actualizada) {
          setSala(actualizada);
        }
      });
    },
    [sala, modoPresentacion]
  );

  const proyectarSlideEnPantallaCompleta = useCallback(
    (nuevoIndice: number) => {
      if (!sala || nuevoIndice < 0 || nuevoIndice >= sala.slides.length) return;
      detenerDictado();
      cancelarEdicionNombreClase();
      setIndiceEditando(null);
      setAvisoSala("");
      setMostrarQrModal(false);
      setMostrarControlModal(false);
      setSlideVista(nuevoIndice);
      setModoPresentacion(true);
      cambiarSlideInstantaneo(nuevoIndice);

      if (typeof document !== "undefined" && !document.fullscreenElement) {
        const target = presentacionRef.current ?? document.documentElement;
        void target.requestFullscreen?.().catch(() => {});
      }
    },
    [sala, cambiarSlideInstantaneo, detenerDictado]
  );

  const ejecutarReordenamiento = useCallback(
    (origenIdx: number, destinoIdx: number) => {
      if (!sala) return;
      const total = sala.slides.length;
      if (
        origenIdx < 0 ||
        origenIdx >= total ||
        destinoIdx < 0 ||
        destinoIdx >= total ||
        origenIdx === destinoIdx
      ) {
        return;
      }

      setAvisoSala("");
      setIndiceEditando(null);
      bloqueoRealtimeHastaRef.current = Date.now() + 2200;

      const copia = [...sala.slides];
      const [movida] = copia.splice(origenIdx, 1);
      copia.splice(destinoIdx, 0, movida);

      let nuevoIndiceActivo = sala.slideIndex;
      if (sala.slideIndex === origenIdx) {
        nuevoIndiceActivo = destinoIdx;
      } else if (origenIdx < sala.slideIndex && destinoIdx >= sala.slideIndex) {
        nuevoIndiceActivo = sala.slideIndex - 1;
      } else if (origenIdx > sala.slideIndex && destinoIdx <= sala.slideIndex) {
        nuevoIndiceActivo = sala.slideIndex + 1;
      }

      const activa = copia[nuevoIndiceActivo];
      setSlideVista(nuevoIndiceActivo);
      setSala((prev) =>
        prev
          ? {
              ...prev,
              slides: copia,
              slideIndex: nuevoIndiceActivo,
              pregunta: activa
                ? {
                    id: activa.id,
                    tipo: activa.tipo,
                    enunciado: activa.enunciado,
                    opciones: activa.opciones,
                    opcionesCorrectas: activa.opcionesCorrectas ?? [],
                    config: activa.config ?? CONFIG_DEFECTO,
                    abierta: activa.abierta,
                    reseteadaEn: activa.reseteadaEn,
                    palabrasOcultas: activa.palabrasOcultas ?? [],
                    comentariosOcultos: activa.comentariosOcultos ?? [],
                    revelarTest: Boolean(activa.revelarTest),
                  }
                : null,
              respuestas: activa?.respuestas ?? [],
            }
          : prev
      );

      void reordenarSlides(sala.codigo, origenIdx, destinoIdx).then((actualizada) => {
        if (actualizada) {
          setSala(actualizada);
          setHistorial((prev) =>
            prev.map((h) => (h.codigo === actualizada.codigo ? actualizada : h))
          );
        }
      });
    },
    [sala]
  );

  const totalSlides = sala?.slides.length ?? 0;
  const indiceActual = sala ? (modoPresentacion ? slideVista : sala.slideIndex) : -1;

  const irSiguiente = useCallback(() => {
    if (!sala || totalSlides === 0) return;
    const destino = indiceActual + 1;
    if (destino >= 0 && destino < totalSlides) {
      cambiarSlideInstantaneo(destino);
    }
  }, [sala, totalSlides, indiceActual, cambiarSlideInstantaneo]);

  const irAnterior = useCallback(() => {
    if (!sala) return;
    if (modoPresentacion) {
      if (indiceActual === 0) {
        cambiarSlideInstantaneo(-1);
        return;
      }
      if (indiceActual > 0) {
        cambiarSlideInstantaneo(indiceActual - 1);
      }
      return;
    }
    if (indiceActual > 0) {
      cambiarSlideInstantaneo(indiceActual - 1);
    }
  }, [sala, modoPresentacion, indiceActual, cambiarSlideInstantaneo]);

  useEffect(() => {
    if (!sala) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editandoNombreCodigo) {
          e.preventDefault();
          cancelarEdicionNombreClase();
          return;
        }
        if (mostrarControlModal) {
          setMostrarControlModal(false);
          return;
        }
        if (mostrarQrModal) {
          setMostrarQrModal(false);
          return;
        }
        if (indiceEditando !== null) {
          e.preventDefault();
          limpiarFormularioPregunta();
          return;
        }
        if (modoPresentacion) {
          e.preventDefault();
          salirPresentacion();
          return;
        }
        e.preventDefault();
        salirDeClase();
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (
        e.key === "ArrowRight" ||
        e.key === "PageDown" ||
        (modoPresentacion && (e.key === "ArrowDown" || e.key === " "))
      ) {
        e.preventDefault();
        irSiguiente();
      } else if (
        e.key === "ArrowLeft" ||
        e.key === "PageUp" ||
        (modoPresentacion && e.key === "ArrowUp")
      ) {
        e.preventDefault();
        irAnterior();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    sala,
    editandoNombreCodigo,
    mostrarControlModal,
    mostrarQrModal,
    indiceEditando,
    limpiarFormularioPregunta,
    modoPresentacion,
    salirPresentacion,
    salirDeClase,
    irSiguiente,
    irAnterior,
  ]);

  const handleEliminarSlide = async (indice: number) => {
    if (!sala || guardandoSlide) return;
    setAvisoSala("");
    if (indiceEditando === indice) {
      limpiarFormularioPregunta();
    } else if (indiceEditando !== null && indiceEditando > indice) {
      setIndiceEditando(indiceEditando - 1);
    }
    setGuardandoSlide(true);
    try {
      const actualizada = await eliminarSlide(sala.codigo, indice);
      if (actualizada) {
        setSala(actualizada);
        setSlideVista(
          actualizada.slides.length > 0 ? Math.max(0, actualizada.slideIndex) : -1
        );
        setHistorial((prev) =>
          prev.map((h) => (h.codigo === actualizada.codigo ? actualizada : h))
        );
      }
    } finally {
      setGuardandoSlide(false);
    }
  };

  const handleCerrar = async () => {
    if (!sala) return;
    const actualizada = await cerrarPregunta(sala.codigo);
    if (actualizada) {
      setSala(actualizada);
      if ((actualizada.pregunta?.opcionesCorrectas?.length ?? 0) > 0) {
        setRevelarTest(true);
      }
    }
  };

  const handleAlternarRevelar = async () => {
    if (!sala) return;
    const nuevoEstado = !revelarTest;
    setRevelarTest(nuevoEstado);
    const actualizada = await alternarRevelarTestSala(sala.codigo, nuevoEstado);
    if (actualizada) setSala(actualizada);
  };

  const handleOcultarPalabra = async (clave: string) => {
    if (!sala) return;
    const actualizada = await alternarPalabraOcultaSala(sala.codigo, clave);
    if (actualizada) setSala(actualizada);
  };

  const handleOcultarComentario = async (id: string) => {
    if (!sala) return;
    const actualizada = await alternarComentarioOcultoSala(sala.codigo, id);
    if (actualizada) setSala(actualizada);
  };

  const handleResetearRespuestas = async () => {
    if (!sala || reseteando) return;
    const confirmado = window.confirm(
      "¿Borrar todas las respuestas de esta pregunta y volver a abrir la votación desde cero?"
    );
    if (!confirmado) return;

    setAvisoSala("");
    setReseteando(true);
    setRevelarTest(false);
    bloqueoRealtimeHastaRef.current = Date.now() + 1800;

    const marcaReseteo = Date.now();
    setSala((prev) =>
      prev
        ? {
            ...prev,
            respuestas: [],
            esperandoQr: false,
            pregunta: prev.pregunta
              ? {
                  ...prev.pregunta,
                  abierta: true,
                  reseteadaEn: marcaReseteo,
                  palabrasOcultas: [],
                  comentariosOcultos: [],
                  revelarTest: false,
                }
              : null,
            slides: prev.slides.map((s, idx) =>
              idx === prev.slideIndex
                ? {
                    ...s,
                    abierta: true,
                    respuestas: [],
                    reseteadaEn: marcaReseteo,
                    palabrasOcultas: [],
                    comentariosOcultos: [],
                    revelarTest: false,
                  }
                : s
            ),
          }
        : prev
    );

    try {
      const actualizada = await resetearRespuestas(sala.codigo);
      if (actualizada) {
        setSala(actualizada);
      } else {
        setAvisoSala("No se pudieron borrar las respuestas en la base de datos.");
      }
    } finally {
      setReseteando(false);
    }
  };

  const { itemsEspiralNube, totalTerminosUnicosNube, ocultasNube } = useMemo(() => {
    if (!sala?.pregunta) {
      return {
        itemsEspiralNube: [],
        totalTerminosUnicosNube: 0,
        ocultasNube: [] as string[],
      };
    }

    const ocultasSet = new Set(sala.pregunta.palabrasOcultas ?? []);

    if (sala.pregunta.tipo === "nube") {
      const agrupados = new Map<string, { textoVisible: string; cantidad: number }>();
      const ordenReciente: string[] = [];

      for (let i = sala.respuestas.length - 1; i >= 0; i--) {
        const visible = formatearEtiquetaNube(sala.respuestas[i].valor);
        if (!visible) continue;
        const claveNorm = visible.toLowerCase();
        if (ocultasSet.has(claveNorm)) continue;

        const existente = agrupados.get(claveNorm);
        if (!existente) {
          ordenReciente.push(claveNorm);
          agrupados.set(claveNorm, { textoVisible: visible, cantidad: 1 });
        } else {
          existente.cantidad += 1;
        }
      }

      const totalRespVisibles = Array.from(agrupados.values()).reduce(
        (acc, v) => acc + v.cantidad,
        0
      );
      const items = ordenReciente.slice(0, LIMITE_PALABRAS_NUBE).map((claveNorm, idx) => {
        const info = agrupados.get(claveNorm)!;
        const pct =
          totalRespVisibles > 0
            ? Math.round((info.cantidad / totalRespVisibles) * 100)
            : 0;
        return {
          clave: claveNorm,
          texto: info.textoVisible,
          cantidad: info.cantidad,
          pct,
          recenciaIdx: idx,
        };
      });

      return {
        itemsEspiralNube: items,
        totalTerminosUnicosNube: ordenReciente.length,
        ocultasNube: Array.from(ocultasSet),
      };
    }

    const votosMap = new Map<string, number>();
    for (const r of sala.respuestas) {
      const clave = limpiarTextoVisible(r.valor.trim()).toLowerCase();
      if (!clave) continue;
      votosMap.set(clave, (votosMap.get(clave) ?? 0) + 1);
    }

    const totalVotos = sala.respuestas.length;
    const items = sala.pregunta.opciones
      .map((op, idx) => {
        const texto = limpiarTextoVisible(op);
        const clave = texto.toLowerCase();
        const cantidad = votosMap.get(clave) ?? 0;
        const pct = totalVotos > 0 ? Math.round((cantidad / totalVotos) * 100) : 0;
        return { clave, texto, cantidad, pct, recenciaIdx: idx };
      })
      .filter((item) => item.cantidad > 0);

    return {
      itemsEspiralNube: items.slice(0, LIMITE_PALABRAS_NUBE),
      totalTerminosUnicosNube: items.length,
      ocultasNube: [] as string[],
    };
  }, [sala]);

  const conteoOpciones = useMemo(() => {
    if (!sala?.pregunta || sala.pregunta.tipo === "nube") return [];
    const correctasSet = new Set(
      (sala.pregunta.opcionesCorrectas ?? []).map((c) => c.trim().toLowerCase())
    );
    const base = sala.pregunta.opciones.map((op, idx) => ({
      opcion: limpiarTextoVisible(op),
      votos: 0,
      esCorrecta: correctasSet.has(op.trim().toLowerCase()),
      color: temaActivo.paletaGraficas[idx % temaActivo.paletaGraficas.length],
    }));
    for (const r of sala.respuestas) {
      const hallado = base.find(
        (item) =>
          item.opcion.toLowerCase() ===
          limpiarTextoVisible(r.valor.trim()).toLowerCase()
      );
      if (hallado) {
        hallado.votos += 1;
      }
    }
    return base;
  }, [sala, temaActivo.paletaGraficas]);

  const comentariosRecibidos = useMemo(() => {
    if (!sala?.respuestas) return [];
    const ocultosSet = new Set(sala.pregunta?.comentariosOcultos ?? []);
    return sala.respuestas.filter(
      (r) =>
        Boolean(r.comentario && r.comentario.trim()) && !ocultosSet.has(r.id)
    );
  }, [sala]);

  const tieneClaveCorrecta =
    (sala?.pregunta?.opcionesCorrectas?.length ?? 0) > 0;

  const resumenTest = useMemo(() => {
    if (!sala?.pregunta || !tieneClaveCorrecta) return null;
    const correctasSet = new Set(
      (sala.pregunta.opcionesCorrectas ?? []).map((c) => c.trim().toLowerCase())
    );
    const total = sala.respuestas.length;
    const aciertos = sala.respuestas.filter((r) =>
      correctasSet.has(r.valor.trim().toLowerCase())
    ).length;
    const pctAciertos = total > 0 ? Math.round((aciertos / total) * 100) : 0;
    return { total, aciertos, pctAciertos };
  }, [sala, tieneClaveCorrecta]);

  if (verificandoAuth) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-white text-[#14284b]">
        Verificando sesión...
      </main>
    );
  }

  // VISTA 1: INICIO DE SESIÓN DEL DOCENTE
  if (!usuario) {
    return (
      <main className="min-h-screen bg-white text-[#14284b] flex flex-col justify-between">
        <header className="w-full max-w-6xl mx-auto px-6 py-4 flex items-center justify-between border-b border-slate-100">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/logo-trixy.png"
              alt="TRIXY MENTOR"
              className="h-12 w-auto object-contain mix-blend-multiply"
            />
            <span className="font-extrabold tracking-wide text-lg text-[#14284b]">
              TRIXY MENTOR
            </span>
          </Link>
          <Link
            href="/"
            className="text-sm font-semibold text-slate-600 hover:text-[#14284b]"
          >
            Volver al inicio
          </Link>
        </header>

        <section className="w-full max-w-md mx-auto px-6 py-10">
          <div className="text-center mb-6">
            <span className="inline-block bg-[#7a1c2e]/10 text-[#7a1c2e] text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-3">
              Acceso Docente
            </span>
            <h1 className="text-2xl font-extrabold text-[#14284b]">
              {modoRegistro ? "Crear cuenta docente" : "Inicia sesión para ver tus clases"}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Tus clases y preguntas quedarán guardadas solo en tu historial.
            </p>
          </div>

          <form
            onSubmit={handleAuth}
            className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
          >
            <div>
              <label className="block text-sm font-semibold mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="docente@universidad.edu"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#7a1c2e]"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1">
                Contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#7a1c2e]"
              />
            </div>

            {errorAuth && (
              <p className="text-xs font-medium text-rose-600 bg-rose-50 p-2.5 rounded-lg">
                {errorAuth}
              </p>
            )}

            {mensajeAuth && (
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">
                {mensajeAuth}
              </p>
            )}

            <button
              type="submit"
              disabled={enviandoAuth}
              className="w-full py-3 px-4 rounded-xl bg-[#14284b] hover:bg-[#0d1b33] text-white font-bold text-sm transition disabled:opacity-60"
            >
              {enviandoAuth
                ? "Procesando..."
                : modoRegistro
                ? "Registrarme"
                : "Entrar a mis clases"}
            </button>

            <button
              type="button"
              onClick={() => {
                setModoRegistro(!modoRegistro);
                setErrorAuth("");
                setMensajeAuth("");
              }}
              className="w-full text-xs font-semibold text-[#7a1c2e] hover:underline pt-1"
            >
              {modoRegistro
                ? "¿Ya tienes cuenta? Inicia sesión aquí"
                : "¿Primera vez? Crea tu cuenta de docente"}
            </button>
          </form>
        </section>

        <footer className="text-center py-4 px-6 text-xs text-slate-500 border-t border-slate-100">
          TRIXY MENTOR · Aula Interactiva en Tiempo Real
        </footer>
      </main>
    );
  }

  // VISTA 2: HISTORIAL ENLISTADO DE CLASES CON CARPETAS ESTILO DRIVE
  if (!sala) {
    return (
      <main className="min-h-screen bg-slate-50/60 text-[#14284b] flex flex-col justify-between">
        <header className="w-full bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-3">
              <img
                src="/logo-trixy.png"
                alt="TRIXY MENTOR"
                className="h-11 w-auto object-contain mix-blend-multiply"
              />
              <div>
                <span className="font-extrabold tracking-wide text-lg text-[#14284b] block leading-tight">
                  TRIXY MENTOR
                </span>
                <span className="text-xs text-slate-500">{usuario.email}</span>
              </div>
            </Link>

            <button
              type="button"
              onClick={handleCerrarSesion}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cerrar sesión
            </button>
          </div>
        </header>

        <section className="w-full max-w-6xl mx-auto px-6 py-8 flex-1 space-y-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14284b]">
              Mis clases
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Crea carpetas para tus materias o arrastra cualquier clase encima de una
              carpeta para organizarla.
            </p>
          </div>

          {avisoListaClases && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold px-4 py-2.5 rounded-xl">
              {avisoListaClases}
            </div>
          )}

          <CarpetasClases
            carpetas={carpetasDisponibles}
            carpetaAbierta={carpetaAbierta}
            conteoPorCarpeta={conteoPorCarpeta}
            onAbrirCarpeta={(carp) => {
              setMoviendoCodigo(null);
              setCarpetaAbierta(carp);
            }}
            onCrearCarpeta={handleCrearCarpeta}
            onSoltarClaseEnCarpeta={(codigo, carpDestino) =>
              void handleMoverClaseCarpeta(codigo, carpDestino)
            }
          />

          <form
            onSubmit={handleCrearClase}
            className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-3 shadow-sm"
          >
            <input
              type="text"
              required
              value={tituloNuevaClase}
              onChange={(e) => setTituloNuevaClase(e.target.value)}
              placeholder={
                carpetaAbierta
                  ? `Nueva clase dentro de "${carpetaAbierta}"...`
                  : "Nombre de la nueva clase (ej. Psicología Médica - Semana 4)"
              }
              className="flex-1 rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 text-sm focus:bg-white focus:outline-none focus:border-[#7a1c2e]"
            />

            <button
              type="submit"
              disabled={creandoClase}
              className="px-6 py-2.5 rounded-xl bg-[#7a1c2e] hover:bg-[#5e1322] text-white font-bold text-sm transition shrink-0 disabled:opacity-60"
            >
              {creandoClase ? "Creando..." : "+ Nueva clase"}
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-visible">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 rounded-t-2xl">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {carpetaAbierta
                  ? `Clases en ${carpetaAbierta} (${clasesVisibles.length})`
                  : `Clases (${clasesVisibles.length})`}
              </h2>
              {!carpetaAbierta && carpetasDisponibles.length > 0 && clasesVisibles.length > 0 && (
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Arrastra una clase hacia una carpeta o usa “Mover”
                </span>
              )}
            </div>

            {cargandoHistorial ? (
              <p className="text-sm text-slate-500 p-6">Cargando tus clases...</p>
            ) : clasesVisibles.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {carpetaAbierta
                  ? `Esta carpeta aún está vacía. Crea una clase arriba para guardarla aquí.`
                  : historial.length === 0
                  ? "Aún no tienes clases guardadas. Crea tu primera clase arriba para comenzar."
                  : "Todas tus clases están organizadas dentro de tus carpetas."}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {clasesVisibles.map((item) => {
                  const cargandoEsta = abriendoCodigo === item.codigo;
                  const editandoNombre = editandoNombreCodigo === item.codigo;
                  const guardandoNombre = guardandoNombreCodigo === item.codigo;
                  const menuMoverAbierto = moviendoCodigo === item.codigo;
                  const estaEnCarpeta = Boolean(
                    item.carpeta &&
                      item.carpeta.trim() &&
                      item.carpeta.trim().toLowerCase() !== "general"
                  );

                  return (
                    <div
                      key={item.codigo}
                      draggable={!editandoNombre}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/codigo-clase", item.codigo);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      className="px-5 py-4 hover:bg-slate-50/80 transition flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <span className="text-xs font-extrabold tracking-widest uppercase px-2.5 py-1.5 rounded-lg bg-[#14284b]/10 text-[#14284b] shrink-0">
                          {item.codigo}
                        </span>

                        <div className="min-w-0 flex-1">
                          {editandoNombre ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                autoFocus
                                value={borradorNombreClase}
                                onChange={(e) => setBorradorNombreClase(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void guardarNombreClase(item.codigo);
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    cancelarEdicionNombreClase();
                                  }
                                }}
                                aria-label="Nuevo nombre de la clase"
                                className="rounded-lg border border-[#7a1c2e] bg-white px-2.5 py-1 text-sm font-bold text-[#14284b] focus:outline-none focus:ring-2 focus:ring-[#7a1c2e]/20 min-w-[180px] flex-1 max-w-sm"
                              />
                              <button
                                type="button"
                                disabled={guardandoNombre}
                                onClick={() => void guardarNombreClase(item.codigo)}
                                className="px-2.5 py-1 rounded-lg bg-[#14284b] hover:bg-[#0d1b33] text-white text-xs font-bold transition disabled:opacity-50"
                              >
                                {guardandoNombre ? "..." : "Guardar"}
                              </button>
                              <button
                                type="button"
                                onClick={cancelarEdicionNombreClase}
                                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 transition"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <button
                                type="button"
                                onClick={() =>
                                  iniciarEdicionNombreClase(item.codigo, item.titulo)
                                }
                                title="Editar nombre de la clase"
                                aria-label={`Editar nombre de la clase ${limpiarTextoVisible(
                                  item.titulo
                                )}`}
                                className="w-6 h-6 rounded-lg text-slate-400 hover:text-[#7a1c2e] hover:bg-[#7a1c2e]/10 flex items-center justify-center transition shrink-0"
                              >
                                <IconoLapiz className="w-3.5 h-3.5" />
                              </button>
                              <h3 className="font-bold text-base text-[#14284b] truncate">
                                {limpiarTextoVisible(item.titulo)}
                              </h3>
                            </div>
                          )}

                          <p className="text-xs text-slate-500 mt-0.5 pl-0.5">
                            {item.slides.length}{" "}
                            {item.slides.length === 1 ? "pregunta" : "preguntas"} ·{" "}
                            {new Date(item.creadaEn).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 relative">
                        {(carpetasDisponibles.length > 0 || estaEnCarpeta) && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setMoviendoCodigo(
                                  menuMoverAbierto ? null : item.codigo
                                )
                              }
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold hover:bg-slate-100 transition"
                            >
                              Mover
                            </button>

                            {menuMoverAbierto && (
                              <div className="absolute right-0 mt-1.5 w-56 rounded-2xl bg-white border border-slate-200 shadow-lg py-1.5 z-30">
                                <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                                  Mover a carpeta
                                </p>
                                {carpetasDisponibles.map((carp) => (
                                  <button
                                    key={carp}
                                    type="button"
                                    onClick={() =>
                                      void handleMoverClaseCarpeta(
                                        item.codigo,
                                        carp
                                      )
                                    }
                                    className="w-full text-left px-3 py-2 text-xs font-semibold text-[#14284b] hover:bg-slate-50 flex items-center gap-2"
                                  >
                                    <span>📁</span>
                                    <span className="truncate">{carp}</span>
                                  </button>
                                ))}
                                {estaEnCarpeta && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleMoverClaseCarpeta(
                                        item.codigo,
                                        ""
                                      )
                                    }
                                    className="w-full text-left px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 border-t border-slate-100 mt-1"
                                  >
                                    Sacar de esta carpeta
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={cargandoEsta}
                          onClick={() => void handleEditarClase(item.codigo)}
                          className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-[#14284b] text-xs font-bold hover:bg-slate-100 transition disabled:opacity-50"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={cargandoEsta}
                          onClick={() => void handleComenzarClase(item.codigo)}
                          className="px-4 py-2 rounded-xl bg-[#14284b] text-white text-xs font-bold hover:bg-[#0d1b33] transition disabled:opacity-50"
                        >
                          {cargandoEsta ? "Abriendo..." : "▶ Comenzar clase"}
                        </button>
                        <button
                          type="button"
                          disabled={eliminandoCodigo === item.codigo}
                          onClick={(e) =>
                            handleEliminarClase(e, item.codigo, item.titulo)
                          }
                          className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200/80 transition disabled:opacity-50"
                        >
                          {eliminandoCodigo === item.codigo ? "..." : "Eliminar"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <footer className="text-center py-4 px-6 text-xs text-slate-500 border-t border-slate-100 bg-white">
          TRIXY MENTOR · Aula Interactiva en Tiempo Real
        </footer>
      </main>
    );
  }

  // VISTA 3: SALA DE CLASE (EDICIÓN Y PRESENTACIÓN CON 4 TEMAS VISUALES)
  const tituloClaseLimpio = limpiarTextoVisible(sala.titulo);
  const editandoNombreEnSala =
    !modoPresentacion && editandoNombreCodigo === sala.codigo;
  const guardandoNombreEnSala = guardandoNombreCodigo === sala.codigo;
  const enunciadoLimpio = sala.pregunta
    ? limpiarTextoVisible(sala.pregunta.enunciado)
    : "";
  const esDiapositivaQr = modoPresentacion && indiceActual === -1;
  const tieneAnterior = modoPresentacion ? indiceActual >= 0 : indiceActual > 0;
  const tieneSiguiente = indiceActual < totalSlides - 1 && totalSlides > 0;
  const totalVotosOpciones = conteoOpciones.reduce((acc, item) => acc + item.votos, 0);
  const mostrarSolucionTest =
    tieneClaveCorrecta && (revelarTest || !sala.pregunta?.abierta);
  const visualizacionActiva: TipoVisualizacion =
    sala.pregunta?.tipo === "nube" ? "nube" : visualizacionVista;
  const estaEditando = indiceEditando !== null;
  const puedeEditarActual =
    sala.slideIndex >= 0 && sala.slideIndex < sala.slides.length;

  const radioDonut = modoPresentacion ? 108 : 74;
  const grosorDonut = modoPresentacion ? 32 : 24;
  const viewBoxDonut = modoPresentacion ? "0 0 264 264" : "0 0 192 192";
  const centroDonut = modoPresentacion ? 132 : 96;
  const circunferenciaDonut = 2 * Math.PI * radioDonut;
  let acumuladoOffset = 0;

  const totalEspiral = itemsEspiralNube.length;

  const renderMetrica = (votos: number, pct: number) => {
    const etiquetaVotos = `${votos} ${votos === 1 ? "voto" : "votos"}`;
    const colorTexto =
      modoPresentacion && temaActivo.esOscuro ? "text-white" : "text-[#14284b]";

    if (modoMetricasVista === "porcentaje") {
      return (
        <span
          className={
            modoPresentacion
              ? `text-xl font-black ${colorTexto} shrink-0 tabular-nums`
              : "text-xs font-black text-[#14284b] shrink-0 tabular-nums"
          }
        >
          {pct}%
        </span>
      );
    }
    if (modoMetricasVista === "conteo") {
      return (
        <span
          className={
            modoPresentacion
              ? `text-xl font-black ${colorTexto} shrink-0 tabular-nums`
              : "text-xs font-black text-[#14284b] shrink-0 tabular-nums"
          }
        >
          {etiquetaVotos}
        </span>
      );
    }
    return (
      <span className="inline-flex items-baseline gap-1.5 shrink-0 tabular-nums">
        <span
          className={
            modoPresentacion
              ? `text-xl font-black ${colorTexto}`
              : "text-xs font-black text-[#14284b]"
          }
        >
          {pct}%
        </span>
        <span
          className={
            modoPresentacion
              ? "text-sm font-bold text-slate-400"
              : "text-[11px] font-bold text-slate-500"
          }
        >
          · {etiquetaVotos}
        </span>
      </span>
    );
  };

  return (
    <main
      ref={presentacionRef}
      className={
        modoPresentacion
          ? esDiapositivaQr
            ? `fixed inset-0 z-40 h-screen w-screen overflow-hidden ${temaActivo.bgPagina} ${temaActivo.textoPrincipal} px-5 py-3 sm:px-8 sm:py-4 flex flex-col relative transition-colors duration-300`
            : `fixed inset-0 z-40 min-h-screen w-screen overflow-y-auto ${temaActivo.bgPagina} ${temaActivo.textoPrincipal} px-5 py-4 sm:px-8 sm:py-5 flex flex-col relative transition-colors duration-300`
          : "min-h-screen bg-slate-50/80 text-[#14284b] p-4 sm:p-5"
      }
    >
      <div
        className={
          modoPresentacion
            ? esDiapositivaQr
              ? "w-full flex-1 min-h-0 flex flex-col gap-2.5 relative z-10"
              : "w-full flex-1 flex flex-col space-y-4 relative z-10"
            : "max-w-7xl mx-auto space-y-4"
        }
      >
        {avisoSala && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold px-4 py-2.5 rounded-xl">
            {avisoSala}
          </div>
        )}

        <header
          className={`flex flex-wrap items-center justify-between gap-3 px-4 rounded-2xl border transition shrink-0 ${
            modoPresentacion
              ? esDiapositivaQr
                ? `py-2 ${temaActivo.bgTarjeta} ${temaActivo.bordeTarjeta}`
                : `py-3 ${temaActivo.bgTarjeta} ${temaActivo.bordeTarjeta}`
              : "py-3 bg-white border-slate-200 shadow-2xs"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {!modoPresentacion && (
              <button
                type="button"
                onClick={salirDeClase}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#14284b] hover:bg-slate-100 transition shrink-0"
              >
                ← Clases
              </button>
            )}
            <div className="min-w-0 flex items-center gap-2 flex-1">
              {editandoNombreEnSala ? (
                <div className="flex flex-wrap items-center gap-1.5 flex-1 max-w-md">
                  <input
                    type="text"
                    autoFocus
                    value={borradorNombreClase}
                    onChange={(e) => setBorradorNombreClase(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void guardarNombreClase(sala.codigo);
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        cancelarEdicionNombreClase();
                      }
                    }}
                    aria-label="Editar nombre de la clase"
                    className="rounded-lg border border-[#7a1c2e] bg-white px-2.5 py-1 text-sm sm:text-base font-extrabold text-[#14284b] focus:outline-none focus:ring-2 focus:ring-[#7a1c2e]/20 min-w-[160px] flex-1"
                  />
                  <button
                    type="button"
                    disabled={guardandoNombreEnSala}
                    onClick={() => void guardarNombreClase(sala.codigo)}
                    className="px-2.5 py-1 rounded-lg bg-[#14284b] hover:bg-[#0d1b33] text-white text-xs font-bold transition disabled:opacity-50"
                  >
                    {guardandoNombreEnSala ? "..." : "Guardar"}
                  </button>
                  <button
                    type="button"
                    onClick={cancelarEdicionNombreClase}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 transition"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <>
                  {!modoPresentacion && (
                    <button
                      type="button"
                      onClick={() =>
                        iniciarEdicionNombreClase(sala.codigo, sala.titulo)
                      }
                      title="Editar nombre de la clase"
                      aria-label={`Editar nombre de la clase ${tituloClaseLimpio}`}
                      className="w-7 h-7 rounded-lg text-slate-400 hover:text-[#7a1c2e] hover:bg-[#7a1c2e]/10 flex items-center justify-center transition shrink-0"
                    >
                      <IconoLapiz className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <h1
                    className={`text-base sm:text-lg font-extrabold truncate ${
                      modoPresentacion ? temaActivo.textoPrincipal : "text-[#14284b]"
                    }`}
                  >
                    {tituloClaseLimpio}
                  </h1>
                </>
              )}
              <span
                style={{
                  backgroundColor: `${temaActivo.acentoHex}18`,
                  color: temaActivo.acentoHex,
                  borderColor: `${temaActivo.acentoHex}30`,
                }}
                className="text-[11px] font-extrabold tracking-widest uppercase px-2.5 py-1 rounded-lg border shrink-0"
              >
                {sala.codigo}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* SELECTOR DE 4 TEMAS VISUALES */}
            <div
              role="group"
              aria-label="Tema visual"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${
                modoPresentacion && temaActivo.esOscuro
                  ? "bg-slate-800/80 border-slate-700"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 hidden md:inline">
                Tema
              </span>
              {(Object.keys(TEMAS_TRIXY) as TemaId[]).map((id) => {
                const tItem = TEMAS_TRIXY[id];
                const activo = sala.tema === id;
                return (
                  <button
                    key={id}
                    type="button"
                    title={`${tItem.nombre}: ${tItem.descripcion}`}
                    onClick={() => void handleCambiarTema(id)}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition ${
                      activo
                        ? "bg-white text-[#14284b] shadow-2xs ring-1 ring-slate-300"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <span
                      style={{ backgroundColor: tItem.acentoHex }}
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                    />
                    <span className="hidden xl:inline">
                      {tItem.nombre.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {conectadosVivo} en vivo
            </span>

            <button
              type="button"
              onClick={() => setMostrarControlModal(true)}
              title="Vincular tu celular como control remoto"
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#14284b] text-xs font-bold transition whitespace-nowrap"
            >
              📱 Control
            </button>

            {!esDiapositivaQr && (
              <button
                type="button"
                onClick={() => setMostrarQrModal(true)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#14284b] text-xs font-bold transition whitespace-nowrap"
              >
                Mostrar QR
              </button>
            )}

            {modoPresentacion ? (
              <button
                type="button"
                onClick={salirPresentacion}
                className="px-3.5 py-1.5 rounded-xl bg-[#14284b] hover:bg-[#0d1b33] text-white text-xs font-bold transition whitespace-nowrap"
              >
                Salir (Esc)
              </button>
            ) : (
              <button
                type="button"
                onClick={activarPresentacion}
                className={`px-3.5 py-1.5 rounded-xl ${temaActivo.botonPrimario} ${temaActivo.botonPrimarioTexto} text-xs font-bold transition whitespace-nowrap`}
              >
                ▶ Presentar
              </button>
            )}
          </div>
        </header>

        {!modoPresentacion && (
          <section
            aria-label="Preguntas de la clase"
            className="bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-2xs space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                Preguntas de la clase ({totalSlides})
              </span>
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                Arrastra desde ⋮⋮ hacia los lados para cambiar el orden · Clic para ver o proyectar
              </span>
            </div>

            {totalSlides === 0 ? (
              <p className="text-xs text-slate-500 py-1">
                Aún no hay preguntas. Crea la primera en el panel de la derecha.
              </p>
            ) : (
              <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
                {sala.slides.map((item, idx) => {
                  const activa = idx === sala.slideIndex;
                  const editandoEsta = idx === indiceEditando;
                  const arrastrandoEsta = idx === indiceArrastrando;
                  const destinoEste =
                    idx === indiceDestinoArrastre &&
                    indiceArrastrando !== null &&
                    indiceArrastrando !== idx;
                  const etiquetaTipo =
                    item.tipo === "nube"
                      ? "Nube"
                      : item.tipo === "test"
                      ? "Test"
                      : "Encuesta";

                  return (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={(e) => {
                        setIndiceArrastrando(idx);
                        setIndiceDestinoArrastre(idx);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", String(idx));
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (indiceDestinoArrastre !== idx) {
                          setIndiceDestinoArrastre(idx);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const desdeTexto = e.dataTransfer.getData("text/plain");
                        const origenIdx =
                          indiceArrastrando !== null
                            ? indiceArrastrando
                            : Number.parseInt(desdeTexto, 10);
                        if (!Number.isNaN(origenIdx) && origenIdx !== idx) {
                          ejecutarReordenamiento(origenIdx, idx);
                        }
                        setIndiceArrastrando(null);
                        setIndiceDestinoArrastre(null);
                      }}
                      onDragEnd={() => {
                        setIndiceArrastrando(null);
                        setIndiceDestinoArrastre(null);
                      }}
                      className={`group flex items-center gap-1.5 rounded-xl border px-2 py-2 min-w-[235px] max-w-[295px] shrink-0 transition ${
                        arrastrandoEsta
                          ? "opacity-60 scale-[0.98] border-dashed border-[#14284b] bg-slate-100"
                          : destinoEste
                          ? "border-2 border-[#7a1c2e] bg-[#7a1c2e]/5 ring-2 ring-[#7a1c2e]/20"
                          : editandoEsta
                          ? "bg-amber-50/90 border-amber-400 shadow-2xs"
                          : activa
                          ? "bg-[#7a1c2e]/8 border-[#7a1c2e] shadow-2xs"
                          : "bg-slate-50/70 border-slate-200 hover:bg-slate-100/80"
                      }`}
                    >
                      <span
                        title="Arrastra para mover a otro lugar"
                        aria-label={`Arrastrar pregunta ${idx + 1}`}
                        className="px-1 py-1 rounded-md text-slate-400 group-hover:text-[#14284b] cursor-grab active:cursor-grabbing select-none text-xs font-black tracking-tighter shrink-0"
                      >
                        ⋮⋮
                      </span>

                      <button
                        type="button"
                        onClick={() => cambiarSlideInstantaneo(idx)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        <span
                          style={
                            activa ? { backgroundColor: temaActivo.acentoHex } : undefined
                          }
                          className={`w-6 h-6 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 ${
                            activa
                              ? "text-white"
                              : "bg-white text-[#14284b] border border-slate-200"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#14284b] truncate">
                            {limpiarTextoVisible(item.enunciado)}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {etiquetaTipo} · {(item.respuestas ?? []).length} resp.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => iniciarEdicionSlide(idx)}
                        title="Editar esta pregunta"
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition shrink-0 ${
                          editandoEsta
                            ? "bg-amber-500 text-white border-amber-500"
                            : "bg-white border-slate-200 text-slate-600 hover:text-[#14284b] hover:bg-slate-100"
                        }`}
                      >
                        Editar
                      </button>

                      <button
                        type="button"
                        onClick={() => proyectarSlideEnPantallaCompleta(idx)}
                        title="Proyectar esta pregunta en pantalla completa"
                        className="px-2 py-1 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-[#14284b] hover:bg-[#14284b] hover:text-white hover:border-[#14284b] transition shrink-0"
                      >
                        Ver
                      </button>

                      <button
                        type="button"
                        disabled={guardandoSlide}
                        onClick={() => void handleEliminarSlide(idx)}
                        title="Eliminar pregunta"
                        className="w-6 h-6 rounded-lg text-xs font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition shrink-0"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        <div
          className={
            modoPresentacion
              ? "w-full flex-1 min-h-0 flex flex-col"
              : "grid lg:grid-cols-12 gap-4 items-start"
          }
        >
          <div
            className={
              modoPresentacion
                ? "w-full flex-1 min-h-0 flex flex-col"
                : "lg:col-span-7 flex flex-col gap-3.5"
            }
          >
            <section
              className={
                modoPresentacion
                  ? esDiapositivaQr
                    ? `${temaActivo.bgTarjeta} px-5 py-3.5 sm:px-8 sm:py-4 rounded-3xl border ${temaActivo.bordeTarjeta} space-y-2.5 flex-1 min-h-0 flex flex-col transition-all duration-300`
                    : `${temaActivo.bgTarjeta} px-6 py-6 sm:px-10 sm:py-7 rounded-3xl border ${temaActivo.bordeTarjeta} space-y-6 flex-1 flex flex-col transition-all duration-300`
                  : "bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4 flex flex-col"
              }
            >
              <div
                className={`flex flex-wrap items-center justify-between gap-2 border-b shrink-0 ${
                  modoPresentacion && temaActivo.esOscuro
                    ? "border-slate-800"
                    : "border-slate-100"
                } ${esDiapositivaQr ? "pb-2" : "pb-3"}`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                      modoPresentacion && temaActivo.esOscuro
                        ? "bg-slate-800 text-slate-200"
                        : "bg-[#14284b]/10 text-[#14284b]"
                    }`}
                  >
                    {esDiapositivaQr
                      ? "Ingreso · QR"
                      : totalSlides > 0
                      ? `Pregunta ${Math.max(0, indiceActual) + 1} de ${totalSlides}`
                      : "Sin preguntas"}
                  </span>

                  {!esDiapositivaQr && sala.pregunta && (
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 ${
                        sala.pregunta.abierta
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          sala.pregunta.abierta ? "bg-emerald-600" : "bg-slate-500"
                        }`}
                      />
                      {sala.pregunta.abierta ? "En vivo" : "Cerrada"}
                    </span>
                  )}

                  {!esDiapositivaQr && (
                    <span
                      style={{
                        color: temaActivo.acentoHex,
                        backgroundColor: `${temaActivo.acentoHex}14`,
                      }}
                      className="text-xs font-extrabold px-2.5 py-0.5 rounded-full ml-1 tabular-nums"
                    >
                      {sala.respuestas.length}{" "}
                      {sala.respuestas.length === 1 ? "respuesta" : "respuestas"}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!esDiapositivaQr && sala.pregunta && sala.pregunta.tipo !== "nube" && (
                    <div
                      role="group"
                      aria-label="Estilo de gráfica"
                      className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5"
                    >
                      <button
                        type="button"
                        onClick={() => setVisualizacionVista("donut")}
                        title="Gráfico Donut"
                        aria-label="Gráfico Donut"
                        className={`p-1.5 rounded-lg transition ${
                          visualizacionVista === "donut"
                            ? "bg-white text-[#14284b] shadow-2xs"
                            : "text-slate-500 hover:text-[#14284b]"
                        }`}
                      >
                        <svg
                          className="w-3.5 h-3.5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <circle cx="12" cy="12" r="7.5" />
                          <path d="M12 4.5a7.5 7.5 0 0 1 7.5 7.5" strokeWidth="3.2" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        onClick={() => setVisualizacionVista("barras")}
                        title="Gráfico de Barras"
                        aria-label="Gráfico de Barras"
                        className={`p-1.5 rounded-lg transition ${
                          visualizacionVista === "barras"
                            ? "bg-white text-[#14284b] shadow-2xs"
                            : "text-slate-500 hover:text-[#14284b]"
                        }`}
                      >
                        <svg
                          className="w-3.5 h-3.5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <rect x="4" y="10" width="3.5" height="9" rx="1" />
                          <rect x="10.25" y="5" width="3.5" height="14" rx="1" />
                          <rect x="16.5" y="13" width="3.5" height="6" rx="1" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        onClick={() => setVisualizacionVista("nube")}
                        title="Nube de palabras"
                        aria-label="Nube de palabras"
                        className={`p-1.5 rounded-lg transition ${
                          visualizacionVista === "nube"
                            ? "bg-white text-[#14284b] shadow-2xs"
                            : "text-slate-500 hover:text-[#14284b]"
                        }`}
                      >
                        <svg
                          className="w-3.5 h-3.5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M7 18h10a4 4 0 0 0 .7-7.94A5.5 5.5 0 0 0 7.1 8.6 3.5 3.5 0 0 0 7 18Z" />
                          <path d="M9.5 14h5" />
                        </svg>
                      </button>
                    </div>
                  )}

                  {!esDiapositivaQr && sala.pregunta && sala.pregunta.tipo !== "nube" && (
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                      {(
                        [
                          { id: "porcentaje", label: "%" },
                          { id: "conteo", label: "#" },
                          { id: "ambos", label: "Ambos" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setModoMetricasVista(m.id)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                            modoMetricasVista === m.id
                              ? "bg-white text-[#14284b] shadow-2xs"
                              : "text-slate-500 hover:text-[#14284b]"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {!esDiapositivaQr && tieneClaveCorrecta && (
                    <button
                      type="button"
                      onClick={() => void handleAlternarRevelar()}
                      className="px-2.5 py-1 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100 transition"
                    >
                      {mostrarSolucionTest ? "Ocultar" : "Revelar"}
                    </button>
                  )}

                  {!esDiapositivaQr && sala.pregunta && sala.respuestas.length > 0 && (
                    <button
                      type="button"
                      disabled={reseteando}
                      onClick={() => void handleResetearRespuestas()}
                      className="px-2.5 py-1 rounded-xl border border-amber-300 bg-amber-50/80 text-amber-800 text-[11px] font-bold hover:bg-amber-100 transition disabled:opacity-50"
                    >
                      {reseteando ? "..." : "Resetear"}
                    </button>
                  )}

                  {!esDiapositivaQr && sala.pregunta?.abierta && (
                    <button
                      type="button"
                      onClick={() => void handleCerrar()}
                      className="px-2.5 py-1 rounded-xl border border-rose-200 text-rose-600 text-[11px] font-semibold hover:bg-rose-50"
                    >
                      Cerrar
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!tieneAnterior}
                    onClick={irAnterior}
                    className="px-2.5 py-1 rounded-xl border border-slate-300 bg-white text-[11px] font-bold text-[#14284b] hover:bg-slate-100 disabled:opacity-40 transition"
                  >
                    ← Ant.
                  </button>

                  <button
                    type="button"
                    disabled={!tieneSiguiente}
                    onClick={irSiguiente}
                    className={`px-3 py-1 rounded-xl ${temaActivo.botonPrimario} ${temaActivo.botonPrimarioTexto} text-[11px] font-bold disabled:opacity-40 transition`}
                  >
                    {esDiapositivaQr ? "Iniciar →" : "Sig. →"}
                  </button>

                  {!modoPresentacion && puedeEditarActual && (
                    <button
                      type="button"
                      onClick={() => iniciarEdicionSlide(sala.slideIndex)}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold transition ${
                        indiceEditando === sala.slideIndex
                          ? "bg-amber-500 text-white border-amber-500"
                          : "border-[#14284b]/30 bg-slate-50 text-[#14284b] hover:bg-[#14284b] hover:text-white"
                      }`}
                    >
                      Editar pregunta
                    </button>
                  )}
                </div>
              </div>

              {esDiapositivaQr ? (
                <div className="py-1 flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-2.5">
                  <div className="space-y-0.5">
                    <p
                      style={{ color: temaActivo.acentoHex }}
                      className="text-xs sm:text-sm font-extrabold uppercase tracking-widest"
                    >
                      ¡Súmate a la clase en vivo!
                    </p>
                    <div
                      className={`text-4xl sm:text-6xl font-black tracking-widest leading-none ${temaActivo.textoPrincipal}`}
                    >
                      {sala.codigo}
                    </div>
                  </div>

                  {qrUrl && (
                    <div
                      style={{ borderColor: `${temaActivo.acentoHex}35` }}
                      className="relative inline-flex items-center justify-center rounded-2xl border-2 p-2.5 bg-white shadow-sm"
                    >
                      <img
                        src={qrUrl}
                        alt={`QR de la sala ${sala.codigo}`}
                        className="w-40 h-40 sm:w-48 sm:h-48 lg:w-52 lg:h-52 rounded-xl block"
                      />
                      <div className="w-10 h-10 rounded-full bg-white border-2 border-[#14284b] shadow-xs flex items-center justify-center overflow-hidden absolute">
                        <img
                          src="/trixy-qr.jpg"
                          alt="Símbolo TRIXY MENTOR"
                          className="w-7 h-7 object-contain mix-blend-multiply"
                        />
                      </div>
                    </div>
                  )}

                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 text-xs sm:text-sm font-extrabold">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    {conectadosVivo}{" "}
                    {conectadosVivo === 1
                      ? "estudiante conectado"
                      : "estudiantes conectados"}
                  </div>
                </div>
              ) : !sala.pregunta ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-sm font-bold text-[#14284b]">
                    Aún no hay una pregunta seleccionada
                  </p>
                  <p className="text-xs text-slate-500">
                    Crea una pregunta en el panel derecho o elige una de la barra superior.
                  </p>
                </div>
              ) : (
                <div
                  className={
                    modoPresentacion
                      ? "space-y-6 flex-1 flex flex-col justify-center"
                      : "space-y-4"
                  }
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2
                      className={
                        modoPresentacion
                          ? `text-3xl sm:text-5xl font-black ${temaActivo.textoPrincipal} leading-tight tracking-tight`
                          : "text-lg sm:text-xl font-extrabold text-[#14284b] leading-snug"
                      }
                    >
                      {enunciadoLimpio}
                    </h2>

                    {resumenTest && mostrarSolucionTest && (
                      <span className="px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold shrink-0">
                        {resumenTest.pctAciertos}% aciertos ({resumenTest.aciertos}/
                        {resumenTest.total})
                      </span>
                    )}
                  </div>

                  {visualizacionActiva === "nube" ? (
                    <div className="space-y-2.5">
                      {itemsEspiralNube.length === 0 ? (
                        <div
                          className={`rounded-3xl border border-dashed border-slate-300/90 text-center text-slate-400 flex flex-col items-center justify-center gap-2 ${
                            modoPresentacion
                              ? "min-h-[300px] p-10 text-base font-medium"
                              : "bg-slate-50 p-7 text-xs"
                          }`}
                        >
                          <span>Esperando respuestas de los estudiantes...</span>
                        </div>
                      ) : (
                        <div
                          className={`relative flex flex-col justify-between overflow-hidden ${
                            modoPresentacion
                              ? `rounded-3xl border ${temaActivo.bordeTarjeta} px-7 py-7 min-h-[340px] flex-1`
                              : "rounded-2xl bg-slate-50/85 border border-slate-200/80 p-4 min-h-[210px]"
                          }`}
                        >
                          <div
                            className={`flex flex-wrap items-center justify-center content-center flex-1 ${
                              modoPresentacion ? "gap-x-5 gap-y-3" : "gap-x-4 gap-y-2.5"
                            }`}
                          >
                            {itemsEspiralNube.map((item, idx) => {
                              const denom = Math.max(1, totalEspiral - 1);
                              const factorRecencia = 1 - idx / denom;
                              const colorPalabra =
                                temaActivo.paletaGraficas[
                                  idx % temaActivo.paletaGraficas.length
                                ];

                              const escalaEspiral = Number(
                                (0.58 + factorRecencia * 0.57).toFixed(2)
                              );

                              const tamanoPx = modoPresentacion
                                ? Math.round(16 + factorRecencia * 24)
                                : Math.round(12 + factorRecencia * 14);

                              const angulo = idx * ANGULO_AUREO;
                              const radioEspiral = (1 - factorRecencia * 0.7) * 14;
                              const desplX = Number(
                                (Math.cos(angulo) * radioEspiral).toFixed(1)
                              );
                              const desplY = Number(
                                (Math.sin(angulo) * radioEspiral).toFixed(1)
                              );
                              const inclinacion = Number(
                                (Math.sin(angulo) * 2.2).toFixed(1)
                              );
                              const opacidad = Number(
                                (0.45 + factorRecencia * 0.55).toFixed(2)
                              );

                              const etiquetaCantidad =
                                sala.pregunta?.tipo === "nube"
                                  ? `${item.cantidad} ${
                                      item.cantidad === 1 ? "vez" : "veces"
                                    }`
                                  : modoMetricasVista === "porcentaje"
                                  ? `${item.pct}%`
                                  : modoMetricasVista === "conteo"
                                  ? `${item.cantidad}`
                                  : `${item.pct}% · ${item.cantidad}`;

                              const puedeModerarPalabra =
                                !modoPresentacion && sala.pregunta?.tipo === "nube";

                              return (
                                <button
                                  key={item.clave}
                                  type="button"
                                  disabled={!puedeModerarPalabra}
                                  onClick={() =>
                                    puedeModerarPalabra &&
                                    void handleOcultarPalabra(item.clave)
                                  }
                                  title={
                                    puedeModerarPalabra
                                      ? "Clic para ocultar esta palabra"
                                      : undefined
                                  }
                                  style={{
                                    opacity: opacidad,
                                    transform: `translate3d(${desplX}px, ${desplY}px, 0) scale(${escalaEspiral}) rotate(${inclinacion}deg)`,
                                  }}
                                  className={`inline-flex flex-col items-center justify-center select-none transition-all duration-500 ease-out px-1.5 py-0.5 rounded-xl ${
                                    puedeModerarPalabra
                                      ? "hover:bg-rose-50/90 hover:ring-1 hover:ring-rose-300 cursor-pointer"
                                      : "cursor-default"
                                  }`}
                                >
                                  <span
                                    style={{
                                      fontSize: `${tamanoPx}px`,
                                      color: colorPalabra,
                                      fontWeight: factorRecencia > 0.65 ? 900 : 700,
                                    }}
                                    className="leading-tight tracking-tight"
                                  >
                                    {item.texto}
                                  </span>
                                  <span
                                    style={{
                                      backgroundColor: `${colorPalabra}18`,
                                      color: colorPalabra,
                                    }}
                                    className="mt-0.5 text-[10px] font-extrabold px-2 py-0.5 rounded-full tabular-nums"
                                  >
                                    {etiquetaCantidad}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {totalTerminosUnicosNube > LIMITE_PALABRAS_NUBE && (
                            <div className="pt-3 text-center">
                              <span className="inline-block text-[11px] font-semibold text-slate-500 bg-white/80 border border-slate-200/70 px-3 py-0.5 rounded-full tabular-nums">
                                Mostrando las {LIMITE_PALABRAS_NUBE} más recientes de{" "}
                                {totalTerminosUnicosNube} términos únicos
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {!modoPresentacion && ocultasNube.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100/80 border border-slate-200 rounded-xl px-3 py-2">
                          <span className="text-[11px] font-bold text-slate-500">
                            Ocultas ({ocultasNube.length}) · Clic para restaurar:
                          </span>
                          {ocultasNube.map((palabra) => (
                            <button
                              key={palabra}
                              type="button"
                              onClick={() => void handleOcultarPalabra(palabra)}
                              className="px-2 py-0.5 rounded-lg bg-white border border-slate-300 text-[11px] font-semibold text-slate-600 hover:text-emerald-700 hover:border-emerald-400 transition"
                            >
                              + {palabra}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : visualizacionActiva === "donut" ? (
                    <div
                      className={
                        modoPresentacion
                          ? "grid lg:grid-cols-12 gap-8 items-center py-2"
                          : "grid sm:grid-cols-12 gap-5 items-center py-1"
                      }
                    >
                      <div
                        className={
                          modoPresentacion
                            ? "lg:col-span-5 flex flex-col items-center justify-center"
                            : "sm:col-span-5 flex flex-col items-center justify-center"
                        }
                      >
                        <div
                          className={
                            modoPresentacion
                              ? "relative w-68 h-68 sm:w-76 sm:h-76 flex items-center justify-center"
                              : "relative w-48 h-48 flex items-center justify-center"
                          }
                        >
                          <svg
                            viewBox={viewBoxDonut}
                            className={
                              modoPresentacion
                                ? "w-68 h-68 sm:w-76 sm:h-76 -rotate-90"
                                : "w-48 h-48 -rotate-90"
                            }
                          >
                            <circle
                              cx={centroDonut}
                              cy={centroDonut}
                              r={radioDonut}
                              fill="none"
                              stroke={
                                modoPresentacion && temaActivo.esOscuro
                                  ? "#1e293b"
                                  : "#e2e8f0"
                              }
                              strokeWidth={grosorDonut}
                            />
                            {totalVotosOpciones > 0 &&
                              conteoOpciones.map((item) => {
                                if (item.votos === 0) return null;
                                const longitud =
                                  (item.votos / totalVotosOpciones) *
                                  circunferenciaDonut;
                                const dashArray = `${longitud} ${circunferenciaDonut}`;
                                const dashOffset = -acumuladoOffset;
                                acumuladoOffset += longitud;
                                return (
                                  <circle
                                    key={item.opcion}
                                    cx={centroDonut}
                                    cy={centroDonut}
                                    r={radioDonut}
                                    fill="none"
                                    strokeLinecap="round"
                                    stroke={
                                      mostrarSolucionTest && item.esCorrecta
                                        ? "#059669"
                                        : item.color
                                    }
                                    strokeWidth={grosorDonut}
                                    strokeDasharray={dashArray}
                                    strokeDashoffset={dashOffset}
                                    className="transition-all duration-500"
                                  />
                                );
                              })}
                          </svg>
                          <div className="absolute text-center">
                            <span
                              className={
                                modoPresentacion
                                  ? `text-5xl font-black ${temaActivo.textoPrincipal} block leading-none tabular-nums`
                                  : "text-3xl font-black text-[#14284b] block leading-none tabular-nums"
                              }
                            >
                              {totalVotosOpciones}
                            </span>
                            <span className="text-xs font-bold text-slate-400 mt-1 block">
                              {totalVotosOpciones === 1 ? "voto" : "votos"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div
                        className={
                          modoPresentacion
                            ? "lg:col-span-7 space-y-3"
                            : "sm:col-span-7 space-y-2"
                        }
                      >
                        {conteoOpciones.map((item, idx) => {
                          const pct =
                            totalVotosOpciones > 0
                              ? Math.round((item.votos / totalVotosOpciones) * 100)
                              : 0;
                          const destacarCorrecta =
                            mostrarSolucionTest && item.esCorrecta;
                          const colorBadge = destacarCorrecta ? "#059669" : item.color;

                          return (
                            <div
                              key={item.opcion}
                              className={`rounded-2xl border flex items-center justify-between gap-3 transition ${
                                destacarCorrecta
                                  ? "border-emerald-500 bg-emerald-500/15"
                                  : modoPresentacion && temaActivo.esOscuro
                                  ? "border-slate-800 bg-slate-950/60"
                                  : "border-slate-200 bg-slate-50/60"
                              } ${modoPresentacion ? "px-5 py-3.5" : "px-3.5 py-2"}`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  style={{ backgroundColor: colorBadge }}
                                  className="w-3.5 h-3.5 rounded-full shrink-0"
                                />
                                <span
                                  className={
                                    modoPresentacion
                                      ? `font-extrabold text-xl ${temaActivo.textoPrincipal} truncate`
                                      : "font-bold text-xs sm:text-sm text-[#14284b] truncate"
                                  }
                                >
                                  {idx + 1}. {item.opcion}
                                </span>
                                {destacarCorrecta && (
                                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
                                    Correcta
                                  </span>
                                )}
                              </div>
                              {renderMetrica(item.votos, pct)}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className={modoPresentacion ? "space-y-3.5" : "space-y-2.5"}>
                      {conteoOpciones.map((item, idx) => {
                        const pct =
                          totalVotosOpciones > 0
                            ? Math.round((item.votos / totalVotosOpciones) * 100)
                            : 0;
                        const destacarCorrecta =
                          mostrarSolucionTest && item.esCorrecta;
                        const colorBarra = destacarCorrecta
                          ? "#059669"
                          : item.color;

                        return (
                          <div
                            key={item.opcion}
                            className={`rounded-2xl border transition space-y-2 ${
                              destacarCorrecta
                                ? "border-emerald-500 bg-emerald-500/15"
                                : modoPresentacion && temaActivo.esOscuro
                                ? "border-slate-800 bg-slate-950/60"
                                : "border-slate-200 bg-slate-50/60"
                            } ${modoPresentacion ? "px-6 py-4" : "p-3"}`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  style={{ backgroundColor: colorBarra }}
                                  className={`rounded-full text-white font-extrabold flex items-center justify-center shrink-0 ${
                                    modoPresentacion
                                      ? "w-8 h-8 text-sm"
                                      : "w-6 h-6 text-[11px]"
                                  }`}
                                >
                                  {destacarCorrecta ? "✓" : idx + 1}
                                </span>
                                <span
                                  className={
                                    modoPresentacion
                                      ? `font-extrabold text-xl ${temaActivo.textoPrincipal}`
                                      : "font-bold text-xs sm:text-sm text-[#14284b]"
                                  }
                                >
                                  {item.opcion}
                                </span>
                                {destacarCorrecta && (
                                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white shrink-0">
                                    Correcta
                                  </span>
                                )}
                              </div>
                              {renderMetrica(item.votos, pct)}
                            </div>
                            <div
                              className={`w-full rounded-full overflow-hidden border ${
                                modoPresentacion && temaActivo.esOscuro
                                  ? "bg-slate-800 border-slate-700"
                                  : "bg-slate-100 border-slate-200/60"
                              } ${modoPresentacion ? "h-4" : "h-2.5"}`}
                            >
                              <div
                                style={{
                                  width: `${pct}%`,
                                  backgroundColor: colorBarra,
                                }}
                                className="h-full rounded-full transition-all duration-500 ease-out"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {comentariosRecibidos.length > 0 && (
                    <div className="border-t border-slate-100 pt-3 space-y-2">
                      <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                        Comentarios ({comentariosRecibidos.length})
                      </h3>
                      <div className="grid sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                        {comentariosRecibidos.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-start justify-between gap-2"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <p
                                style={{ color: temaActivo.acentoHex }}
                                className="text-xs font-bold"
                              >
                                {limpiarTextoVisible(item.valor)}
                              </p>
                              <p className="text-xs text-slate-700 leading-relaxed">
                                “{limpiarTextoVisible(item.comentario ?? "")}”
                              </p>
                            </div>
                            {!modoPresentacion && (
                              <button
                                type="button"
                                onClick={() => void handleOcultarComentario(item.id)}
                                title="Ocultar comentario"
                                className="text-xs font-bold text-slate-400 hover:text-rose-600 px-1.5 py-0.5 rounded-md hover:bg-rose-50 shrink-0"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {modoPresentacion && (
              <div
                className={`flex items-center justify-between gap-4 px-2 text-slate-500 select-none shrink-0 ${
                  esDiapositivaQr ? "pt-0" : "pt-1"
                }`}
              >
                <div className="inline-flex items-center gap-2.5 bg-white/90 border border-slate-200/80 px-3.5 py-1.5 rounded-full shadow-2xs">
                  <img
                    src="/logo-trixy.png"
                    alt="TRIXY MENTOR"
                    className="h-5 w-auto object-contain"
                  />
                  <span className="text-xs font-extrabold tracking-wide text-[#14284b]">
                    TRIXY MENTOR
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 hidden sm:inline">
                    · {temaActivo.nombre}
                  </span>
                </div>

                <span className="text-[11px] font-semibold text-slate-400">
                  Sala {sala.codigo}
                </span>
              </div>
            )}

            {!modoPresentacion && (
              <section className="bg-white px-4 py-3 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7a1c2e]">
                      Enlace para estudiantes
                    </span>
                    <span className="text-xs font-black tracking-widest px-2 py-0.5 rounded-md bg-slate-100 text-[#14284b]">
                      {sala.codigo}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {enlaceEstudiante || `/estudiante?sala=${sala.codigo}`}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={copiarEnlaceEstudiante}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#14284b] transition"
                  >
                    {copiadoEnlace ? "✓ Copiado" : "Copiar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMostrarQrModal(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#14284b] hover:bg-[#0d1b33] text-white text-xs font-bold transition"
                  >
                    QR grande
                  </button>
                </div>
              </section>
            )}
          </div>

          {!modoPresentacion && (
            <form
              onSubmit={handleGuardarPregunta}
              className={`lg:col-span-5 bg-white p-5 rounded-2xl border shadow-2xs space-y-4 transition ${
                estaEditando
                  ? "border-amber-400 ring-2 ring-amber-200/60"
                  : "border-slate-200"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-[#14284b]">
                    {estaEditando
                      ? `Editar pregunta #${indiceEditando + 1}`
                      : "Nueva pregunta"}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {estaEditando && (
                    <button
                      type="button"
                      onClick={() => limpiarFormularioPregunta()}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-100"
                    >
                      Cancelar
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={guardandoSlide}
                    className={`py-1.5 px-3.5 rounded-xl text-white text-xs font-bold transition disabled:opacity-60 ${
                      estaEditando
                        ? "bg-[#14284b] hover:bg-[#0d1b33]"
                        : "bg-[#7a1c2e] hover:bg-[#5e1322]"
                    }`}
                  >
                    {guardandoSlide
                      ? "Guardando..."
                      : estaEditando
                      ? "Guardar cambios"
                      : "+ Agregar pregunta"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => cambiarTipoPregunta("test")}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1 ${
                    tipo === "test"
                      ? "bg-[#14284b] text-white border-[#14284b]"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold leading-none">
                    <span
                      className={`w-4 h-4 rounded-xs inline-flex items-center justify-center ${
                        tipo === "test"
                          ? "bg-emerald-500 text-white"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      ✓
                    </span>
                    <span
                      className={`w-4 h-4 rounded-xs inline-flex items-center justify-center ${
                        tipo === "test"
                          ? "bg-rose-500 text-white"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      ×
                    </span>
                  </span>
                  <span>Tipo test</span>
                </button>

                <button
                  type="button"
                  onClick={() => cambiarTipoPregunta("opcion")}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1 ${
                    tipo === "opcion"
                      ? "bg-[#14284b] text-white border-[#14284b]"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <svg
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="5" cy="7" r="1.5" fill="currentColor" stroke="none" />
                    <line x1="10" y1="7" x2="19" y2="7" />
                    <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
                    <line x1="10" y1="12" x2="19" y2="12" />
                    <circle cx="5" cy="17" r="1.5" fill="currentColor" stroke="none" />
                    <line x1="10" y1="17" x2="19" y2="17" />
                  </svg>
                  <span>Encuesta</span>
                </button>

                <button
                  type="button"
                  onClick={() => cambiarTipoPregunta("nube")}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1 ${
                    tipo === "nube"
                      ? "bg-[#14284b] text-white border-[#14284b]"
                      : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <svg
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M7 18h10a4 4 0 0 0 .7-7.94A5.5 5.5 0 0 0 7.1 8.6 3.5 3.5 0 0 0 7 18Z" />
                    <path d="M9.5 14h5" />
                  </svg>
                  <span>Nube</span>
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Título de la pregunta
                  </label>
                  {objetivoVoz && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#7a1c2e]">
                      <span className="w-2 h-2 rounded-full bg-rose-600" />
                      Escuchando...
                    </span>
                  )}
                </div>

                <div
                  className={`flex items-center rounded-xl border bg-white pr-1.5 transition ${
                    objetivoVoz === "enunciado"
                      ? "border-[#7a1c2e] ring-2 ring-[#7a1c2e]/20"
                      : "border-slate-300 focus-within:border-[#7a1c2e]"
                  }`}
                >
                  <input
                    type="text"
                    value={enunciado}
                    onChange={(e) => setEnunciado(e.target.value)}
                    placeholder="Escribe aquí tu pregunta"
                    className="flex-1 bg-transparent pl-3 pr-2 py-2 text-sm text-[#14284b] focus:outline-none min-w-0"
                  />
                  <button
                    type="button"
                    onClick={alternarDictadoPregunta}
                    title={
                      objetivoVoz === "enunciado"
                        ? "Detener dictado por voz"
                        : "Dictar pregunta con el micrófono"
                    }
                    aria-label={
                      objetivoVoz === "enunciado"
                        ? "Detener dictado por voz"
                        : "Dictar pregunta con el micrófono"
                    }
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition shrink-0 ${
                      objetivoVoz === "enunciado"
                        ? "bg-[#7a1c2e] text-white"
                        : "text-slate-500 hover:text-[#14284b] hover:bg-slate-100"
                    }`}
                  >
                    <IconoMicrofono className="w-4 h-4" />
                  </button>
                </div>

                {avisoVoz && (
                  <p className="text-[11px] font-medium text-amber-700 mt-1">
                    {avisoVoz}
                  </p>
                )}
              </div>

              {(tipo === "opcion" || tipo === "test") && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Respuestas
                    </label>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {tipo === "test"
                        ? "Marca ✓ en la opción correcta"
                        : "Opciones de votación libre"}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {elecciones.map((el, idx) => {
                      const dictandoEsta = objetivoVoz === el.id;
                      return (
                        <div key={el.id} className="flex items-center gap-1.5">
                          <div
                            className={`flex-1 flex items-center rounded-xl border px-2.5 py-1 gap-1.5 min-w-0 transition ${
                              dictandoEsta
                                ? "border-[#7a1c2e] bg-white ring-2 ring-[#7a1c2e]/20"
                                : "border-slate-300 bg-slate-50/60 focus-within:bg-white focus-within:border-[#7a1c2e]"
                            }`}
                          >
                            <span className="text-[11px] font-extrabold text-slate-400 shrink-0">
                              {idx + 1}.
                            </span>
                            <input
                              type="text"
                              value={el.texto}
                              onChange={(e) =>
                                actualizarTextoEleccion(el.id, e.target.value)
                              }
                              placeholder={`Elección ${idx + 1}...`}
                              className="flex-1 bg-transparent py-0.5 text-sm text-[#14284b] focus:outline-none min-w-0"
                            />
                            <button
                              type="button"
                              onClick={() => alternarDictadoEleccion(el.id, el.texto)}
                              title={
                                dictandoEsta
                                  ? "Detener dictado en esta elección"
                                  : `Dictar elección ${idx + 1}`
                              }
                              aria-label={
                                dictandoEsta
                                  ? "Detener dictado en esta elección"
                                  : `Dictar elección ${idx + 1}`
                              }
                              className={`w-7 h-7 rounded-lg flex items-center justify-center transition shrink-0 ${
                                dictandoEsta
                                  ? "bg-[#7a1c2e] text-white"
                                  : "text-slate-400 hover:text-[#14284b] hover:bg-slate-100"
                              }`}
                            >
                              <IconoMicrofono className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {tipo === "test" && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setElecciones((prev) =>
                                    prev.map((item) =>
                                      item.id === el.id
                                        ? { ...item, correcta: true }
                                        : item
                                    )
                                  )
                                }
                                title="Marcar como respuesta correcta"
                                className={`px-2 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                                  el.correcta
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : "bg-white text-emerald-700 border-slate-300 hover:border-emerald-500"
                                }`}
                              >
                                ✓
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setElecciones((prev) =>
                                    prev.map((item) =>
                                      item.id === el.id
                                        ? { ...item, correcta: false }
                                        : item
                                    )
                                  )
                                }
                                title="Marcar como respuesta incorrecta"
                                className={`px-2 py-1.5 rounded-xl text-xs font-extrabold border transition ${
                                  !el.correcta
                                    ? "bg-rose-600 text-white border-rose-600"
                                    : "bg-white text-rose-700 border-slate-300 hover:border-rose-500"
                                }`}
                              >
                                ×
                              </button>
                            </div>
                          )}

                          {elecciones.length > 2 && (
                            <button
                              type="button"
                              onClick={() => quitarFilaEleccion(el.id)}
                              title="Quitar elección"
                              className="px-2 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={agregarFilaEleccion}
                    className="w-full py-1.5 px-3 rounded-xl border border-dashed border-slate-300 hover:border-[#14284b] text-xs font-bold text-[#14284b] bg-slate-50/50 hover:bg-slate-100/70 transition"
                  >
                    + Nueva elección
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                {(tipo === "opcion" || tipo === "test") && (
                  <>
                    <div className="space-y-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                        Visualización
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setConfigNueva((prev) => ({
                              ...prev,
                              visualizacion: "barras",
                            }))
                          }
                          className={`py-2 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1 ${
                            configNueva.visualizacion === "barras"
                              ? "bg-white text-[#14284b] border-[#14284b] shadow-2xs"
                              : "bg-slate-100/80 text-slate-600 border-slate-200 hover:bg-white"
                          }`}
                        >
                          <svg
                            className="w-4 h-4 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect x="4" y="10" width="3.5" height="9" rx="1" />
                            <rect x="10.25" y="5" width="3.5" height="14" rx="1" />
                            <rect x="16.5" y="13" width="3.5" height="6" rx="1" />
                          </svg>
                          <span>Barras</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setConfigNueva((prev) => ({
                              ...prev,
                              visualizacion: "donut",
                            }))
                          }
                          className={`py-2 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1 ${
                            configNueva.visualizacion === "donut"
                              ? "bg-white text-[#14284b] border-[#14284b] shadow-2xs"
                              : "bg-slate-100/80 text-slate-600 border-slate-200 hover:bg-white"
                          }`}
                        >
                          <svg
                            className="w-4 h-4 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <circle cx="12" cy="12" r="7.5" />
                            <path d="M12 4.5a7.5 7.5 0 0 1 7.5 7.5" strokeWidth="3.2" />
                          </svg>
                          <span>Donut</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setConfigNueva((prev) => ({
                              ...prev,
                              visualizacion: "nube",
                            }))
                          }
                          className={`py-2 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1 ${
                            configNueva.visualizacion === "nube"
                              ? "bg-white text-[#14284b] border-[#14284b] shadow-2xs"
                              : "bg-slate-100/80 text-slate-600 border-slate-200 hover:bg-white"
                          }`}
                        >
                          <svg
                            className="w-4 h-4 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M7 18h10a4 4 0 0 0 .7-7.94A5.5 5.5 0 0 0 7.1 8.6 3.5 3.5 0 0 0 7 18Z" />
                            <path d="M9.5 14h5" />
                          </svg>
                          <span>Nube</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                        Cifras
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: "porcentaje", label: "%" },
                            { id: "conteo", label: "Conteo" },
                            { id: "ambos", label: "Ambos" },
                          ] as const
                        ).map((m) => {
                          const activo = modoMetricasNueva === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setModoMetricasNueva(m.id)}
                              className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition ${
                                activo
                                  ? "bg-white text-[#14284b] border-[#14284b] shadow-2xs"
                                  : "bg-slate-100/80 text-slate-600 border-slate-200 hover:bg-white"
                              }`}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                <div className="divide-y divide-slate-200/70">
                  {(tipo === "opcion" || tipo === "test") && (
                    <div className="py-1.5 flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#14284b]">
                        Respuestas múltiples
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={configNueva.respuestasMultiples}
                        onClick={() =>
                          setConfigNueva((prev) => ({
                            ...prev,
                            respuestasMultiples: !prev.respuestasMultiples,
                          }))
                        }
                        className={`w-10 h-5 rounded-full transition p-0.5 shrink-0 ${
                          configNueva.respuestasMultiples
                            ? "bg-[#14284b]"
                            : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                            configNueva.respuestasMultiples
                              ? "translate-x-5"
                              : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  <div className="py-1.5 flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-[#14284b]">
                      Permitir comentarios
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={configNueva.permitirComentarios}
                      onClick={() =>
                        setConfigNueva((prev) => ({
                          ...prev,
                          permitirComentarios: !prev.permitirComentarios,
                        }))
                      }
                      className={`w-10 h-5 rounded-full transition p-0.5 shrink-0 ${
                        configNueva.permitirComentarios
                          ? "bg-[#14284b]"
                          : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                          configNueva.permitirComentarios
                            ? "translate-x-5"
                            : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* MODAL QR ESTUDIANTES */}
      {mostrarQrModal && (
        <div
          onClick={() => setMostrarQrModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-sm w-full p-6 text-center space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#7a1c2e]">
                Unirse a la clase
              </span>
              <button
                type="button"
                onClick={() => setMostrarQrModal(false)}
                className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100"
              >
                Cerrar
              </button>
            </div>

            <div className="text-4xl font-black tracking-widest text-[#14284b]">
              {sala.codigo}
            </div>

            {qrUrl && (
              <div className="relative inline-flex items-center justify-center rounded-2xl border border-slate-200 p-3 bg-white mx-auto">
                <img
                  src={qrUrl}
                  alt={`QR de la sala ${sala.codigo}`}
                  className="w-48 h-48 rounded-xl block"
                />
                <div className="w-10 h-10 rounded-full bg-white border-2 border-[#14284b] shadow-xs flex items-center justify-center overflow-hidden absolute">
                  <img
                    src="/trixy-qr.jpg"
                    alt="Símbolo TRIXY MENTOR"
                    className="w-7 h-7 object-contain mix-blend-multiply"
                  />
                </div>
              </div>
            )}

            <p className="text-xs text-slate-500 break-all">
              Enlace directo:{" "}
              <Link
                href={`/estudiante?sala=${sala.codigo}`}
                target="_blank"
                className="text-[#7a1c2e] font-semibold underline"
              >
                {enlaceEstudiante}
              </Link>
            </p>
          </div>
        </div>
      )}

      {/* MODAL QR CONTROL REMOTO PRIVADO (CELULAR DEL DOCENTE) */}
      {mostrarControlModal && (
        <div
          onClick={() => setMostrarControlModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-sm w-full p-6 text-center space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#14284b]">
                📱 Control remoto móvil
              </span>
              <button
                type="button"
                onClick={() => setMostrarControlModal(false)}
                className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100"
              >
                Cerrar
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Escanea este QR con tu teléfono para pasar diapositivas, cerrar votaciones
              y moderar palabras mientras caminas por el aula.
            </p>

            {qrControlUrl ? (
              <div className="inline-flex items-center justify-center rounded-2xl border border-slate-200 p-3 bg-white mx-auto">
                <img
                  src={qrControlUrl}
                  alt="QR Control Remoto"
                  className="w-48 h-48 rounded-xl block"
                />
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8">Generando enlace seguro...</p>
            )}

            {enlaceControlRemoto && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={copiarEnlaceControl}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#14284b] transition"
                >
                  {copiadoControl ? "✓ Enlace copiado" : "Copiar enlace privado"}
                </button>
                <Link
                  href={`/control?sala=${sala.codigo}&token=${sala.controlToken}`}
                  target="_blank"
                  className="px-3.5 py-2 rounded-xl bg-[#14284b] text-white text-xs font-bold hover:bg-[#0d1b33] transition"
                >
                  Abrir aquí ↗
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
