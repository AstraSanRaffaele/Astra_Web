import { Spinner } from "@/components/ui/spinner";
import styles from "./page.module.css";

export default function AdminUsersLoading() {
  return (
    <main className={styles.page} aria-busy="true" aria-label="Caricamento utenti">
      <div className={styles.shell}>
        <header className={styles.hero}>
          <div className={styles.heroCopy}><h1>Utenti</h1></div>
          <p role="status"><Spinner aria-hidden /> Caricamento utenti…</p>
        </header>

        <section className={`${styles.toolbarCard} ${styles.loadingToolbar}`} aria-hidden="true">
          <span className={`${styles.skeleton} ${styles.loadingSearch}`} />
          <span className={`${styles.skeleton} ${styles.loadingAction}`} />
          <span className={`${styles.skeleton} ${styles.loadingAction}`} />
        </section>

        <section className={styles.resultsCard} aria-hidden="true">
          <div className={styles.loadingResultsHeader}>
            <span className={`${styles.skeleton} ${styles.loadingResultsTitle}`} />
          </div>
          <div className={styles.loadingRows}>
            {Array.from({ length: 6 }, (_, index) => (
              <div className={styles.loadingRow} key={index}>
                <span className={`${styles.skeleton} ${styles.loadingAvatar}`} />
                <span className={`${styles.skeleton} ${styles.loadingLine}`} />
                <span className={`${styles.skeleton} ${styles.loadingLineWide}`} />
                <span className={`${styles.skeleton} ${styles.loadingBadge}`} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
