import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { NextRequest } from "next/server.js";
import nextTesting from "next/experimental/testing/server.js";
const matchesProxy = nextTesting.unstable_doesProxyMatch ?? nextTesting.unstable_doesMiddlewareMatch;
import load from "../university-calendar/load.mjs";

function proxyHarness(user = null) {
  let checks = 0;
  const proxyModule = load("@/proxy", { "@supabase/ssr": { createServerClient: (_url, _key, options) => ({ auth: { getUser: async () => { checks++; options.cookies.setAll([{ name: "session-refresh", value: "updated", options: { httpOnly: true } }]); return { data: { user } }; } } }) } });
  return { ...proxyModule, checks: () => checks };
}

test("only protected pages match the proxy: calendar clients, public crawlers and assets bypass it", () => {
  const { config } = proxyHarness();
  for (const path of ["/", "/login", "/signup", "/robots.txt", "/sitemap.xml", "/privacy", "/api/calendars/university/" + "A".repeat(43), "/api/matricole/status", "/api/admin/update-user", "/_next/image", "/profile-picture.png", "/profilex"]) assert.equal(matchesProxy({ config, nextConfig: {}, url: "https://astra.test" + path }), false, path);
  for (const path of ["/profile", "/profile/calendario-universita", "/admin", "/admin/accessi-calendario", "/dashboard"]) assert.equal(matchesProxy({ config, nextConfig: {}, url: "https://astra.test" + path }), true, path);
});

test("protected redirects preserve the return path and refreshed cookies without shared caching", async () => {
  for (const user of [null, { id: "verified" }]) {
    const h = proxyHarness(user); const response = await h.proxy(new NextRequest("https://astra.test/profile?tab=calendar"));
    assert.equal(h.checks(), 1); assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.match(response.headers.get("set-cookie"), /session-refresh=updated/);
    if (!user) assert.equal(new URL(response.headers.get("location")).searchParams.get("next"), "/profile?tab=calendar");
    else assert.equal(response.status, 200);
  }
});

test("analytics removes auth and nested subscription URLs while retaining ordinary page views", () => {
  const { sanitizeAnalyticsEvent } = load("@/lib/analytics");
  for (const path of ["/profile?next=https%3A%2F%2Fexample.invalid%2Fsecret", "/callback?code=private", "/login#access_token=private", "/?utm_source=test"]) {
    const event = sanitizeAnalyticsEvent({ type: "pageview", url: "https://astra.test" + path });
    assert.equal(event.type, "pageview"); assert.equal(new URL(event.url).search, ""); assert.equal(new URL(event.url).hash, "");
  }
  assert.equal(sanitizeAnalyticsEvent({ type: "pageview", url: "https://astra.test/api/calendars/university/secret" }), null);
  assert.equal(sanitizeAnalyticsEvent({ type: "pageview", url: "invalid" }), null);
});

test("only one analytics component is mounted across all layouts", () => {
  const root = fs.readFileSync(new URL("../../app/layout.tsx", import.meta.url), "utf8");
  assert.match(root, /<SiteAnalytics\s*\/>/);
  for (const path of ["app/(site)/layout.tsx", "app/(auth)/layout.tsx", "app/maintenance/layout.tsx"]) assert.doesNotMatch(fs.readFileSync(new URL("../../" + path, import.meta.url), "utf8"), /<Analytics/);
});

