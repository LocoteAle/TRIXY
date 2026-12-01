"use client";

import Link from "next/link";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-[#14284b] flex flex-col justify-between">
      {/* Barra superior limpia */}
      <header className="w-full max-w-6xl mx-auto px-6 py-4 flex items-center justify-center sm:justify-start border-b border-slate-100">
        <Link href="/" className="flex items-center gap-3">
          <img
            src="/logo-trixy.png"
            alt="Logo TRIXY MENTOR"
            className="h-14 w-auto object-contain mix-blend-multiply"
          />
          <span className="font-extrabold tracking-wide text-xl text-[#14284b]">
            TRIXY MENTOR
          </span>
        </Link>
      </header>

      {/* Centro principal con logo más grande */}
      <main className="w-full max-w-xl mx-auto px-6 py-6 text-center">
        <div className="mb-3 flex justify-center">
          <img
            src="/logo-trixy.png"
            alt="TRIXY MENTOR"
            className="w-80 sm:w-96 h-auto object-contain mix-blend-multiply"
          />
        </div>

        <span className="inline-block bg-[#7a1c2e]/10 text-[#7a1c2e] text-xs font-bold uppercase tracking-wider px-3.5 py-1 rounded-full mb-3">
          Participación en tiempo real
        </span>

        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#14284b] mb-2">
          Tu clase, <span className="text-[#7a1c2e]">en vivo</span>
        </h1>

        <p className="text-slate-600 text-sm sm:text-base mb-6">
          Únete a la sesión de tu aula para responder encuestas, nubes de palabras y preguntas interactivas.
        </p>

        {/* Tarjeta de acceso con ambos botones apilados */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-3">
          <Link
            href="/docente"
            className="block w-full py-3.5 px-5 rounded-xl bg-[#14284b] hover:bg-[#0d1b33] text-white font-bold text-base transition shadow-sm"
          >
            Soy docente
          </Link>

          <Link
            href="/estudiante"
            className="block w-full py-3.5 px-5 rounded-xl bg-[#7a1c2e] hover:bg-[#5e1322] text-white font-bold text-base transition shadow-sm"
          >
            Entrar como estudiante
          </Link>

          <p className="pt-1 text-xs text-slate-500">
            Ingresa con el código o escanea el QR proyectado en clase.
          </p>
        </div>
      </main>

      {/* Pie de página */}
      <footer className="text-center py-4 px-6 text-xs text-slate-500 border-t border-slate-100">
        TRIXY MENTOR · Aula Interactiva en Tiempo Real
      </footer>
    </div>
  );
}
