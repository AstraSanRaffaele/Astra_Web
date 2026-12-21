"use client";

import { useState } from "react";
import Link from "next/link";
import { bookStoreIsOpen, type BookStoreCollection, type BookDeliveryPolicy } from "@/lib/book-convention";
import styles from "./book-store-control.module.css";

type Product = { id?: number | null; title: string; card_title?: string };

export default function BookStoreControl({ store, periods, products, onSaved }: {
  store: BookStoreCollection;
  periods: { id: string; label: string }[];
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
    <section className={styles.panel} aria-labelledby="book-page-control">
      <header><div><h2 id="book-page-control">Pagina libri</h2>
        <p>{open ? `Raccolta ${store.number} aperta agli ordini.` : "Gli studenti vedono la pagina di attesa."}</p>
      </div><span className={styles.status} data-open={open}>{open ? "ON" : "OFF"}</span></header>
      <fieldset disabled={busy}>
        <legend>Libri e bundle da mostrare</legend>
        {products.length ? <div className={styles.products}>{products.map(product => {
          const id = product.id;
          if (id == null) return null;
          return <label key={id}><input type="checkbox" checked={picked.includes(id)} onChange={event => {
            const checked = event.target.checked;
            setPicked(current => checked ? [...current, id] : current.filter(value => value !== id));
          }} />{product.card_title || product.title}</label>;
        })}</div> : <p>Aggiungi un prodotto alla libreria per aprire la raccolta.</p>}
      </fieldset>
      <label className={styles.delivery}>Consegna
        <select value={policy} disabled={busy} onChange={event => setPolicy(event.target.value as BookDeliveryPolicy)}>
          <option value="university">Solo ritiro in università</option>
          <option value="home">Solo consegna a domicilio</option>
          <option value="choice">A scelta dello studente</option>
        </select>
      </label>
      <div className={styles.actions}>
        <button type="button" disabled={busy || !selectedIds.length} onClick={() => void save(open ? "update" : "open")}>
          {open ? "Salva modifiche alla raccolta" : "Apri raccolta e attiva la pagina"}
        </button>
        {open && <button type="button" disabled={busy} onClick={() => setConfirmClose(!confirmClose)}>Chiudi raccolta</button>}
        <Link href="/convenzioni-libri">Vedi pagina studenti</Link>
      </div>
      {confirmClose && <div className={styles.confirm}><p>Chiudere gli ordini e mostrare la pagina di attesa?</p>
        <button type="button" disabled={busy} onClick={() => void save("close")}>Sì, spegni la pagina</button>{" "}
        <button type="button" disabled={busy} onClick={() => setConfirmClose(false)}>Annulla</button>
      </div>}
      <details>
        <summary>Ordini ed esportazioni per raccolta</summary>
        <ul>{periods.map(period => <li key={period.id}>{period.label} ·{" "}
          <Link href={`/admin/convenzione-libri?view=adesioni&round_id=${period.id}`}>Vedi ordini</Link>{" · "}
          <Link href={`/admin/convenzione-libri?view=adesioni&round_id=${period.id}&download=csv`}>Esporta CSV</Link>
        </li>)}</ul>
      </details>
      {error && <p role="alert">{error} <button type="button" onClick={() => void onSaved()}>Ricarica</button></p>}
    </section>
  );
}
