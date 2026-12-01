"use client";

import Link from "next/link";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-[#14284b] flex flex-col justify-between">
      {/* Barra superior */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-4 border-b border-slate-200">
        <Link href="/" className="flex items-center gap-3.5 shrink-0">
          <img
            src="/logo-trixy.png"
            alt="Logo TRIXY MENTOR"
            className="h-14 w-auto object-contain"
          />
          <span className="font-extrabold tracking-wide text-xl text-[#14284b]">
            TRIXY MENTOR
          </span>
        </Link>

        <Link
          href="/docente"
          className="px-5 py-2.5 rounded-xl bg-[#14284b] text-white font-semibold text-sm hover:bg-[#0d1b33] transition shrink-0 shadow-sm"
        >
          Soy docente
        </Link>
      </header>

      {/* Centro principal con logo protagónico */}
      <main className="w-full max-w-lg mx-auto px-6 py-10 text-center">
        <div className="mb-6 flex justify-center">
          <img
            src="/logo-trixy.png"
            alt="TRIXY MENTOR"
            className="w-48 h-48 sm:w-56 sm:h-56 object-contain drop-shadow-sm"
          />
        </div>

        <span className="inline-block bg-[#7a1c2e]/10 text-[#7a1c2e] text-xs font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-full mb-4">
          Participación en tiempo real
        </span>

        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#14284b] mb-3">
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
