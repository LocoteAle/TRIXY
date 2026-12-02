"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  agregarSlide,
  cerrarPregunta,
  crearSala,
  eliminarSala,
  eliminarSlide,
  leerSala,
  listarSalasDocente,
  seleccionarSlide,
  suscribirSala,
  type Sala,
  type TipoPregunta,
} from "@/lib/sala";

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

  // Clase activa, presentación y slides
  // slideVista = -1 significa "Diapositiva inicial de ingreso (QR en grande)"
  const [sala, setSala] = useState<Sala | null>(null);
  const [modoPresentacion, setModoPresentacion] = useState(false);
  const [slideVista, setSlideVista] = useState<number>(-1);
  const [tipo, setTipo] = useState<TipoPregunta>("nube");
  const [enunciado, setEnunciado] = useState("");
  const [opcionesTexto, setOpcionesTexto] = useState("Opción A\nOpción B\nOpción C");
  const [cambiandoSlide, setCambiandoSlide] = useState(false);
  const [avisoSala, setAvisoSala] = useState("");
  const [mostrarQrModal, setMostrarQrModal] = useState(false);
  const [origen, setOrigen] = useState("");
  const presentacionRef = useRef<HTMLDivElement | null>(null);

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

  // Cargar historial del docente autenticado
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

  // Suscripción Realtime cuando entra a una clase específica
  useEffect(() => {
    if (!sala?.codigo) return;
    const desuscribir = suscribirSala(sala.codigo, (salaActualizada) => {
      if (salaActualizada) {
        setSala(salaActualizada);
      }
    });
    return () => desuscribir();
  }, [sala?.codigo]);

  const activarPresentacion = () => {
    setAvisoSala("");
    setModoPresentacion(true);
    setSlideVista(-1);

    if (typeof document !== "undefined" && !document.fullscreenElement) {
      const target = presentacionRef.current ?? document.documentElement;
      void target.requestFullscreen?.().catch(() => {});
    }
  };

  const salirPresentacion = () => {
    setAvisoSala("");
    setModoPresentacion(false);
    if (sala && sala.slides.length > 0) {
      setSlideVista(sala.slideIndex >= 0 ? sala.slideIndex : 0);
    }

    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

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
    salirPresentacion();
    await supabase.auth.signOut();
    setSala(null);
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

  const handleAbrirClase = async (codigo: string) => {
    setAvisoSala("");
    const completa = await leerSala(codigo);
    if (completa) {
      setMostrarQrModal(false);
      setModoPresentacion(false);
      setSlideVista(
        completa.slides.length > 0 ? Math.max(0, completa.slideIndex) : -1
      );
      setSala(completa);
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

  const handleAgregarSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sala || !enunciado.trim()) return;

    const opciones =
      tipo === "opcion"
        ? opcionesTexto
            .split(/\r?\n|,/)
            .map((op) => op.trim())
            .filter(Boolean)
        : [];

    if (tipo === "opcion" && opciones.length < 2) return;

    setAvisoSala("");
    setCambiandoSlide(true);
    try {
      const actualizada = await agregarSlide(
        sala.codigo,
        tipo,
        enunciado,
        opciones
      );
      if (actualizada) {
        setSala(actualizada);
        setSlideVista(actualizada.slideIndex >= 0 ? actualizada.slideIndex : 0);
        setEnunciado("");
      } else {
        setAvisoSala("No se pudo guardar el slide. Revisa la conexión con Supabase.");
      }
    } finally {
      setCambiandoSlide(false);
    }
  };

  const handleCambiarSlide = async (nuevoIndice: number) => {
    if (!sala || cambiandoSlide) return;
    setAvisoSala("");

    if (modoPresentacion && nuevoIndice < 0) {
      setSlideVista(-1);
      return;
    }

    if (nuevoIndice < 0 || nuevoIndice >= sala.slides.length) return;

    const slideDestino = sala.slides[nuevoIndice];
    setSlideVista(nuevoIndice);
    setSala((prev) =>
      prev
        ? {
            ...prev,
            slideIndex: nuevoIndice,
            pregunta: {
              id: slideDestino.id,
              tipo: slideDestino.tipo,
              enunciado: slideDestino.enunciado,
              opciones: slideDestino.opciones,
              abierta: slideDestino.abierta,
            },
            respuestas: slideDestino.respuestas ?? [],
          }
        : prev
    );

    setCambiandoSlide(true);
    try {
      const actualizada = await seleccionarSlide(sala.codigo, nuevoIndice);
      if (actualizada) {
        setSala(actualizada);
      } else {
        setAvisoSala(
          "El slide cambió en pantalla, pero no se pudo sincronizar en base de datos."
        );
      }
    } finally {
      setCambiandoSlide(false);
    }
  };

  const handleEliminarSlide = async (indice: number) => {
    if (!sala || cambiandoSlide) return;
    setAvisoSala("");
    setCambiandoSlide(true);
    try {
      const actualizada = await eliminarSlide(sala.codigo, indice);
      if (actualizada) {
        setSala(actualizada);
        setSlideVista(
          actualizada.slides.length > 0 ? Math.max(0, actualizada.slideIndex) : -1
        );
      }
    } finally {
      setCambiandoSlide(false);
    }
  };

  const handleCerrar = async () => {
    if (!sala) return;
    const actualizada = await cerrarPregunta(sala.codigo);
    if (actualizada) setSala(actualizada);
  };

  const conteoPalabras = useMemo(() => {
    if (!sala?.pregunta) return [];
    const mapa = new Map<string, number>();
    for (const r of sala.respuestas) {
      const clave = r.valor.trim();
      if (!clave) continue
