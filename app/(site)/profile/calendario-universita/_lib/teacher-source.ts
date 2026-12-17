import { fetchTimetableHtml, parseTimetableWithCourses, timetableText } from "./source";
import { cleanTeacherName, courseKey, selectTeacherLessons, sharedCourseFromIds, teacherMatches, type TeacherCourse } from "./teachers";

export function parseTeacherCourses(html: string): TeacherCourse[] {
  const select = html.match(/<select\b[^>]*name=["']CDS_ID["'][^>]*>([\s\S]*?)<\/select>/i)?.[1];
  if (!select) throw new Error("UniSR non ha restituito l’elenco dei corsi.");
  const courses = new Map<string, TeacherCourse>();
  for (const option of select.matchAll(/<option\b([^>]*)>([\s\S]*?)(?=<option|<\/option|$)/gi)) {
    const id = option[1].match(/\bvalue\s*=\s*["'](\d+)["']/i)?.[1];
    if (!id || id === "0") continue;
    const label = timetableText(option[2]).replace(/\s*\(AA Attivazione[^)]*\)/gi, "").trim();
    const key = courseKey(label);
    if (!key || label.length > 300) throw new Error("Formato dei corsi UniSR cambiato.");
    const course = courses.get(key) ?? { key, label, sourceIds: [], shared: null };
    if (!course.sourceIds.includes(id)) course.sourceIds.push(id);
    course.shared = sharedCourseFromIds(course.sourceIds);
    courses.set(key, course);
  }
  if (courses.size < 4) throw new Error("L’elenco dei corsi UniSR è incompleto.");
  return [...courses.values()].sort((a, b) => a.label.localeCompare(b.label, "it"));
}

export function parseTeacherDay(html: string, date: string, givenName: string, surname: string) {
  const input = html.match(/<input\b[^>]*name=["']Referente["'][^>]*>/i)?.[0];
  const value = input?.match(/\bvalue=["']([^"']*)["']/i)?.[1];
  if (value === undefined || timetableText(value).toLocaleLowerCase("it") !== surname.toLocaleLowerCase("it")) throw new Error("UniSR non ha confermato il filtro docente.");
  const catalog = parseTeacherCourses(html);
  const known = new Map(catalog.map(course => [course.key, course]));
  const skipped = new Set<string>();
  const events = parseTimetableWithCourses(html, date, "0", 0, true, ({ start, end, activity, course, year }) => {
    const teacher = activity.match(/\(docente\s*:\s*([^)]+)\)/i)?.[1];
    if (teacher && !teacherMatches(teacher, givenName, surname)) return;
    const label = activity.replace(/^Esercitazione\s*:\s*/i, "").split(/\s*\((?:docente|referente)\s*:|https?:\/\/|www\./i)[0].trim();
    const reason = !course && !year ? "Corso e anno mancanti" : !course ? "Corso mancante" : !year ? "Anno mancante" : "Sono previste solo lezioni";
    skipped.add(`${date.split("-").reverse().join("/")} · ${start}–${end} · ${label.slice(0, 100) || "Esercitazione"} · ${reason}`);
  }).map(({ sourceCourse, ...lesson }) => {
    const key = courseKey(sourceCourse), course = known.get(key);
    if (!course) throw new Error("UniSR ha restituito un corso non riconosciuto.");
    return { ...lesson, teacher: cleanTeacherName(lesson.teacher), courseKey: key, courseLabel: course.label };
  });
  return { events: selectTeacherLessons(events, givenName, surname), catalog, skipped: [...skipped] };
}

export async function fetchTeacherDay(date: string, givenName: string, surname: string, canRead: () => boolean) {
  // UniSR's all-course teacher filter needs one request per date, not per degree.
  const html = await fetchTimetableHtml(date, "0", 0, surname, canRead);
  return parseTeacherDay(html, date, givenName, surname);
}
