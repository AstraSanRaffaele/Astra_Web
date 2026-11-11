import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/admin-users-server";
import { createLessonsCalendar, createRevokedCalendar } from "@/app/(site)/profile/calendario-universita/_lib/ical";
import { calendarEtagMatches } from "@/app/(site)/profile/calendario-universita/_lib/delivery";
import { selectTeacherLessons, teacherCalendarEvents, type TeacherLesson } from "@/app/(site)/profile/calendario-universita/_lib/teachers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Delivery = { state: "empty" } | { state: "ready"; body: string | null; etag: string; modified: string } | { state: "miss"; id: string; name: string; given_name: string; surname: string; created_at: string; modified: string; fingerprint: string; contentHash: string | null; events: TeacherLesson[] };

export async function GET(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const headers = { "Cache-Control": "private, no-store", "CDN-Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow, noarchive", "X-Content-Type-Options": "nosniff" };
  const head = request.method === "HEAD";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return new Response(head ? null : "Calendario non trovato.", { status: 404, headers });
  const respond = (body: string | null, etag: string, modified: string | null) => {
    const date = modified ? new Date(modified) : null;
    const incoming = request.headers.get("if-none-match"), since = request.headers.get("if-modified-since");
    const unchanged = calendarEtagMatches(incoming, etag) || (!incoming && date && since && Math.floor(date.getTime() / 1000) <= Math.floor(Date.parse(since) / 1000));
    if (!head && !unchanged && body === null) throw new Error("Contenuto non disponibile.");
    return new Response(head || unchanged ? null : body, { status: unchanged ? 304 : 200, headers: { ...headers, "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="astra-docente.ics"', ETag: etag, ...(date ? { "Last-Modified": date.toUTCString() } : {}) } });
  };
  const resolve = (delivery: Delivery): Response | null => {
    if (delivery.state === "empty") {
      // Unknown former links return an empty subscription: deletion needs no personal tombstone.
      const body = createRevokedCalendar();
      return respond(body, `"${createHash("sha256").update(body).digest("hex")}"`, null);
    }
    return delivery.state === "ready" ? respond(delivery.body, delivery.etag, delivery.modified) : null;
  };
  try {
    const client = createAdminClient();
    const read = async () => {
      const { data, error } = await client.rpc("read_university_teacher_calendar_delivery", { requested_token: token, requested_etag: request.headers.get("if-none-match"), head_only: head });
      if (error || !data) throw new Error("Calendario non disponibile.");
      return data as Delivery;
    };
    const delivery = await read(), ready = resolve(delivery);
    if (ready) return ready;
    if (delivery.state !== "miss") throw new Error();
    if (head) return new Response(null, { headers: { ...headers, "Content-Type": "text/calendar; charset=utf-8" } });
    const events = teacherCalendarEvents(selectTeacherLessons(delivery.events, delivery.given_name, delivery.surname));
    const contentHash = createHash("sha256").update(JSON.stringify(["teacher-lines-only-v1", delivery.id, delivery.name, events.map(event => [event.date, event.start, event.end, event.title, event.teacher, event.room, event.building, event.audience])])).digest("hex");
    const body = contentHash === delivery.contentHash ? null : createLessonsCalendar({ id: delivery.id, name: delivery.name, created_at: delivery.created_at, last_synced_at: delivery.modified, sync_started_at: null }, events, { includeSource: false, audienceOnly: true });
    const { error } = await client.rpc("save_university_teacher_calendar_delivery", { requested_id: delivery.id, requested_token: token, requested_fingerprint: delivery.fingerprint, content_hash: contentHash, body, modified: delivery.modified });
    if (error) throw error;
    const latest = resolve(await read());
    if (latest) return latest;
    throw new Error();
  } catch { return new Response(head ? null : "Calendario temporaneamente non disponibile.", { status: 503, headers: { ...headers, "Retry-After": "600" } }); }
}
export const HEAD = GET;
