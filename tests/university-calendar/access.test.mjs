import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server.js";
import load from "./load.mjs";

const ownId = "11111111-1111-4111-8111-111111111111";
const otherId = "22222222-2222-4222-8222-222222222222";
const settings = { name: "Medicina personale", course: "medicina", year: 4, line: "BIANCA", semester_start: "2026-10-12", semester_end: "2027-01-31", included_subjects: [] };
const record = { ...settings, id: ownId, owner_id: "user-a", token: "A".repeat(43), source_events: [], staging_events: [], sync_cursor: null, enabled: true, last_synced_at: "2026-10-01T12:00:00Z" };

function request(body, origin = "https://astra.test") {
  return new NextRequest("https://astra.test/api/university-calendar", body ? { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body) } : undefined);
}

const defaultPeriod = { start: "2026-10-11", end: "2027-06-15" };

function harness({ enabled = true, user = { id: "user-a", isAdmin: false }, createError = null, scheduler = true, period = defaultPeriod, sourcePeriod = period, sourceLessons = [], cacheReady = true, cacheCursor = 0, cacheMissing = false, cacheSyncedAt = "2026-10-09T16:10:00Z", syncPublishes = false, cacheError = null, refreshOpen = true } = {}) {
  const rows = [structuredClone(record), { ...structuredClone(record), id: otherId, owner_id: "user-b", token: "B".repeat(43) }];
  const writes = [], reads = [], syncs = [], rpcCalls = [], sourceReads = [], ensures = [];
  const client = {
    from(table) {
      const filters = [];
      let patch;
      let limit = Infinity;
      const result = (single) => {
        const data = table === "university_calendar_sync_config" ? [{ enabled: scheduler, token: "SECRET" }] : rows.filter((row) => filters.every(([key, value]) => row[key] === value)).slice(0, limit);
        reads.push({ table, filters });
        if (patch) { data.forEach((row) => Object.assign(row, patch)); writes.push({ filters, patch }); }
        return { data: single ? data[0] ?? null : data, error: null };
      };
      const query = {
        select: () => query, eq: (key, value) => { filters.push([key, value]); return query; },
        is: (key, value) => { filters.push([key, value]); return query; },
        order: () => query, limit: (value) => { limit = value; return query; },
        update: (value) => { patch = value; return query; },
        maybeSingle: async () => result(true), then: (resolve) => resolve(result(false)),
      };
      return query;
    },
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      if (!createError && name === "create_university_calendar" && !rows.some((row) => row.id === args.requested_id)) rows.push({ ...structuredClone(record), ...args.settings, id: args.requested_id, owner_id: args.requested_owner, token: args.requested_token, last_synced_at: null, sync_cursor: 0, created_at: "2026-10-11T12:00:00Z" });
      return { data: createError ? null : args.requested_id, error: createError };
    },
  };
  const shared = load("shared", { "server-only": {}, "@/lib/admin-users-server": {} });
  const actualView = load("server", { "server-only": {}, "@/lib/supabase/server": {}, "@/lib/admin-users-server": {} }).calendarView;
  const routeMocks = {
    "server-only": {}, "./config": { PUBLIC_CALENDAR_ENABLED: enabled, PUBLIC_CALENDAR_LIMIT: 1 },
    "@/lib/admin-users-server": { createAdminClient: () => client },
    "./server": { getCalendarUser: async () => user && (user.isAdmin || enabled) ? user : null, calendarView: actualView,
      newFeedToken: () => "C".repeat(43), processSyncBatch: async (id) => { syncs.push(id); if (syncPublishes) cacheReady = true; }, serviceError: () => "Servizio non disponibile" },
    "./shared": { ...shared, ensureSharedSource: async (...args) => { ensures.push(args); }, readSharedSource: async (...args) => { sourceReads.push(args); return cacheMissing ? null : { course: args[0], semester_start: sourcePeriod.start, semester_end: sourcePeriod.end, ready: cacheReady, sync_cursor: cacheCursor, sync_started_at: "2026-10-09T16:00:00Z", sync_error: cacheError, last_synced_at: cacheReady ? cacheSyncedAt : null, events: sourceLessons.filter((lesson) => (args[1] === 0 || lesson.year === args[1]) && (!args[2] || lesson.date >= args[2]) && (!args[3] || lesson.date <= args[3])), lines: load("types").availableLines(sourceLessons) }; } },
    "./source": { fetchDay: async (...args) => { sourceReads.push(args); return sourceLessons.filter((lesson) => (args[1] === 0 || lesson.year === args[1]) && lesson.date === args[2]); }, deduplicateLessons: (items) => items },
    "./period": { calendarPeriod: () => period, calendarExpired: (end) => end < period.start, calendarSeasonOpen: () => load("period").calendarSeasonOpen(new Date(`${period.start}T12:00:00Z`)), calendarRefreshOpen: () => refreshOpen },
  };
  const personal = load("@/app/api/university-calendar/route", routeMocks);
  const preview = load("@/app/api/university-calendar/preview/route", routeMocks);
  const api = { listCalendars: personal.GET, mutateCalendar: personal.POST, previewCalendar: preview.POST };
  return { api, rows, reads, writes, syncs, rpcCalls, sourceReads, ensures };
}

