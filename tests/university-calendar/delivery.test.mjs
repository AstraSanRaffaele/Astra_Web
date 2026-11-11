import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { NextRequest } from "next/server.js";
import load from "./load.mjs";

const token = "A".repeat(43);
const lesson = { date: "2026-11-12", start: "09:00", end: "10:00", title: "Anatomia", teacher: "Docente", year: 2, line: "ROSSA", room: "CA101", building: "CANOVA", onlineUrl: null, mapUrl: null };
const record = { id: "calendar-a", token, course: "medicina", year: 2, line: "ROSSA", name: "Lezioni", semester_start: "2026-11-11", semester_end: "2027-06-15", included_subjects: [], enabled: true, source_events: [lesson], last_synced_at: "2026-11-11T11:00:00Z", created_at: "2026-11-01T11:00:00Z" };
const ical = load("ical");
const body = ical.createCalendar(record), etag = `"${createHash("sha256").update(body).digest("hex")}"`;
const ready = { state: "ready", calendarId: record.id, body, etag, lastModified: record.last_synced_at };
const miss = { state: "miss", calendarId: record.id, fingerprint: "snapshot-a", contentHash: null };
function harness(states, { row = record, failSave = false, failRead = false, source = null } = {}) {
  const reads = [], saves = [], counters = [], renders = [], sources = [];
  let position = 0;
  const route = load("@/app/api/calendars/university/[token]/route", {
    "@/lib/admin-users-server": { createAdminClient: () => ({ from: () => { const query = { select: () => query, eq: () => query, maybeSingle: async () => { reads.push(true); return { data: row, error: null }; } }; return query; } }) },
    "./delivery": { ...load("delivery", { "server-only": {}, "@/lib/admin-users-server": {} }), readCalendarDelivery: async () => { if (failRead) throw new Error("Offline"); return states[Math.min(position++, states.length - 1)]; }, saveCalendarDelivery: async input => { saves.push(input); return !failSave; } },
    "./feed-usage": { trackCalendarFeedRequest: access => counters.push(access) },
    "./feed-revocation": { readRevokedCalendarFeed: async () => null },
    "./shared": { ...load("shared", { "server-only": {}, "@/lib/admin-users-server": {} }), readSharedSource: async () => { sources.push(true); return source; } },
    "./ical": { ...ical, createCalendar: record => { renders.push(true); return ical.createCalendar(record); } },
  });
  const get = (headers = {}, method = "GET") => route[method](new NextRequest(`https://astra.test/api/calendars/university/${token}`, { method, headers }), { params: Promise.resolve({ token }) });
  return { get, reads, saves, counters, renders, sources };
}

test("100 ordinary requests reuse a persisted ICS without source reads, filtering or rendering", async () => {
  const h = harness([ready]);
  for (let i = 0; i < 100; i++) { const response = await h.get(); assert.equal(response.status, 200); assert.equal(await response.text(), body); assert.equal(response.headers.get("x-astra-calendar-cache"), "hit"); }
  assert.deepEqual(h.reads, []); assert.deepEqual(h.sources, []); assert.deepEqual(h.renders, []); assert.equal(h.counters.length, 100);
});

test("persistent conditional GET and HEAD skip the body and preserve no-store at every CDN", async () => {
  const h = harness([{ ...ready, state: "not_modified", body: null }]);
  for (const supplied of [etag, `W/${etag}`, `"other", ${etag}`, "*"]) {
    const response = await h.get({ "If-None-Match": supplied }); assert.equal(response.status, 304); assert.equal(await response.text(), "");
    for (const name of ["CDN-Cache-Control", "Vercel-CDN-Cache-Control"]) assert.equal(response.headers.get(name), "no-store");
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  }
  const head = await harness([{ ...ready, body: null }]).get({}, "HEAD"); assert.equal(head.status, 200); assert.equal(await head.text(), "");
  assert.equal((await harness([ready]).get({ "If-Modified-Since": "Wed, 11 Nov 2026 11:00:00 GMT" })).status, 304);
});

