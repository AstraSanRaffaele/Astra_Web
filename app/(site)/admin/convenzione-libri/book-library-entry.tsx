import { normalizeBookBundleItems } from "@/lib/book-convention";
import styles from "./book-store-control.module.css";

export type LibraryProduct = {
  title: string;
  card_title?: string | null;
  isbn?: string | null;
  bundle_items?: unknown;
};

export function matchesLibraryProduct(product: LibraryProduct, query: string) {
  const volumes = normalizeBookBundleItems(product.bundle_items);
  const isbnQuery = query.replace(/[\s-]/g, "");
  return [product.card_title, product.title, ...volumes.map(volume => volume.title)]
    .some(title => title?.toLowerCase().includes(query)) ||
    Boolean(isbnQuery && [product.isbn, ...volumes.map(volume => volume.isbn)]
      .some(isbn => isbn?.toLowerCase().replace(/[\s-]/g, "").includes(isbnQuery)));
}

export default function BookLibraryEntry({ product }: { product: LibraryProduct }) {
  const title = product.card_title?.trim() || product.title;
  const volumes = normalizeBookBundleItems(product.bundle_items);

  return (
    <span className={styles.entry}>
      <strong>{title}</strong>
      {!volumes.length && product.title && product.title !== title && <span>{product.title}</span>}
      {(product.isbn || !volumes.length) && <small>{product.isbn ? `ISBN ${product.isbn}` : "ISBN non disponibile"}</small>}
      {volumes.map((volume, index) => (
        <span className={styles.volume} key={index}>
          <span>{volume.title}</span>
          <small>{volume.isbn ? `ISBN ${volume.isbn}` : "ISBN non disponibile"}</small>
        </span>
      ))}
    </span>
  );
}
