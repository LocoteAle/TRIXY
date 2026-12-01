"use client";

import Link from "next/link";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-[#14284b] flex flex-col justify-between">
      {/* Barra superior */}
      <header className="w-full max-w-5xl mx-auto px-6 py-5 flex items-center justify-between border-b border-slate-200">
        <div className="flex items-center gap-3">
          <img
            src="/logo-trixy.png"
            alt="Logo TRIXY MENTOR"
            className="h-11 w-auto object-contain"
          />
          <span className="font-extrabold tracking-wide text-lg text-[#14284b]">
            TRIXY MENTOR
          </span>
        </div>

        <Link
          href="/docente"
          className="px-4 py-2 rounded-xl border-2 border-[#14284b] text-[#14284b] font-semibold text-sm hover:bg-[#14284b] hover:text-white transition"
        >
          Soy docente
        </Link>
      </header>

      {/* Centro principal */}
      <main className="w-full max-w-md mx-auto px-6 py-12 text-center">
        <img
          src="/logo-trixy.png"
          alt="TRIXY MENTOR"
          className="w-32 h-32 mx-auto mb-5 object-contain"
        />

        <span className="inline-block bg-[#7a1c2e]/10 text-[#7a1c2e] text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full mb-4">
          Participación en tiempo real
        </span>

        <h1 className="text-3xl font-extrabold text-[#14284b] mb-3">
          Tu clase, <span className="text-[#7a1c2e]">en vivo</span>
        </h1>

        <p className="text-slate-600 text-base mb-8">
          Únete a la sesión de tu aula para responder encuestas, nubes de palabras y preguntas interactivas.
        </p>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <Link
            href="/estudiante"
            className="block w-full py-3.5 px-5 rounded-xl bg-[#7a1c2e] hover:bg-[#5e1322] text-white font-bold text-base transition shadow-sm"
          >
            Entrar como estudiante
          </Link>
          <p className="mt-3 text-xs text-slate-500">
            Ingresa con el código o escanea el QR proyectado en clase.
          </p>
        </div>
      </main>

      {/* Pie de página */}
      <footer className="text-center py-5 px-6 text-xs text-slate-500 border-t border-slate-200">
        TRIXY MENTOR · Aula Interactiva en Tiempo Real
      </footer>
    </div>
  );
}
