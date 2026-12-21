"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, ChartNoAxesColumn, GraduationCap, Tag, Ticket, UserRound, X } from "lucide-react";
import { useSiteAccess } from "@/components/ui/navbar";
import { createClient } from "@/lib/supabase/client";
import { PUBLIC_CALENDAR_PATH } from "./profile/calendario-universita/_lib/config";
import styles from "./home-intro.module.css";
import network from "./home-network.module.css";
import Image from "next/image";
import Reveal from "@/components/ui/reveal";

type FreshersStatusResponse = {
  ok?: boolean;
  isPageActive?: boolean;
  homeBannerEnabled?: boolean;
  error?: string;
};

// ── Data ─────────────────────────────────────────────────────────
const pillars = [
  { num: "01", title: "Rappresentanza", desc: "Portiamo la voce degli studenti agli organi accademici. Ogni proposta, ogni problema — siamo lì." },
  { num: "02", title: "Comunità", desc: "Eventi, aperitivi, workshop e iniziative per farti sentire a casa fin dal primo giorno. Matricole benvenuti." },
  { num: "03", title: "Opportunità", desc: "Da SOS CASA alle borse di studio: ti aiutiamo a trovare tutto quello che cerchi." },
];

// Campus positions use the same 500 × 460 coordinate system as milano.svg.
// Each leader joins the campus to a separate, touch-friendly label.
const campuses = [
  { name: "San Raffaele", point: [436, 114], label: [439, 190], path: "M436 114 452 130V168", href: "https://www.instagram.com/astrasanraffaele" },
  { name: "Bicocca", point: [341, 86], label: [200, 55], path: "M341 86 310 55H255", href: "https://www.instagram.com/astrabicocca/" },
  { name: "Cattolica", point: [276, 226], label: [114, 191], path: "M276 226 241 191H178", href: "https://www.instagram.com/astracattolica" },
  { name: "IULM", point: [253, 277], label: [137, 320], path: "M253 277 210 320H176", href: "https://www.instagram.com/astraiulm/" },
  { name: "Bocconi", point: [299, 262], label: [405, 321], path: "M299 262 331 294V321H349", href: "https://www.astrabocconi.com/" },
];

function mapPosition([x, y]: number[]) {
  return { left: `${x / 500 * 100}%`, top: `${y / 460 * 100}%` };
}

const marqueeWords = ["Rappresentanza", "Comunità", "Innovazione"];
const marqueeItems = [...marqueeWords, ...marqueeWords];
const stats = [["2.9k", "Followers"], ["30+", "Iniziative"], ["3", "Facoltà"]];

function AstraStar() {
  return (
    <svg aria-hidden="true" width="20" height="22" viewBox="0 0 20 24" fill="currentColor">
      <path d="M10 0Q10.6 11 20 12Q10.6 13 10 24Q9.4 13 0 12Q9.4 11 10 0" />
    </svg>
  );
}

