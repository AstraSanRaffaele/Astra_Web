import "server-only";
import { createAdminClient } from "@/lib/admin-users-server";

export const CALENDAR_FORMAT = "ics-v2";
export type CalendarDelivery =
  | { state: "ready" | "not_modified"; calendarId: string; body: string | null; etag: string; lastModified: string }
  | { state: "miss"; calendarId: string; fingerprint: string; contentHash: string | null }
  | { state: "revoked"; calendarId: string; revokedAt: string; reason: string | null }
  | { state: "replaced"; calendarId: string; revokedAt: string }
  | { state: "missing" }
  | { state: "disabled" };

type ReadDelivery = { token: string; etag: string | null; head: boolean };

export async function readCalendarDelivery(input: ReadDelivery): Promise<CalendarDelivery | null> {
  const { data, error } = await createAdminClient().rpc("read_university_calendar_delivery", {
    requested_token: input.token, requested_etag: input.etag?.slice(0, 8192) ?? null,
    requested_head: input.head, requested_format: CALENDAR_FORMAT,
  }).abortSignal(AbortSignal.timeout(8000));
  // Older installations keep the existing authorized path until the supplied SQL is installed.
  if (error && ["PGRST202", "42883"].includes(error.code)) return null;
  if (error) throw new Error("Calendario temporaneamente non disponibile.");
  if (!data || typeof data.state !== "string") throw new Error("Risposta calendario non valida.");
  return data as CalendarDelivery;
}

export async function saveCalendarDelivery(input: {
  calendarId: string; token: string; fingerprint: string; contentHash: string;
  body: string | null; lastModified: string;
}): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("save_university_calendar_delivery", {
    requested_calendar: input.calendarId, requested_token: input.token,
    requested_fingerprint: input.fingerprint, requested_content_hash: input.contentHash,
    requested_body: input.body, requested_modified: input.lastModified,
    requested_format: CALENDAR_FORMAT,
  }).abortSignal(AbortSignal.timeout(8000));
  if (error) throw new Error("Impossibile memorizzare il calendario.");
  return data === true;
}

export function calendarEtagMatches(value: string | null, etag: string) {
  return Boolean(value?.split(",").some(part => part.trim() === "*" || part.trim().replace(/^W\//, "") === etag));
}
