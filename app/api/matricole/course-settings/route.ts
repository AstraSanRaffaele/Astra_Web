import { NextResponse } from "next/server";
import { readPublicFreshersCourses, readPublicFreshersSettings } from "@/lib/matricole/public-settings";

export const dynamic = "force-static";
export const revalidate = 60;

export async function GET() {
  try {
    const settings = await readPublicFreshersSettings();
    if (!settings.isPageActive) return NextResponse.json({ ok: true, courses: [], message: "Pagina matricole non ancora disponibile." });
    return NextResponse.json({ ok: true, courses: await readPublicFreshersCourses() });
  } catch {
    return NextResponse.json({ error: "Corsi matricole temporaneamente non disponibili." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}
