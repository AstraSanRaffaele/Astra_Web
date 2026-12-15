"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { ArrowLeft, CalendarDays, Check, Copy, ExternalLink, LoaderCircle, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { COURSES, courseHasLines, selectLessons, type CalendarView, type CourseKey, type Lesson } from "../_lib/types";
import { GOOGLE_CALENDAR_SUBSCRIPTION_URL, PUBLIC_CALENDAR_ENABLED } from "../_lib/config";
import { calendarPeriod, calendarRefreshOpen, calendarSeasonOpen } from "../_lib/period";
import { calendarRevocationNotice } from "../_lib/revocation-notice";
import { TEACHER_CALENDAR_PATH } from "../_lib/teachers";
import { subjectColorKey, subjectColors } from "../_lib/subject-colors";
import { calendarReadyForGuide, markSubscriptionGuideSeen, queueSubscriptionGuide } from "../_lib/subscription-guide";
import SubscriptionGuide from "./subscription-guide";
import styles from "./calendar-builder.module.css";

type Subject = { key: string; title: string; teacher: string };
type Preview = { lessons: Lesson[]; lines: string[]; lineLessonCounts?: Record<string, number>; lineCountsComplete?: boolean; subjects: Subject[]; start: string; end: string; period: { start: string; end: string }; cached: boolean; cachedThrough: string | null; last_synced_at: string | null };
type CreatingCalendar = Pick<CalendarView, "name" | "course" | "year" | "line" | "semester_start" | "semester_end">;
type CopyNotice = { calendarId: string; target: "link" | "google"; message: string; failed: boolean };

function guideStorage() {
  try { return window.localStorage; } catch { return null; }
}

function subjectStyle(title: string, colors: Map<string, string>): CSSProperties {
  return { "--subject-color": colors.get(subjectColorKey(title)) } as CSSProperties;
}

async function request<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, { method: body ? "POST" : "GET", cache: "no-store", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Impossibile completare la richiesta.");
  return data as T;
}

const lessonDate = new Intl.DateTimeFormat("it-IT", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Rome",
});

function dateLabel(date: string) {
  return lessonDate.format(new Date(`${date}T12:00:00Z`));
}

function timeLabel(date: string) {
  return new Date(date).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
}

function selectionLabel(calendar: Pick<CalendarView, "course" | "year" | "line">) {
  const year = `${calendar.year}° anno`;
  return courseHasLines(calendar.course) ? `${year} · ${calendar.line === "COMUNE" ? "Attività senza linea" : `Linea ${calendar.line.toLowerCase()}`}` : `${year} · IMDP`;
}

function CalendarCreationOverlay({ percentage, error, retryAt, weekend = false }: { percentage: number; error?: string | null; retryAt?: string | null; weekend?: boolean }) {
  return <div className={styles.creationOverlay}>
    <div className={styles.creationMessage} role="status" aria-live="polite" aria-atomic="true">
      <div className={styles.creationIcon}><LoaderCircle className={error || weekend ? undefined : styles.spin} size={24} aria-hidden="true" /></div>
      <h3>{weekend ? "L’importazione riprende lunedì" : error ? "L’importazione è in pausa" : "Stiamo importando il tuo calendario"}</h3>
      <div className={styles.creationPercentage} role="progressbar" aria-label="Importazione del calendario" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage}>
        <span aria-hidden="true">{percentage}<small>%</small></span>
      </div>
      <p>{weekend ? "Le letture UniSR sono in pausa nel weekend. Ripartiamo lunedì alle 08:00, in orario italiano." : error ? `La lettura degli orari è stata interrotta. ${retryAt ? `Riproviamo automaticamente il ${timeLabel(retryAt)}.` : "Riproviamo automaticamente tra poco."}` : "Stiamo preparando le tue lezioni. Il link apparirà appena il calendario sarà pronto."}</p>
    </div>
  </div>;
}

function Subjects({ subjects, selected, onChange, colors }: { subjects: Subject[]; selected: string[]; onChange: (keys: string[]) => void; colors: Map<string, string> }) {
  const checked = new Set(selected);
  return <div className={styles.subjects}>
    {subjects.map((subject) => <label className={styles.checkbox} key={subject.key} style={subjectStyle(subject.title, colors)}>
      <input type="checkbox" checked={checked.has(subject.key)} onChange={(event) => onChange(event.target.checked ? [...selected, subject.key] : selected.filter((key) => key !== subject.key))} />
      <span><strong>{subject.title}</strong>{subject.teacher && <small>{subject.teacher}</small>}</span>
    </label>)}
  </div>;
}

