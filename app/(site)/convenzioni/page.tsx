"use client";

import Link from "next/link";
import { useMemo, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const categoryColors: Record<string, { bg: string; text: string; dot: string }> = {
  default: { bg: "rgba(8,16,42,.06)", text: "#2E4080", dot: "#2E4080" },
  trasporti: { bg: "rgba(16,107,60,.08)", text: "#0a6638", dot: "#0a6638" },
  sport: { bg: "rgba(107,16,16,.08)", text: "#8b1111", dot: "#c0392b" },
  tech: { bg: "rgba(14,31,107,.08)", text: "#0E1F6B", dot: "#1A3399" },
  bar_e_ristoranti: { bg: "rgba(120,16,107,.08)", text: "#7a0f70", dot: "#9b12a0" },
};

function normalizeCategoryKey(cat: string | null | undefined) {
  return cat?.trim().toLowerCase().replace(/[\s-]+/g, "_") as keyof typeof categoryColors;
}

function formatCategoryLabel(cat: string | null | undefined) {
  return cat?.replace(/[_-]+/g, " ") ?? "";
}

function getCategoryStyle(cat: string | null | undefined) {
  const key = normalizeCategoryKey(cat);
  return categoryColors[key] ?? categoryColors.default;
}

type GeneralConvention = {
  id: number;
  titolo: string | null;
  partner: string | null;
  descrizione: string | null;
  vantaggio: string | null;
  categoria: string | null;
  link: string | null;
  ordine: number | null;
  attiva: boolean | null;
  convenzione_libri: boolean | null;
  is_book_convention: boolean | null;
};

function BookConventionsEntryCard() {
  return (
    <Link
      href="/convenzioni-libri"
      className="conv-card conv-card-books"
      aria-label="Vai alla sezione Convenzioni Libri"
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: ".4rem",
        }}
      >
        <span
          style={{
            fontSize: ".68rem",
            fontWeight: 700,
            letterSpacing: ".06em",
            textTransform: "uppercase",
            background: "rgba(7,26,82,.55)",
            color: "#fff",
            border: "1px solid rgba(255,255,255,.2)",
            padding: ".32rem .75rem",
            borderRadius: "var(--astra-radius)",
          }}
        >
          Sezione dedicata
        </span>

        <span
          aria-hidden="true"
          style={{
            width: 44,
            height: 44,
            borderRadius: "var(--astra-radius)",
            background: "rgba(7,26,82,.55)",
            border: "1px solid rgba(255,255,255,.2)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            flexShrink: 0,
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path
              d="M4.5 5.75A2.75 2.75 0 0 1 7.25 3H11a2 2 0 0 1 2 2v15a2.5 2.5 0 0 0-2.5-2.5H4.5V5.75Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M19.5 5.75A2.75 2.75 0 0 0 16.75 3H15a2 2 0 0 0-2 2v15a2.5 2.5 0 0 1 2.5-2.5h4V5.75Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>

      <h2
        style={{
          fontSize: "1.12rem",
          fontWeight: 700,
          letterSpacing: "-.01em",
          color: "#fff",
          lineHeight: 1.3,
          marginTop: ".2rem",
        }}
      >
        Convenzioni Libri
      </h2>

      <p style={{ fontSize: ".85rem", fontWeight: 600, color: "#CDEEFF", margin: 0 }}>
        Catalogo riservato agli studenti ASTRA
      </p>

      <p
        style={{
          fontSize: ".88rem",
          color: "#fff",
          lineHeight: 1.65,
          marginTop: ".4rem",
          flex: 1,
        }}
      >
        Consulta libri singoli e bundle disponibili, suddivisi per area di studio e anno di corso.
      </p>

      <div
        style={{
          marginTop: "auto",
          paddingTop: ".8rem",
          borderTop: "1px solid rgba(255,255,255,.16)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: ".8rem",
        }}
      >
        <span style={{ fontSize: ".82rem", fontWeight: 700, color: "#fff" }}>
          Vai alle Convenzioni Libri
        </span>
        <span className="book-card-arrow" aria-hidden="true">
          →
        </span>
      </div>
    </Link>
  );
}

function SkeletonCard() {
  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid rgba(8,16,42,.06)",
        borderRadius: "var(--astra-radius)",
        padding: "1.6rem",
        display: "flex",
        flexDirection: "column",
        gap: "1rem",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div
          style={{
            width: 80,
            height: 26,
            borderRadius: "var(--astra-radius)",
            background: "rgba(8,16,42,.06)",
            animation: "sk 1.4s ease infinite",
          }}
        />
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "var(--astra-radius)",
            background: "rgba(8,16,42,.06)",
            animation: "sk 1.4s ease infinite",
          }}
        />
      </div>
      <div
        style={{
          width: "70%",
          height: 20,
          borderRadius: "var(--astra-radius)",
          background: "rgba(8,16,42,.06)",
          animation: "sk 1.4s ease infinite",
        }}
      />
      <div
        style={{
          width: "45%",
          height: 16,
          borderRadius: "var(--astra-radius)",
          background: "rgba(8,16,42,.06)",
          animation: "sk 1.4s ease infinite",
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div
          style={{
            width: "100%",
            height: 12,
            borderRadius: "var(--astra-radius)",
            background: "rgba(8,16,42,.05)",
            animation: "sk 1.4s ease infinite",
          }}
        />
        <div
          style={{
            width: "80%",
            height: 12,
            borderRadius: "var(--astra-radius)",
            background: "rgba(8,16,42,.05)",
            animation: "sk 1.4s ease infinite",
          }}
        />
      </div>
      <div
        style={{
          marginTop: "auto",
          height: 56,
          borderRadius: "var(--astra-radius)",
          background: "rgba(8,16,42,.04)",
          animation: "sk 1.4s ease infinite",
        }}
      />
    </div>
  );
}