test("the public launch switch blocks list, creation and preview, including direct API requests", async () => {
  const h = harness({ enabled: false });
  assert.equal((await h.api.listCalendars(request())).status, 403);
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings }))).status, 403);
  assert.equal((await h.api.previewCalendar(request({ course: "medicina", year: 4, date: "2026-10-12" }))).status, 403);
  assert.deepEqual([h.reads, h.writes, h.syncs, h.sourceReads, h.rpcCalls], [[], [], [], [], []]);
});

test("personal APIs reject anonymous users even after launch", async () => {
  const h = harness({ user: null });
  assert.equal((await h.api.listCalendars(request())).status, 403);
  assert.equal((await h.api.mutateCalendar(request({ action: "rotate", id: ownId }))).status, 403);
});

test("a user receives only their calendars, without raw worker or dispatcher secrets", async () => {
  const h = harness();
  const response = await h.api.listCalendars(request());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.calendars.map((item) => item.id), [ownId]);
  assert.ok(body.calendars[0].feedUrl.endsWith("A".repeat(43)));
  for (const key of ["token", "owner_id", "source_events", "staging_events", "lease_token", "leased_until"]) assert.ok(!Object.hasOwn(body.calendars[0], key));
  assert.deepEqual(body.scheduler, { enabled: true });
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

for (const action of ["settings", "rotate", "toggle", "subjects", "sync", "continue"]) {
  test(`a user cannot ${action} another user's calendar`, async () => {
    const h = harness();
    const response = await h.api.mutateCalendar(request({ action, id: otherId, enabled: false, included_subjects: [] }));
    assert.equal(response.status, 404);
    assert.deepEqual(h.writes, []);
    assert.deepEqual(h.syncs, []);
    assert.equal(h.rows[1].token, "B".repeat(43));
  });
}

test("own changes include the authenticated owner filter", async () => {
  const h = harness();
  assert.equal((await h.api.mutateCalendar(request({ action: "toggle", id: ownId, enabled: false }))).status, 200);
  assert.equal(h.rows[0].enabled, false);
  assert.equal(h.rows[1].enabled, true);
  assert.deepEqual(h.writes[0].filters, [["id", ownId], ["owner_id", "user-a"]]);
});

test("creation ignores forged ownership and quota values and uses the atomic database function", async () => {
  const h = harness();
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, owner_id: "user-b", maximum_calendars: 100, settings: { ...settings, owner_id: "user-b" } }))).status, 200);
  assert.equal(h.rpcCalls[0].name, "create_university_calendar");
  assert.equal(h.rpcCalls[0].args.requested_owner, "user-a");
  assert.equal(h.rpcCalls[0].args.maximum_calendars, 1);
  assert.ok(!Object.hasOwn(h.rpcCalls[0].args.settings, "owner_id"));
  assert.equal(h.rpcCalls[0].args.settings.semester_start, defaultPeriod.start);
  assert.equal(h.rpcCalls[0].args.settings.semester_end, defaultPeriod.end);
  assert.deepEqual(h.syncs, []);
});

