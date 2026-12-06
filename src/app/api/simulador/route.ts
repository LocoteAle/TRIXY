import { NextRequest, NextResponse } from "next/server";

// Almacén en memoria del servidor para sincronización instantánea por PIN
const rooms = new Map<
  string,
  {
    vitals: unknown;
    shockCount: number;
    updatedAt: number;
  }
>();

export async function GET(req: NextRequest) {
  const pin = req.nextUrl.searchParams.get("pin");
  if (!pin) {
    return NextResponse.json({ error: "Missing pin" }, { status: 400 });
  }

  const room = rooms.get(pin);
  if (!room) {
    return NextResponse.json({ connected: false });
  }

  return NextResponse.json({
    connected: true,
    vitals: room.vitals,
    shockCount: room.shockCount,
    updatedAt: room.updatedAt,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { pin, vitals, shock } = body;

    if (!pin) {
      return NextResponse.json({ error: "Missing pin" }, { status: 400 });
    }

    const prev = rooms.get(pin);
    const nextShockCount = shock ? (prev?.shockCount || 0) + 1 : prev?.shockCount || 0;

    rooms.set(pin, {
      vitals: vitals ?? prev?.vitals,
      shockCount: nextShockCount,
      updatedAt: Date.now(),
    });

    // Limpieza automática de salas viejas (> 4 horas)
    const cutoff = Date.now() - 4 * 60 * 60 * 1000;
    for (const [key, val] of rooms.entries()) {
      if (val.updatedAt < cutoff) rooms.delete(key);
    }

    return NextResponse.json({ ok: true, shockCount: nextShockCount });
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
