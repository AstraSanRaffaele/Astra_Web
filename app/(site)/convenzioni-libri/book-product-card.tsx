"use client";

import { useState } from "react";
import { SidePanel } from "@/components/ui/side-panel";
import { BookCover } from "./book-cover";
import { Check, Package, Plus } from "lucide-react";
import {
  BOOK_YEAR_LABELS,
  PRODUCT_TYPE_LABELS,
  type BookAvailabilityReason,
  type BookConventionCatalogBook,
  type BookYear,
} from "@/lib/book-convention";

const AVAILABILITY_LABELS: Record<Exclude<BookAvailabilityReason, null>, string> = {
  convention_inactive: "Convenzione chiusa",
  round_inactive: "Raccolta non aperta",
  not_in_round: "Non disponibile in questa raccolta",
  price_unavailable: "Prezzo non disponibile",
  already_adhered: "Adesione già inviata per questo anno",
};

function formatPrice(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";

  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

export default function BookProductCard({
  product,
  selectedYear,
  selected,
  selectionDisabled,
  onToggle,
}: {
  product: BookConventionCatalogBook;
  selectedYear: BookYear;
  selected: boolean;
  selectionDisabled: boolean;
  onToggle: (productId: number, selectedYear: BookYear) => void;
}) {
  const alreadyAdhered = product.adhered_years.includes(selectedYear);
  const unavailable = !product.is_available || alreadyAdhered;
  const disabled = unavailable || selectionDisabled;
  const isBundle = product.product_type === "bundle";
  const unavailableLabel = alreadyAdhered
    ? AVAILABILITY_LABELS.already_adhered
    : product.availability_reason
    ? AVAILABILITY_LABELS[product.availability_reason]
    : "Selezione non disponibile";
  const conventionPrice =
    typeof product.price === "number" && Number.isFinite(product.price)
      ? product.price
      : null;
  const originalPrice =
    typeof product.original_price === "number" &&
    Number.isFinite(product.original_price)
      ? product.original_price
      : null;
  const hasDiscount =
    originalPrice !== null &&
    conventionPrice !== null &&
    originalPrice > conventionPrice;
  const saving = hasDiscount ? originalPrice - conventionPrice : 0;

  const [open, setOpen] = useState(false);
  const action = () => { onToggle(product.id, selectedYear); setOpen(false); };
  const actionLabel = selected ? "Rimuovi dal carrello" : "Aggiungi al carrello";
  const price = (
    <div className="book-price">
      <strong>{formatPrice(conventionPrice)}</strong>
      {hasDiscount && <s>{formatPrice(originalPrice)}</s>}
      {hasDiscount && <small>Risparmi {formatPrice(saving)}</small>}
      {disabled && <span>{unavailableLabel}</span>}
    </div>
  );

  return (
    <article className="book-product-card" aria-labelledby={`book-product-${product.id}`}>
      <SidePanel
        open={open} onOpenChange={setOpen}
        title={product.card_title}
        description={`${BOOK_YEAR_LABELS[selectedYear]} · ${PRODUCT_TYPE_LABELS[product.product_type]}`}
        trigger={
          <button type="button" className="book-inspect" aria-label={`Dettagli di ${product.card_title}`}>
            <span className="book-product-media">
              <BookCover product={product} />
              {isBundle && <span className="book-pack"><Package size={13} /> {product.bundle_items.length} libri</span>}
            </span>
            <span id={`book-product-${product.id}`} className="book-name">{product.card_title}</span>
            <span className="book-meta">{product.isbn ? `ISBN ${product.isbn}` : PRODUCT_TYPE_LABELS[product.product_type]}</span>
          </button>
        }
        footer={<button className="book-order" disabled={disabled} onClick={action}>
          {disabled ? unavailableLabel : actionLabel}
        </button>}
      >
        <div className="book-detail">
          <div className="book-product-media"><BookCover product={product} /></div>
          {price}
          {product.isbn && <p>ISBN {product.isbn}</p>}
          {product.description && <p>{product.description}</p>}
          {isBundle && product.bundle_items.length > 0 && <>
            <h3>Nel pacchetto</h3>
            <ul>{product.bundle_items.map((item, index) => (
              <li key={index}>{item.title}{item.isbn && <small>ISBN {item.isbn}</small>}</li>
            ))}</ul>
          </>}
        </div>
      </SidePanel>
      <div className="book-product-footer">
        {price}
        {!disabled && <button type="button" aria-pressed={selected}
          aria-label={`${actionLabel} · ${product.card_title} · ${BOOK_YEAR_LABELS[selectedYear]}`}
          onClick={action} className="book-product-action">
          {selected ? <Check size={17} /> : <Plus size={17} />}
        </button>}
      </div>
    </article>
  );
}
