import { NextRequest, NextResponse } from "next/server";

interface RoomState {
  vitals: unknown;
  shockCount: number;
  nibpTriggerCount: number;
  nextShockConverts: boolean;
  defibState: {
    mode: "defib" | "cardioversion";
    syncMode: boolean;
    energy: number;
    charging: boolean;
    charged: boolean;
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
    nextShockConverts: room.nextShockConverts,
    defibState: room.defibState,
    updatedAt: room.updatedAt,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { pin, vitals, shock, triggerNibp, defibState, nextShockConverts } = body;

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
      nextShockConverts:
        typeof nextShockConverts === "boolean"
          ? nextShockConverts
          : prev?.nextShockConverts ?? true,
      defibState: defibState ??
        prev?.defibState ?? {
          mode: "defib",
          syncMode: false,
          energy: 200,
          charging: false,
          charged: false,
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