test("robots and sitemap expose public pages without APIs, accounts or fabricated modification dates", () => {
  const robots = load("@/app/robots").default(); const sitemap = load("@/app/sitemap").default();
  assert.equal(robots.rules.allow, "/"); assert.ok(robots.rules.disallow.includes("/api/")); assert.ok(robots.rules.disallow.includes("/profile"));
  assert.ok(sitemap.every(row => row.url.startsWith("https://www.astrasanraffaele.it/")));
  assert.ok(sitemap.every(row => !/profile|admin|login|\/api\//.test(row.url) && !row.lastModified));
});

test("public freshers responses contain only existing public fields and never user data or private WhatsApp links", async () => {
  const mocks = { "@/lib/matricole/public-settings": { readPublicFreshersSettings: async () => ({ isPageActive: true, homeBannerEnabled: true }), readPublicFreshersCourses: async () => [{ courseSlug: "medicine", firstLessonAt: "2026-09-01" }] } };
  const status = load("@/app/api/matricole/status/route", mocks); const courses = load("@/app/api/matricole/course-settings/route", mocks);
  assert.equal(status.dynamic, "force-static"); assert.equal(status.revalidate, 60);
  assert.deepEqual(await (await status.GET()).json(), { ok: true, isPageActive: true, homeBannerEnabled: true });
  assert.deepEqual(await (await courses.GET()).json(), { ok: true, courses: [{ courseSlug: "medicine", firstLessonAt: "2026-09-01" }] });
});

test("public configuration errors cannot expose database internals or become shared successful responses", async () => {
  const mocks = { "@/lib/matricole/public-settings": { readPublicFreshersSettings: async () => { throw new Error("private credentials and database internals"); } } };
  for (const path of ["status", "course-settings"]) {
    const response = await load("@/app/api/matricole/" + path + "/route", mocks).GET();
    assert.equal(response.status, 503); assert.equal(response.headers.get("Cache-Control"), "no-store"); assert.doesNotMatch(await response.text(), /credentials|internals/);
  }
});

test("service-client reuse is server-only and never reuses a user-authenticated client", () => {
  const before = [process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY]; let made = 0;
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.invalid"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
    const admin = load("@/lib/admin-users-server", { "server-only": {}, "@supabase/supabase-js": { createClient: () => ({ instance: ++made }) }, "@/lib/supabase/server": {} });
    assert.equal(admin.createAdminClient(), admin.createAdminClient()); assert.equal(made, 1);
    process.env.SUPABASE_SERVICE_ROLE_KEY = "rotated-test-key"; assert.equal(admin.createAdminClient().instance, 2);
  } finally { for (const [i, key] of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].entries()) { if (before[i] === undefined) delete process.env[key]; else process.env[key] = before[i]; } }
});


test("maintenance rewriting excludes APIs and assets while preserving public-page maintenance mode", async () => {
  const original = process.env.MAINTENANCE_MODE;
  try {
    process.env.MAINTENANCE_MODE = "true";
    const config = load("@/next.config").default;
    for (const path of ["/", "/login", "/profile", "/eventi/example"]) {
      const response = await nextTesting.unstable_getResponseFromNextConfig({ url: "https://astra.test" + path, nextConfig: config });
      assert.equal(new URL(response.headers.get("x-middleware-rewrite")).pathname, "/maintenance");
    }
    for (const path of ["/maintenance", "/api/calendars/university/" + "A".repeat(43), "/_next/static/example.js", "/robots.txt", "/sitemap.xml", "/favicon.ico", "/images/example.png"]) {
      const response = await nextTesting.unstable_getResponseFromNextConfig({ url: "https://astra.test" + path, nextConfig: config });
      assert.equal(response.headers.get("x-middleware-rewrite"), null, path);
    }
  } finally { if (original === undefined) delete process.env.MAINTENANCE_MODE; else process.env.MAINTENANCE_MODE = original; }
});

test("volunteer SMTP accepts only verified accounts and uses the verified email instead of a forged reply address", async () => {
  const sent = []; const email = "verified@example.invalid"; const before = {};
  for (const key of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"]) { before[key] = process.env[key]; process.env[key] = "fictional-smtp-fixture"; }
  const input = { area: "Eventi", availability: "Due ore", motivation: "Vorrei aiutare", applicantName: "Utente di prova", applicantEmail: "forged@example.invalid" };
  try {
    for (const [user, status] of [[null, 401], [{ email, email_confirmed_at: null }, 401], [{ email, email_confirmed_at: "2026-11-11" }, 200]]) {
      const route = load("@/app/api/volunteer-interest/route", { nodemailer: { default: { createTransport: () => ({ sendMail: async value => sent.push(value) }) } }, "@/lib/supabase/server": { createClient: async () => ({ auth: { getUser: async () => ({ data: { user }, error: null }) } }) } });
      const response = await route.POST(new Request("https://astra.test/api/volunteer-interest", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://astra.test" }, body: JSON.stringify(input) }));
      assert.equal(response.status, status);
    }
    assert.equal(sent.length, 1); assert.equal(sent[0].replyTo, email); assert.doesNotMatch(sent[0].text, /forged@example.invalid/);
    const route = load("@/app/api/volunteer-interest/route", { nodemailer: { default: { createTransport: () => { throw new Error("SMTP must not run"); } } }, "@/lib/supabase/server": { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { email, email_confirmed_at: "2026-11-11" } }, error: null }) } }) } });
    for (const patch of [{ applicantName: "Injected\r\nHeader" }, { motivation: "a".repeat(10001) }]) assert.equal((await route.POST(new Request("https://astra.test/api/volunteer-interest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, ...patch }) }))).status, 400);
    assert.equal((await route.POST(new Request("https://astra.test/api/volunteer-interest", { method: "POST", headers: { Origin: "https://other.invalid", "Content-Type": "application/json" }, body: JSON.stringify(input) }))).status, 403);
  } finally { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
});