test("the database quota stops creation without starting a source import", async () => {
  const h = harness({ createError: { code: "P0001" } });
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings }))).status, 409);
  assert.deepEqual(h.syncs, []);
});

test("cross-origin mutations are rejected without reading or writing calendars", async () => {
  const h = harness();
  assert.equal((await h.api.mutateCalendar(request({ action: "toggle", id: ownId, enabled: false }, "https://other.test"))).status, 403);
  assert.deepEqual(h.reads, []);
  assert.deepEqual(h.writes, []);
});

test("ordinary users cannot bypass launch but any admin can use the profile APIs", async () => {
  const h = harness({ enabled: false });
  assert.equal((await h.api.listCalendars(request())).status, 403);
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings, isAdmin: true, role: "admin" }))).status, 403);
  const admin = harness({ enabled: false, user: { id: "user-b", isAdmin: true } });
  const response = await admin.api.listCalendars(request());
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).calendars.map((calendar) => calendar.id), [otherId]);
  assert.equal((await admin.api.mutateCalendar(request({ action: "rotate", id: ownId }))).status, 404);
  assert.deepEqual(admin.writes, []);
});

test("manual checks read the shared snapshot without restarting a UniSR import", async () => {
  const h = harness();
  h.rows[0].last_synced_at = new Date().toISOString();
  assert.equal((await h.api.mutateCalendar(request({ action: "sync", id: ownId }))).status, 200);
  assert.deepEqual(h.syncs, []);
  assert.deepEqual(h.writes, []);
});

test("every admin also creates at most one calendar", async () => {
  const h = harness({ enabled: false, user: { id: "user-a", isAdmin: true } });
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings }))).status, 200);
  assert.equal(h.rpcCalls[0].args.maximum_calendars, 1);
});

test("changing filters uses the automatic period and preserves the existing calendar link", async () => {
  const h = harness();
  const next = { ...settings, year: 5, line: "AZZURRA", semester_start: "2027-02-01", semester_end: "2027-06-30" };
  assert.equal((await h.api.mutateCalendar(request({ action: "settings", id: ownId, settings: next }))).status, 200);
  assert.equal(h.rows[0].id, ownId);
  assert.equal(h.rows[0].token, "A".repeat(43));
  assert.equal(h.rows[0].year, 5);
  assert.equal(h.rows[0].line, "AZZURRA");
  assert.equal(h.rows[0].semester_start, defaultPeriod.start);
  assert.equal(h.rows[0].semester_end, defaultPeriod.end);
  assert.equal(h.rows[0].last_synced_at, null);
  assert.deepEqual(h.syncs, []);
  assert.deepEqual(h.rpcCalls, []);
  assert.equal(h.rows[1].year, 4);
});

test("creation requires no semester dates from the browser", async () => {
  const h = harness();
  const { semester_start, semester_end, ...withoutDates } = settings;
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings: withoutDates }))).status, 200);
  assert.equal(h.rpcCalls[0].args.settings.semester_start, defaultPeriod.start);
  assert.equal(h.rpcCalls[0].args.settings.semester_end, defaultPeriod.end);
});

