"use client";

import AdminPageHeader from "@/app/(site)/admin/_components/admin-page-header";
import { Spinner } from "@/components/ui/spinner";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, CalendarDays, Copy, ExternalLink, Search, Terminal, Trash2 } from "lucide-react";
import { calendarRefreshOpen, calendarSeasonOpen } from "../_lib/period";
import { GOOGLE_CALENDAR_SUBSCRIPTION_URL, PUBLIC_CALENDAR_PATH } from "../_lib/config";
import { SKIPPED_ACTIVITY_PREFIX, type TeacherCalendarView } from "../_lib/teachers";
import styles from "./teacher-calendar-manager.module.css";

const API = "/api/university-calendar/teachers";
type Result = { id?: string; calendars: TeacherCalendarView[] };
async function api<T>(body?: unknown): Promise<T> {
  const response = await fetch(API, { method: body ? "POST" : "GET", cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Operazione non riuscita.");
  return data;
}
const stamp = (value: string) => new Date(value).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default function TeacherCalendarManager() {
  const adminView = usePathname() === "/admin/calendari-docenti";
  const [records, setRecords] = useState<TeacherCalendarView[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [givenName, setGivenName] = useState("");
  const [surname, setSurname] = useState("");
  const [courses, setCourses] = useState<string[]>([]);
  const [manualCourse, setManualCourse] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState<{ id: string; message: string } | null>(null);
  const [wake, setWake] = useState(0);
  const working = useRef(false);
  const generation = useRef(0);
  const terminalEnd = useRef<HTMLDivElement>(null);
  const current = records.find(record => record.id === selectedId) ?? null;
  const currentId = current?.id, jobMode = current?.job_mode, cursor = current?.sync_cursor, retryAt = current?.retry_at;
  const selection = JSON.stringify(current?.discovery_ready ? current.found_courses.map(course => course.key) : current?.tracked_courses.map(course => course.key) ?? []);
  const lastLogAt = current?.logs.at(-1)?.at;
  const skipped = new Set(current?.logs.filter(line => line.message.startsWith(SKIPPED_ACTIVITY_PREFIX)).map(line => line.message));
  const open = calendarRefreshOpen();
  const reload = useCallback(async () => { const version = generation.current; const data = await api<Result>(); if (version === generation.current) setRecords(data.calendars); return data.calendars; }, []);

  useEffect(() => { void reload().then(data => setSelectedId(data[0]?.id ?? null)).catch((cause: Error) => setError(cause.message)).finally(() => setLoading(false)); }, [reload]);
  useEffect(() => {
    if (busy || !records.some(record => record.job_mode)) return;
    const timer = window.setInterval(() => { void reload().catch(() => undefined); }, 3000);
    return () => window.clearInterval(timer);
  }, [records, reload, busy]);

  // The cron continues closed-tab work; this owner-only worker speeds up an open search.
  useEffect(() => {
    if (!currentId || !jobMode || !open || busy) return;
    let active = true;
    const wait = Math.max(1500, retryAt ? new Date(retryAt).getTime() - Date.now() : 0);
    const timer = window.setTimeout(async () => {
      if (working.current) return;
      working.current = true;
      try { await api({ action: "work", id: currentId }); if (active) await reload(); }
      catch (cause) { if (active) setError((cause as Error).message); }
      finally { working.current = false; setWake(value => value + 1); }
    }, wait);
    return () => { active = false; window.clearTimeout(timer); };
  }, [currentId, jobMode, cursor, retryAt, open, busy, wake, reload]);

  useEffect(() => {
    setCourses(JSON.parse(selection));
    setManualCourse("");
  }, [current?.id, current?.discovered_at, current?.discovery_ready, selection]);
  useEffect(() => { terminalEnd.current?.scrollIntoView({ block: "nearest" }); }, [current?.id, lastLogAt]);

  async function mutate(body: Record<string, unknown>) {
    generation.current++;
    setBusy(true); setError(""); setNotice(""); setCopied(null);
    try {
      const data = await api<Result>(body);
      generation.current++;
      setRecords(data.calendars);
      setSelectedId(body.action === "delete_teacher" ? null : data.id ?? null);
      if (body.action === "delete_teacher") { setGivenName(""); setSurname(""); setCourses([]); setManualCourse(""); setNotice("Docente eliminato: dati rimossi e letture interrotte."); }
      if (body.action === "delete_link") setNotice("Link eliminato. La configurazione è conservata e le letture del docente sono sospese.");
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  async function search(event: FormEvent) { event.preventDefault(); await mutate({ action: "search", given_name: givenName, surname }); }
  async function copy(record: TeacherCalendarView) {
    try { await navigator.clipboard.writeText(record.feedUrl); setCopied({ id: record.id, message: "Link copiato" }); }
    catch { setCopied({ id: record.id, message: "Copia il link dal campo qui sopra" }); }
  }
  const chosen = current?.catalog.filter(course => courses.includes(course.key)) ?? [];
  const progress = current ? Math.min(100, Math.round((current.sync_cursor ?? (current.discovery_ready || current.published_at ? current.totalDays : 0)) / current.totalDays * 100)) : 0;

  return <main className={styles.page}><div className={styles.shell}>
    {adminView ? (
      <div style={{ marginBottom: "1.5rem" }}><AdminPageHeader title="Calendari docenti" /></div>
    ) : (
      <>
        <Link className={styles.back} href={PUBLIC_CALENDAR_PATH}><ArrowLeft size={16} /> Il tuo calendario</Link>
        <header className={styles.heading}><span>Gestione riservata</span><h1>Calendari docenti</h1><p>Cerca un docente, conferma i corsi e prepara il suo link per Apple e Google Calendar.</p></header>
      </>
    )}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    {!open && <p className={styles.notice}>{calendarSeasonOpen() ? "Le letture UniSR sono in pausa nel weekend. Le ricerche riprenderanno lunedì; i link esistenti restano disponibili." : "Le letture riprendono dal 1° settembre. I link esistenti conservano l’ultima copia salvata."}</p>}
    <section className={styles.card} aria-labelledby="teacher-search-title"><h2 id="teacher-search-title">Cerca un docente</h2>
      <form className={styles.form} onSubmit={search}>
        <label>Nome<input value={givenName} onChange={event => setGivenName(event.target.value)} placeholder="Paola" required minLength={2} maxLength={60} autoComplete="off" /></label>
        <label>Cognome<input value={surname} onChange={event => setSurname(event.target.value)} placeholder="Falletta" required minLength={2} maxLength={60} autoComplete="off" /></label>
        <button type="submit" disabled={busy || !calendarSeasonOpen()}><Search size={16} /> Cerca in tutti i corsi</button>
      </form>
      <p className={styles.hint}>Solo lezioni, da oggi al 15 giugno. La prima ricerca copre tutti i corsi disponibili; le associazioni restano salvate per l’anno accademico.</p>
    </section>

    <div className={styles.layout}>
      <aside className={styles.card} aria-label="Docenti salvati"><h2>Docenti salvati</h2>{loading ? <p>Caricamento…</p> : !records.length ? <p className={styles.hint}>Nessun docente salvato.</p> : <div className={styles.list}>{records.map(record => <button type="button" key={record.id} aria-pressed={selectedId === record.id} onClick={() => { setSelectedId(record.id); setCopied(null); }}><strong>{record.given_name} {record.surname}</strong><small>{Number(record.semester_end.slice(0, 4)) - 1}/{record.semester_end.slice(0, 4)} · {record.job_mode === "discovery" ? "Ricerca in corso" : record.discovery_ready ? "Da confermare" : record.feedUrl ? "Link attivo" : record.published_at ? "Link eliminato" : "Bozza"}</small></button>)}</div>}</aside>
      <div className={styles.content}>
        {current ? <>
          <section className={styles.card}><h2>{current.given_name} {current.surname}</h2><p className={styles.hint}>Periodo: {current.semester_start} → {current.semester_end}</p>
            <div className={styles.terminalHeading}><Terminal size={16} /><strong>Registro della lettura</strong>{current.job_mode && <span>{open && <Spinner aria-hidden="true" size={14} />}{progress}%</span>}</div>
            {current.job_mode && <progress className={styles.progress} max={100} value={progress} aria-label="Avanzamento lettura docente" />}
            <div className={styles.terminal} role="log" aria-live="polite" aria-relevant="additions text" aria-label="Attività della ricerca docente">
              {current.logs.map((line, index) => <div key={`${line.at}-${index}`}>
                <time>{stamp(line.at)}</time>
                <span className={skipped.has(line.message) ? styles.skippedLine : undefined}>{line.message}</span>
              </div>)}
              <div ref={terminalEnd} />
            </div>
            {skipped.size > 0 && <details key={current.id} className={styles.skipped}>
              <summary>Attività saltate nel registro ({skipped.size})</summary>
              <ul>{[...skipped].map(message => <li key={message}>{message.slice(SKIPPED_ACTIVITY_PREFIX.length)}</li>)}</ul>
            </details>}
            {current.sync_error && <p className={styles.hint}>{current.sync_error}{current.retry_at && ` Prossimo tentativo: ${stamp(current.retry_at)}.`}</p>}
            <div className={styles.actions}>
              <button type="button" disabled={busy || !calendarSeasonOpen() || Boolean(current.job_mode)} onClick={() => void mutate({ action: "search", given_name: current.given_name, surname: current.surname })}>Ripeti ricerca dei corsi</button>
              <button type="button" className={styles.danger} disabled={busy || !current.feedUrl} onClick={() => { if (window.confirm("Eliminare il link? Il vecchio abbonamento verrà svuotato alla prossima lettura dell’app. La configurazione resta salvata e potrai generare un nuovo link.")) void mutate({ action: "delete_link", id: current.id }); }}>Elimina link</button>
              <button type="button" className={styles.danger} disabled={busy} onClick={() => { if (window.confirm(`Eliminare tutti i dati di ${current.given_name} ${current.surname}? Verranno rimossi il link, i corsi associati, le lezioni e il registro. Tutte le letture per questo docente verranno interrotte. L’operazione è definitiva.`)) void mutate({ action: "delete_teacher", id: current.id }); }}><Trash2 size={15} /> Elimina tutti i dati del docente</button>
            </div>
          </section>

          {current.discovery_ready && <section className={styles.card}><h2>Conferma i corsi</h2><p className={styles.hint}>{current.found_courses.length ? "Questi corsi contengono lezioni del docente. Scegli quelli da includere." : "Nessuna lezione trovata nel periodo. Verifica il nome oppure aggiungi i corsi conosciuti dall’elenco."} Puoi aggiungere anche un corso le cui lezioni non sono ancora pubblicate.</p>
            <div className={styles.courseList}>{current.catalog.filter(course => current.found_courses.some(found => found.key === course.key) || courses.includes(course.key)).map(course => <label key={course.key}><input type="checkbox" checked={courses.includes(course.key)} onChange={event => setCourses(values => event.target.checked ? [...values, course.key] : values.filter(key => key !== course.key))} /><span>{course.label}{course.shared && <small>Orari condivisi con gli studenti</small>}</span></label>)}</div>
            <div className={styles.form}><label className={styles.grow}>Aggiungi un altro corso<select value={manualCourse} onChange={event => setManualCourse(event.target.value)}><option value="">Seleziona un corso</option>{current.catalog.filter(course => !courses.includes(course.key)).map(course => <option key={course.key} value={course.key}>{course.label}</option>)}</select></label><button type="button" disabled={!manualCourse || busy} onClick={() => { setCourses(values => [...new Set([...values, manualCourse])]); setManualCourse(""); }}>Aggiungi corso</button></div>
            <button type="button" disabled={busy || !courses.length} onClick={() => void mutate({ action: "confirm", id: current.id, courses })}><CalendarDays size={16} /> {current.published_at ? "Conferma i corsi" : "Crea calendario"}</button>
          </section>}

          {current.published_at && !current.discovery_ready && <section className={styles.card}><h2>Calendario del docente</h2><ul className={styles.savedCourses}>{current.tracked_courses.map(course => <li key={course.key}>{course.label}</li>)}</ul>
            {current.feedUrl ? <><p className={styles.hint}>{current.eventCount} lezioni · aggiornamenti lun–ven alle 08:00, 12:00 e 18:00, in orario italiano.{current.last_synced_at && ` Ultima lettura: ${stamp(current.last_synced_at)}.`}</p><label className={styles.linkLabel}>Link da consegnare al docente<input value={current.feedUrl} readOnly onFocus={event => event.target.select()} /></label><div className={styles.actions}><a href={current.feedUrl.replace(/^https?:/, "webcal:")}>Calendario Apple</a><a href={GOOGLE_CALENDAR_SUBSCRIPTION_URL} target="_blank" rel="noreferrer" onClick={() => void copy(current)}><ExternalLink size={15} /> Google Calendar</a><span className={styles.copy}><button type="button" onClick={() => void copy(current)}><Copy size={15} /> Copia link</button>{copied?.id === current.id && <small role="status">{copied.message}</small>}</span></div></> : <><p className={styles.hint}>Link eliminato. Puoi generare un nuovo abbonamento usando i corsi conservati.</p><button type="button" disabled={busy} onClick={() => void mutate({ action: "rotate", id: current.id })}>Genera un nuovo link</button></>}
          </section>}

          {current.lessons.length > 0 && <section className={styles.card}><h2>Anteprima delle lezioni</h2><p className={styles.hint}>{current.discovery_ready ? current.lessons.filter(lesson => courses.includes(lesson.courseKey)).length : current.eventCount} lezioni{current.eventCount > 120 ? " · prime 120 mostrate" : ""}</p><div className={styles.tableWrap}><table><thead><tr><th>Data e ora</th><th>Lezione</th><th>Corso e aula</th></tr></thead><tbody>{current.lessons.filter(lesson => !current.discovery_ready || chosen.some(course => course.key === lesson.courseKey)).map((lesson, index) => <tr key={index}><td>{lesson.date}<small>{lesson.start}–{lesson.end}</small></td><td>{lesson.title}<small>{lesson.teacher}</small></td><td>{lesson.courseLabel}<small>{lesson.year ? `${lesson.year}° anno` : ""}{lesson.line ? ` · Linea ${lesson.line}` : ""}</small><small>{lesson.building} · {lesson.room}</small></td></tr>)}</tbody></table></div></section>}
        </> : <section className={styles.card}><p className={styles.hint}>Avvia una ricerca oppure seleziona un docente salvato.</p></section>}
      </div>
    </div>
  </div></main>;
}
