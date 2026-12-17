import AdminPageHeader from "./_components/admin-page-header";
import { getAdminAccess } from "./_lib/access";
import { ShieldCheck, Users } from "lucide-react";
import styles from "./page.module.css";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/admin-users-server";

type DashboardStats = {
  totalUsers: number;
  totalAdmins: number;
  medicinaUsers: number;
  psicologiaUsers: number;
  filosofiaUsers: number;
};

const number = new Intl.NumberFormat("it-IT", { useGrouping: true });
const percent = new Intl.NumberFormat("it-IT", { style: "percent", maximumFractionDigits: 1 });

export const metadata = { title: "Pannello amministratore | ASTRA Admin" };

export default async function AdminPage() {
  const access = await getAdminAccess();
  if (!access) redirect("/profile");

  return (
    <main>
      <div className={styles.overview}>
        <AdminPageHeader title="Panoramica" />
        <UserStatistics />
      </div>
    </main>
  );
}

async function UserStatistics() {
  let stats: DashboardStats;
  try {
    // All admins see the same totals. HEAD requests return counts without profile rows.
    const supabase = createAdminClient();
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
    return (
      <p role="alert" className={styles.error}>Impossibile caricare le statistiche degli utenti. Riprova tra poco.</p>
    );
  }

  const faculties = [
    { label: "Medicina", count: stats.medicinaUsers },
    { label: "Psicologia", count: stats.psicologiaUsers },
    { label: "Filosofia", count: stats.filosofiaUsers },
  ];
  const other = stats.totalUsers - faculties.reduce((sum, faculty) => sum + faculty.count, 0);
  if (other > 0) faculties.push({ label: "Altre o non indicate", count: other });

  return (
    <>
      <dl className={styles.totals}>
        <div>
          <dt><Users size={18} aria-hidden="true" /> Utenti totali</dt>
          <dd>{number.format(stats.totalUsers)}</dd>
        </div>
        <div>
          <dt><ShieldCheck size={18} aria-hidden="true" /> Amministratori</dt>
          <dd>{number.format(stats.totalAdmins)}</dd>
        </div>
      </dl>

      <section className={styles.panel} aria-labelledby="faculty-title">
        <h2 id="faculty-title">Utenti per facoltà</h2>
        {stats.totalUsers === 0 ? <p>Nessun utente da mostrare.</p> : (
          <dl className={styles.distribution}>
            {faculties.map(({ label, count }) => {
              const share = count / stats.totalUsers;
              return (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    <span className={styles.track} aria-hidden="true">
                      <span style={{ width: `${share * 100}%` }} />
                    </span>
                    <strong>{number.format(count)}</strong>
                    <span className={styles.percent}>{percent.format(share)}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </section>
    </>
  );
}
