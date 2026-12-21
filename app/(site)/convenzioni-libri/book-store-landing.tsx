import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import BookConventionStyles from "./book-convention-styles";
import BookStarGame from "./book-star-game";
import styles from "./book-store-landing.module.css";

export default function BookStoreLanding({ children }: { children?: ReactNode }) {
  return (
    <>
      <BookConventionStyles />
      <main className={`book-page ${styles.landing}`}>
        <nav className={`book-shell ${styles.nav}`} aria-label="Navigazione della convenzione libri">
          <Link href="/convenzioni" className="book-back-link">
            <ArrowLeft size={14} aria-hidden="true" /> Tutte le convenzioni
          </Link>
          {children}
        </nav>

        <section className={styles.teaser} aria-labelledby="book-teaser-title">
          <div className={styles.content}>
            <p className={styles.kicker}>Convenzione libri</p>
            <h1 id="book-teaser-title">Prossima <em>uscita.</em></h1>
            <p className={styles.intro}>
              <strong>Gli ordini sono chiusi.</strong><br />
              Alla riapertura potrai ordinare qui i manuali a prezzo convenzionato.
            </p>
            <BookStarGame />
          </div>
          <div className={styles.contact}>
            <span>WhatsApp ASTRA</span>
            <a href="https://wa.me/393501937413" target="_blank" rel="noopener noreferrer"
              aria-label="Scrivi ad ASTRA su WhatsApp al +39 350 193 7413">
              +39 350 193 7413 <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </section>
      </main>
    </>
  );
}
