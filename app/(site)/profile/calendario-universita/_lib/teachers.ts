import { COURSES, type CourseKey, type Lesson } from "./types";

export const TEACHER_CALENDAR_PATH = "/profile/calendario-universita/docenti";
export type TeacherCourse = { key: string; label: string; sourceIds: string[]; shared: CourseKey | null };
export type TeacherLesson = Lesson & { courseKey: string; courseLabel: string };
export const SKIPPED_ACTIVITY_PREFIX = "Attività saltata · ";
export type TeacherLog = { at: string; message: string };
export type TeacherCalendarView = {
  id: string; given_name: string; surname: string; name: string;
  semester_start: string; semester_end: string; enabled: boolean;
  published_at: string | null; discovery_ready: boolean;
  tracked_courses: TeacherCourse[]; found_courses: TeacherCourse[]; catalog: TeacherCourse[];
  job_mode: "discovery" | "sync" | null; sync_cursor: number | null;
  sync_error: string | null; retry_at: string | null; last_synced_at: string | null;
  discovered_at: string | null; logs: TeacherLog[]; totalDays: number;
  lessons: TeacherLesson[]; eventCount: number; feedUrl: string;
};

export function cleanTeacherName(value: string): string {
  return value.replace(/\)?\s*\(Referente:[\s\S]*$/i, "").replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
}

export function personKey(value: string): string {
  return cleanTeacherName(value).normalize("NFKD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean).sort().join(" ");
}

export function teacherMatches(value: string, givenName: string, surname: string): boolean {
  const expected = personKey(`${givenName} ${surname}`);
  return Boolean(expected) && cleanTeacherName(value).split(/\s*(?:[,;\/&+]| - )\s*/).some(name => personKey(name) === expected);
}

export function courseKey(label: string): string {
  return label.replace(/\s*\(AA Attivazione[^)]*\)/gi, "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function validateTeacherName(givenName: unknown, surname: unknown) {
  const name = (value: unknown) => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  const given_name = name(givenName), family = name(surname);
  if (![given_name, family].every(value => value.length >= 2 && value.length <= 60 && /^[\p{L}\p{M} '\u2019-]+$/u.test(value) && /[A-Za-zÀ-ž]/.test(value))) throw new Error("Inserisci nome e cognome della docente o del docente.");
  return { given_name, surname: family, teacher_key: personKey(`${given_name} ${family}`) };
}

export function sharedCourseFromIds(ids: string[]): CourseKey | null {
  return COURSES.find(course => course.sourceIds.some(id => ids.includes(id)))?.key ?? null;
}

export function selectTeacherLessons(events: TeacherLesson[], givenName: string, surname: string, courses?: string[]): TeacherLesson[] {
  const selected = courses ? new Set(courses) : null;
  const unique = new Map<string, TeacherLesson>();
  for (const event of events) {
    if (!teacherMatches(event.teacher, givenName, surname) || (selected && !selected.has(event.courseKey))) continue;
    const clean = { ...event, teacher: cleanTeacherName(event.teacher) };
    unique.set(JSON.stringify([clean.courseKey, clean.date, clean.start, clean.end, clean.title, clean.teacher, clean.year, clean.line, clean.room, clean.building]), clean);
  }
  return [...unique.values()].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title) || a.courseKey.localeCompare(b.courseKey));
}

export function teacherCalendarEvents(events: TeacherLesson[]): (Lesson & { audience: string })[] {
  const merged = new Map<string, { event: TeacherLesson; audiences: Set<string> }>();
  for (const event of events) {
    // A shared class is one appointment, while different rooms/times stay distinct.
    const key = JSON.stringify([event.date, event.start, event.end, event.title, personKey(event.teacher), event.room, event.building]);
    const entry = merged.get(key) ?? { event, audiences: new Set<string>() };
    if (event.line) entry.audiences.add(event.line);
    merged.set(key, entry);
  }
  return [...merged.values()].map(({ event, audiences }) => ({ ...event, audience: audiences.size ? `${audiences.size === 1 ? "Linea" : "Linee"}: ${[...audiences].sort().join(", ")}` : "" }));
}