function AstraNetwork() {
  const [campus, setCampus] = useState(campuses[0]);

  return (
    <section id="facolta" aria-labelledby="network-title" className={network.section}>
      <div className={network.intro}>
        <p className="eyebrow">ASTRA network</p>
        <h2 id="network-title" className="display">
          Diversi atenei,<br />
          <em>un’unica casa</em>
        </h2>
        <p className={network.description}>ASTRA è presente in cinque atenei di Milano. Scegli il tuo sulla mappa.</p>
      </div>

      <div className={network.atlas}>
        <div className={network.sky}>
          <div className={network.italy} aria-hidden="true">
            <span className={network.origin} />
            <span className={network.lombardy}>Lombardia</span>
          </div>
          <button type="button" className={network.caption} popoverTarget="network-sources" aria-label="Milano · Fonti della mappa">
            <AstraStar /> Milano
          </button>
          <div className={network.city} role="radiogroup" aria-label="Atenei di Milano">
            {campuses.map(item => (
              <label className={network.marker} key={item.name}>
                <input type="radio" name="ateneo" style={mapPosition(item.point)} checked={campus === item} onChange={() => setCampus(item)} />
                <svg aria-hidden="true" viewBox="0 0 500 460">
                  <path d={item.path} vectorEffect="non-scaling-stroke" />
                </svg>
                <span className={network.name} style={mapPosition(item.label)}>{item.name}</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className={network.destination} aria-live="polite" aria-atomic="true">
        <a href={campus.href} target="_blank" rel="noopener noreferrer">
          <span>
            <strong>ASTRA {campus.name}</strong>
            <span>{campus.href.includes("instagram.com") ? "Apri Instagram" : "Visita il sito"}</span>
          </span>
          <ArrowUpRight size={23} aria-hidden="true" />
        </a>
      </div>
      <div id="network-sources" popover="auto" role="dialog" aria-labelledby="sources-title" className={network.source}>
        <button type="button" popoverTarget="network-sources" popoverTargetAction="hide" aria-label="Chiudi"><X size={18} aria-hidden="true" /></button>
        <h3 id="sources-title">Fonti della mappa</h3>
        <p>
          Confini semplificati da <a href="https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/" target="_blank" rel="noopener noreferrer">Istat</a>.
          Dati del Comune di Milano sui <a href="https://dati.comune.milano.it/dataset/ds964-nil-vigenti-pgt-2030" target="_blank" rel="noopener noreferrer">quartieri</a>
          {" e sulle "}<a href="https://dati.comune.milano.it/dataset/ds94-infogeo-atenei-sedi-localizzazione" target="_blank" rel="noopener noreferrer">sedi universitarie</a>.
        </p>
        <p>Rielaborazione ASTRA · <a href="https://creativecommons.org/licenses/by/4.0/deed.it" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>
      </div>
    </section>
  );
}

function ReplicaRankBanner({ isAdmin, cohortYear }: { isAdmin: boolean; cohortYear: string }) {
  const [edition, setEdition] = useState<{ year: string } | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadEdition() {
      try {
        const { data, error } = await createClient()
          .from("replicarank_editions")
          .select("cohort_year, name, is_page_visible")
          .eq("is_current", true)
          .maybeSingle();
        if (!mounted || error || !data?.is_page_visible) return;
        const year = String(data.cohort_year || data.name?.match(/\d{4}/)?.[0] || "");
        setEdition({ year });
      } catch {
        // The home page stays usable if the optional banner cannot load.
      }
    }
    void loadEdition();
    return () => { mounted = false; };
  }, []);

  if (!edition || (!isAdmin && edition.year !== cohortYear)) return null;

  return (
    <nav aria-label="ReplicaRANK" className={`${styles.banner} ${styles.rankBanner}`}>
      <strong>
        <ChartNoAxesColumn size={18} aria-hidden="true" />
        ReplicaRANK {edition.year}
        <span>Simula la graduatoria con media, CFU e preferenze.</span>
      </strong>
      <Link href="/replicarank" prefetch={false}>
        Apri la simulazione <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </nav>
  );
}

function scrollToServices(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  const section = document.getElementById("servizi");
  if (!section) return;

  event.preventDefault();
  const { hash } = event.currentTarget;
  if (window.location.hash !== hash) window.history.pushState(null, "", hash);
  section.focus({ preventScroll: true });
  const topInset = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
  const fits = section.offsetHeight <= document.documentElement.clientHeight - topInset;
  section.scrollIntoView({ block: fits ? "end" : "start" });
}

// ── Main Page ────────────────────────────────────────────────────
export default function Home() {
  const { calendarEnabled, isAdmin, cohortYear } = useSiteAccess();
  const services = [
    calendarEnabled
      ? { href: PUBLIC_CALENDAR_PATH, title: "Calendario", description: "Le lezioni sul tuo telefono", Icon: CalendarDays }
      : { href: "/profile", title: "Area utenti", description: "Profilo e servizi personali", Icon: UserRound },
    { href: "/convenzioni-libri", title: "Libri", description: "Catalogo e ordini", Icon: BookOpen },
    { href: "/eventi", title: "Eventi", description: "Programma e iscrizioni", Icon: Ticket },
    { href: "/convenzioni", title: "Convenzioni", description: "Sconti per gli studenti", Icon: Tag },
  ];
  const glow = useRef<HTMLDivElement>(null);
  const [showFreshersBanner, setShowFreshersBanner] = useState(false);

  useEffect(() => {
    const layer = glow.current;
    if (!layer) return;
    const motion = window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)");
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      if (!motion.matches || event.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        layer.style.transform = `translate(${event.clientX / window.innerWidth * 100}%, ${event.clientY / window.innerHeight * 100}%)`;
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  useEffect(() => {
    async function loadFreshersStatus() {
      try {
        const res = await fetch("/api/matricole/status", {
          cache: "no-store",
        });

        const json = (await res.json().catch(() => ({}))) as FreshersStatusResponse;

        if (!res.ok) {
          setShowFreshersBanner(false);
          return;
        }

        setShowFreshersBanner(
          Boolean(json.isPageActive) && Boolean(json.homeBannerEnabled),
        );
      } catch {
        setShowFreshersBanner(false);
      }
    }

    loadFreshersStatus();
  }, []);

  return (
    <>
      <style>{`

        :root {
          --ink:      #08102A;
          --ink-mid:  #1A2B5C;
          --ink-soft: #2E4080;
          --sky:      #E8EDFB;
          --sky-deep: #C8D4F5;
          --cream:    #F8F7F3;
          --mist:     #596276;
          --white:    #FEFEFE;
          --blue:     #0E1F6B;
          --blue-mid: #1A3399;
          --blue-light: #E8EDFB;
        }

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        @media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
        #about, #join, #pillars { scroll-margin-top: 70px; }

        body {
          font-family: var(--astra-sans), sans-serif;
          background: var(--cream);
          color: var(--ink);
          overflow-x: hidden;
        }

        .display { font-family: var(--astra-serif), serif; }

        #about, #pillars, .cta-inner { padding: clamp(3rem, 5.25vw, 5rem) 3rem; }
        #join { margin-bottom: clamp(3rem, 5.25vw, 5rem); }
        #about .eyebrow, #pillars .eyebrow { margin-bottom: 1rem; }
        #about h2, #pillars h2 {
          font-size: clamp(2.25rem, 4vw, 3.5rem);
          font-weight: 700;
          line-height: 1.08;
          letter-spacing: -.02em;
        }
        .about-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: clamp(2.5rem, 5vw, 5rem);
          align-items: center;
        }
        .pillars-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: clamp(1rem, 1.6vw, 1.5rem);
          margin-top: clamp(1.75rem, 3vw, 2.5rem);
          position: relative;
          z-index: 1;
        }
        .pillar-number {
          font-size: clamp(3rem, 4.25vw, 3.75rem);
          font-weight: 700;
          line-height: 1;
          letter-spacing: -.05em;
          color: rgba(255,255,255,.14);
          margin-bottom: 1.1rem;
        }
        .pillar-card-dark h3 {
          font-weight: 700;
          font-size: 1.15rem;
          color: #fff;
          margin-bottom: .65rem;
          letter-spacing: -.01em;
        }
        .pillar-card-dark {
          background: rgba(255,255,255,.05);
          border: 1px solid rgba(255,255,255,.09);
          border-radius: 2rem;
          padding: clamp(1.5rem, 2.4vw, 2.1rem);
          height: 100%;
          transition: background .3s, border-color .3s, transform .3s;
        }
        .pillar-card-dark:hover {
          background: rgba(255,255,255,.08);
          border-color: rgba(255,255,255,.16);
          transform: translateY(-6px);
        }

        .btn-primary {
          background: var(--ink);
          color: #fff;
          padding: .9rem 2.4rem;
          border-radius: var(--astra-radius);
          text-decoration: none;
          font-weight: 600;
          font-size: .95rem;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          transition: background .2s, transform .2s, box-shadow .2s;
          box-shadow: 0 4px 20px rgba(8,16,42,.18);
          letter-spacing: -.01em;
        }
        .btn-primary:hover { background: var(--ink-mid); transform: translateY(-2px); box-shadow: 0 10px 32px rgba(8,16,42,.26); }

        .btn-dark {
          background: var(--ink);
          color: #fff;
          padding: 1rem 2.8rem;
          border-radius: var(--astra-radius);
          text-decoration: none;
          font-weight: 700;
          font-size: 1rem;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          transition: background .2s, transform .2s, box-shadow .2s;
          box-shadow: 0 4px 24px rgba(8,16,42,.22);
          letter-spacing: -.01em;
        }
        .btn-dark:hover { background: var(--ink-mid); transform: translateY(-2px); box-shadow: 0 12px 36px rgba(8,16,42,.3); }

        .contact-card {
          border: 1px solid rgba(8,16,42,.08);
          border-radius: var(--astra-radius);
          padding: 1.8rem;
          background: var(--cream);
          transition: border-color .2s, transform .2s;
        }
        .contact-card:hover { border-color: rgba(8,16,42,.18); transform: translateY(-2px); }

        .contact-link {
          color: var(--ink);
          text-decoration: none;
          font-weight: 600;
          transition: color .2s;
        }
        .contact-link:hover { color: var(--ink-soft); }

        .eyebrow {
          font-family: var(--astra-sans), sans-serif;
          font-size: .7rem;
          font-weight: 700;
          letter-spacing: .22em;
          text-transform: uppercase;
          color: var(--ink-soft);
          display: flex;
          align-items: center;
          gap: .7rem;
          margin-bottom: 1.4rem;
        }
        .eyebrow::before {
          content: "";
          width: 24px;
          height: 2px;
          background: var(--ink-soft);
          border-radius: 2px;
          flex-shrink: 0;
        }
        .eyebrow-light {
          color: rgba(255,255,255,.5);
        }
        .eyebrow-light::before { background: rgba(255,255,255,.5); }

        @media (max-width: 900px) {
          #about, #pillars, .cta-inner { padding-inline: 1.5rem; }
          .about-grid { grid-template-columns: 1fr; gap: 2rem; }
          .pillars-grid { grid-template-columns: 1fr; }
          .pillar-card-dark {
            display: grid;
            grid-template-columns: auto 1fr;
            align-items: center;
            gap: .625rem 1rem;
          }
          .pillar-card-dark p { grid-column: 1 / -1; }
          .pillar-number, .pillar-card-dark h3 { margin-bottom: 0; }
          .contacts-grid  { grid-template-columns: 1fr !important; }
          .page-pad       { padding: 0 1.5rem 4rem !important; }
          .cta-inner      { flex-direction: column !important; align-items: flex-start !important; }
          .contacts-box   { padding: 3rem 1.5rem !important; }
          .contacts-inner-grid { grid-template-columns: 1fr !important; gap: 3rem !important; }
        }
      `}</style>

      <main style={{ fontFamily: "var(--astra-sans), sans-serif", background: "var(--cream)", color: "var(--ink)", overflowX: "hidden" }}>

        <div className={styles.intro}>
          {showFreshersBanner && (
            <nav aria-label="Matricole" className={styles.banner}>
              <strong>
                <GraduationCap size={19} aria-hidden="true" />
                Matricole 2026
                <span>Inizia dal tuo corso e trova il gruppo WhatsApp.</span>
              </strong>
              <Link href="/matricole">Scegli il corso <ArrowRight size={15} aria-hidden="true" /></Link>
              <Link href="/matricole#guida">Guida rapida <ArrowRight size={15} aria-hidden="true" /></Link>
            </nav>
          )}

          {(isAdmin || cohortYear) && (
            <ReplicaRankBanner isAdmin={isAdmin} cohortYear={cohortYear} />
          )}

          <section className={styles.hero}>
            <div className={styles.glow} aria-hidden="true" ref={glow} />
            <figure className={styles.photo}>
              <picture>
                {/* Keep the desktop photograph out of the mobile preload queue. */}
                <source media="(max-width: 900px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />
                <Image
                  src="/san-raffaele-hero-clean.webp"
                  alt="Il San Raffaele, con studenti in movimento davanti all’ingresso"
                  width={1221}
                  height={1288}
                  sizes="71vw"
                  loading="eager"
                  fetchPriority="high"
                />
              </picture>
            </figure>
            <div className={styles.copy}>
              <p className={styles.label}><AstraStar /> Studenti per studenti</p>
              <h1>Il San Raffaele,<br /><em>visto da chi lo vive.</em></h1>
              <p className={styles.description}>
                Siamo ASTRA, l’associazione degli studenti di Medicina, Psicologia e Filosofia.
                Ti rappresentiamo in ateneo e organizziamo eventi e iniziative per il campus.
              </p>
              <div className={styles.actions}>
                <a href="#servizi" className={styles.primary} onClick={scrollToServices}>
                  Scopri i servizi <ArrowDown size={16} aria-hidden="true" />
                </a>
                <Link href="/team" className={styles.secondary}>
                  Conosci il team <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>

          <div className={styles.marquee} aria-hidden="true">
            {[0, 1].map(copy => (
              <div key={copy} className={styles.track}>
                {marqueeItems.map((word, index) => (
                  <div key={index}><AstraStar /><span>{word}</span></div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <nav id="servizi" tabIndex={-1} className={styles.services} aria-label="Servizi per gli studenti">
          {services.map(({ href, title, description, Icon }) => (
            <Link href={href} key={href} prefetch={false}>
              <Icon size={26} strokeWidth={1.75} aria-hidden="true" />
              <span><strong>{title}</strong><small>{description}</small></span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          ))}
        </nav>


        {/* ══ ABOUT ══ */}
        <section id="about">
          <div className="about-grid">

            <Reveal>
              <p className="eyebrow">Chi siamo</p>
              <h2 className="display" style={{ color: "var(--ink)" }}>
                Studenti che<br />
                <span style={{ color: "var(--ink-soft)" }}>rappresentano</span> studenti
              </h2>
              <p style={{ fontSize: "1rem", lineHeight: 1.7, color: "var(--mist)", marginTop: "1.25rem", fontWeight: 400 }}>
                Astra San Raffaele è l&apos;associazione studentesca dell&apos;Università
                Vita-Salute San Raffaele di Milano. Nata dalla passione di chi crede
                che l&apos;esperienza universitaria debba essere qualcosa di più dei soli esami.
              </p>
              <p style={{ fontSize: "1rem", lineHeight: 1.7, color: "var(--mist)", marginTop: ".75rem", fontWeight: 400 }}>
                Lavoriamo per costruire una comunità coesa, dare voce agli studenti
                e creare opportunità concrete — dentro e fuori dall&apos;università.
              </p>
              <div style={{ marginTop: "1.5rem" }}>
                <a href="/team" className="btn-primary">
                  Scopri il team
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M3 7h8M7.5 3.5L11 7l-3.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
              </div>
              <div style={{ marginTop: "1.75rem", display: "flex", gap: "1rem clamp(1.25rem, 5vw, 3rem)", flexWrap: "wrap" }}>
                {stats.map(([n, l]) => (
                  <div key={l} style={{ display: "flex", flexDirection: "column", gap: ".2rem" }}>
                    <span className="display" style={{ fontSize: "clamp(2.55rem, 4vw, 3rem)", fontWeight: 700, color: "var(--ink)", lineHeight: 1, letterSpacing: "-.04em" }}>{n}</span>
                    <span style={{ fontSize: ".65rem", fontWeight: 600, textTransform: "uppercase", letterSpacing: ".15em", color: "var(--mist)" }}>{l}</span>
                  </div>
                ))}
              </div>
            </Reveal>

            <Reveal delay={0.15}>
              <div
                style={{
                  position: "relative",
                  maxWidth: "460px",
                  width: "100%",
                  margin: "0 auto",
                }}
              >
                {/* Back card */}
                <div style={{ position: "absolute", inset: 0, background: "var(--sky-deep)", borderRadius: "2.5rem", transform: "rotate(3deg)" }} />
                {/* Main card */}
                <div
                  style={{
                    position: "relative",
                    zIndex: 1,
                    background: "var(--ink)",
                    borderRadius: "2.5rem",
                    overflow: "hidden",
                    padding: "clamp(1.75rem, 6.5vw, 5.75rem) clamp(1rem, 4vw, 2.2rem)",
                  }}
                >
                  <span className="display" style={{
                    position: "absolute", top: "50%", left: "50%",
                    transform: "translate(-50%,-55%)",
                    fontSize: "18rem", fontWeight: 700, lineHeight: 1,
                    color: "rgba(255,255,255,.03)",
                    userSelect: "none", pointerEvents: "none", whiteSpace: "nowrap",
                  }}>A</span>
                  <div
                    style={{
                      position: "relative",
                      zIndex: 1,
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    {[
                      ["2.9k", "Studenti nella community", true],
                      ["30+", "Iniziative realizzate", false],
                      ["3", "Facoltà rappresentate", false],
                    ].map(([n, l, accent]) => (
                      <div key={String(l)} style={{
                        padding: "clamp(.9rem, 2.5vw, 1.2rem) clamp(1rem, 3vw, 1.4rem)",
                        borderRadius: "1.4rem",
                        background: accent ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.05)",
                        border: `1px solid ${accent ? "rgba(255,255,255,.18)" : "rgba(255,255,255,.07)"}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}>
                        <span className="display" style={{ fontSize: "2.2rem", fontWeight: 700, color: "#fff", lineHeight: 1, letterSpacing: "-.04em" }}>{n}</span>
                        <span style={{ fontSize: ".7rem", fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase", color: "rgba(255,255,255,.78)", textAlign: "right", maxWidth: 140 }}>{l}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ══ PILLARS ══ */}
        <section id="pillars" style={{ background: "var(--ink)", position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(rgba(255,255,255,.025) 1px, transparent 1px)", backgroundSize: "32px 32px", pointerEvents: "none" }} />

          <Reveal>
            <p className="eyebrow eyebrow-light">Cosa facciamo</p>
            <h2 className="display" style={{ color: "#fff" }}>
              Tre anime,<br />
              <span style={{ color: "rgba(255,255,255,.55)" }}>un&apos;unica missione</span>
            </h2>
          </Reveal>

          <div className="pillars-grid">
            {pillars.map((p, i) => (
              <Reveal key={p.title} delay={i * 0.12}>
                <div className="pillar-card-dark">
                  <div className="display pillar-number">{p.num}</div>
                  <h3>{p.title}</h3>
                  <p style={{ fontSize: ".92rem", lineHeight: 1.75, color: "rgba(255,255,255,.7)", fontWeight: 400 }}>
                    {p.desc}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <Reveal><AstraNetwork /></Reveal>

        {/* ══ JOIN CTA ══ */}
        <section id="join" aria-labelledby="team-title">
          <Reveal>
            <div
              className="cta-inner"
              style={{
                background: "var(--ink)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "3rem",
                position: "relative",
                overflow: "hidden",
                flexWrap: "wrap",
              }}
            >
              <div style={{ position: "absolute", top: -140, right: -100, width: 440, height: 440, borderRadius: "50%", background: "rgba(46,64,128,.5)", filter: "blur(80px)", pointerEvents: "none" }} />
              <div style={{ position: "absolute", bottom: -80, left: "12%", width: 260, height: 260, borderRadius: "50%", background: "rgba(200,212,245,.08)", filter: "blur(70px)", pointerEvents: "none" }} />
              <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(rgba(255,255,255,.025) 1px, transparent 1px)", backgroundSize: "28px 28px", pointerEvents: "none" }} />

              <div style={{ position: "relative", zIndex: 1 }}>
                <p className="eyebrow eyebrow-light">Applications are open</p>
                <h2 id="team-title" className="display" style={{ fontSize: "clamp(2.4rem,4.2vw,3.6rem)", fontWeight: 700, lineHeight: 1.08, color: "#fff", letterSpacing: "-.02em" }}>
                  Entra nel<br />
                  <span style={{ color: "rgba(255,255,255,.55)" }}>nostro team</span>
                </h2>
                <p style={{ fontSize: "1rem", color: "rgba(255,255,255,.7)", marginTop: "1.2rem", lineHeight: 1.8, maxWidth: 380, fontWeight: 400 }}>
                  Cerchiamo persone curiose, motivate e pronte a fare la differenza.
                  Non serve esperienza — serve voglia di costruire qualcosa.
                </p>
              </div>
              <div style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column", gap: "1rem", alignItems: "flex-start" }}>
                <a href="/calltoaction" target="_blank" rel="noopener noreferrer" className="btn-dark" style={{ background: "#fff", color: "var(--ink)" }}>
                  Candidati ora
                  <svg width="15" height="15" viewBox="0 0 14 14" fill="none">
                    <path d="M3 7h8M7.5 3.5L11 7l-3.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </a>
                <span style={{ fontSize: ".78rem", color: "rgba(255,255,255,.68)", fontWeight: 400 }}>Seguici su Instagram per restare aggiornato</span>
              </div>
            </div>
          </Reveal>
        </section>

        {/* ══ CONTACTS ══ */}
        <section id="contatti" className="page-pad" style={{ padding: "0 3rem 5rem" }}>
          <Reveal>
            <div
              className="contacts-box"
              style={{
                background: "var(--white)",
                border: "1px solid rgba(8,16,42,.08)",
                borderRadius: "var(--astra-radius)",
                padding: "5rem 4rem",
                boxShadow: "0 4px 40px rgba(8,16,42,.04)",
              }}
            >
              <div className="contacts-inner-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5rem", alignItems: "start" }}>
                <div>
                  <p className="eyebrow">Contatti</p>
                  <h2 className="display" style={{ fontSize: "clamp(2.4rem,4.2vw,3.6rem)", fontWeight: 700, lineHeight: 1.08, color: "var(--ink)", letterSpacing: "-.02em" }}>
                    Restiamo<br />
                    <span style={{ color: "var(--ink-soft)" }}>in contatto</span>
                  </h2>
                  <p style={{ fontSize: "1rem", lineHeight: 1.85, color: "var(--mist)", marginTop: "1.4rem", fontWeight: 400 }}>
                    Per informazioni, collaborazioni o domande, puoi contattarci
                    tramite i nostri riferimenti ufficiali.
                  </p>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  {[
                    { label: "Email", href: "mailto:info@astrasanraffaele.it", text: "info@astrasanraffaele.it" },
                    { label: "Numero business", href: "tel:+393501937413", text: "+39 350 193 7413" },
                  ].map(({ label, href, text }) => (
                    <div key={label} className="contact-card">
                      <div style={{ fontSize: ".65rem", fontWeight: 700, letterSpacing: ".2em", textTransform: "uppercase", color: "var(--ink-soft)", marginBottom: ".6rem", opacity: .86 }}>{label}</div>
                      <a href={href} className="contact-link" style={{ fontSize: "1rem" }}>{text}</a>
                    </div>
                  ))}
                  <div className="contact-card">
                    <div style={{ fontSize: ".65rem", fontWeight: 700, letterSpacing: ".2em", textTransform: "uppercase", color: "var(--ink-soft)", marginBottom: ".6rem", opacity: .86 }}>Social</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: ".5rem" }}>
                      <a href="https://www.instagram.com/astrasanraffaele" target="_blank" rel="noopener noreferrer" className="contact-link" style={{ fontSize: "1rem" }}>Instagram</a>
                      <a href="https://wa.me/393501937413" target="_blank" rel="noopener noreferrer" className="contact-link" style={{ fontSize: "1rem" }}>WhatsApp</a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>
    </>
  );
}
