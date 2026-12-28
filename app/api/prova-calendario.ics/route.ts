// Temporary public fixture. No student tokens, database, or changes to the real feeds.
export const dynamic = "force-dynamic";

const start = Date.parse("2026-12-28T00:00:00+01:00");
const recovery = Date.parse("2027-01-02T00:00:00+01:00");
const end = Date.parse("2027-01-04T00:00:00+01:00");
const hour = 3_600_000;
const openings = [8, 12, 18];
const headers = {
  "Cache-Control": "private, no-store",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

// The whole trial is in CET. Publish a new revision at the start of each slot.
function latestRevision(now: number) {
  const day = start + Math.floor((now - start) / (24 * hour)) * 24 * hour;
  const times = openings.map(h => day + h * hour);
  return times.filter(time => time <= now).pop() ?? Math.max(start, day - 6 * hour);
}

export function GET(request: Request) {
  const now = Date.now();
  if (now < start || now >= end) return new Response(null, { status: 410, headers });
  const revision = latestRevision(now);
  const tag = request.headers.get("if-none-match");
  const since = request.headers.get("if-modified-since");
  // Simulate Deny on this fixture only. Give all clients two days to recover.
  const open = now >= recovery || (revision !== start && now < revision + 2 * hour);
  const conditional = tag !== null || since !== null || new URL(request.url).searchParams.has("astraTrialCheck");
  if (!open && conditional) {
    return new Response(null, { status: 403, headers });
  }

  const etag = '"astra-test-' + revision + '"';
  const modified = new Date(revision);
  const validators = { ...headers, ETag: etag, "Last-Modified": modified.toUTCString() };
  const unchanged = tag !== null
    ? tag.split(",").some(value => value.trim() === "*" || value.trim().replace(/^W\//, "") === etag)
    : since !== null && Date.parse(since) >= revision;
  if (unchanged) return new Response(null, { status: 304, headers: validators });

  const stamp = modified.toISOString().replace(/[-:]/g, "").replace(".000Z", "Z");
  const label = new Intl.DateTimeFormat("it-IT", {
    timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(modified).replace(",", "");
  const calendar = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ASTRA//Prova sincronizzazione//IT",
    "CALSCALE:GREGORIAN", "X-WR-CALNAME:ASTRA - Solo prova",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
    "BEGIN:VEVENT", "UID:prova-sync-20261228@astrasanraffaele.it",
    "DTSTAMP:" + stamp, "LAST-MODIFIED:" + stamp, "SEQUENCE:" + (revision - start) / hour,
    "DTSTART:20270103T110000Z", "DTEND:20270103T110500Z", "TRANSP:TRANSPARENT",
    "SUMMARY:Prova ASTRA - versione " + label,
    "DESCRIPTION:Evento fittizio per verificare la sincronizzazione.",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  return new Response(request.method === "HEAD" ? null : calendar, {
    headers: { ...validators, "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="astra-prova.ics"' },
  });
}

export const HEAD = GET;
