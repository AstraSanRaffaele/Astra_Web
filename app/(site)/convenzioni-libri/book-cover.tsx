"use client";

import { useState } from "react";
import type { BookConventionCatalogBook } from "@/lib/book-convention";

const colors = ["#8a2034", "#084856", "#203e98", "#764017", "#245546", "#593b78", "#163152"];

// Keep the published cover when available. Missing images get a title-only jacket.
export function BookCover({ product }: { product: BookConventionCatalogBook }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = product.cover_image;
  if (url && url !== failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="book-jacket" src={url} alt="" loading="lazy"
      decoding="async" onError={() => setFailed(url)} />;
  }
  return (
    <span className="book-jacket book-fallback" aria-hidden="true"
      style={{ backgroundColor: colors[Math.abs(product.id) % colors.length] }}>
      <span>{product.title}</span>
      <svg viewBox="0 0 100 76" fill="none" stroke="currentColor" strokeWidth=".55">
        {Array.from({ length: 18 }, (_, i) =>
          <ellipse key={i} cx="50" cy="38" rx="35" ry={11 + product.id % 12}
            transform={`rotate(${i * (5 + product.id % 8)} 50 38)`} />
        )}
      </svg>
    </span>
  );
}
