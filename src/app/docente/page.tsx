{qrUrl && (
  <div className="relative inline-flex items-center justify-center rounded-xl border border-slate-200 p-2 bg-white">
    <img
      src={qrUrl}
      alt={`QR de la sala ${sala.codigo}`}
      className="w-44 h-44 rounded-lg block"
    />
    <div className="w-11 h-11 rounded-full bg-white border-2 border-[#14284b] shadow-sm flex items-center justify-center overflow-hidden absolute">
      <img
        src="/trixy-qr.jpg"
        alt="Símbolo TRIXY MENTOR"
        className="w-8 h-8 object-contain mix-blend-multiply"
      />
    </div>
  </div>
)}
