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
  const [elecciones, setElecciones] = useState<BorradorEleccion[]>(() =>
    crearEleccionesIniciales(false)
  );
  const [configNueva, setConfigNueva] = useState<ConfigPregunta>(CONFIG_DEFECTO);
  const [revelarTest, setRevelarTest] = useState(false);
  const [guardandoSlide, setGuardandoSlide] = useState(false);
  const [reseteando, setReseteando] = useState(false);
  const [avisoSala, setAvisoSala] = useState("");
  const [mostrarQrModal, setMostrarQrModal] = useState(false);
  const [origen, setOrigen] = useState("");

  const presentacionRef = useRef<HTMLDivElement | null>(null);
  const bloqueoRealtimeHastaRef = useRef<number>(0);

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
  }, [sala?.codigo]);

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
    setMostrarQrModal(false);
    setModoPresentacion(false);
    setAvisoSala("");
    setSala(null);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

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
    setGuardandoSlide(true);
    try {
      const actualizada = await agregarSlide(
        sala.codigo,
        tipo,
        enunciado,
        opcionesLimpias,
        correctasLimpias,
        {
          ...configNueva,
          visualizacion: tipo === "nube" ? "nube" : configNueva.visualizacion,
          respuestasMultiples:
            tipo === "nube" ? false : configNueva.respuestasMultiples,
        }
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
        void establecerEstadoQrSala(sala.codigo, true).then((actualizada) =>
