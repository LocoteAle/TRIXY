import Link from "next/link";
import { GraduationCap, Presentation } from "lucide-react";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-foreground text-sm font-semibold text-card">
            A
          </span>
          <span className="text-sm font-semibold tracking-tight">
            Aula Interactiva
          </span>
        </div>
        <span className="inline-flex items-center gap-2 text-xs font-medium tracking-wide text-muted uppercase">
          <span className="size-1.5 rounded-full bg-student" />
          En vivo
        </span>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-16">
        <p className="text-sm font-medium tracking-[0.16em] text-muted uppercase">
          Participación en el aula
        </p>
        <h1 className="mt-4 max-w-xl font-serif text-5xl leading-[1.05] font-medium tracking-tight text-balance sm:text-6xl">
          El aula responde contigo
        </h1>
        <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted">
          Lanza una pregunta o únete a la sesión. Elige cómo entras.
        </p>

        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/docente"
            className="inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-teacher px-7 text-base font-semibold text-white transition hover:bg-[#173c38] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-teacher sm:w-auto"
          >
            <Presentation className="size-5" strokeWidth={1.75} />
            Soy Docente
          </Link>
          <Link
            href="/estudiante"
            className="inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-student px-7 text-base font-semibold text-white transition hover:bg-[#963d1b] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-student sm:w-auto"
          >
            <GraduationCap className="size-5" strokeWidth={1.75} />
            Soy Estudiante
          </Link>
        </div>
      </main>
    </div>
  );
}