test("preview includes lines from all years while lessons remain limited to the selected year", async () => {
  const sourceLessons = ["AZZURRA", "BIANCA", "ROSSA", "VERDE", "VIOLA"].map((line) => ({ date: "2026-10-12", year: 4, line, title: "Lezione", teacher: "Docente", room: "BO402", building: "BORROMINI" }));
  const h = harness({ enabled: false, user: { id: "user-a", isAdmin: true }, sourceLessons: [...sourceLessons, { ...sourceLessons[0], year: 6, line: "GIALLA" }] });
  const response = await h.api.previewCalendar(request({ course: "medicina", year: 4, date: "2000-01-01" }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.lines, ["AZZURRA", "BIANCA", "GIALLA", "ROSSA", "VERDE", "VIOLA"]);
  assert.deepEqual(body.period, defaultPeriod);
  assert.equal(body.start, "2026-10-11");
  assert.equal(body.end, "2026-10-17");
  assert.equal(h.sourceReads.length, 1);
  assert.ok(h.sourceReads.every((args) => args[1] === 4));
  assert.equal(h.sourceReads[0][3], defaultPeriod.end);
  assert.equal(h.sourceReads[0][2], defaultPeriod.start);
  assert.ok(body.lessons.every((lesson) => lesson.room === "BO402" && lesson.building === "BORROMINI"));
  assert.ok(body.lessons.every((lesson) => lesson.year === 4));
  assert.equal(body.lessons.length, 5);
});

test("IMDP preview returns the selected year with no line or optional-activity selection", async () => {
  const lesson = { date: "2026-10-12", year: 3, line: null, title: "Pathologic Anatomy", teacher: "Docente", room: "BO402", building: "BORROMINI" };
  const h = harness({ sourceLessons: [lesson, { ...lesson, year: 1, title: "Medical Physics" }] });
  const response = await h.api.previewCalendar(request({ course: "imdp", year: 3 }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.lessons, [lesson]);
  assert.deepEqual(body.lines, []);
  assert.deepEqual(body.subjects, []);
  assert.deepEqual(h.ensures, [["imdp", defaultPeriod.start, defaultPeriod.end]]);
});

test("IMDP creation and course changes canonicalize line-free settings and keep the existing token", async () => {
  const h = harness();
  const imdp = { name: "Lezioni IMDP", course: "imdp", year: 3 };
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings: imdp }))).status, 200);
  assert.equal(h.rpcCalls[0].args.settings.course, "imdp");
  assert.equal(h.rpcCalls[0].args.settings.line, "COMUNE");
  assert.deepEqual(h.rpcCalls[0].args.settings.included_subjects, []);
  const token = h.rows[0].token;
  assert.equal((await h.api.mutateCalendar(request({ action: "settings", id: ownId, settings: { ...imdp, line: "ROSSA", included_subjects: ["stale"] } }))).status, 200);
  assert.equal(h.rows[0].token, token);
  assert.equal(h.rows[0].line, "COMUNE");
  assert.deepEqual(h.rows[0].included_subjects, []);
  assert.equal((await h.api.mutateCalendar(request({ action: "settings", id: ownId, settings }))).status, 200);
  assert.equal(h.rows[0].token, token);
  assert.equal(h.rows[0].line, "BIANCA");
});

test("preview does not read past June 15 and accepts requests without a date", async () => {
  const period = { start: "2027-06-14", end: "2027-06-15" };
  const h = harness({ period });
  const response = await h.api.previewCalendar(request({ course: "medicina", year: 4 }));
  assert.equal(response.status, 200);
  assert.deepEqual(h.sourceReads, [["medicina", 4, "2027-06-14", "2027-06-15"]]);
  assert.deepEqual((await response.json()).period, period);
});

test("past lesson periods retain profile access and may renew without changing their URL", async () => {
  const h = harness({ period: { start: "2027-09-01", end: "2028-06-15" } });
  h.rows[0].semester_end = "2027-06-15";
  const response = await h.api.listCalendars(request());
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).calendars.map(item => item.id), [ownId]);
  const oldToken = h.rows[0].token;
  assert.equal((await h.api.mutateCalendar(request({ action: "settings", id: ownId, settings }))).status, 200);
  assert.equal(h.rows[0].semester_end, "2028-06-15");
  assert.equal(h.rows[0].token, oldToken);
});

test("summer does not prevent an explicit token rotation or disabling an existing subscription", async () => {
  const h = harness({ period: { start: "2027-07-15", end: "2028-06-15" } });
  assert.equal((await h.api.mutateCalendar(request({ action: "rotate", id: ownId }))).status, 200);
  assert.equal(h.rows[0].token, "C".repeat(43));
  assert.equal((await h.api.mutateCalendar(request({ action: "toggle", id: ownId, enabled: false }))).status, 200);
  assert.equal(h.rows[0].enabled, false);
});

