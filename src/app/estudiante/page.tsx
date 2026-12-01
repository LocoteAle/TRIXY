+{/* Encabezado institucional */}
      <header className="w-full max-w-2xl mx-auto px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-slate-100">
        <Link href="/" className="flex items-center gap-3">
          <img
            src="/logo-trixy.png"
            alt="TRIXY MENTOR"
            className="h-14 sm:h-16 w-auto object-contain mix-blend-multiply"
          />
          <span className="text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#7a1c2e]/10 text-[#7a1c2e]">
            Aula Estudiante
          </span>
        </Link>

        {salaActiva && !errorSala ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold tracking-widest uppercase px-3 py-1 rounded-lg bg-[#14284b]/10 text-[#14284b]">
              Sala {salaActiva}
            </span>
            <button
              type="button"
              onClick={handleCambiarSala}
              className="text-xs font-semibold text-slate-600 hover:text-[#7a1c2e] px-2 py-1"
            >
              Salir
            </button>
          </div>
        ) : (
          <Link
            href="/"
            className="text-xs font-semibold text-slate-600 hover:text-[#14284b]"
          >
            Inicio
          </Link>
        )}
      </header>
