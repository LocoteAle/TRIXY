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

function crearEleccionesIniciales(conCorrectaPorDefecto = false): BorradorEleccion[] {
  return [
    { id: "el-1", texto: "", correcta: conCorrectaPorDefecto },
    { id: "el-2", texto: "", correcta: false },
  ];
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
  const [tipo, setTipo] = useState<TipoPregunta>("opcion");
  const [enunciado, setEnunciado] = useState("");
  const [dictandoPregunta, setDictandoPregunta] = useState(false);
  const [avisoVoz, setAvisoVoz] = useState("");
  const [elecciones, setElecciones] = useState<BorradorEleccion[]>(() =>
    crearEleccionesIniciales(false)
  );
  const [configNueva, setConfigNueva] = useState<ConfigPregunta>(CONFIG_DEFECTO);
  const [modoMetricasNueva, setModoMetricasNueva] = useState<ModoMetricas>("ambos");
  const [modoMetricasVista, setModoMetricasVista] = useState<ModoMetricas>("ambos");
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
  const baseEnunciadoVozRef = useRef<string>("");

  const detenerDictado = useCallback(() => {
    const inst = reconocimientoRef.current;
    reconocimientoRef.current = null;
    setDictandoPregunta(false);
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

  const alternarDictadoPregunta = useCallback(() => {
    setAvisoVoz("");

    if (dictandoPregunta) {
      detenerDictado();
      return;
    }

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

      const textoPrevio = enunciado.trim();
      baseEnunciadoVozRef.current = textoPrevio;

      instancia.onresult = (evento) => {
        let transcripcion = "";
        for (let i = 0; i < evento.results.length; i++) {
          transcripcion += evento.results[i][0]?.transcript ?? "";
        }
        const limpio = transcripcion.trim();
        if (!limpio) return;
        const capitalizado = limpio.charAt(0).toUpperCase() + limpio.slice(1);
        setEnunciado(
          baseEnunciadoVozRef.current
            ? `${baseEnunciadoVozRef.current} ${capitalizado}`
            : capitalizado
        );
      };

      instancia.onerror = (evento) => {
        reconocimientoRef.current = null;
        setDictandoPregunta(false);
        if (evento?.error === "not-allowed") {
          setAvisoVoz("Permite el acceso al micrófono en tu navegador para dictar.");
        } else if (evento?.error !== "no-speech" && evento?.error !== "aborted") {
          setAvisoVoz("No se pudo capturar el audio. Intenta de nuevo.");
        }
      };

      instancia.onend = () => {
        reconocimientoRef.current = null;
        setDictandoPregunta(false);
      };

      reconocimientoRef.current = instancia;
      setDictandoPregunta(true);
      instancia.start();
    } catch {
      reconocimientoRef.current = null;
      setDictandoPregunta(false);
      setAvisoVoz("No se pudo iniciar el micrófono.");
    }
  }, [dictandoPregunta, detenerDictado, enunciado]);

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
    const guardada = (
      sala?.pregunta?.config as (ConfigPregunta & { modoMetricas?: ModoMetricas }) | undefined
    )?.modoMetricas;
    if (guardada === "ambos" || guardada === "conteo" || guardada === "porcentaje") {
      setModoMetricasVista(guardada);
    } else {
      setModoMetricasVista("ambos");
    }
  }, [sala?.pregunta?.id, sala?.slideIndex]);

  const cambiarTipoPregunta = (nuevoTipo: TipoPregunta) => {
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

  const salirDeClase = useCallback(() => {
    detenerDictado();
    setMostrarQrModal(false);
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

    const nueva = await crearSala(tituloNuevaClase.trim(), usuario.id);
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
      `¿Eliminar la clase "${titulo}" (${codigo})? Se borrarán todas sus preguntas y respuestas.`
    );
    if (!confirmado) return;

    setEliminandoCodigo(codigo);
    const ok = await eliminarSala(codigo);
    if (ok) {
      setHistorial((prev) => prev.filter((item) => item.codigo !== codigo));
    }
    setEliminandoCodigo(null);
  };

  const handleEditarClase = async (codigo: string) => {
    setAvisoSala("");
    setAbriendoCodigo(codigo);
    try {
      const completa = await leerSala(codigo);
      if (completa) {
        setMostrarQrModal(false);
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
    setAvisoSala("");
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

  const copiarEnlaceEstudiante = useCallback(() => {
    if (!enlaceEstudiante || typeof navigator === "undefined") return;
    void navigator.clipboard?.writeText(enlaceEstudiante).then(() => {
      setCopiadoEnlace(true);
      window.setTimeout(() => setCopiadoEnlace(false), 1800);
    });
  }, [enlaceEstudiante]);

  const qrUrl = useMemo(() => {
    if (!enlaceEstudiante) return "";
    return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&ecc=H&data=${encodeURIComponent(
      enlaceEstudiante
    )}`;
  }, [enlaceEstudiante]);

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
    setElecciones((prev) => {
      if (prev.length <= 2) return prev;
      return prev.filter((el) => el.id !== id);
    });
  };

  const handleAgregarSlide = async (e: React.FormEvent) => {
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
    const correctasLimpias = esCerrada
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
    try {
      const configConMetricas = {
        ...configNueva,
        visualizacion: tipo === "nube" ? "nube" : configNueva.visualizacion,
        respuestasMultiples:
          tipo === "nube" ? false : configNueva.respuestasMultiples,
        modoMetricas: modoMetricasNueva,
      } as ConfigPregunta;

      const actualizada = await agregarSlide(
        sala.codigo,
        tipo,
        enunciado,
        opcionesLimpias,
        correctasLimpias,
        configConMetricas
      );
      if (actualizada) {
        setSala(actualizada);
        setSlideVista(actualizada.slideIndex >= 0 ? actualizada.slideIndex : 0);
        setEnunciado("");
        setElecciones(crearEleccionesIniciales(tipo === "test"));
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
      setAvisoSala("");
      setMostrarQrModal(false);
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
        if (mostrarQrModal) {
          setMostrarQrModal(false);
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
    mostrarQrModal,
    modoPresentacion,
    salirPresentacion,
    salirDeClase,
    irSiguiente,
    irAnterior,
  ]);

  const handleEliminarSlide = async (indice: number) => {
    if (!sala || guardandoSlide) return;
    setAvisoSala("");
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
              ? { ...prev.pregunta, abierta: true, reseteadaEn: marcaReseteo }
              : null,
            slides: prev.slides.map((s, idx) =>
              idx === prev.slideIndex
                ? { ...s, abierta: true, respuestas: [], reseteadaEn: marcaReseteo }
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

  const conteoPalabras = useMemo(() => {
    if (!sala?.pregunta) return [];
    const mapa = new Map<string, number>();
    for (const r of sala.respuestas) {
      const clave = r.valor.trim();
      if (!clave) continue;
      mapa.set(clave, (mapa.get(clave) ?? 0) + 1);
    }
    return Array.from(mapa.entries()).sort((a, b) => b[1] - a[1]);
  }, [sala]);

  const conteoOpciones = useMemo(() => {
    if (!sala?.pregunta || sala.pregunta.tipo === "nube") return [];
    const correctasSet = new Set(
      (sala.pregunta.opcionesCorrectas ?? []).map((c) => c.trim().toLowerCase())
    );
    const base = sala.pregunta.opciones.map((op, idx) => ({
      opcion: op,
      votos: 0,
      esCorrecta: correctasSet.has(op.trim().toLowerCase()),
      color: PALETA_DONUT[idx % PALETA_DONUT.length],
    }));
    for (const r of sala.respuestas) {
      const hallado = base.find(
        (item) => item.opcion.toLowerCase() === r.valor.trim().toLowerCase()
      );
      if (hallado) {
        hallado.votos += 1;
      }
    }
    return base;
  }, [sala]);

  const comentariosRecibidos = useMemo(() => {
    if (!sala?.respuestas) return [];
    return sala.respuestas.filter((r) => Boolean(r.comentario && r.comentario.trim()));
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

  // VISTA 2: HISTORIAL ENLISTADO DE CLASES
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
              Usa <strong>Editar</strong> para armar o borrar preguntas, o{" "}
              <strong>Comenzar clase</strong> para proyectar en pantalla completa con el QR inicial.
            </p>
          </div>

          <form
            onSubmit={handleCrearClase}
            className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row gap-3 shadow-sm"
          >
            <input
              type="text"
              required
              value={tituloNuevaClase}
              onChange={(e) => setTituloNuevaClase(e.target.value)}
              placeholder="Nombre de la clase (ej. Psicología Médica - Semana 4)"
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

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Clases guardadas ({historial.length})
              </h2>
            </div>

            {cargandoHistorial ? (
              <p className="text-sm text-slate-500 p-6">Cargando tus clases...</p>
            ) : historial.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Aún no tienes clases guardadas. Crea tu primera clase arriba para comenzar.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {historial.map((item) => {
                  const cargandoEsta = abriendoCodigo === item.codigo;
                  return (
                    <div
                      key={item.codigo}
                      className="px-5 py-4 hover:bg-slate-50/80 transition flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <span className="text-xs font-extrabold tracking-widest uppercase px-2.5 py-1.5 rounded-lg bg-[#14284b]/10 text-[#14284b] shrink-0">
                          {item.codigo}
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-bold text-base text-[#14284b] truncate">
                            {item.titulo}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {item.slides.length}{" "}
                            {item.slides.length === 1 ? "pregunta" : "preguntas"} ·{" "}
                            {new Date(item.creadaEn).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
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

  // VISTA 3: SALA DE CLASE (EDICIÓN Y PRESENTACIÓN EN PANTALLA COMPLETA)
  const esDiapositivaQr = modoPresentacion && indiceActual === -1;
  const tieneAnterior = modoPresentacion ? indiceActual >= 0 : indiceActual > 0;
  const tieneSiguiente = indiceActual < totalSlides - 1 && totalSlides > 0;
  const totalVotosOpciones = conteoOpciones.reduce((acc, item) => acc + item.votos, 0);
  const mostrarSolucionTest =
    tieneClaveCorrecta && (revelarTest || !sala.pregunta?.abierta);
  const visualizacionActiva: TipoVisualizacion =
    sala.pregunta?.tipo === "nube"
      ? "nube"
      : sala.pregunta?.config?.visualizacion ?? "barras";

  // Cálculo de segmentos SVG para gráfico de donut (más grande en ambas vistas)
  const radioDonut = modoPresentacion ? 105 : 78;
  const grosorDonut = modoPresentacion ? 32 : 25;
  const viewBoxDonut = modoPresentacion ? "0 0 260 260" : "0 0 200 200";
  const centroDonut = modoPresentacion ? 130 : 100;
  const circunferenciaDonut = 2 * Math.PI * radioDonut;
  let acumuladoOffset = 0;

  const renderMetrica = (votos: number, pct: number) => {
    const etiquetaVotos = `${votos} ${votos === 1 ? "voto" : "votos"}`;
    if (modoMetricasVista === "conteo") {
      return (
        <span
          className={
            modoPresentacion
              ? "text-lg sm:text-xl font-black text-[#14284b] shrink-0"
              : "text-sm font-black text-[#14284b] shrink-0"
          }
        >
          {etiquetaVotos}
        </span>
      );
    }
    if (modoMetricasVista === "porcentaje") {
      return (
        <span
          className={
            modoPresentacion
              ? "text-lg sm:text-xl font-black text-[#14284b] shrink-0"
              : "text-sm font-black text-[#14284b] shrink-0"
          }
        >
          {pct}%
        </span>
      );
    }
    return (
      <span className="inline-flex items-baseline gap-1.5 shrink-0">
        <span
          className={
            modoPresentacion
              ? "text-lg sm:text-xl font-black text-[#14284b]"
              : "text-sm font-black text-[#14284b]"
          }
        >
          {etiquetaVotos}
        </span>
        <span
          className={
            modoPresentacion
              ? "text-sm sm:text-base font-bold text-slate-500"
              : "text-xs font-bold text-slate-500"
          }
        >
          · {pct}%
        </span>
      </span>
    );
  };

  return (
    <main
      ref={presentacionRef}
      className={
        modoPresentacion
          ? "fixed inset-0 z-40 min-h-screen w-screen overflow-y-auto bg-slate-50 text-[#14284b] px-5 py-4 sm:px-8 sm:py-5 flex flex-col"
          : "min-h-screen bg-slate-50/70 text-[#14284b] p-4 sm:p-6"
      }
    >
      <div
        className={
          modoPresentacion
            ? "w-full flex-1 flex flex-col space-y-4"
            : "max-w-6xl mx-auto space-y-5"
        }
      >
        {avisoSala && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold px-4 py-2.5 rounded-xl">
            {avisoSala}
          </div>
        )}

        {/* BARRA SUPERIOR COMPACTA */}
        <header className="flex flex-wrap items-center justify-between gap-3 bg-white px-5 py-3.5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            {!modoPresentacion && (
              <button
                type="button"
                onClick={salirDeClase}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#14284b] hover:bg-slate-100 transition shrink-0"
              >
                ← Mis clases
              </button>
            )}
            <div className="min-w-0">
              {!modoPresentacion && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#7a1c2e] block">
                  TRIXY MENTOR · Edición de clase (Esc para salir)
                </span>
              )}
              <h1 className="text-lg sm:text-xl font-extrabold text-[#14284b] truncate">
                {sala.titulo}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600">
              Sala{" "}
              <span className="font-black tracking-widest text-[#14284b] ml-1">
                {sala.codigo}
              </span>
            </div>

            {!esDiapositivaQr && (
              <button
                type="button"
                onClick={() => setMostrarQrModal(true)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#14284b] text-xs font-bold transition"
              >
                Mostrar QR
              </button>
            )}

            {modoPresentacion ? (
              <button
                type="button"
                onClick={salirPresentacion}
                className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition"
              >
                Salir de presentación (Esc)
              </button>
            ) : (
              <button
                type="button"
                onClick={activarPresentacion}
                className="px-4 py-2 rounded-xl bg-[#14284b] hover:bg-[#0d1b33] text-white text-xs font-bold transition"
              >
                ▶ Comenzar clase
              </button>
            )}
          </div>
        </header>

        {/* FILA SUPERIOR: COLUMNA IZQUIERDA (PREGUNTA + ACCESO RÁPIDO) Y COLUMNA DERECHA (NUEVA PREGUNTA) */}
        <div
          className={
            modoPresentacion
              ? "w-full flex-1 flex flex-col"
              : "grid lg:grid-cols-12 gap-5 items-stretch"
          }
        >
          {/* COLUMNA IZQUIERDA: SE DISTRIBUYE VERTICALMENTE SIN HUECOS EN EL MEDIO */}
          <div
            className={
              modoPresentacion
                ? "w-full flex-1 flex flex-col"
                : "lg:col-span-7 flex flex-col gap-4"
            }
          >
            {/* ESCENARIO DE PREGUNTA Y RESULTADOS */}
            <section
              className={
                modoPresentacion
                  ? "bg-white px-6 py-6 sm:px-10 sm:py-7 rounded-2xl border border-slate-200 shadow-xs space-y-5 flex-1 flex flex-col"
                  : "bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 flex-1 flex flex-col"
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-[#14284b]/10 text-[#14284b]">
                    {esDiapositivaQr
                      ? "Ingreso · Código QR"
                      : totalSlides > 0
                      ? `Pregunta ${Math.max(0, indiceActual) + 1} de ${totalSlides}`
                      : "Sin preguntas aún"}
                  </span>
                  {!esDiapositivaQr && sala.pregunta && (
                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-full ${
                        sala.pregunta.abierta
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {sala.pregunta.abierta ? "Recibiendo respuestas" : "Votación cerrada"}
                    </span>
                  )}
                  {!esDiapositivaQr && sala.pregunta?.config?.respuestasMultiples && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Múltiple
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!esDiapositivaQr && sala.pregunta && sala.pregunta.tipo !== "nube" && (
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 mr-1">
                      {(
                        [
                          { id: "ambos", label: "Conteo y %" },
                          { id: "conteo", label: "Conteo" },
                          { id: "porcentaje", label: "%" },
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

                  {!esDiapositivaQr && (
                    <span className="text-xs font-bold text-slate-500 mr-1">
                      {sala.respuestas.length}{" "}
                      {sala.respuestas.length === 1 ? "respuesta" : "respuestas"}
                    </span>
                  )}
                  {!esDiapositivaQr && !modoPresentacion && sala.pregunta && (
                    <button
                      type="button"
                      onClick={() =>
                        proyectarSlideEnPantallaCompleta(Math.max(0, indiceActual))
                      }
                      className="px-2.5 py-1.5 rounded-xl border border-[#14284b] bg-[#14284b] text-white text-xs font-bold hover:bg-[#0d1b33] transition"
                    >
                      Proyectar
                    </button>
                  )}
                  {!esDiapositivaQr && tieneClaveCorrecta && (
                    <button
                      type="button"
                      onClick={() => setRevelarTest((v) => !v)}
                      className="px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition"
                    >
                      {mostrarSolucionTest ? "Ocultar" : "Revelar"}
                    </button>
                  )}
                  {!esDiapositivaQr && sala.pregunta && sala.respuestas.length > 0 && (
                    <button
                      type="button"
                      disabled={reseteando}
                      onClick={() => void handleResetearRespuestas()}
                      className="px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50/70 text-amber-800 text-xs font-bold hover:bg-amber-100 transition disabled:opacity-50"
                    >
                      {reseteando ? "..." : "Resetear"}
                    </button>
                  )}
                  {!esDiapositivaQr && sala.pregunta?.abierta && (
                    <button
                      type="button"
                      onClick={() => void handleCerrar()}
                      className="px-2.5 py-1.5 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50"
                    >
                      Cerrar
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!tieneAnterior}
                    onClick={irAnterior}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#14284b] hover:bg-slate-100 disabled:opacity-40 transition"
                  >
                    ← Anterior
                  </button>
                  <button
                    type="button"
                    disabled={!tieneSiguiente}
                    onClick={irSiguiente}
                    className="px-3.5 py-1.5 rounded-xl bg-[#7a1c2e] text-white text-xs font-bold hover:bg-[#5e1322] disabled:opacity-40 transition"
                  >
                    {esDiapositivaQr ? "Comenzar →" : "Siguiente →"}
                  </button>
                </div>
              </div>

              {esDiapositivaQr ? (
                <div className="py-6 flex-1 flex flex-col items-center justify-center text-center gap-5">
                  <div className="space-y-1">
                    <p className="text-sm font-bold uppercase tracking-wider text-[#7a1c2e]">
                      Escanea para unirte a la clase
                    </p>
                    <div className="text-5xl sm:text-6xl font-black tracking-widest text-[#14284b]">
                      {sala.codigo}
                    </div>
                  </div>

                  {qrUrl && (
                    <div className="relative inline-flex items-center justify-center rounded-3xl border-2 border-slate-200 p-4 bg-white shadow-sm">
                      <img
                        src={qrUrl}
                        alt={`QR de la sala ${sala.codigo}`}
                        className="w-60 h-60 sm:w-72 sm:h-72 rounded-2xl block"
                      />
                      <div className="w-12 h-12 rounded-full bg-white border-2 border-[#14284b] shadow-sm flex items-center justify-center overflow-hidden absolute">
                        <img
                          src="/trixy-qr.jpg"
                          alt="Símbolo TRIXY MENTOR"
                          className="w-8 h-8 object-contain mix-blend-multiply"
                        />
                      </div>
                    </div>
                  )}

                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#14284b]/10 text-[#14284b] text-xs sm:text-sm font-extrabold">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    {sala.participantesConectados}{" "}
                    {sala.participantesConectados === 1
                      ? "estudiante conectado"
                      : "estudiantes conectados"}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-500">
                    {totalSlides > 0
                      ? "Pulsa «Comenzar →» o usa las flechas / arriba-abajo de tu presentador."
                      : "Pulsa Esc para salir de presentación y agregar preguntas a esta clase."}
                  </p>
                </div>
              ) : !sala.pregunta ? (
                <div className="py-12 text-center space-y-2 my-auto">
                  <p className="text-base font-bold text-[#14284b]">
                    Aún no hay una pregunta proyectada en esta clase
                  </p>
                  <p className="text-sm text-slate-500">
                    {modoPresentacion
                      ? "Pulsa Esc para salir de presentación y agregar preguntas a esta clase."
                      : "Crea tu primera pregunta en el panel de la derecha para comenzar."}
                  </p>
                </div>
              ) : (
                <div className="flex-1 flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2
                      className={
                        modoPresentacion
                          ? "text-3xl sm:text-4xl font-extrabold text-[#14284b] leading-snug"
                          : "text-xl font-extrabold text-[#14284b] leading-snug"
                      }
                    >
                      {sala.pregunta.enunciado}
                    </h2>

                    {resumenTest && mostrarSolucionTest && (
                      <span className="px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold shrink-0">
                        {resumenTest.pctAciertos}% de aciertos ({resumenTest.aciertos}/
                        {resumenTest.total})
                      </span>
                    )}
                  </div>

                  {visualizacionActiva === "nube" ? (
                    sala.pregunta.tipo === "nube" ? (
                      conteoPalabras.length === 0 ? (
                        <div
                          className={
                            modoPresentacion
                              ? "rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-10 text-center text-base text-slate-400 flex-1 flex items-center justify-center min-h-[280px]"
                              : "rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400 flex-1 flex items-center justify-center"
                          }
                        >
                          Esperando palabras de los estudiantes...
                        </div>
                      ) : (
                        <div
                          className={
                            modoPresentacion
                              ? "rounded-2xl bg-slate-50/80 border border-slate-200/80 p-6 sm:p-8 flex flex-wrap items-center justify-center gap-4 flex-1 content-center min-h-[280px]"
                              : "rounded-2xl bg-slate-50/80 border border-slate-200/80 p-5 flex flex-wrap items-center justify-center gap-3 flex-1 content-center min-h-[210px]"
                          }
                        >
                          {conteoPalabras.map(([palabra, cantidad]) => (
                            <span
                              key={palabra}
                              style={{
                                fontSize: `${Math.min(
                                  modoPresentacion ? 54 : 44,
                                  (modoPresentacion ? 22 : 19) + cantidad * 4
                                )}px`,
                              }}
                              className="px-5 py-2.5 rounded-2xl bg-white text-[#14284b] font-extrabold border border-slate-200 shadow-xs"
                            >
                              {palabra}{" "}
                              <span className="text-sm font-black text-[#7a1c2e] align-middle ml-1">
                                {cantidad}
                              </span>
                            </span>
                          ))}
                        </div>
                      )
                    ) : totalVotosOpciones === 0 ? (
                      <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400 flex-1 flex items-center justify-center">
                        Esperando votos de los estudiantes...
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-slate-50/80 border border-slate-200/80 p-5 flex flex-wrap items-center justify-center gap-3.5 flex-1 content-center min-h-[210px]">
                        {conteoOpciones
                          .filter((item) => item.votos > 0)
                          .map((item) => {
                            const pct =
                              totalVotosOpciones > 0
                                ? Math.round((item.votos / totalVotosOpciones) * 100)
                                : 0;
                            return (
                              <span
                                key={item.opcion}
                                style={{
                                  fontSize: `${Math.min(
                                    modoPresentacion ? 50 : 42,
                                    (modoPresentacion ? 22 : 18) + item.votos * 4
                                  )}px`,
                                }}
                                className="px-5 py-2.5 rounded-2xl bg-white text-[#14284b] font-extrabold border border-slate-200 shadow-xs"
                              >
                                {item.opcion}{" "}
                                <span className="text-sm font-black text-[#7a1c2e] align-middle ml-1.5">
                                  {modoMetricasVista === "porcentaje"
                                    ? `${pct}%`
                                    : modoMetricasVista === "conteo"
                                    ? item.votos
                                    : `${item.votos} (${pct}%)`}
                                </span>
                              </span>
                            );
                          })}
                      </div>
                    )
                  ) : visualizacionActiva === "donut" ? (
                    <div
                      className={
                        modoPresentacion
                          ? "grid lg:grid-cols-12 gap-8 items-center flex-1 my-auto py-2"
                          : "grid sm:grid-cols-12 gap-5 items-center flex-1 my-auto py-2"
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
                              ? "relative w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center"
                              : "relative w-48 h-48 sm:w-52 sm:h-52 flex items-center justify-center"
                          }
                        >
                          <svg
                            viewBox={viewBoxDonut}
                            className={
                              modoPresentacion
                                ? "w-72 h-72 sm:w-80 sm:h-80 -rotate-90"
                                : "w-48 h-48 sm:w-52 sm:h-52 -rotate-90"
                            }
                          >
                            <circle
                              cx={centroDonut}
                              cy={centroDonut}
                              r={radioDonut}
                              fill="none"
                              stroke="#e2e8f0"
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
                                    stroke={
                                      mostrarSolucionTest && item.esCorrecta
                                        ? "#059669"
                                        : item.color
                                    }
                                    strokeWidth={grosorDonut}
                                    strokeDasharray={dashArray}
                                    strokeDashoffset={dashOffset}
                                  />
                                );
                              })}
                          </svg>
                          <div className="absolute text-center">
                            <span
                              className={
                                modoPresentacion
                                  ? "text-5xl font-black text-[#14284b] block leading-none"
                                  : "text-3xl font-black text-[#14284b] block leading-none"
                              }
                            >
                              {totalVotosOpciones}
                            </span>
                            <span
                              className={
                                modoPresentacion
                                  ? "text-sm font-bold text-slate-500 mt-1 block"
                                  : "text-xs font-semibold text-slate-500 mt-0.5 block"
                              }
                            >
                              {totalVotosOpciones === 1 ? "voto" : "votos"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div
                        className={
                          modoPresentacion
                            ? "lg:col-span-7 space-y-3"
                            : "sm:col-span-7 space-y-2.5"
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
                              className={`rounded-2xl border flex items-center justify-between gap-3 ${
                                destacarCorrecta
                                  ? "border-emerald-500 bg-emerald-50/70"
                                  : "border-slate-200 bg-slate-50/60"
                              } ${modoPresentacion ? "px-5 py-3.5" : "px-3.5 py-2.5"}`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  style={{ backgroundColor: colorBadge }}
                                  className={
                                    modoPresentacion
                                      ? "w-4 h-4 rounded-full shrink-0"
                                      : "w-3 h-3 rounded-full shrink-0"
                                  }
                                />
                                <span
                                  className={
                                    modoPresentacion
                                      ? "font-bold text-lg sm:text-xl text-[#14284b] truncate"
                                      : "font-bold text-sm text-[#14284b] truncate"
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
                    <div className="flex-1 flex flex-col justify-center gap-3.5 my-auto">
                      {conteoOpciones.map((item, idx) => {
                        const pct =
                          totalVotosOpciones > 0
                            ? Math.round((item.votos / totalVotosOpciones) * 100)
                            : 0;
                        const destacarCorrecta =
                          mostrarSolucionTest && item.esCorrecta;

                        return (
                          <div
                            key={item.opcion}
                            className={`rounded-2xl border transition space-y-2 ${
                              destacarCorrecta
                                ? "border-emerald-500 bg-emerald-50/70"
                                : "border-slate-200 bg-slate-50/60"
                            } ${modoPresentacion ? "px-6 py-4" : "p-3.5"}`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-7 h-7 rounded-full text-white text-xs font-extrabold flex items-center justify-center shrink-0 ${
                                    destacarCorrecta ? "bg-emerald-600" : "bg-[#14284b]"
                                  }`}
                                >
                                  {destacarCorrecta ? "✓" : idx + 1}
                                </span>
                                <span
                                  className={
                                    modoPresentacion
                                      ? "font-bold text-lg sm:text-xl text-[#14284b]"
                                      : "font-bold text-sm text-[#14284b]"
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
                              className={
                                modoPresentacion
                                  ? "w-full h-4 bg-white rounded-full overflow-hidden border border-slate-200/70"
                                  : "w-full h-3 bg-white rounded-full overflow-hidden border border-slate-200/70"
                              }
                            >
                              <div
                                style={{ width: `${pct}%` }}
                                className={`h-full transition-all duration-300 ${
                                  destacarCorrecta ? "bg-emerald-600" : "bg-[#7a1c2e]"
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* COMENTARIOS DE ESTUDIANTES */}
                  {comentariosRecibidos.length > 0 && (
                    <div className="border-t border-slate-100 pt-3.5 space-y-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                        Comentarios ({comentariosRecibidos.length})
                      </h3>
                      <div className="grid sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                        {comentariosRecibidos.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 space-y-0.5"
                          >
                            <p className="text-xs font-bold text-[#7a1c2e]">
                              {item.valor}
                            </p>
                            <p className="text-xs text-slate-700 leading-relaxed">
                              “{item.comentario}”
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* TARJETA COMPACTA DE INGRESO DE ESTUDIANTES EN EL HUECO INFERIOR IZQUIERDO */}
            {!modoPresentacion && (
              <section className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7a1c2e]">
                      Ingreso de estudiantes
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
                    {copiadoEnlace ? "✓ Copiado" : "Copiar enlace"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMostrarQrModal(true)}
                    className="px-3 py-1.5 rounded-xl bg-[#14284b] hover:bg-[#0d1b33] text-white text-xs font-bold transition"
                  >
                    Ver QR grande
                  </button>
                </div>
              </section>
            )}
          </div>

          {/* FORMULARIO NUEVA PREGUNTA ARRIBA A LA DERECHA */}
          {!modoPresentacion && (
            <form
              onSubmit={handleAgregarSlide}
              className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4 h-full flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#14284b]">
                    Nueva pregunta
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Elige el formato, configura las opciones y visualizaciones antes de iniciar.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => cambiarTipoPregunta("test")}
                    className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1.5 ${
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
                    className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1.5 ${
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
                    <span>Opción múltiple</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => cambiarTipoPregunta("nube")}
                    className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition flex flex-col items-center justify-center gap-1.5 ${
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
                    <span>Nube de palabras</span>
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Título de la pregunta
                    </label>
                    {dictandoPregunta && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#7a1c2e]">
                        <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping" />
                        Escuchando...
                      </span>
                    )}
                  </div>

                  <div
                    className={`flex items-center rounded-xl border bg-white pr-1.5 transition ${
                      dictandoPregunta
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
                        dictandoPregunta
                          ? "Detener dictado por voz"
                          : "Dictar pregunta con el micrófono"
                      }
                      aria-label={
                        dictandoPregunta
                          ? "Detener dictado por voz"
                          : "Dictar pregunta con el micrófono"
                      }
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition shrink-0 ${
                        dictandoPregunta
                          ? "bg-[#7a1c2e] text-white animate-pulse"
                          : "text-slate-500 hover:text-[#14284b] hover:bg-slate-100"
                      }`}
                    >
                      <svg
                        className="w-4 h-4"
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
                      <span className="text-[11px] font-semibold text-emerald-700">
                        {tipo === "test"
                          ? "Marca ✓ en correcta"
                          : "Opcional: marca ✓ para calificar"}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {elecciones.map((el, idx) => (
                        <div key={el.id} className="flex items-center gap-1.5">
                          <div className="flex-1 flex items-center rounded-xl border border-slate-300 bg-slate-50/60 focus-within:bg-white focus-within:border-[#7a1c2e] px-2.5 py-1.5 gap-2 min-w-0">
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
                              className="flex-1 bg-transparent text-sm text-[#14284b] focus:outline-none min-w-0"
                            />
                          </div>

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
                              className={`px-2 py-2 rounded-xl text-xs font-extrabold border transition ${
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
                              className={`px-2 py-2 rounded-xl text-xs font-extrabold border transition ${
                                !el.correcta
                                  ? "bg-rose-600 text-white border-rose-600"
                                  : "bg-white text-rose-700 border-slate-300 hover:border-rose-500"
                              }`}
                            >
                              ×
                            </button>
                          </div>

                          {elecciones.length > 2 && (
                            <button
                              type="button"
                              onClick={() => quitarFilaEleccion(el.id)}
                              title="Quitar elección"
                              className="px-2 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={agregarFilaEleccion}
                      className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-300 hover:border-[#14284b] text-xs font-bold text-[#14284b] bg-slate-50/50 hover:bg-slate-100/70 transition"
                    >
                      + Nueva elección
                    </button>
                  </div>
                )}

                {/* PANEL DE AJUSTES DE VISUALIZACIÓN Y PARTICIPACIÓN */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  {(tipo === "opcion" || tipo === "test") && (
                    <>
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 block">
                          Visualización de resultados
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: "barras", label: "Barras" },
                              { id: "donut", label: "Donut" },
                              { id: "nube", label: "Nube" },
                            ] as const
                          ).map((vis) => {
                            const activa = configNueva.visualizacion === vis.id;
                            return (
                              <button
                                key={vis.id}
                                type="button"
                                onClick={() =>
                                  setConfigNueva((prev) => ({
                                    ...prev,
                                    visualizacion: vis.id,
                                  }))
                                }
                                className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition ${
                                  activa
                                    ? "bg-white text-[#14284b] border-[#14284b] shadow-2xs"
                                    : "bg-slate-100/80 text-slate-600 border-slate-200 hover:bg-white"
                                }`}
                              >
                                {vis.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 block">
                          Mostrar cifras como
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: "ambos", label: "Conteo y %" },
                              { id: "conteo", label: "Solo conteo" },
                              { id: "porcentaje", label: "Solo %" },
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
                      <div className="py-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-extrabold text-[#14284b]">
                            Respuestas múltiples
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Elegir más de una opción.
                          </p>
                        </div>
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
                          className={`w-11 h-6 rounded-full transition p-0.5 shrink-0 ${
                            configNueva.respuestasMultiples
                              ? "bg-[#14284b]"
                              : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                              configNueva.respuestasMultiples
                                ? "translate-x-5"
                                : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    )}

                    <div className="py-2 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-extrabold text-[#14284b]">
                          Permitir comentarios
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Explicar por qué eligió su respuesta.
                        </p>
                      </div>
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
                        className={`w-11 h-6 rounded-full transition p-0.5 shrink-0 ${
                          configNueva.permitirComentarios
                            ? "bg-[#14284b]"
                            : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                            configNueva.permitirComentarios
                              ? "translate-x-5"
                              : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={guardandoSlide}
                className="w-full py-2.5 px-4 rounded-xl bg-[#7a1c2e] text-white text-sm font-bold hover:bg-[#5e1322] transition disabled:opacity-60"
              >
                {guardandoSlide ? "Guardando..." : "+ Agregar pregunta"}
              </button>
            </form>
          )}
        </div>

        {/* GUION DE LA CLASE DEBAJO DE LA FILA SUPERIOR */}
        {!modoPresentacion && (
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Guion de la clase ({totalSlides})
              </h2>
              <span className="text-[11px] text-slate-400">
                Clic en Proyectar para pantalla completa
              </span>
            </div>

            {totalSlides === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                Todavía no agregaste preguntas a esta clase.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {sala.slides.map((item, idx) => {
                  const activo = idx === sala.slideIndex;
                  const etiquetaTipo =
                    item.tipo === "nube"
                      ? "Nube de palabras"
                      : item.tipo === "test"
                      ? "Tipo test"
                      : "Opción múltiple";
                  return (
                    <div
                      key={item.id}
                      className={`px-5 py-3 flex items-center justify-between gap-3 transition ${
                        activo ? "bg-[#7a1c2e]/5" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 ${
                            activo
                              ? "bg-[#7a1c2e] text-white"
                              : "bg-slate-100 text-[#14284b]"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#14284b] truncate">
                            {item.enunciado}
                          </p>
                          <span className="text-[11px] text-slate-500">
                            {etiquetaTipo} · {item.config?.visualizacion ?? "barras"}
                            {activo ? " · En pantalla" : ""}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => proyectarSlideEnPantallaCompleta(idx)}
                          className="px-3 py-1 rounded-lg text-xs font-bold border border-slate-300 text-[#14284b] hover:bg-[#14284b] hover:text-white hover:border-[#14284b] transition"
                        >
                          Proyectar
                        </button>
                        <button
                          type="button"
                          disabled={guardandoSlide}
                          onClick={() => void handleEliminarSlide(idx)}
                          title="Quitar pregunta"
                          className="px-2 py-1 rounded-lg text-xs font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* MODAL PARA MOSTRAR QR CUANDO SE NECESITE DURANTE UNA PREGUNTA */}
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
                <div className="w-10 h-10 rounded-full bg-white border-2 border-[#14284b] shadow-sm flex items-center justify-center overflow-hidden absolute">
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
    </main>
  );
}
