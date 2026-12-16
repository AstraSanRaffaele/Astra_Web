"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ShieldCheck, ShoppingBag, ArrowRight, X } from "lucide-react";
import {
  BOOK_YEAR_LABELS,
  type BookBundleItem,
  type BookConventionCatalogBook,
  type BookYear,
} from "@/lib/book-convention";
import { BookCover } from "./book-cover";
import styles from "./order-summary.module.css";

function formatPrice(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";

  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

function getOriginalPrice(
  price: number | null | undefined,
  originalPrice: number | null | undefined
) {
  if (
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    typeof originalPrice !== "number" ||
    !Number.isFinite(originalPrice) ||
    originalPrice <= price
  ) {
    return null;
  }

  return originalPrice;
}

function BundleItemsSummary({ items }: { items: BookBundleItem[] | undefined }) {
  if (!items?.length) return null;

  const visibleItems = items.slice(0, 2);
  const remainingItems = items.length - visibleItems.length;

  return (
    <p className={styles.bundleSummary}>
      <strong>Include:</strong> {visibleItems.map((item) => item.title).join(", ")}
      {remainingItems > 0 ? ` e altri ${remainingItems}` : ""}
    </p>
  );
}

export default function OrderSummary({
  products,
  total,
  canAdhere,
  onRemove,
  onProceed,
}: {
  products: BookConventionCatalogBook[];
  total: number;
  canAdhere: boolean;
  onRemove: (productId: number, selectedYear: BookYear) => void;
  onProceed: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileContentId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const itemLabel = `${products.length} ${products.length === 1 ? "articolo" : "articoli"}`;
  const originalTotal = products.reduce((sum, product) => {
    const originalPrice = getOriginalPrice(product.price, product.original_price);
    return sum + (originalPrice ?? product.price ?? 0);
  }, 0);
  const totalSaving = Math.max(0, originalTotal - total);

  function closeCart() {
    setMobileOpen(false);
    requestAnimationFrame(() => toggleRef.current?.focus({ preventScroll: true }));
  }

  useEffect(() => {
    if (!mobileOpen) return;

    closeRef.current?.focus({ preventScroll: true });
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCart();
    };

    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  function proceed() {
    if (!mobileOpen) return onProceed();
    closeCart();
    requestAnimationFrame(onProceed);
  }

  return (
    <div className={styles.layout}>
      <div aria-hidden="true" className={styles.mobileSpacer} />

      <section
        aria-label="Carrello"
        className={`${styles.cart} ${mobileOpen ? styles.cartOpen : ""}`}
      >
        <div className={styles.panel}>
          <div className={styles.mobileBar}>
            <button
              type="button"
              onClick={() => setMobileOpen((current) => !current)}
              ref={toggleRef}
              aria-expanded={mobileOpen}
              aria-controls={mobileContentId}
              className={styles.mobileToggle}
            >
              <span className={styles.mobileIcon}>
                <ShoppingBag size={17} aria-hidden="true" />
                {products.length > 0 ? (
                  <span className={styles.counter}>{products.length}</span>
                ) : null}
              </span>

              <span className={styles.mobileCopy}>
                <strong>Il tuo carrello</strong>
                <span aria-live="polite">{itemLabel}</span>
              </span>

              <span className={styles.mobileTotal}>
                <strong>{formatPrice(total)}</strong>
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={styles.chevron}
                />
              </span>
            </button>

            <button type="button" className={styles.proceed} onClick={proceed} disabled={!canAdhere || !products.length}>
              Continua <ArrowRight size={16} />
            </button>
          </div>

          <div id={mobileContentId} className={styles.content}>
            <header className={styles.desktopHeader}>
              <span className={styles.headerIcon}>
                <ShoppingBag size={17} aria-hidden="true" />
              </span>
              <span>
                <strong>Il tuo carrello</strong>
                <small aria-live="polite">{itemLabel}</small>
              </span>
            </header>

            <div className={styles.mobileHead}>
              <p>Riepilogo selezione</p>
              <button
                type="button"
                ref={closeRef}
                onClick={closeCart}
                aria-label="Chiudi il carrello"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            {products.length === 0 ? (
              <div className={styles.empty}>
                <ShoppingBag size={22} aria-hidden="true" />
                <strong>Il carrello è vuoto</strong>
                <p>Scegli una proposta disponibile per aggiungerla al riepilogo.</p>
              </div>
            ) : (
              <div className={styles.list} tabIndex={0}>
                {products.map((product) => {
                  const originalPrice = getOriginalPrice(
                    product.price,
                    product.original_price
                  );
                  const saving = originalPrice
                    ? originalPrice - (product.price ?? 0)
                    : 0;

                  return (
                    <article
                      key={`${product.id}:${product.reference_year}`}
                      className={styles.item}
                    >
                      <div className={styles.itemTop}>
                        <BookCover product={product} />
                        <div className={styles.itemCopy}>
                          <h3>{product.title}</h3>
                          <p className={styles.itemYear}>
                            {BOOK_YEAR_LABELS[product.reference_year]}
                          </p>
                          <BundleItemsSummary items={product.bundle_items} />
                        </div>

                        <div className={styles.itemPrice}>
                          {originalPrice ? (
                            <span>{formatPrice(originalPrice)}</span>
                          ) : null}
                          <strong>{formatPrice(product.price)}</strong>
                        </div>
                      </div>

                      <div className={styles.itemActions}>
                        {saving > 0 ? (
                          <span className={styles.saving}>
                            Risparmi {formatPrice(saving)}
                          </span>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onRemove(product.id, product.reference_year)
                          }
                          className={styles.remove}
                          aria-label={`Rimuovi ${product.title} per ${BOOK_YEAR_LABELS[
                            product.reference_year
                          ]} dal carrello`}
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <footer className={styles.footer}>
              <div className={styles.totalRow}>
                <div className={styles.totalCopy}>
                  {totalSaving > 0 && <>
                    <span>Prezzo di copertina</span><span>{formatPrice(originalTotal)}</span>
                    <small>Risparmio ASTRA</small><small>− {formatPrice(totalSaving)}</small>
                  </>}
                  <b>Totale</b>
                  <strong>{formatPrice(total)}</strong>
                </div>
                <p className={styles.serverNote}>
                  <ShieldCheck size={14} aria-hidden="true" />
                  <span>Prezzi verificati alla conferma</span>
                </p>
              </div>

              <button
                type="button"
                onClick={proceed}
                disabled={!canAdhere || products.length === 0}
                className={styles.proceed}
              >
                Continua con l’ordine <ArrowRight size={16} />
              </button>
            </footer>
          </div>
        </div>
      </section>
    </div>
  );
}