export default function ConvenzioniPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [convenzioni, setConvenzioni] = useState<GeneralConvention[]>([]);
  const [loadError, setLoadError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setLoadError("");

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        router.replace("/login?next=/convenzioni");
        return;
      }

      const { data, error } = await supabase
        .from("convenzioni")
        .select(
          "id, titolo, partner, descrizione, vantaggio, categoria, link, ordine, attiva, convenzione_libri, is_book_convention"
        )
        .order("ordine", { ascending: true });

      if (!active) return;

      if (error) {
        setLoadError("Non è stato possibile caricare le altre convenzioni. Riprova tra poco.");
        setLoading(false);
        return;
      }

      const generalConventions = ((data ?? []) as GeneralConvention[]).filter(
        (convention) =>
          convention.attiva !== false &&
          convention.convenzione_libri !== true &&
          convention.is_book_convention !== true &&
          normalizeCategoryKey(convention.categoria) !== "libri_e_materiale_didattico"
      );

      setConvenzioni(generalConventions);
      setLoading(false);
    }

    void load();

    return () => {
      active = false;
    };
  }, [supabase, router]);

  const categories = useMemo(() => {
    const cats = [
      ...new Set(
        convenzioni
          .map((convention) => convention.categoria)
          .filter((category): category is string => Boolean(category))
      ),
    ];
    return cats.sort();
  }, [convenzioni]);

  const filtered = useMemo(() => {
    return convenzioni.filter((convention) => {
      const query = searchTerm.trim().toLocaleLowerCase("it");

      const matchesSearch =
        !query ||
        convention.titolo?.toLocaleLowerCase("it").includes(query) ||
        convention.partner?.toLocaleLowerCase("it").includes(query) ||
        convention.categoria?.toLocaleLowerCase("it").includes(query) ||
        convention.descrizione?.toLocaleLowerCase("it").includes(query) ||
        convention.vantaggio?.toLocaleLowerCase("it").includes(query);

      const matchesCategory =
        !activeCategory || convention.categoria === activeCategory;

      return matchesSearch && matchesCategory;
    });
  }, [convenzioni, searchTerm, activeCategory]);

  return (
    <>
      <style>{`

        *, *::before, *::after {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }

        body {
          font-family: var(--astra-sans), sans-serif;
          background: #fff;
          color: #08102A;
          overflow-x: hidden;
        }

        @keyframes sk {
          0%, 100% { opacity: .5; }
          50% { opacity: 1; }
        }

        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }

        .conv-hero-eyebrow { animation: fadeUp .5s .1s cubic-bezier(.4,0,.2,1) both; }
        .conv-hero-h1 { animation: fadeUp .6s .25s cubic-bezier(.4,0,.2,1) both; }
        .conv-hero-sub { animation: fadeUp .6s .4s cubic-bezier(.4,0,.2,1) both; }
        .conv-search-wrap { animation: fadeUp .6s .5s cubic-bezier(.4,0,.2,1) both; }

        .conv-search:focus {
          border-color: rgba(46,64,128,.4) !important;
          box-shadow: 0 0 0 4px rgba(46,64,128,.08) !important;
          outline: none;
        }

        .cat-pill {
          border: 1px solid rgba(8,16,42,.12);
          background: #fff;
          border-radius: var(--astra-radius);
          padding: .45rem 1.1rem;
          font-size: .8rem;
          font-weight: 600;
          color: #5b6271;
          cursor: pointer;
          transition: background .18s, color .18s, border-color .18s;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .cat-pill:hover {
          background: rgba(8,16,42,.05);
          color: #08102A;
          border-color: rgba(8,16,42,.22);
        }

        .cat-pill.active {
          background: #08102A;
          color: #fff;
          border-color: #08102A;
        }

        .conv-card {
          background: #fff;
          border: 1px solid rgba(8,16,42,.07);
          border-radius: var(--astra-radius);
          padding: 1.6rem;
          display: flex;
          flex-direction: column;
          gap: .5rem;
          transition: transform .28s cubic-bezier(.4,0,.2,1), box-shadow .28s, border-color .28s;
          box-shadow: none;
        }

        .conv-card:hover {
          transform: translateY(-5px);
          box-shadow: none;
          border-color: rgba(8,16,42,.12);
        }

        .conv-card-books {
          position: relative;
          isolation: isolate;
          overflow: hidden;
          color: #fff;
          text-decoration: none;
          border-color: rgba(255,255,255,.24);
          background:
            radial-gradient(circle at 86% 8%, rgba(82,214,255,.35) 0%, rgba(82,214,255,0) 42%),
            linear-gradient(135deg, #071A52 0%, #1246A3 62%, #076C99 100%);
          box-shadow: none;
        }

        .conv-card-books:hover {
          border-color: rgba(255,255,255,.42);
          box-shadow: none;
        }

        .conv-card-books:focus-visible {
          outline: 3px solid #071A52;
          outline-offset: 3px;
        }

        .book-card-arrow {
          width: 32px;
          height: 32px;
          border-radius: var(--astra-radius);
          background: rgba(255,255,255,.15);
          border: 1px solid rgba(255,255,255,.2);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex: 0 0 32px;
          font-size: 1rem;
          transition: transform .18s ease, background .18s ease;
        }

        .conv-card-books:hover .book-card-arrow {
          transform: translateX(3px);
          background: rgba(255,255,255,.22);
        }

        .conv-grid-state {
          grid-column: 1 / -1;
        }

        .card-cta:hover {
          background: rgba(8,16,42,.04) !important;
          border-color: rgba(8,16,42,.25) !important;
        }

        .empty-state {
          text-align: center;
          padding: 5rem 2rem;
          color: #5b6271;
        }

        @media (max-width: 700px) {
          .conv-page-content {
            padding-left: 1.25rem !important;
            padding-right: 1.25rem !important;
          }

          .conv-hero {
            padding: 8rem 1.25rem 2.5rem !important;
          }

          .conv-grid {
            grid-template-columns: 1fr !important;
          }

        }
      `}</style>

      <main
        style={{
          minHeight: "100vh",
          background: "#fff",
          fontFamily: "var(--astra-sans), sans-serif",
          color: "#08102A",
        }}
      >
        <section
          className="conv-hero"
          style={{ maxWidth: 1100, margin: "0 auto", padding: "9rem 3rem 3rem" }}
        >
          <p
            className="conv-hero-eyebrow"
            style={{
              fontSize: ".68rem",
              fontWeight: 700,
              letterSpacing: ".22em",
              textTransform: "uppercase",
              color: "#2E4080",
              marginBottom: "1.2rem",
            }}
          >
            Convenzioni
          </p>

          <h1
            className="conv-hero-h1"
            style={{
              fontFamily: "var(--astra-sans), sans-serif",
              fontSize: "var(--astra-title)",
              fontWeight: 700,
              lineHeight: 0.98,
              letterSpacing: "-.025em",
              color: "#08102A",
              marginBottom: "1.4rem",
            }}
          >
            Vantaggi per
            <br />
            <span style={{ color: "#2E4080" }}>la community.</span>
          </h1>

          <p
            className="conv-hero-sub"
            style={{
              fontSize: "1rem",
              color: "#5b6271",
              maxWidth: 760,
              lineHeight: 1.75,
              fontWeight: 400,
            }}
          >
            Scopri tutte le convenzioni attive per gli studenti ASTRA: servizi, opportunità e sconti esclusivi.
            <br />
            <span style={{ color: "#08102A", fontWeight: 600 }}>
              Mostra la tua ASTRA Card
            </span>{" "}
            nei locali convenzionati, direttamente dal wallet nella sezione “Il mio profilo”, oppure utilizza i{" "}
            <span style={{ color: "#2E4080", fontWeight: 700 }}>
              codici sconto dedicati
            </span>{" "}
            per accedere alle offerte online.
          </p>

          {!loading && convenzioni.length > 0 && (
            <div style={{ display: "flex", gap: "2.5rem", marginTop: "2.5rem", flexWrap: "wrap" }}>
              {[
                [String(convenzioni.length), "Convenzioni partner attive"],
                [String(categories.length), "Categorie"],
              ].map(([n, l]) => (
                <div key={l} style={{ display: "flex", flexDirection: "column", gap: ".2rem" }}>
                  <span
                    style={{
                      fontFamily: "var(--astra-sans), sans-serif",
                      fontSize: "3rem",
                      fontWeight: 700,
                      color: "#08102A",
                      lineHeight: 1,
                      letterSpacing: "-.04em",
                    }}
                  >
                    {n}
                  </span>
                  <span
                    style={{
                      fontSize: ".68rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: ".18em",
                      color: "#5b6271",
                    }}
                  >
                    {l}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div
          className="conv-search-wrap conv-page-content"
          style={{ maxWidth: 1100, margin: "0 auto", padding: "0 3rem 1.5rem" }}
        >
          <div style={{ position: "relative", marginBottom: "1rem" }}>
            <svg
              width="17"
              height="17"
              viewBox="0 0 17 17"
              fill="none"
              style={{
                position: "absolute",
                left: "1.1rem",
                top: "50%",
                transform: "translateY(-50%)",
                pointerEvents: "none",
                color: "#5b6271",
              }}
            >
              <circle cx="7.5" cy="7.5" r="5" stroke="currentColor" strokeWidth="1.6" />
              <path
                d="M11.5 11.5L15 15"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>

            <input
              className="conv-search"
              type="search"
              aria-label="Cerca convenzioni, partner o categorie"
              placeholder="Cerca convenzioni, partner, categorie..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: "100%",
                padding: ".9rem 1.2rem .9rem 2.8rem",
                borderRadius: "var(--astra-radius)",
                border: "1px solid rgba(8,16,42,.1)",
                background: "#fff",
                fontSize: ".93rem",
                color: "#08102A",
                boxShadow: "none",
                transition: "border-color .18s, box-shadow .18s",
              }}
            />

            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                style={{
                  position: "absolute",
                  right: "1rem",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "rgba(8,16,42,.08)",
                  border: "none",
                  borderRadius: "50%",
                  width: 22,
                  height: 22,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#5b6271",
                  fontSize: ".7rem",
                }}
              >
                ✕
              </button>
            )}
          </div>

          {categories.length > 0 && (
            <div style={{ display: "flex", gap: ".6rem", flexWrap: "wrap" }}>
              <button
                className={`cat-pill${activeCategory === null ? " active" : ""}`}
                onClick={() => setActiveCategory(null)}
              >
                Tutte
              </button>

              {categories.map((cat) => {
                const catStyle = getCategoryStyle(cat);
                const isActive = activeCategory === cat;

                return (
                  <button
                    key={cat}
                    className="cat-pill"
                    onClick={() => setActiveCategory(isActive ? null : cat)}
                    style={
                      isActive
                        ? {
                          background: catStyle.text,
                          color: "#fff",
                          borderColor: catStyle.text,
                        }
                        : {}
                    }
                  >
                    {formatCategoryLabel(cat)}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!loading && searchTerm && (
          <div
            className="conv-page-content"
            style={{ maxWidth: 1100, margin: "0 auto", padding: "0 3rem .75rem" }}
          >
            <p style={{ fontSize: ".82rem", color: "#5b6271", fontWeight: 500 }}>
              {filtered.length === 0
                ? "Nessuna convenzione partner trovata"
                : `${filtered.length} ${
                  filtered.length > 1
                    ? "convenzioni partner trovate"
                    : "convenzione partner trovata"
                }`}{" "}
              per &quot;{searchTerm}&quot;
            </p>
          </div>
        )}

        <section
          className="conv-page-content"
          style={{ maxWidth: 1100, margin: "0 auto", padding: "0 3rem 6rem" }}
        >
          <div
            className="conv-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill,minmax(280px,1fr))",
              gap: "1.25rem",
            }}
          >
            <BookConventionsEntryCard />

            {loadError ? (
              <div className="empty-state conv-grid-state">
                <p
                  style={{
                    fontWeight: 600,
                    fontSize: "1.05rem",
                    color: "#8B1D1D",
                    marginBottom: ".5rem",
                  }}
                >
                  {loadError}
                </p>
              </div>
            ) : loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))
            ) : filtered.length === 0 ? (
              <div className="empty-state conv-grid-state">
                <div style={{ fontSize: "2.5rem", marginBottom: "1rem" }}>🔍</div>
                <p
                  style={{
                    fontWeight: 600,
                    fontSize: "1.1rem",
                    color: "#08102A",
                    marginBottom: ".5rem",
                  }}
                >
                  Nessun’altra convenzione trovata
                </p>
                <p style={{ fontSize: ".9rem" }}>
                  Prova a cambiare i filtri o la ricerca. La sezione Convenzioni Libri resta sempre disponibile.
                </p>
              </div>
            ) : (
              filtered.map((c) => {
                const catStyle = getCategoryStyle(c.categoria);
                const initials = c.partner?.slice(0, 2).toUpperCase() ?? "??";

                return (
                  <div key={c.id} className="conv-card">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        marginBottom: ".4rem",
                      }}
                    >
                      <span
                        style={{
                          fontSize: ".68rem",
                          fontWeight: 700,
                          letterSpacing: ".06em",
                          textTransform: "uppercase",
                          background: catStyle.bg,
                          color: catStyle.text,
                          padding: ".32rem .75rem",
                          borderRadius: "var(--astra-radius)",
                        }}
                      >
                        {formatCategoryLabel(c.categoria)}
                      </span>

                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: "var(--astra-radius)",
                          background: "linear-gradient(135deg, #e8edfb 0%, #c8d4f5 100%)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 800,
                          fontSize: ".82rem",
                          color: "#0E1F6B",
                          flexShrink: 0,
                          letterSpacing: ".02em",
                        }}
                      >
                        {initials}
                      </div>
                    </div>

                    <h2
                      style={{
                        fontSize: "1.05rem",
                        fontWeight: 700,
                        letterSpacing: "-.01em",
                        color: "#08102A",
                        lineHeight: 1.3,
                        marginTop: ".2rem",
                      }}
                    >
                      {c.titolo}
                    </h2>

                    <p style={{ fontSize: ".85rem", fontWeight: 600, color: "#2E4080", margin: 0 }}>
                      {c.partner}
                    </p>

                    {c.descrizione && (
                      <p
                        style={{
                          fontSize: ".88rem",
                          color: "#5b6271",
                          lineHeight: 1.65,
                          marginTop: ".4rem",
                          flex: 1,
                        }}
                      >
                        {c.descrizione}
                      </p>
                    )}

                    {c.vantaggio && (
                      <div
                        style={{
                          marginTop: "auto",
                          paddingTop: ".8rem",
                          borderTop: "1px solid rgba(8,16,42,.06)",
                          display: "flex",
                          alignItems: "flex-start",
                          gap: ".75rem",
                        }}
                      >
                        <div
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: catStyle.dot,
                            flexShrink: 0,
                            marginTop: ".35rem",
                          }}
                        />
                        <div>
                          <p
                            style={{
                              fontSize: ".65rem",
                              fontWeight: 700,
                              textTransform: "uppercase",
                              letterSpacing: ".15em",
                              color: "#5b6271",
                              marginBottom: ".25rem",
                            }}
                          >
                            Vantaggio
                          </p>
                          <p
                            style={{
                              fontSize: ".9rem",
                              fontWeight: 700,
                              color: "#08102A",
                              lineHeight: 1.4,
                            }}
                          >
                            {c.vantaggio}
                          </p>
                        </div>
                      </div>
                    )}

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: ".6rem",
                        marginTop: ".8rem",
                      }}
                    >
                      {c.link && c.link !== "#" && (
                        <a
                          href={c.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="card-cta"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            fontSize: ".84rem",
                            fontWeight: 600,
                            color: "#08102A",
                            textDecoration: "none",
                            border: "1px solid rgba(8,16,42,.12)",
                            borderRadius: "var(--astra-radius)",
                            padding: ".5rem 1.1rem",
                            transition: "background .18s, border-color .18s",
                            width: "fit-content",
                          }}
                        >
                          Scopri di più
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path
                              d="M2.5 6H9.5M6.5 3L9.5 6L6.5 9"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>
    </>
  );
}