function SavedSubjects({ calendar, busy, save, colors }: { calendar: CalendarView; busy: boolean; save: (body: Record<string, unknown>) => Promise<void>; colors: Map<string, string> }) {
  const [selected, setSelected] = useState(calendar.included_subjects);
  if (!courseHasLines(calendar.course) || !calendar.subjects.length) return null;
  const saved = new Set(calendar.included_subjects);
  const changed = selected.length !== saved.size || selected.some((key) => !saved.has(key));
  return <details className={styles.details}>
    <summary>Attività senza linea <span>{calendar.subjects.length}</span></summary>
    <p className={styles.hint}>Scegli le attività senza linea che vuoi seguire.</p>
    <Subjects subjects={calendar.subjects} selected={selected} onChange={setSelected} colors={colors} />
    <button className={styles.secondary} type="button" disabled={busy || !changed} onClick={() => void save({ action: "subjects", id: calendar.id, included_subjects: selected })}>Salva selezione</button>
  </details>;
}

export default function CalendarBuilder({ today, isAdmin = false, isOwner = false, enabled = true }: { today: string; isAdmin?: boolean; isOwner?: boolean; enabled?: boolean }) {
  const API = "/api/university-calendar";
  const [course, setCourse] = useState<CourseKey>("medicina");
  const [year, setYear] = useState(1);
  const [line, setLine] = useState("");
  const hasLines = courseHasLines(course);
  const selectedLine = hasLines ? line : "COMUNE";
  const [name, setName] = useState("");
  const [included, setIncluded] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [calendars, setCalendars] = useState<CalendarView[]>([]);
  const existingCalendar = calendars[0] ?? null;
  const revocationNotice = calendarRevocationNotice(existingCalendar?.revocation_reason);
  const [scheduler, setScheduler] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creatingCalendar, setCreatingCalendar] = useState<CreatingCalendar | null>(null);
  const [copyNotice, setCopyNotice] = useState<CopyNotice | null>(null);
  const [openGuideId, setOpenGuideId] = useState<string | null>(null);
  const pendingGuideId = useRef<string | null>(null);
  const seenGuideIds = useRef(new Set<string>());
  const mutationBusy = useRef(false);
  const previewSequence = useRef(0);
  const creationId = useRef<string | null>(null);
  const period = preview?.period ?? calendarPeriod(new Date(`${today}T12:00:00Z`));
  const seasonOpen = calendarSeasonOpen(new Date(`${today}T12:00:00Z`));
  const refreshOpen = calendarRefreshOpen(new Date(`${today}T12:00:00Z`));
  const lineWithoutLessons = Boolean(hasLines && preview?.lineCountsComplete && preview.lineLessonCounts && selectedLine && selectedLine !== "COMUNE" && !preview.lineLessonCounts[selectedLine]);

  const revealReadyGuide = useCallback((records: CalendarView[]) => {
    const id = calendarReadyForGuide(records.filter((record) => !seenGuideIds.current.has(record.id)), pendingGuideId.current, guideStorage());
    if (!id) return;
    seenGuideIds.current.add(id);
    pendingGuideId.current = null;
    markSubscriptionGuideSeen(id, guideStorage());
    setOpenGuideId(id);
  }, []);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const data = await request<{ calendars: CalendarView[]; scheduler: { enabled: boolean } | null }>(API);
    setCalendars(data.calendars);
    setScheduler(data.scheduler?.enabled ?? false);
    revealReadyGuide(data.calendars);
    return data.calendars;
  }, [API, enabled, revealReadyGuide]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    request<{ calendars: CalendarView[]; scheduler: { enabled: boolean } | null }>(API).then((data) => {
      if (active) {
        setCalendars(data.calendars); setScheduler(data.scheduler?.enabled ?? false); revealReadyGuide(data.calendars);
        const saved = data.calendars[0];
        if (saved) { setCourse(saved.course); setYear(saved.year); setLine(saved.line); setIncluded(saved.included_subjects); setName(saved.name); }
      }
    }).catch((cause: Error) => { if (active) setError(cause.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [API, enabled, revealReadyGuide]);

  // Poll to pick up scheduled progress and retry times without repeatedly fetching UniSR.
  useEffect(() => {
    if (!refreshOpen || !calendars.some((calendar) => calendar.enabled && calendar.sync_cursor !== null)) return;
    const timer = window.setInterval(() => { if (!mutationBusy.current && calendarRefreshOpen()) void reload().catch(() => undefined); }, 15000);
    return () => window.clearInterval(timer);
  }, [calendars, reload, refreshOpen]);

  function resetPreview() {
    previewSequence.current += 1;
    setPreview(null); setLine(""); setIncluded([]); setPreviewBusy(false); creationId.current = null;
  }

  async function loadPreview(event: FormEvent) {
    event.preventDefault();
    if (!enabled) return;
    if (!seasonOpen) return;
    const sequence = ++previewSequence.current;
    setPreviewBusy(true); setError(""); setNotice("");
    try {
      for (let attempt = 0; attempt < 12; attempt++) {
        const data = await request<Preview & { pending?: boolean }>(`${API}/preview`, { course, year });
        if (sequence !== previewSequence.current) return;
        if (!data.pending) {
          setPreview(data); setLine(current => current || (data.lines.length === 1 ? data.lines[0] : "")); creationId.current = null;
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 3000));
        if (sequence !== previewSequence.current) return;
      }
      throw new Error("Gli orari condivisi sono in preparazione. Riprova tra poco.");
    } catch (cause) { if (sequence === previewSequence.current) setError(cause instanceof Error ? cause.message : "Anteprima non disponibile."); }
    finally { if (sequence === previewSequence.current) setPreviewBusy(false); }
  }

  async function mutate(body: Record<string, unknown>) {
    if (!enabled) return;
    if (!seasonOpen) return;
    if (mutationBusy.current) { setError("Attendi il completamento della lettura in corso."); throw new Error("Lettura in corso."); }
    mutationBusy.current = true; setBusy(true); setError(""); setNotice(""); setCopyNotice(null);
    try {
      await request(API, body);
      if (body.action === "create" && typeof body.id === "string") {
        pendingGuideId.current = body.id;
        queueSubscriptionGuide(body.id, guideStorage());
      }
      const records = await reload();
      const saved = records?.find(record => record.id === body.id);
      if (body.action === "subjects" && saved?.course === course && saved.year === year) setIncluded(saved.included_subjects);
      setNotice(body.action === "sync" ? "Stai usando gli ultimi orari condivisi disponibili." : "Modifiche salvate.");
      return records;
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Impossibile salvare."); throw cause; }
    finally { mutationBusy.current = false; setBusy(false); }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!enabled || !seasonOpen || !preview || !selectedLine || lineWithoutLessons) return;
    creationId.current ??= crypto.randomUUID();
    const calendarName = name.trim() || `${COURSES.find((item) => item.key === course)!.label} · ${year}°${hasLines ? ` · ${line}` : ""}`;
    if (!existingCalendar) setCreatingCalendar({ name: calendarName, course, year, line: selectedLine, semester_start: period.start, semester_end: period.end });
    try {
      const records = await mutate({ action: existingCalendar ? "settings" : "create", id: existingCalendar?.id ?? creationId.current, settings: { name: calendarName, course, year, line: selectedLine, included_subjects: hasLines ? included : [] } });
      const saved = records?.find((record) => record.id === (existingCalendar?.id ?? creationId.current));
      creationId.current = null;
      setNotice(existingCalendar ? "Calendario modificato. Il link resta lo stesso." : saved?.last_synced_at || saved?.cachedThrough ? "Calendario creato. Il tuo link è pronto: puoi aggiungerlo a Calendario Apple o Google Calendar." : "Calendario creato. Il link sarà pronto al termine della prima importazione delle lezioni fino al 15 giugno.");
    } catch { /* The error is shown above the form; keep the ID for a safe retry. */ }
    finally { setCreatingCalendar(null); }
  }

  async function copy(url: string, calendarId: string, google = false) {
    const target = google ? "google" : "link";
    setCopyNotice(null);
    try { await navigator.clipboard.writeText(url); setCopyNotice({ calendarId, target, message: google ? "Link copiato. Incollalo in “Da URL” su Google Calendar." : "Link copiato!", failed: false }); }
    catch { setCopyNotice({ calendarId, target, message: "Copia non riuscita. Seleziona il link nel campo qui sopra e copialo manualmente.", failed: true }); }
  }

  const visible = useMemo(() => {
    if (!preview || !selectedLine) return [];
    return selectLessons(preview.lessons, {
      name: "", course, year, line: selectedLine, semester_start: preview.start,
      semester_end: preview.end, included_subjects: included,
    });
  }, [preview, course, year, selectedLine, included]);
  const colors = useMemo(() => {
    const palette = subjectColors([
      ...(preview?.lessons.map((lesson) => lesson.title) ?? []),
      ...(preview?.subjects.map((subject) => subject.title) ?? []),
      ...calendars.flatMap((calendar) => calendar.subjects.map((subject) => subject.title)),
    ]);
    return new Map([...palette].map(([key, color]) => [key, color.hex]));
  }, [preview, calendars]);
  const copyFeedback = (calendarId: string, target: CopyNotice["target"]) => copyNotice?.calendarId === calendarId && copyNotice.target === target ? <span className={`${styles.copyFeedback} ${copyNotice.failed ? styles.copyFailed : ""}`} role={copyNotice.failed ? "alert" : "status"}>{!copyNotice.failed && <Check size={14} aria-hidden="true" />}{copyNotice.message}</span> : null;
  const subscriptionActions = (id: string, url: string) => <div className={`${styles.actions} ${styles.subscriptionActions}`}>
    <a className={styles.primary} href={url.replace(/^https?:/, "webcal:")}><CalendarDays size={16} /> Calendario Apple</a>
    <div className={styles.copyAction}><a className={styles.secondary} href={GOOGLE_CALENDAR_SUBSCRIPTION_URL} target="_blank" rel="noreferrer" onClick={() => void copy(url, id, true)}><ExternalLink size={16} /> Google Calendar</a>{copyFeedback(id, "google")}</div>
    <div className={styles.copyAction}><button className={styles.secondary} onClick={() => void copy(url, id)} type="button"><Copy size={16} /> Copia link</button>{copyFeedback(id, "link")}</div>
  </div>;
  const safeMutate = async (body: Record<string, unknown>) => { try { await mutate(body); } catch { /* Visible status already set. */ } };

  return <main className={`${styles.page} ${styles.publicPage}`}>
    <div className={styles.shell}>
      <Link className={styles.back} href="/profile"><ArrowLeft size={16} /> Il tuo profilo</Link>
      <header className={styles.hero}>
        <div><span className={styles.tag}>ASTRA · Il tuo calendario universitario</span><h1>Il semestre, <em>nel tuo calendario.</em></h1><p>Seleziona il corso, l’anno e, se prevista, la linea. ASTRA legge gli orari ufficiali e prepara un abbonamento per Calendario Apple e Google Calendar.</p></div>
        <div className={styles.heroIcon}><CalendarDays size={44} strokeWidth={1.3} /></div>
        <span className={styles.private}><ShieldCheck size={15} /> {isAdmin && !PUBLIC_CALENDAR_ENABLED ? "Anteprima riservata agli admin" : "I tuoi corsi, il tuo link personale"}</span>
      </header>

      {isOwner && <div className={styles.ownerTools}><Link href={TEACHER_CALENDAR_PATH}>Calendari docenti →</Link></div>}

      {enabled && seasonOpen && <div className={`${styles.syncNotice} ${!refreshOpen || scheduler === false ? styles.syncInactive : ""}`} role="status">
        <div className={styles.syncNoticeIcon}><RefreshCw size={22} aria-hidden="true" /></div>
        <div><strong>{!refreshOpen ? "Le letture UniSR sono in pausa nel weekend" : scheduler === true ? "Aggiornamenti dal lunedì al venerdì: 08:00, 12:00 e 18:00" : scheduler === false ? "L’aggiornamento automatico non è ancora attivo" : "Verifica dell’aggiornamento automatico…"}</strong><p>{!refreshOpen ? "Puoi comunque creare il link usando gli ultimi orari salvati. Il calendario si aggiornerà automaticamente sullo stesso link appena saranno disponibili nuovi dati. Le letture riprenderanno lunedì dalle 08:00, in orario italiano." : scheduler === true ? "In orario italiano, ASTRA avvia la lettura degli orari UniSR. Le variazioni e le aule arrivano nel tuo calendario al termine della lettura. Nel weekend le letture sono in pausa e resta disponibile l’ultima copia salvata. Il tuo link resta sempre lo stesso." : scheduler === false ? "Gli aggiornamenti delle 08:00, 12:00 e 18:00, dal lunedì al venerdì, si attivano automaticamente quando crei il tuo calendario. Dal 1° settembre puoi preparare quello del nuovo anno accademico." : "Stiamo controllando che il servizio sia pronto a tenere aggiornate le tue lezioni."}</p></div>
        {refreshOpen && scheduler === true && <span className={styles.syncFrequency}><b>3 volte</b> lun–ven</span>}
      </div>}

      {enabled && !seasonOpen && <div className={`${styles.syncNotice} ${styles.syncInactive}`} role="status"><div className={styles.syncNoticeIcon}><CalendarDays size={22} aria-hidden="true" /></div><div><strong>Il calendario è in pausa estiva</strong><p>Dal 1° settembre potrai creare il calendario del nuovo anno. Alla prima creazione ripartiranno automaticamente gli aggiornamenti delle 08:00, 12:00 e 18:00, dal lunedì al venerdì.</p></div></div>}

      {!enabled && <div className={styles.launchNotice} role="status"><CalendarDays size={22} /><div><strong>Il tuo calendario, prossimamente.</strong><p>Stiamo preparando il servizio. Qui potrai scegliere le tue lezioni e aggiungerle a Calendario Apple o Google Calendar.</p></div></div>}

      {error && <div className={styles.error} role="alert">{error}</div>}
      {notice && <div className={styles.success} role="status"><Check size={18} />{notice}</div>}
      {existingCalendar?.revoked_at && <div className={styles.revokedNotice} role="alert"><div><strong>{revocationNotice.title}</strong><p>{revocationNotice.description}</p></div><button className={styles.primary} type="button" disabled={busy} onClick={() => void safeMutate({ action: "rotate", id: existingCalendar.id })}><RefreshCw size={17} /> Genera un nuovo link</button></div>}

      <div className={styles.layout}>
        <section className={styles.card}>
          <div className={styles.sectionHead}><span className={styles.step}>01</span><div><h2>{existingCalendar ? "Modifica il tuo calendario" : "Crea il tuo calendario"}</h2><p>Scegli il corso e l’anno. {refreshOpen ? "La lettura parte da oggi." : "Nel weekend usiamo gli orari già salvati."}</p></div></div>
          <form onSubmit={loadPreview}><fieldset className={styles.fieldset} disabled={loading || !enabled || !seasonOpen || Boolean(existingCalendar?.revoked_at)}>
            <div className={styles.fields}>
              <label className={styles.wide}>Corso di laurea<select value={course} onChange={(event) => { setCourse(event.target.value as CourseKey); resetPreview(); }}>
                {COURSES.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
              </select></label>
              <label className={styles.wide}>Anno<select value={year} onChange={(event) => { setYear(Number(event.target.value)); resetPreview(); }}>{[1, 2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value}° anno</option>)}</select></label>
            </div>
            <button className={styles.secondary} disabled={previewBusy || busy} type="submit">{previewBusy ? <LoaderCircle className={styles.spin} size={17} /> : <RefreshCw size={17} />}{previewBusy ? hasLines ? "Caricamento lezioni ed elettivi…" : "Caricamento degli orari…" : refreshOpen ? "Leggi gli orari UniSR" : "Usa gli orari salvati"}</button>
          </fieldset></form>

          {preview?.cached && <p className={styles.hint} role="status">Stai usando gli ultimi orari salvati{preview.last_synced_at ? ` il ${timeLabel(preview.last_synced_at)}` : ""}. Puoi creare subito il link: il calendario si aggiornerà automaticamente.</p>}

          <form onSubmit={create} className={styles.createForm}><fieldset className={styles.fieldset} disabled={loading || !enabled || !seasonOpen || Boolean(existingCalendar?.revoked_at)}>
            {hasLines && <label>Linea delle lezioni<select required value={line} disabled={!preview || previewBusy} onChange={(event) => { setLine(event.target.value); creationId.current = null; }}>
              <option value="">{preview ? "Seleziona la linea" : "Leggi prima gli orari"}</option>
              {preview?.lines.map((value) => <option key={value} value={value}>Linea {value.toLocaleLowerCase("it")}</option>)}
              {preview && preview.subjects.length > 0 && <option value="COMUNE">Solo elettivi, senza lezioni di linea</option>}
            </select></label>}
            {hasLines && preview && preview.lines.length > 0 && <p className={styles.hint}>Tutte le linee del corso, rilevate negli orari UniSR di tutti gli anni. Le lezioni restano filtrate sull’anno scelto.</p>}
            {lineWithoutLessons && <p className={styles.error} role="alert">Non risultano lezioni di questa linea per l’anno scelto. Controlla anno e linea per includere anche le lezioni.</p>}
            {hasLines && selectedLine === "COMUNE" && <p className={styles.hint}><strong>Hai scelto solo gli elettivi:</strong> le lezioni di linea non saranno incluse. Per avere entrambi, scegli la tua linea e spunta gli elettivi qui sotto.</p>}
            {hasLines && preview && !preview.lines.length && <p className={styles.hint}>Nessuna linea indicata nei prossimi giorni.{preview.subjects.length > 0 ? " Puoi scegliere le attività senza linea." : " Gli orari potrebbero non essere ancora pubblicati: riprova più avanti."}</p>}
            <div className={styles.fields}>
              <label className={styles.wide}>Nome calendario <span className={styles.optional}>(facoltativo)</span><input maxLength={100} placeholder={hasLines ? "Es. Le mie lezioni di Medicina" : "Es. Le mie lezioni IMDP"} value={name} onChange={(event) => { setName(event.target.value); creationId.current = null; }} /></label>
            </div>
            <p className={styles.hint}>{seasonOpen ? <><strong>Periodo automatico:</strong> {dateLabel(period.start)} – {dateLabel(period.end)}.</> : "Il periodo sarà calcolato quando creerai il nuovo calendario dal 1° settembre."} Il calendario include anche l’aula e l’edificio di ogni lezione.</p>
            {hasLines && preview && preview.subjects.length > 0 && <div className={styles.unassigned}><h3>Corsi elettivi e attività senza linea</h3><p className={styles.hint}>Le lezioni della linea scelta sono incluse automaticamente. Spunta gli elettivi da aggiungere, tra quelli pubblicati per il tuo anno fino al 15 giugno.</p><Subjects subjects={preview.subjects} selected={included} colors={colors} onChange={(keys) => { setIncluded(keys); creationId.current = null; }} /></div>}
            <button className={styles.primary} disabled={!enabled || !seasonOpen || !preview || !selectedLine || lineWithoutLessons || loading || busy || previewBusy} type="submit">{busy ? <LoaderCircle className={styles.spin} size={18} /> : existingCalendar ? <RefreshCw size={18} /> : <Plus size={18} />} {!enabled ? "Disponibile prossimamente" : !seasonOpen ? "Nuovi calendari dal 1° settembre" : existingCalendar ? "Aggiorna il mio calendario" : "Crea calendario del semestre"}</button>
            <p className={styles.hint}>Un solo calendario personale. Puoi modificare {hasLines ? "corso, anno e linea" : "corso e anno"} mantenendo lo stesso link. {seasonOpen ? <>Le lezioni coprono il periodo fino al {dateLabel(period.end)}; il tuo link resta attivo.</> : "Il tuo link resta attivo anche al termine del periodo delle lezioni."}</p>
          </fieldset></form>
        </section>

        <section className={styles.card}>
          <div className={styles.sectionHead}><span className={styles.step}>02</span><div><h2>Anteprima lezioni</h2><p>{preview ? `${dateLabel(preview.start)} – ${dateLabel(preview.end)}` : "Gli orari arrivano direttamente da UniSR."}</p></div></div>
          {!preview ? <div className={styles.empty}><CalendarDays size={36} /><h3>Le lezioni, a partire da oggi</h3><p>Leggi gli orari per vedere un’anteprima dei prossimi sette giorni. Il calendario arriverà fino al 15 giugno.</p></div> : !selectedLine ? <div className={styles.empty}><CalendarDays size={36} /><h3>Scegli la tua linea</h3><p>Abbiamo trovato {preview.lessons.length} lezioni. Seleziona una linea per vedere quelle da includere.</p></div> : <>
            <div className={styles.previewCount}><strong>{visible.length}</strong> lezioni selezionate <span>Solo lezioni · orario italiano</span></div>
            <div className={styles.lessons}>
              {!visible.length && <p className={styles.hint}>{hasLines ? "Nessuna lezione selezionata nei prossimi giorni. Controlla le attività senza linea." : "Nessuna lezione pubblicata per l’anno scelto nei prossimi giorni."}</p>}
              {visible.map((lesson, index) => <article className={styles.lesson} style={subjectStyle(lesson.title, colors)} key={`${lesson.date}-${lesson.start}-${index}`}><div className={styles.lessonTime}><strong>{lesson.start}</strong><span>{lesson.end}</span><small>{dateLabel(lesson.date)}</small></div><div><h3>{lesson.title}</h3><p>{lesson.teacher}</p><small>Aula {lesson.room} · {lesson.building}</small>{hasLines && !lesson.line && <span className={styles.badge}>Senza linea</span>}</div></article>)}
            </div>
          </>}
          <a className={styles.source} href="https://orario.unisr.it/" target="_blank" rel="noreferrer">Consulta il portale ufficiale <ExternalLink size={14} /></a>
        </section>
      </div>

      <section className={styles.saved} aria-label="Il tuo calendario">
        <div className={styles.savedHead}><div><span className={styles.tag}>Il tuo abbonamento</span><h2>Il tuo calendario</h2></div><span className={enabled && seasonOpen && scheduler === true ? styles.syncBadge : styles.badge}>{enabled && seasonOpen && scheduler === true && <RefreshCw size={15} aria-hidden="true" />}{!enabled ? "Prossimamente" : !seasonOpen ? "Pausa estiva · fino al 31 agosto" : scheduler === true ? "Lun–ven · 08:00 / 12:00 / 18:00" : scheduler === false ? "Riparte creando il tuo calendario" : "Verifica del servizio…"}</span></div>
        {loading ? <p className={styles.hint} role="status">Caricamento dei calendari…</p> : !calendars.length && !creatingCalendar ? <div className={styles.noCalendars}>{enabled ? "Il tuo calendario apparirà qui con il suo link personale." : "Quando il servizio sarà disponibile, troverai qui il tuo calendario e il link di abbonamento."}</div> : <div className={styles.calendarGrid}>
          {creatingCalendar && !calendars.length && <article className={`${styles.card} ${styles.calendarCreating}`} aria-busy="true">
            <div className={styles.calendarContent} inert aria-hidden="true">
              <div className={styles.calendarHead}><div><h3>{creatingCalendar.name}</h3><p>{selectionLabel(creatingCalendar)}</p></div></div>
              <p className={styles.hint}>{dateLabel(creatingCalendar.semester_start)} – {dateLabel(creatingCalendar.semester_end)}</p>
              <div className={styles.subscription}><p className={styles.hint}>Link per Apple e Google Calendar</p><div className={styles.linkPlaceholder} /><div className={styles.buttonPlaceholders}><span /><span /></div></div>
            </div>
            <CalendarCreationOverlay percentage={0} />
          </article>}
          {calendars.map((calendar) => {
            const hasLink = Boolean(calendar.last_synced_at || calendar.cachedThrough);
            const creating = !calendar.revoked_at && calendar.enabled && calendar.sync_cursor !== null && !hasLink;
            const percentage = calendar.totalDays > 0 ? Math.min(99, Math.max(0, Math.floor((calendar.sync_cursor ?? 0) / calendar.totalDays * 100))) : 0;
            return <Fragment key={calendar.id}><article className={`${styles.card} ${creating ? styles.calendarCreating : ""}`} aria-busy={creating || undefined}>
              <div className={styles.calendarContent} inert={creating || undefined} aria-hidden={creating || undefined}>
                <div className={styles.calendarHead}><div><h3>{calendar.name}</h3><p>{selectionLabel(calendar)}</p></div><span className={styles.badge}>{calendar.revoked_at ? "Link revocato" : !calendar.enabled ? "Disattivato" : hasLink ? "Attivo" : calendar.sync_cursor !== null ? "Importazione" : "Attivo"}</span></div>
                <p className={styles.hint}>{dateLabel(calendar.semester_start)} – {dateLabel(calendar.semester_end)}<br />Il link resta attivo anche dopo la fine delle lezioni.</p>
                {!creating && !calendar.cachedThrough && calendar.enabled && calendar.sync_cursor !== null && <p className={styles.hint} role="status">Aggiornamento in corso · {percentage}% · il link mantiene gli ultimi orari salvati.</p>}
                {calendar.sync_error && <p className={styles.syncError}>Lettura UniSR interrotta: {calendar.sync_error} {refreshOpen ? `Nuovo tentativo ${calendar.retry_at ? timeLabel(calendar.retry_at) : "in corso"}.` : "Le letture riprenderanno lunedì dalle 08:00."}</p>}
                {!calendar.revoked_at && calendar.last_synced_at && <p className={styles.hint}><strong>{calendar.eventCount} lezioni</strong> · aggiornato {timeLabel(calendar.last_synced_at)}</p>}
                {!calendar.last_synced_at && calendar.cachedThrough && <p className={styles.hint}><strong>{calendar.eventCount} lezioni</strong> · aggiornamenti automatici sullo stesso link.</p>}
                {hasLink && calendar.enabled && !calendar.revoked_at ? <div className={styles.subscription}>
                  <div className={styles.personalLinkNotice} role="note"><ShieldCheck size={18} aria-hidden="true" /><p><strong>Il tuo link è personale.</strong>Non condividerlo con nessuno. In caso di condivisione l’amministratore può revocarlo; potrai generare un nuovo link dalla tua pagina.</p></div>
                  <label>Link per Apple e Google Calendar<input readOnly value={calendar.feedUrl} onFocus={(event) => event.currentTarget.select()} /></label>
                  {subscriptionActions(calendar.id, calendar.feedUrl)}
                  <p className={styles.guideAccess}>Per aggiungerlo, <button id={`calendar-guide-trigger-${calendar.id}`} className={styles.guideButton} type="button" aria-expanded={openGuideId === calendar.id} aria-controls={`calendar-guide-${calendar.id}`} onClick={() => {
                    seenGuideIds.current.add(calendar.id);
                    markSubscriptionGuideSeen(calendar.id, guideStorage());
                    setOpenGuideId((current) => current === calendar.id ? null : calendar.id);
                  }}>segui la guida</button>.</p>
                </div> : <p className={styles.hint}>{calendar.revoked_at ? "Al posto delle lezioni, il vecchio link mostra l’avviso nel giorno della revoca e nei due successivi. Generando un nuovo link verranno rimossi anche gli avvisi, al prossimo aggiornamento dell’app." : calendar.enabled ? "Il link sarà disponibile dopo la lettura dell’intero semestre." : "Il link è sospeso. Riattiva il calendario per utilizzarlo."}</p>}
                {!calendar.revoked_at && <SavedSubjects key={`${calendar.id}-${JSON.stringify(calendar.included_subjects)}`} calendar={calendar} busy={busy} save={safeMutate} colors={colors} />}
                {!calendar.revoked_at && <div className={styles.actions}><button className={styles.textButton} disabled={busy || !calendar.enabled || calendar.sync_cursor !== null} onClick={() => void safeMutate({ action: "sync", id: calendar.id })} type="button"><RefreshCw size={14} /> Verifica aggiornamenti</button><button className={styles.textButton} disabled={busy} onClick={() => void safeMutate({ action: "toggle", id: calendar.id, enabled: !calendar.enabled })} type="button">{calendar.enabled ? "Disattiva" : "Riattiva"}</button>
                  <button className={styles.textButton} disabled={busy} type="button" onClick={() => { if (window.confirm("Il vecchio link smetterà di funzionare. Dovrai sostituire l’abbonamento in Calendario Apple o Google Calendar. Generare un nuovo link?")) void safeMutate({ action: "rotate", id: calendar.id }); }}>Rigenera link</button></div>}
              </div>
              {creating && <CalendarCreationOverlay percentage={percentage} error={calendar.sync_error} retryAt={calendar.retry_at} weekend={seasonOpen && !refreshOpen} />}
            </article>
              {hasLink && calendar.enabled && !calendar.revoked_at && <SubscriptionGuide id={`calendar-guide-${calendar.id}`} open={openGuideId === calendar.id} onClose={() => {
                setOpenGuideId(null);
                document.getElementById(`calendar-guide-trigger-${calendar.id}`)?.focus();
              }} />}
            </Fragment>;
          })}</div>}
      </section>
      <p className={styles.credits}>Creato da Edoardo Scopel con la collaborazione di Francesco Cerri e Filippo Genoni.</p>
    </div>
  </main>;
}