test("a cache miss renders once and persists the immutable snapshot before serving it", async () => {
  const h = harness([miss, ready]); const response = await h.get();
  assert.equal(response.status, 200); assert.equal(response.headers.get("x-astra-calendar-cache"), "generated");
  assert.equal(h.renders.length, 1); assert.equal(h.saves.length, 1); assert.equal(h.saves[0].body, body); assert.equal(h.saves[0].fingerprint, miss.fingerprint);
  assert.match(await response.text(), /LOCATION:CANOVA · CA101/);
});

test("another cohort publication with unchanged selected lessons reuses bytes, ETag and timestamp", async () => {
  const h = harness([{ ...miss, contentHash: ical.calendarContentHash(record) }, ready]); const response = await h.get();
  assert.equal(response.status, 200); assert.equal(response.headers.get("x-astra-calendar-cache"), "reuse"); assert.equal(h.saves[0].body, null); assert.equal(h.renders.length, 0); assert.equal(response.headers.get("etag"), etag);
});

test("content hashes exclude polling timestamps and unused links, but include meaningful changes", () => {
  const first = ical.calendarContentHash(record);
  assert.equal(ical.calendarContentHash({ ...record, token: "B".repeat(43), last_synced_at: "2026-11-11T17:00:00Z", source_events: [{ ...lesson, onlineUrl: "https://example.invalid", mapUrl: "https://example.invalid" }] }), first);
  for (const patch of [{ room: "CA102" }, { start: "08:00" }, { teacher: "Altro docente" }, { title: "Nuovo titolo" }]) assert.notEqual(ical.calendarContentHash({ ...record, source_events: [{ ...lesson, ...patch }] }), first);
  assert.notEqual(ical.calendarContentHash({ ...record, name: "Altro nome" }), first); assert.notEqual(ical.calendarContentHash({ ...record, id: "calendar-b" }), first);
});

test("manual revocation, disabling and token replacement override every cached body and validator", async () => {
  const revoked = { state: "revoked", calendarId: record.id, revokedAt: "2026-11-11T12:00:00Z", reason: "shared_link" };
  const response = await harness([revoked]).get({ "If-None-Match": etag }); assert.equal(response.status, 200); const warning = await response.text(); assert.equal((warning.match(/BEGIN:VEVENT/g) ?? []).length, 3); assert.doesNotMatch(warning, /SUMMARY:Anatomia/);
  for (const state of ["missing", "disabled"]) assert.equal((await harness([{ state }]).get({ "If-None-Match": etag })).status, 404);
  const empty = await harness([{ ...revoked, state: "replaced" }]).get({ "If-Modified-Since": "Wed, 11 Nov 2026 12:00:00 GMT" }); assert.equal(empty.status, 200); assert.doesNotMatch(await empty.text(), /BEGIN:VEVENT/);
});

test("a revocation during rendering is honored instead of releasing the old lesson payload", async () => {
  const h = harness([miss, { state: "revoked", calendarId: record.id, revokedAt: "2026-11-11T12:00:00Z", reason: "shared_link" }], { failSave: true });
  const response = await h.get(); assert.equal(response.status, 200); assert.doesNotMatch(await response.text(), /SUMMARY:Anatomia/); assert.equal(h.saves.length, 1);
});

test("database authorization errors fail closed and do not serve stale persisted contents", async () => {
  const h = harness([ready], { failRead: true }); const response = await h.get(); assert.equal(response.status, 503); assert.deepEqual(h.reads, []); assert.deepEqual(h.renders, []);
});

test("new RPC installation is optional only for explicitly missing functions, never arbitrary errors", async () => {
  for (const [code, legacy] of [["PGRST202", true], ["42883", true], ["42501", false], ["offline", false]]) {
    const service = load("delivery", { "server-only": {}, "@/lib/admin-users-server": { createAdminClient: () => ({ rpc: () => ({ abortSignal: async () => ({ data: null, error: { code } }) }) }) } });
    if (legacy) assert.equal(await service.readCalendarDelivery({ token, etag: null, head: false }), null);
    else await assert.rejects(service.readCalendarDelivery({ token, etag: null, head: false }));
  }
});
