import type { BeforeSendEvent } from "@vercel/analytics/next";

export function sanitizeAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    const url = new URL(event.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return null;
    // Auth codes, return URLs and subscription tokens must not enter analytics.
    url.search = "";
    url.hash = "";
    return { ...event, url: url.href };
  } catch { return null; }
}
