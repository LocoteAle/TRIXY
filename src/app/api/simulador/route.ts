import { NextRequest, NextResponse } from "next/server";

interface RoomState {
  vitals: unknown;
  shockCount: number;
  nibpTriggerCount: number;
  defibState: {
    energy: number;
    charging: boolean;
    charged: boolean;
    syncMode: boolean;
  };
  updatedAt: number;
}

const rooms = new Map<string, RoomState>();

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
    nibpTriggerCount: room.nibpTriggerCount,
    defibState: room.defibState,
    updatedAt: room.updatedAt,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { pin, vitals, shock, triggerNibp, defibState } = body;

    if (!pin) {
      return NextResponse.json({ error: "Missing pin" }, { status: 400 });
    }

    const prev = rooms.get(pin);
    const nextShockCount = shock ? (prev?.shockCount || 0) + 1 : prev?.shockCount || 0;
    const nextNibpCount = triggerNibp
      ? (prev?.nibpTriggerCount || 0) + 1
      : prev?.nibpTriggerCount || 0;

    rooms.set(pin, {
      vitals: vitals ?? prev?.vitals,
      shockCount: nextShockCount,
      nibpTriggerCount: nextNibpCount,
      defibState: defibState ?? prev?.defibState ?? {
        energy: 200,
        charging: false,
        charged: false,
        syncMode: false,
      },
      updatedAt: Date.now(),
    });

    const cutoff = Date.now() - 4 * 60 * 60 * 1000;
    for (const [key, val] of rooms.entries()) {
      if (val.updatedAt < cutoff) rooms.delete(key);
    }

    return NextResponse.json({
      ok: true,
      shockCount: nextShockCount,
      nibpTriggerCount: nextNibpCount,
    });
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
