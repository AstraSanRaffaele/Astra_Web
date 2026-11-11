import { NextResponse } from "next/server";
import { readPublicFreshersSettings } from "@/lib/matricole/public-settings";

export const dynamic = "force-static";
export const revalidate = 60;

export async function GET() {
  try {
    return NextResponse.json({ ok: true, ...await readPublicFreshersSettings() });
  } catch {
    return NextResponse.json({ error: "Stato matricole temporaneamente non disponibile." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}
