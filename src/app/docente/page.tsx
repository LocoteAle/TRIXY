"use client";

import { useEffect, useMemo, useState } from "react";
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

  // Clase activa y guion de slides
  const [sala, setSala] = useState<Sala | null>(null);
  const [tipo, setTipo] = useState<TipoPregunta>("nube");
  const [enunciado, setEnunciado] = useState("");
  const [opcionesTexto, setOpcionesTexto] = useState("Opción A\nOpción B\nOpción C");
  const [cambiandoSlide, setCambiandoSlide] = useState(false);
  const [origen, setOrigen] = useState("");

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
    const completa = await leerSala(codigo);
    if (completa) {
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
    return `https://api.qrserver.com/v1/create-qr-code/?size=220x220&ecc=H&data=${encodeURIComponent(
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

    setCambiandoSlide(true);
    const actualizada = await agregarSlide(
      sala.codigo,
      tipo,
      enunciado,
      opciones
    );
    if (actualizada) {
      setSala(actualizada);
      setEnunciado("");
    }
    setCambiandoSlide(false);
  };

  const handleCambiarSlide = async (nuevoIndice: number) => {
    if (!sala || cambiandoSlide) return;
    setCambiandoSlide(true);
    const actualizada = await seleccionarSlide(sala.codigo, nuevoIndice);
    if (actualizada) {
      setSala(actualizada);
    }
    setCambiandoSlide(false);
  };

  const handleEliminarSlide = async (indice: number) => {
    if (!sala || cambiandoSlide) return;
    setCambiandoSlide(true);
    const actualizada = await eliminarSlide(sala.codigo, indice);
    if (actualizada) {
      setSala(actualizada);
    }
    setCambiandoSlide(false);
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
      if (!clave) continue;
      mapa.set(clave, (mapa.get(clave) ?? 0) + 1);
    }
    return Array.from(mapa.entries()).sort((a, b) => b[1] - a[1]);
  }, [sala]);

  const conteoOpciones = useMemo(() => {
    if (!sala?.pregunta || sala.pregunta.tipo !== "opcion") return [];
    const base = sala.pregunta.opciones.map((op) => ({
      opcion: op,
      votos: 0,
    }));
    for (const r of sala.respuestas) {
      const hallado = base.find(
        (item) => item.opcion.toLowerCase() === r.valor.trim().toLowerCase()
      );
      if (hallado) {
        hallado.votos += 1;
      } else {
        base.push({ opcion: r.valor.trim(), votos: 1 });
      }
    }
    return base;
  }, [sala]);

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
        <header className="w-full max-w-5xl mx-auto px-6 py-4 flex items-center justify-between border-b border-slate-100">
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

  // VISTA 2: HISTORIAL DE CLASES DEL DOCENTE (con opción de eliminar clase)
  if (!sala) {
    return (
      <main className="min-h-screen bg-white text-[#14284b] flex flex-col justify-between">
        <header className="w-full max-w-5xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/logo-trixy.png"
              alt="TRIXY MENTOR"
              className="h-12 w-auto object-contain mix-blend-multiply"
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
            className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cerrar sesión
          </button>
        </header>

        <section className="w-full max-w-4xl mx-auto px-6 py-8 flex-1 space-y-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14284b]">
              Mis clases
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Crea una clase nueva, entra a una existente para armar tus slides o elimina las pruebas que ya no necesites.
            </p>
          </div>

          {/* Crear nueva clase */}
          <form
            onSubmit={handleCrearClase}
            className="bg-slate-50 border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row gap-3"
          >
            <input
              type="text"
              required
              value={tituloNuevaClase}
              onChange={(e) => setTituloNuevaClase(e.target.value)}
              placeholder="Nombre de la clase (ej. Psicología Médica - Semana 4)"
              className="flex-1 rounded-xl bg-white border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:border-[#7a1c2e]"
            />
            <button
              type="submit"
              disabled={creandoClase}
              className="px-6 py-3 rounded-xl bg-[#7a1c2e] hover:bg-[#5e1322] text-white font-bold text-sm transition shrink-0 disabled:opacity-60"
            >
              {creandoClase ? "Creando..." : "+ Crear nueva clase"}
            </button>
          </form>

          {/* Lista de historial */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Historial guardado ({historial.length})
            </h2>

            {cargandoHistorial ? (
              <p className="text-sm text-slate-500 py-6">Cargando tus clases...</p>
            ) : historial.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-2xl p-8 text-center text-sm text-slate-500">
                Aún no tienes clases guardadas. Crea tu primera clase arriba para comenzar.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {historial.map((item) => (
                  <div
                    key={item.codigo}
                    onClick={() => handleAbrirClase(item.codigo)}
                    className="cursor-pointer text-left bg-white border border-slate-200 hover:border-[#7a1c2e] rounded-2xl p-5 shadow-sm transition group flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-extrabold tracking-widest uppercase px-2.5 py-1 rounded-lg bg-[#14284b]/10 text-[#14284b]">
                          Sala {item.codigo}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400">
                            {new Date(item.creadaEn).toLocaleDateString()}
                          </span>
                          <button
                            type="button"
                            disabled={eliminandoCodigo === item.codigo}
                            onClick={(e) =>
                              handleEliminarClase(e, item.codigo, item.titulo)
                            }
                            title="Eliminar clase"
                            className="px-2 py-1 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition disabled:opacity-50"
                          >
                            {eliminandoCodigo === item.codigo ? "..." : "Eliminar"}
                          </button>
                        </div>
                      </div>
                      <h3 className="font-bold text-base text-[#14284b] group-hover:text-[#7a1c2e] transition">
                        {item.titulo}
                      </h3>
                    </div>

                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100 text-xs text-slate-500">
                      <span>
                        {item.slides.length}{" "}
                        {item.slides.length === 1 ? "slide" : "slides"}
                      </span>
                      <span className="font-semibold text-[#14284b] group-hover:text-[#7a1c2e]">
                        Abrir presentación →
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <footer className="text-center py-4 px-6 text-xs text-slate-500 border-t border-slate-100">
          TRIXY MENTOR · Aula Interactiva en Tiempo Real
        </footer>
      </main>
    );
  }

  // VISTA 3: PRESENTACIÓN TIPO SLIDES + QR + RESULTADOS EN VIVO
  const totalSlides = sala.slides.length;
  const indiceActual = sala.slideIndex;
  const tieneAnterior = indiceActual > 0;
  const tieneSiguiente = indiceActual >= 0 && indiceActual < totalSlides - 1;

  return (
    <main className="min-h-screen bg-white text-[#14284b] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#7a1c2e]">
              TRIXY MENTOR · Clase activa
            </span>
            <h1 className="text-2xl font-extrabold text-[#14284b]">
              {sala.titulo}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSala(null)}
              className="px-4 py-2 rounded-xl border-2 border-[#14284b] text-[#14284b] text-sm font-bold hover:bg-[#14284b] hover:text-white transition"
            >
              ← Mis clases
            </button>
          </div>
        </header>

        {/* BARRA DE CONTROL DE SLIDES SINCRONIZADOS */}
        <section className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Guion de diapositivas (sincronizado con estudiantes)
              </span>
              <h2 className="text-base font-extrabold text-[#14284b]">
                {totalSlides === 0
                  ? "Aún no agregaste slides a esta clase"
                  : `Slide ${indiceActual + 1} de ${totalSlides}`}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!tieneAnterior || cambiandoSlide}
                onClick={() => handleCambiarSlide(indiceActual - 1)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-[#14284b] hover:bg-slate-100 disabled:opacity-40 transition"
              >
                ← Anterior
              </button>
              <button
                type="button"
                disabled={!tieneSiguiente || cambiandoSlide}
                onClick={() => handleCambiarSlide(indiceActual + 1)}
                className="px-5 py-2 rounded-xl bg-[#14284b] text-white text-sm font-bold hover:bg-[#0d1b33] disabled:opacity-40 transition"
              >
                Siguiente slide →
              </button>
            </div>
          </div>

          {totalSlides > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {sala.slides.map((item, idx) => {
                const activo = idx === indiceActual;
                return (
                  <div
                    key={item.id}
                    className={`inline-flex items-center rounded-xl border text-xs font-semibold transition ${
                      activo
                        ? "bg-[#7a1c2e] text-white border-[#7a1c2e] shadow-sm"
                        : "bg-white text-[#14284b] border-slate-300 hover:border-[#7a1c2e]"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={cambiandoSlide}
                      onClick={() => handleCambiarSlide(idx)}
                      className="px-3 py-1.5 text-left max-w-[220px] truncate"
                      title={item.enunciado}
                    >
                      <span className="font-extrabold mr-1.5">{idx + 1}.</span>
                      {item.enunciado}
                    </button>
                    <button
                      type="button"
                      disabled={cambiandoSlide}
                      onClick={() => handleEliminarSlide(idx)}
                      title="Quitar este slide"
                      className={`pr-2.5 pl-1 py-1.5 font-bold hover:opacity-75 ${
                        activo ? "text-white/80" : "text-slate-400"
                      }`}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="grid md:grid-cols-2 gap-6">
          {/* QR Y CÓDIGO */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center space-y-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Código de sala
            </span>
            <div className="text-5xl font-black tracking-widest text-[#14284b]">
              {sala.codigo}
            </div>
            {qrUrl && (
              <div className="relative inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 bg-white">
                <img
                  src={qrUrl}
                  alt={`QR de la sala ${sala.codigo}`}
                  className="w-44 h-44 rounded-lg block"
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
            <div className="text-xs text-slate-500 break-all">
              Enlace directo:{" "}
              <Link
                href={`/estudiante?sala=${sala.codigo}`}
                target="_blank"
                className="text-[#7a1c2e] font-semibold underline"
              >
                {enlaceEstudiante}
              </Link>
            </div>
          </div>

          {/* AGREGAR NUEVO SLIDE AL GUION */}
          <form
            onSubmit={handleAgregarSlide}
            className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
          >
            <div>
              <h2 className="text-lg font-bold">Agregar pregunta (nuevo slide)</h2>
              <p className="text-xs text-slate-500">
                Arma todas las preguntas de tu clase aquí y luego avanza entre ellas con Siguiente slide.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTipo("nube")}
                className={`py-2 px-3 rounded-xl text-sm font-semibold border ${
                  tipo === "nube"
                    ? "bg-[#14284b] text-white border-[#14284b]"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Nube de Palabras
              </button>
              <button
                type="button"
                onClick={() => setTipo("opcion")}
                className={`py-2 px-3 rounded-xl text-sm font-semibold border ${
                  tipo === "opcion"
                    ? "bg-[#14284b] text-white border-[#14284b]"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                Opción Múltiple
              </button>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Pregunta del slide
              </label>
              <input
                type="text"
                value={enunciado}
                onChange={(e) => setEnunciado(e.target.value)}
                placeholder="Ej. ¿Qué tema repasamos hoy?"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#7a1c2e]"
              />
            </div>

            {tipo === "opcion" && (
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Opciones (una por línea)
                </label>
                <textarea
                  rows={3}
                  value={opcionesTexto}
                  onChange={(e) => setOpcionesTexto(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#7a1c2e]"
                />
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={cambiandoSlide}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#7a1c2e] text-white text-sm font-bold hover:bg-[#5e1322] disabled:opacity-60"
              >
                + Agregar slide a la clase
              </button>
              {sala.pregunta?.abierta && (
                <button
                  type="button"
                  onClick={handleCerrar}
                  className="py-2.5 px-4 rounded-xl border border-rose-300 text-rose-600 text-sm font-semibold hover:bg-rose-50"
                >
                  Cerrar votación
                </button>
              )}
            </div>
          </form>
        </section>

        {/* RESULTADOS EN VIVO DEL SLIDE ACTIVO */}
        <section className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">
              Resultados en vivo ({sala.respuestas.length} respuestas)
            </h2>
            {sala.pregunta && (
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
          </div>

          {!sala.pregunta ? (
            <p className="text-sm text-slate-500">
              Agrega tu primer slide arriba para proyectar la pregunta a los estudiantes.
            </p>
          ) : (
            <>
              <p className="text-base font-semibold text-[#14284b]">
                {sala.pregunta.enunciado}
              </p>

              {sala.pregunta.tipo === "nube" ? (
                conteoPalabras.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    Esperando palabras de los estudiantes...
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {conteoPalabras.map(([palabra, cantidad]) => (
                      <span
                        key={palabra}
                        style={{
                          fontSize: `${Math.min(36, 15 + cantidad * 4)}px`,
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#14284b]/5 text-[#14284b] font-bold border border-[#14284b]/20"
                      >
                        {palabra}{" "}
                        <span className="text-xs font-normal text-[#7a1c2e]">
                          ({cantidad})
                        </span>
                      </span>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-2 pt-2">
                  {conteoOpciones.map((item) => {
                    const pct =
                      sala.respuestas.length > 0
                        ? Math.round((item.votos / sala.respuestas.length) * 100)
                        : 0;
                    return (
                      <div key={item.opcion} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium">{item.opcion}</span>
                          <span className="text-slate-500">
                            {item.votos} ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full bg-[#7a1c2e] transition-all"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
