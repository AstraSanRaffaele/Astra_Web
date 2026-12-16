import { getAdminAccess } from "./_lib/access";
import { ADMIN_SECTIONS, hasAdminPermission } from "./_lib/permissions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isCalendarUsageOwner } from "@/app/(site)/profile/calendario-universita/_lib/feed-usage-owner";

type DashboardStats = {
  totalUsers: number;
  totalAdmins: number;
  medicinaUsers: number;
  psicologiaUsers: number;
  filosofiaUsers: number;
};

const EMPTY_STATS: DashboardStats = {
  totalUsers: 0,
  totalAdmins: 0,
  medicinaUsers: 0,
  psicologiaUsers: 0,
  filosofiaUsers: 0,
};

export const metadata = { title: "Pannello amministratore | ASTRA Admin" };

export default async function AdminPage() {
  const access = await getAdminAccess();
  if (!access) redirect("/profile");
  const user = access.user;
  const supabase = await createClient();

  let stats: DashboardStats = EMPTY_STATS;
  let error = "";

  if (hasAdminPermission(access, "utenti")) try {
    const countResults = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin"),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("facolta", "medicina"),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("facolta", "psicologia"),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("facolta", "filosofia"),
    ]);

    if (countResults.some(({ count, error: countError }) => countError || count === null)) {
      throw new Error("Profile count failed");
    }

    stats = {
      totalUsers: countResults[0].count ?? 0,
      totalAdmins: countResults[1].count ?? 0,
      medicinaUsers: countResults[2].count ?? 0,
      psicologiaUsers: countResults[3].count ?? 0,
      filosofiaUsers: countResults[4].count ?? 0,
    };
  } catch {
    stats = EMPTY_STATS;
    error = "Impossibile caricare i dati amministrativi.";
  }

  return (
    <main className="admin-page">

      <div className="admin-shell">
        <section className="hero">
          <div className="heroText">
            <span className="section-tag">Pannello amministratore</span>
            <h1 className="admin-title">
              Panoramica
            </h1>
            <p className="admin-subtitle">
              Accedi alle sezioni della piattaforma ASTRA che ti sono state assegnate.
            </p>
          </div>
        </section>

        {error ? <div className="message error">{error}</div> : null}

        {hasAdminPermission(access, "utenti") && (
        <section className="statsGrid mobile-hide">
          <div className="statCard">
            <span className="statLabel">Utenti totali</span>
            <strong className="statValue">{stats.totalUsers}</strong>
          </div>

          <div className="statCard">
            <span className="statLabel">Admin</span>
            <strong className="statValue">{stats.totalAdmins}</strong>
          </div>

          <div className="statCard">
            <span className="statLabel">Medicina</span>
            <strong className="statValue">{stats.medicinaUsers}</strong>
          </div>

          <div className="statCard">
            <span className="statLabel">Psicologia</span>
            <strong className="statValue">{stats.psicologiaUsers}</strong>
          </div>

          <div className="statCard">
            <span className="statLabel">Filosofia</span>
            <strong className="statValue">{stats.filosofiaUsers}</strong>
          </div>
        </section>
        )}

        <section className="contentGrid">
          <div className="mainColumn">
            <div className="card">
              <div className="sectionHead">
                <span className="section-tag">Accesso rapido</span>
                <h2 className="sectionTitle">Strumenti admin</h2>
              </div>

              <nav className="adminMenu" aria-label="Strumenti amministratore">
                {ADMIN_SECTIONS.filter(section => hasAdminPermission(access, section.id)).map((section, index) => (
                  <Link key={section.id} href={section.href} className="adminMenuItem">
                    <span className="adminMenuIcon">{String(index + 1).padStart(2, "0")}</span>
                    <span className="adminMenuText"><strong>{section.label}</strong><small>{section.description}</small></span>
                    <span className="adminMenuArrow">→</span>
                  </Link>
                ))}
                {access.permissions.length === 0 && (
                  <p className="admin-subtitle">Non hai ancora sezioni abilitate. Edoardo o Flavio possono assegnarti gli accessi dalla lista utenti.</p>
                )}

                {isCalendarUsageOwner(user) && <Link href="/admin/calendari-docenti" className="adminMenuItem">
                  <span className="adminMenuIcon">08</span>
                  <span className="adminMenuText">
                    <strong>Calendari docenti</strong>
                    <small>Ricerca docenti, corsi e abbonamenti</small>
                  </span>
                  <span className="adminMenuArrow">→</span>
                </Link>}
                {isCalendarUsageOwner(user) && <Link href="/admin/accessi-calendario" className="adminMenuItem">
                  <span className="adminMenuIcon">09</span>
                  <span className="adminMenuText">
                    <strong>Accessi calendario</strong>
                    <small>Consulta le richieste ricevute dai link personali</small>
                  </span>
                  <span className="adminMenuArrow">→</span>
                </Link>}

              </nav>
            </div>
          </div>
        </section>
      </div>
      <style>{styles}</style>
    </main>
  );
}

const styles = `
  .admin-shell { max-width: 1160px; margin: auto; }
  .admin-shell .hero, .admin-shell .sectionHead { margin-bottom: 1.5rem; }
  .admin-shell .section-tag { display: block; margin-bottom: .6rem; font-size: .73rem; font-weight: 650; color: var(--astra-muted); }
  .admin-shell .admin-subtitle { font-size: .92rem; color: var(--astra-muted); line-height: 1.55; margin: .65rem 0 0; }
  .admin-shell .message { color: #962a39; padding-block: 1rem; }
  .admin-shell .statsGrid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(min(150px,100%),1fr));
    gap: 1px; border: 1px solid var(--astra-line); border-radius: var(--astra-radius);
    background: var(--astra-line); margin-bottom: 2rem; overflow: hidden;
  }
  .admin-shell .statCard { padding: 1.1rem 1.4rem; display: grid; gap: .45rem; background: white; }
  .admin-shell .statLabel { font-size: .8rem; color: var(--astra-muted); font-weight: 550; }
  .admin-shell .statValue { font-size: 1.55rem; font-variant-numeric: tabular-nums; letter-spacing: -.04em; }
  .admin-shell .sectionTitle { font-size: 1.25rem; letter-spacing: -.04em; }
  .admin-shell .card { padding: 1.4rem; background: white; border: 1px solid var(--astra-line); border-radius: var(--astra-radius); }
  .adminMenuItem { display: flex; align-items: center; gap: 1rem; border-top: 1px solid var(--astra-line); padding: 1rem .5rem; color: inherit; text-decoration: none; }
  .adminMenuItem:hover { background: var(--astra-canvas); }
  .adminMenuIcon { color: var(--astra-muted); font-size: .8rem; }
  .adminMenuText { display: grid; flex: 1; gap: .25rem; font-size: .95rem; }
  .adminMenuText small { font-size: .83rem; color: var(--astra-muted); }
  .adminMenuArrow { color: var(--astra-blue); }
  @media (max-width: 640px) {
    .admin-shell .statsGrid { grid-template-columns: 1fr 1fr; }
    .admin-shell .statCard:first-child { grid-column: 1/-1; }
    .admin-shell .card { padding: 1rem; }
  }
`;
