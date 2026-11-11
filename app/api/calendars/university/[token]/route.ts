import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/admin-users-server";
import { calendarContentHash, createCalendar, createRevokedCalendar } from "@/app/(site)/profile/calendario-universita/_lib/ical";
import type { CalendarRecord } from "@/app/(site)/profile/calendario-universita/_lib/types";
import { applySharedSource, cachedSourceThrough, readSharedSource } from "@/app/(site)/profile/calendario-universita/_lib/shared";
import { trackCalendarFeedRequest } from "@/app/(site)/profile/calendario-universita/_lib/feed-usage";
import { readRevokedCalendarFeed } from "@/app/(site)/profile/calendario-universita/_lib/feed-revocation";
import { calendarEtagMatches, readCalendarDelivery, saveCalendarDelivery, type CalendarDelivery } from "@/app/(site)/profile/calendario-universita/_lib/delivery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  // Every request validates the current token before using private, persisted contents.
  const headers = { "Cache-Control": "private, no-store", "CDN-Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow, noarchive", "X-Content-Type-Options": "nosniff" };
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || request.nextUrl.searchParams.has("subject")) return new Response("Calendario non trovato.", { status: 404, headers });
  const head = request.method === "HEAD";
  const etagHeader = request.headers.get("if-none-match");
  let access: Pick<CalendarRecord, "id" | "token"> | null = null;
  const finish = (response: Response) => {
    try {
      if (access) trackCalendarFeedRequest({ calendarId: access.id, token: access.token, method: request.method, userAgent: request.headers.get("user-agent"), status: response.status });
    } catch { /* Counters must never change a subscription response. */ }
    return response;
  };
  const calendarResponse = (body: string | null, etag: string, modified: string | null, cache: string) => {
    const date = modified ? new Date(modified) : null;
    const since = request.headers.get("if-modified-since");
    const unchanged = calendarEtagMatches(etagHeader, etag) || (!etagHeader && cache !== "empty" && cache !== "warning" && date && since && Math.floor(date.getTime() / 1000) <= Math.floor(Date.parse(since) / 1000));
    const responseHeaders = { ...headers, ETag: etag, ...(date && Number.isFinite(date.getTime()) ? { "Last-Modified": date.toUTCString() } : {}), "X-Astra-Calendar-Cache": cache, "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="astra-unisr.ics"' };
    if (!unchanged && !head && body === null) throw new Error("Contenuto calendario non disponibile.");
    return finish(new Response(unchanged || head ? null : body, { status: unchanged ? 304 : 200, headers: responseHeaders }));
  };
  const revokedFeed = (revokedAt: string, calendarId?: string, reason?: string | null) => {
    const body = createRevokedCalendar(calendarId ? { calendarId, revokedAt, reason, profileUrl: `${request.nextUrl.origin}/profile/calendario-universita` } : undefined);
    const etag = `"${createHash("sha256").update(`${token}:${revokedAt}:${body}`).digest("hex")}"`;
    return calendarResponse(body, etag, revokedAt, calendarId ? "warning" : "empty");
  };
  const resolved = (delivery: CalendarDelivery, cache = "hit"): Response | null => {
    if (delivery.state === "missing" || delivery.state === "disabled") return finish(new Response(head ? null : "Calendario non trovato.", { status: 404, headers }));
    access = { id: delivery.calendarId, token };
    if (delivery.state === "revoked") return revokedFeed(delivery.revokedAt, delivery.calendarId, delivery.reason);
    if (delivery.state === "replaced") return revokedFeed(delivery.revokedAt);
    if (delivery.state === "ready" || delivery.state === "not_modified") return calendarResponse(delivery.body, delivery.etag, delivery.lastModified, cache);
    return null;
  };
  try {
    const delivery = await readCalendarDelivery({ token, etag: etagHeader, head });
    if (delivery) {
      const response = resolved(delivery);
      if (response) return response;
    }
    const { data, error } = await createAdminClient().from("university_calendars").select("*").eq("token", token).maybeSingle();
    if (error) throw error;
    if (!data) {
      const revoked = await readRevokedCalendarFeed(token);
      if (!revoked) return new Response(head ? null : "Calendario non trovato.", { status: 404, headers });
      access = { id: revoked.calendar_id, token };
      return revokedFeed(revoked.revoked_at);
    }
    const original = data as CalendarRecord;
    access = original;
    if (original.revoked_at) return revokedFeed(original.revoked_at, original.id, original.revocation_reason);
    if (!original.enabled) return finish(new Response(head ? null : "Calendario non trovato.", { status: 404, headers }));
    if (head) return finish(new Response(null, { headers: { ...headers, "Content-Type": "text/calendar; charset=utf-8", "X-Astra-Calendar-Cache": "metadata" } }));
    const source = await readSharedSource(original.course, original.year, original.semester_start, original.semester_end);
    const record = applySharedSource(original, source);
    if (!record.last_synced_at && !cachedSourceThrough(original, source)) return finish(new Response("Prima sincronizzazione in corso. Riprova più tardi.", { status: 503, headers: { ...headers, "Retry-After": "600" } }));
    if (delivery?.state === "miss" && record.last_synced_at) {
      if (delivery.calendarId !== original.id) throw new Error("Calendario non valido.");
      const contentHash = calendarContentHash(record);
      const reusable = contentHash === delivery.contentHash;
      const saved = await saveCalendarDelivery({
        calendarId: original.id, token, fingerprint: delivery.fingerprint, contentHash,
        body: reusable ? null : createCalendar(record),
        lastModified: record.last_synced_at,
      });
      // A concurrent publication, rotation or revocation cannot publish an obsolete snapshot.
      const latest = await readCalendarDelivery({ token, etag: etagHeader, head });
      if (latest) {
        const response = resolved(latest, saved ? reusable ? "reuse" : "generated" : "changed");
        if (response) return response;
      }
      throw new Error("Il calendario è in aggiornamento.");
    }
    const body = createCalendar(record);
    const etag = `"${createHash("sha256").update(body).digest("hex")}"`;
    return calendarResponse(body, etag, record.last_synced_at ?? record.sync_started_at ?? record.created_at, delivery ? "partial" : "legacy");
  } catch { return finish(new Response(head ? null : "Calendario temporaneamente non disponibile.", { status: 503, headers: { ...headers, "Retry-After": "600" } })); }
}

export const HEAD = GET;