test("summer blocks new calendars, previews and sync requests even for admins, without database or UniSR access", async () => {
  for (const start of ["2027-06-16", "2027-07-15", "2027-08-31"]) {
    const h = harness({ enabled: false, user: { id: "user-a", isAdmin: true }, period: { start, end: "2028-06-15" } });
    assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings }))).status, 403);
    assert.equal((await h.api.mutateCalendar(request({ action: "continue", id: ownId }))).status, 403);
    assert.equal((await h.api.previewCalendar(request({ course: "medicina", year: 4 }))).status, 403);
    assert.deepEqual([h.reads, h.writes, h.syncs, h.sourceReads, h.rpcCalls], [[], [], [], [], []]);
    assert.deepEqual((await (await h.api.listCalendars(request())).json()).scheduler, { enabled: false });
  }
});

test("September 1 permits atomic creation of the new year's calendar even while the scheduler is paused", async () => {
  const h = harness({ scheduler: false, period: { start: "2027-09-01", end: "2028-06-15" } });
  h.rows.length = 0;
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings }))).status, 200);
  assert.equal(h.rpcCalls.length, 1);
  assert.equal(h.rpcCalls[0].name, "create_university_calendar");
  assert.equal(h.rpcCalls[0].args.settings.semester_start, "2027-09-01");
  assert.equal(h.rpcCalls[0].args.settings.semester_end, "2028-06-15");
  assert.deepEqual(h.syncs, []);
});


test("simultaneous cold previews wait for the shared importer instead of inventing an empty timetable", async () => {
  const h = harness({ cacheReady: false });
  const response = await h.api.previewCalendar(request({ course: "medicina", year: 4 }));
  assert.equal(response.status, 202);
  assert.equal(response.headers.get("retry-after"), "3");
  assert.deepEqual(await response.json(), { pending: true });
  assert.deepEqual(h.syncs, ["medicina"]);
  assert.equal(h.sourceReads.length, 2);
});

test("a weekly prefix waits for the semester elective catalogue in Medicine, while IMDP needs only the week", async () => {
  const h = harness({ cacheReady: false, cacheCursor: 7 });
  const response = await h.api.previewCalendar(request({ course: "medicina", year: 4 }));
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), { pending: true });
  assert.deepEqual(h.syncs, ["medicina"]);
  const imdp = harness({ cacheReady: false, cacheCursor: 7 });
  assert.equal((await imdp.api.previewCalendar(request({ course: "imdp", year: 4 }))).status, 200);
  assert.deepEqual(imdp.syncs, []);
});

test("the first cold preview starts one course worker and uses its saved snapshot", async () => {
  const h = harness({ cacheReady: false, syncPublishes: true });
  assert.equal((await h.api.previewCalendar(request({ course: "medicina", year: 4 }))).status, 200);
  assert.deepEqual(h.syncs, ["medicina"]);
});

test("a failed shared preview reports an error rather than confirming zero lessons", async () => {
  const h = harness({ cacheReady: false, cacheError: "UniSR offline" });
  const response = await h.api.previewCalendar(request({ course: "medicina", year: 4 }));
  assert.equal(response.status, 502);
  assert.ok((await response.json()).error.includes("interrotta"));
});

test("weekend previews serve cached lessons but never initialize or warm a source", async () => {
  const cold = harness({ refreshOpen: false, cacheReady: false });
  const response = await cold.api.previewCalendar(request({ course: "imdp", year: 3 }));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /lunedì dalle 08:00/);
  assert.deepEqual(cold.ensures, []);
  assert.deepEqual(cold.syncs, []);
  const warm = harness({ refreshOpen: false, cacheReady: true });
  const cached = await warm.api.previewCalendar(request({ course: "medicina", year: 4 }));
  assert.equal(cached.status, 200);
  const body = await cached.json();
  assert.equal(body.cached, true);
  assert.equal(body.cachedThrough, null);
  assert.equal(body.last_synced_at, "2026-10-09T16:10:00Z");
  assert.deepEqual(warm.ensures, []);
  assert.deepEqual(warm.syncs, []);
});

