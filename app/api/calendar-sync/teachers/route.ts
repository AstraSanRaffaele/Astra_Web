import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-users-server";
import { equalSecret } from "@/app/(site)/profile/calendario-universita/_lib/server";
import { processTeacherSyncBatch } from "@/app/(site)/profile/calendario-universita/_lib/teacher-server";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: NextRequest) {
  const supplied = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const headers = { "Cache-Control": "private, no-store" };
  if (!/^[a-f0-9]{64}$/.test(supplied)) return NextResponse.json({ error: "Non autorizzato." }, { status: 403, headers });
  try {
    const { data: config, error } = await createAdminClient().from("university_calendar_sync_config").select("token,enabled").eq("id", true).maybeSingle();
    if (error) throw error;
    if (!config?.enabled || !equalSecret(supplied, config.token)) return NextResponse.json({ error: "Non autorizzato." }, { status: 403, headers });
    let id;
    try { const raw = await request.text(); if (raw.length > 200) throw new Error(); id = JSON.parse(raw)?.id; } catch { return NextResponse.json({ error: "Richiesta non valida." }, { status: 400, headers }); }
    if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Docente non valido." }, { status: 400, headers });
    return NextResponse.json(await processTeacherSyncBatch(id), { headers });
  } catch { return NextResponse.json({ error: "Sincronizzazione temporaneamente non disponibile." }, { status: 503, headers }); }
}
