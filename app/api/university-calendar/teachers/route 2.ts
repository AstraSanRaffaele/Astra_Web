import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-users-server";
import { getCalendarUsageOwner } from "@/app/(site)/profile/calendario-universita/_lib/feed-usage-owner";
import { newFeedToken, serviceError } from "@/app/(site)/profile/calendario-universita/_lib/server";
import { calendarPeriod, calendarSeasonOpen } from "@/app/(site)/profile/calendario-universita/_lib/period";
import { validateTeacherName } from "@/app/(site)/profile/calendario-universita/_lib/teachers";
import { processTeacherSyncBatch, teacherCalendarViews } from "@/app/(site)/profile/calendario-universita/_lib/teacher-server";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });
const validId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function GET(request: NextRequest) {
  const owner = await getCalendarUsageOwner();
  if (!owner) return reply({ error: "Non autorizzato." }, 403);
  try { return reply({ calendars: await teacherCalendarViews(owner.userId, request.nextUrl.origin) }); }
  catch (error) { return reply({ error: serviceError(error) }, 503); }
}

export async function POST(request: NextRequest) {
  const owner = await getCalendarUsageOwner();
  if (!owner) return reply({ error: "Non autorizzato." }, 403);
  if ((request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin) || !request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "Richiesta non autorizzata." }, 403);
  let body: Record<string, unknown>;
  try { const raw = await request.text(); if (raw.length > 12000) return reply({ error: "Richiesta troppo grande." }, 413); body = JSON.parse(raw); if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error(); }
  catch { return reply({ error: "Richiesta non valida." }, 400); }
  if (!["search", "confirm", "rotate", "delete_link", "delete_teacher", "work"].includes(String(body.action)) || (body.action !== "search" && !validId(body.id))) return reply({ error: "Operazione non valida." }, 400);
  try {
    const client = createAdminClient();
    if (body.action === "work") {
      const { data, error } = await client.from("university_teacher_calendars").select("id").eq("id", body.id).eq("owner_id", owner.userId).maybeSingle();
      if (error) throw error;
      if (!data) return reply({ error: "Docente non trovato." }, 404);
      return reply(await processTeacherSyncBatch(String(body.id)));
    }
    let name: ReturnType<typeof validateTeacherName> | null = null;
    if (body.action === "search") {
      if (!calendarSeasonOpen()) return reply({ error: "Le ricerche riprendono dal 1° settembre." }, 409);
      try { name = validateTeacherName(body.given_name, body.surname); } catch (error) { return reply({ error: (error as Error).message }, 400); }
    }
    if (body.action === "confirm" && (!Array.isArray(body.courses) || body.courses.length < 1 || body.courses.length > 80 || body.courses.some(value => typeof value !== "string" || value.length > 350))) return reply({ error: "Scegli almeno un corso valido." }, 400);
    const period = calendarPeriod();
    const { data: id, error } = await client.rpc("manage_university_teacher_calendar", {
      requested_owner: owner.userId, operation: body.action, requested_id: body.action === "search" ? null : body.id,
      first_name: name?.given_name ?? null, family_name: name?.surname ?? null,
      start_date: name ? period.start : null, end_date: name ? period.end : null,
      course_keys: body.action === "confirm" ? [...new Set(body.courses as string[])] : [],
      new_token: body.action === "confirm" || body.action === "rotate" ? newFeedToken() : null,
    });
    if (error) {
      if (error.code === "P0001") return reply({ error: error.message }, 409);
      throw error;
    }
    return reply({ id, calendars: await teacherCalendarViews(owner.userId, request.nextUrl.origin) });
  } catch (error) { return reply({ error: serviceError(error) }, 503); }
}
