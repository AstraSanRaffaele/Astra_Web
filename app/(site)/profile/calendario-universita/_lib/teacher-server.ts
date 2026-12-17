import "server-only";
import { createAdminClient } from "@/lib/admin-users-server";
import { calendarExpired, calendarRefreshOpen } from "./period";
import { daysBetween } from "./types";
import { fetchTeacherDay } from "./teacher-source";
import { SKIPPED_ACTIVITY_PREFIX, selectTeacherLessons, type TeacherCalendarView, type TeacherCourse, type TeacherLesson, type TeacherLog } from "./teachers";

export const TEACHER_VIEW_COLUMNS = "id,given_name,surname,name,semester_start,semester_end,enabled,published_at,discovery_ready,tracked_courses,found_courses,catalog,job_mode,sync_cursor,sync_error,retry_at,last_synced_at,discovered_at,logs";
type TeacherRow = Omit<TeacherCalendarView, "totalDays" | "lessons" | "eventCount" | "feedUrl">;
type TeacherJob = TeacherRow & { staging_events: TeacherLesson[]; lease_token: string };

export async function teacherCalendarViews(ownerId: string, origin: string) {
  const client = createAdminClient();
  const { data, error } = await client.from("university_teacher_calendars").select(TEACHER_VIEW_COLUMNS).eq("owner_id", ownerId).order("created_at", { ascending: false });
  if (error) throw error;
  return Promise.all(((data ?? []) as TeacherRow[]).map(async record => {
    const { data: detail, error: detailError } = await client.rpc("read_university_teacher_calendar_preview", { requested_owner: ownerId, requested_id: record.id });
    if (detailError) throw detailError;
    const result = detail as { events: TeacherLesson[]; token: string | null; modified: string | null };
    const selected = selectTeacherLessons(result.events, record.given_name, record.surname, record.discovery_ready || !record.published_at ? undefined : record.tracked_courses.map(course => course.key));
    return { ...record, last_synced_at: result.modified ?? record.last_synced_at, totalDays: daysBetween(record.semester_start, record.semester_end).length, lessons: selected.slice(0, 120), eventCount: selected.length, feedUrl: result.token ? `${origin}/api/calendars/teachers/${result.token}` : "" } satisfies TeacherCalendarView;
  }));
}

export async function processTeacherSyncBatch(id: string) {
  if (!calendarRefreshOpen()) return { processed: false, paused: true };
  const client = createAdminClient();
  const { data, error } = await client.rpc("claim_university_teacher_calendar", { requested_id: id });
  if (error) throw error;
  const job = (data as TeacherJob[] | null)?.[0];
  if (!job) return { processed: false };
  const dates = daysBetween(job.semester_start, job.semester_end);
  const first = job.sync_cursor ?? 0;
  let cursor = first;
  let failedDate = "";
  let events = job.staging_events ?? [];
  let catalog: TeacherCourse[] = job.catalog ?? [];
  const deadline = Date.now() + 38000;
  const canRead = () => calendarRefreshOpen() && !calendarExpired(job.semester_end);
  const write = async (finished: boolean, failure: string | null, release: boolean, logs: TeacherLog[]) => {
    const { data: saved, error: saveError } = await client.rpc("save_university_teacher_calendar_batch", {
      requested_id: id, requested_lease: job.lease_token, next_cursor: cursor,
      collected_events: events, course_catalog: catalog, finished, failure, release_lease: release, new_logs: logs,
    });
    if (saveError) throw saveError;
    return Boolean(saved);
  };
  try {
    // Heartbeats persist each four-day batch so the terminal and retries use real progress.
    while (cursor < Math.min(first + 24, dates.length) && Date.now() < deadline && canRead()) {
      const batch = dates.slice(cursor, Math.min(cursor + 4, dates.length, first + 24));
      const results = await Promise.all(batch.map(async date => {
        try {
          return await fetchTeacherDay(date, job.given_name, job.surname, canRead);
        } catch (error) {
          failedDate ||= date;
          throw error;
        }
      }));
      catalog = results.at(-1)?.catalog ?? catalog;
      const before = new Set(events.map(event => event.courseKey));
      events = selectTeacherLessons([...events, ...results.flatMap(result => result.events)], job.given_name, job.surname, job.job_mode === "sync" ? job.tracked_courses.map(course => course.key) : undefined);
      cursor += batch.length;
      const found = [...new Set(events.map(event => event.courseKey))].filter(key => !before.has(key));
      const at = new Date().toISOString();
      const logs: TeacherLog[] = [
        ...results.flatMap(result => (result.skipped ?? []).map(detail => ({ at, message: SKIPPED_ACTIVITY_PREFIX + detail }))),
        { at, message: `Lette ${batch[0]} → ${batch.at(-1)} · ${cursor}/${dates.length} giorni · ${events.length} lezioni trovate.` },
        ...found.map(key => ({ at, message: `Corso rilevato: ${catalog.find(course => course.key === key)?.label ?? key}` })),
      ];
      const complete = cursor === dates.length;
      if (!(await write(complete, null, complete, logs))) return { processed: false, changed: true };
      if (complete) return { processed: true, complete: true, days: cursor, total: dates.length };
    }
    await write(false, null, true, canRead() ? [] : [{ at: new Date().toISOString(), message: "Letture in pausa. Riprenderemo dall’ultimo giorno salvato." }]);
    return { processed: true, complete: false, days: cursor, total: dates.length, paused: !canRead() };
  } catch {
    // Keep the last complete publication and the last successfully persisted batch.
    const reading = job.job_mode === "sync" ? "Lettura aggiuntiva UniSR" : "Ricerca su UniSR";
    const issue = failedDate
      ? `${reading} interrotta per il ${failedDate.split("-").reverse().join("/")}.`
      : "Aggiornamento del docente interrotto durante l’elaborazione.";
    const shared = job.job_mode === "sync" && job.tracked_courses.some(course => course.shared)
      ? " Gli orari condivisi con gli studenti si aggiornano separatamente."
      : "";
    const message = `${issue}${shared} Nuovo tentativo tra due minuti, dall’ultimo giorno salvato.`;
    await write(false, message, true, [{ at: new Date().toISOString(), message }]);
    return { processed: true, complete: false, days: cursor, total: dates.length, error: message };
  }
}
