"use client";

import { useState } from "react";
import { ArrowDownToLine, ArrowUpRight, ChevronDown, FolderOpen, SlidersHorizontal } from "lucide-react";
import BookLibraryEntry, { type LibraryProduct } from "./book-library-entry";
import Link from "next/link";
import { bookStoreIsOpen, type BookStoreCollection, type BookDeliveryPolicy } from "@/lib/book-convention";
import styles from "./book-store-control.module.css";

type Product = LibraryProduct & { id?: number | null };

export default function BookStoreControl({ store, products, onSaved }: {
  store: BookStoreCollection;
  products: Product[];
  onSaved: () => Promise<void>;
}) {
  const open = bookStoreIsOpen(store);
  const [picked, setPicked] = useState(store.book_ids);
  const [policy, setPolicy] = useState(store.policy);
  const [confirmClose, setConfirmClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedIds = products.flatMap(p => p.id != null && picked.includes(p.id) ? [p.id] : []);

  async function save(operation: "open" | "update" | "close") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/book-convention", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "manage_store", operation, id: store.id,
          revision: store.revision, policy, book_ids: selectedIds }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Salvataggio non riuscito.");
      await onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Salvataggio non riuscito.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className={styles.panel}>
      <summary className={styles.summary}>
        <SlidersHorizontal aria-hidden="true" />
        <span>Gestisci pagina pubblica</span>
        <span className={styles.status} data-open={open}>{open ? "Ordini aperti" : "Ordini chiusi"}</span>
        <ChevronDown className={styles.chevron} aria-hidden="true" />
      </summary>
      <div className={styles.settings}>
        <fieldset disabled={busy}>
          <legend>Libri e bundle da mostrare</legend>
          {products.length ? (
            <ul className={styles.picker}>
              {products.map(product => {
                const id = product.id;
                if (id == null) return null;
                return (
                  <li key={id}>
                    <label>
                      <input type="checkbox" checked={picked.includes(id)} onChange={event => {
                        const checked = event.target.checked;
                        setPicked(current => checked ? [...current, id] : current.filter(value => value !== id));
                      }} />
                      <BookLibraryEntry product={product} />
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : <p>Aggiungi un prodotto attivo alla Libreria per aprire la raccolta.</p>}
        </fieldset>
        <label className={styles.delivery}>Consegna
          <select value={policy} disabled={busy} onChange={event => setPolicy(event.target.value as BookDeliveryPolicy)}>
            <option value="university">Solo ritiro in università</option>
            <option value="home">Solo consegna a domicilio</option>
            <option value="choice">A scelta dello studente</option>
          </select>
        </label>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} disabled={busy || !selectedIds.length} onClick={() => void save(open ? "update" : "open")}>
            {open ? "Salva modifiche alla raccolta" : "Apri raccolta e attiva la pagina"}
          </button>
          {open && <button type="button" disabled={busy} aria-expanded={confirmClose} onClick={() => setConfirmClose(!confirmClose)}>Chiudi raccolta</button>}
          <Link href="/convenzioni-libri">Vedi pagina studenti <ArrowUpRight aria-hidden="true" /></Link>
        </div>
        {confirmClose && <div className={styles.confirm}>
          <p>Chiudere gli ordini e mostrare la pagina di attesa?</p>
          <div className={styles.actions}>
            <button type="button" disabled={busy} onClick={() => void save("close")}>Sì, spegni la pagina</button>
            <button type="button" disabled={busy} onClick={() => setConfirmClose(false)}>Annulla</button>
          </div>
        </div>}
        {error && <div role="alert" className={styles.actions}>{error} <button type="button" onClick={() => void onSaved()}>Ricarica</button></div>}
      </div>
    </details>
  );
}

export function BookStoreExports({ periods }: { periods: { id: string; label: string }[] }) {
  return (
    <details className={styles.panel}>
      <summary className={styles.summary}>
        <FolderOpen aria-hidden="true" />
        <span>Ordini ed esportazioni per raccolta</span>
        <ChevronDown className={styles.chevron} aria-hidden="true" />
      </summary>
      {periods.length ? (
        <ul className={styles.exports}>
          {periods.map(period => {
            const href = `/admin/convenzione-libri?view=adesioni&round_id=${encodeURIComponent(period.id)}`;
            return (
              <li key={period.id}>
                <strong>{period.label}</strong>
                <div className={styles.actions}>
                  <Link href={href} aria-label={`Vedi ordini · ${period.label}`}>Vedi ordini <ArrowUpRight aria-hidden="true" /></Link>
                  <Link href={`${href}&download=csv`} prefetch={false} className={styles.download} aria-label={`Esporta CSV · ${period.label}`}>
                    <ArrowDownToLine aria-hidden="true" /> Esporta CSV
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className={styles.empty}>Nessuna raccolta disponibile.</p>}
    </details>
  );
}