test("weekend previews use a shorter saved prefix and identify its real coverage", async () => {
  const lesson = { date: "2026-10-12", year: 4, line: "BIANCA", title: "Anatomia", teacher: "Docente", room: "CA101", building: "CANOVA" };
  const h = harness({ refreshOpen: false, cacheReady: false, cacheCursor: 3, sourceLessons: [lesson, { ...lesson, date: "2026-10-14" }] });
  const response = await h.api.previewCalendar(request({ course: "medicina-2", year: 4 }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.lessons, [lesson]);
  assert.equal(body.end, "2026-10-13");
  assert.equal(body.cachedThrough, "2026-10-13");
  assert.equal(body.cached, true);
  assert.equal(body.last_synced_at, null);
  assert.deepEqual(body.period, defaultPeriod);
  assert.deepEqual([h.ensures, h.syncs, h.rpcCalls], [[], [], []]);
});

test("a weekend creation immediately exposes the saved partial subscription without a worker", async () => {
  const lesson = { date: "2026-10-12", start: "09:00", end: "10:00", year: 4, line: "BIANCA", title: "Anatomia", teacher: "Docente", room: "CA101", building: "CANOVA" };
  for (const cacheReady of [false, true]) {
    const h = harness({ refreshOpen: false, cacheReady, cacheCursor: 3, sourceLessons: [lesson] });
    h.rows.length = 0;
    assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings }))).status, 200);
    const response = await h.api.listCalendars(request());
    const calendar = (await response.json()).calendars[0];
    assert.equal(calendar.feedUrl, `https://astra.test/api/calendars/university/${"C".repeat(43)}`);
    assert.equal(calendar.eventCount, 1);
    assert.equal(calendar.cachedThrough, cacheReady ? null : "2026-10-13");
    assert.equal(calendar.last_synced_at, cacheReady ? "2026-10-09T16:10:00Z" : null);
    assert.equal(h.rpcCalls.length, 1);
    assert.deepEqual([h.ensures, h.syncs], [[], []]);
  }
});

test("missing, expired or unstarted weekend caches cannot create an unusable calendar", async () => {
  for (const cache of [{ cacheMissing: true }, { cacheReady: false, cacheCursor: 0 }, { cacheReady: false, cacheCursor: 3, sourcePeriod: { start: "2026-10-01", end: defaultPeriod.end } }, { sourcePeriod: { start: defaultPeriod.start, end: "2028-06-15" } }]) {
    const h = harness({ refreshOpen: false, ...cache });
    assert.equal((await h.api.previewCalendar(request({ course: "medicina", year: 4 }))).status, 503);
    assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings }))).status, 503);
    assert.deepEqual([h.rpcCalls, h.ensures, h.syncs, h.writes], [[], [], [], []]);
  }
});

test("a saved empty day is a valid partial weekend cache, not a failed import", async () => {
  const h = harness({ refreshOpen: false, cacheReady: false, cacheCursor: 1 });
  const response = await h.api.previewCalendar(request({ course: "imdp", year: 3 }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.lessons, []);
  assert.equal(body.cachedThrough, defaultPeriod.start);
  assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings: { name: "IMDP", course: "imdp", year: 3 } }))).status, 200);
  assert.deepEqual([h.ensures, h.syncs], [[], []]);
});


test("revocation blocks every personal mutation except explicit token regeneration", async () => {
  const h = harness();
  Object.assign(h.rows[0], { revoked_at: "2026-11-02T10:00:00Z", revocation_reason: "shared_link", enabled: false });
  const list = await (await h.api.listCalendars(request())).json();
  assert.equal(list.calendars[0].revoked_at, h.rows[0].revoked_at);
  assert.equal(list.calendars[0].feedUrl, "");
  assert.deepEqual(h.sourceReads, []);
  for (const action of ["settings", "toggle", "subjects", "sync", "continue"]) {
    const response = await h.api.mutateCalendar(request({ action, id: ownId, enabled: true, included_subjects: [], settings, revoked_at: null }));
    assert.equal(response.status, 403);
    assert.match((await response.json()).error, /Genera un nuovo link/);
  }
  assert.deepEqual(h.writes, []);
  const beforeCount = h.rows.length;
  assert.equal((await h.api.mutateCalendar(request({ action: "rotate", id: ownId }))).status, 200);
  assert.equal(h.rows.length, beforeCount);
  assert.equal(h.rows[0].id, ownId);
  assert.equal(h.rows[0].token, "C".repeat(43));
  assert.equal(h.rows[0].revoked_at, null);
  assert.equal(h.rows[0].revocation_reason, null);
  assert.equal(h.rows[0].enabled, true);
  assert.deepEqual(h.writes[0].filters, [["id", ownId], ["owner_id", "user-a"], ["token", "A".repeat(43)]]);
  assert.equal(h.rows[1].token, "B".repeat(43));
});

test("normal edits cannot race a revocation or forge its state", async () => {
  const h = harness();
  Object.assign(h.rows[0], { revoked_at: null, revocation_reason: null });
  assert.equal((await h.api.mutateCalendar(request({ action: "toggle", id: ownId, enabled: true, revoked_at: "forged", revocation_reason: "forged" }))).status, 200);
  assert.deepEqual(h.writes[0].filters, [["id", ownId], ["owner_id", "user-a"], ["revoked_at", null]]);
  assert.deepEqual(h.writes[0].patch, { enabled: true });
});


for (const course of ["medicina", "medicina-2", "medicina-3"]) {
  test(`${course}: semester electives are selectable before creating any calendar while lessons stay weekly`, async () => {
    const lesson = { date: "2026-10-12", start: "09:00", end: "10:00", year: 4, line: "BIANCA", title: "Anatomia", teacher: "Docente", room: "CA101", building: "CANOVA" };
    const elective = { ...lesson, date: "2026-11-23", line: null, title: "Corso elettivo futuro" };
    const h = harness({ sourceLessons: [lesson, elective, { ...elective, date: "2027-05-12" }, { ...elective, date: "2027-06-15", title: "Elettivo di giugno" }, { ...elective, date: "2027-06-16", title: "Fuori periodo" }, { ...elective, date: "2026-10-10", title: "Già passato" }, { ...elective, year: 6, title: "Altro anno" }] });
    h.rows.length = 0;
    const response = await h.api.previewCalendar(request({ course, year: 4 }));
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.end, "2026-10-17");
    assert.deepEqual(body.lessons, [lesson]);
    assert.deepEqual(body.subjects.map(subject => subject.title), ["Corso elettivo futuro", "Elettivo di giugno"]);
    assert.deepEqual(h.sourceReads, [[course, 4, defaultPeriod.start, defaultPeriod.end]]);
    assert.deepEqual(h.syncs, []);
    assert.deepEqual(h.rpcCalls, []);
    assert.equal(h.rows.length, 0);
    const included = body.subjects.map(subject => subject.key);
    assert.equal((await h.api.mutateCalendar(request({ action: "create", id: ownId, settings: { ...settings, course, included_subjects: included } }))).status, 200);
    assert.deepEqual(h.rpcCalls[0].args.settings.included_subjects, included);
    const calendar = (await (await h.api.listCalendars(request())).json()).calendars[0];
    assert.equal(calendar.eventCount, 4);
    assert.deepEqual(calendar.included_subjects, included);
  });
}

test("a complete published elective catalogue stays available during the next shared import", async () => {
  const elective = { date: "2027-03-12", year: 4, line: null, title: "Elettivo del semestre", teacher: "Docente", room: "CA101", building: "CANOVA" };
  const h = harness({ sourceLessons: [elective], cacheReady: true, cacheCursor: 7, cacheError: "Next import unavailable" });
  const response = await h.api.previewCalendar(request({ course: "medicina", year: 4 }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.lessons, []);
  assert.equal(body.subjects[0].title, elective.title);
  assert.deepEqual(h.syncs, []);
});

test("weekend elective choices include saved later weeks without reading beyond the saved cursor", async () => {
  const elective = { date: "2026-10-25", year: 4, line: null, title: "Elettivo già salvato", teacher: "Docente", room: "CA101", building: "CANOVA" };
  const h = harness({ refreshOpen: false, cacheReady: false, cacheCursor: 20, sourceLessons: [elective, { ...elective, date: "2026-11-12", title: "Non ancora letto" }] });
  const response = await h.api.previewCalendar(request({ course: "medicina", year: 4 }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.lessons, []);
  assert.deepEqual(body.subjects.map(subject => subject.title), [elective.title]);
  assert.equal(body.end, "2026-10-17");
  assert.equal(body.cachedThrough, "2026-10-30");
  assert.deepEqual([h.ensures, h.syncs, h.rpcCalls], [[], [], []]);
});
