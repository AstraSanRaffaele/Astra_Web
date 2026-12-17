import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, ArrowUpRight, Dumbbell, Gift, MonitorSmartphone, Tag, TramFront, Utensils, X } from "lucide-react";
import { Dialog } from "radix-ui";
import styles from "./partner-card.module.css";

export type PartnerOffer = {
  titolo: string | null;
  partner: string | null;
  categoria: string | null;
  descrizione: string | null;
  vantaggio: string | null;
  link: string | null;
};

const categories = new Map([
  ["trasporti", { color: "#12644d", Icon: TramFront }],
  ["sport", { color: "#ab402a", Icon: Dumbbell }],
  ["tech", { color: "#2448a1", Icon: MonitorSmartphone }],
  ["bar_e_ristoranti", { color: "#843168", Icon: Utensils }],
]);

export function getCategory(value: string | null) {
  const key = value?.trim().toLowerCase().replace(/[\s-]+/g, "_") ?? "";
  const style = categories.get(key) ?? { color: "#4b4392", Icon: Gift };
  return { ...style, key, label: value?.replace(/[_-]+/g, " ").trim() || "Altro" };
}

export default function PartnerCard({ offer }: { offer: PartnerOffer }) {
  const { Icon, label, color } = getCategory(offer.categoria);
  const theme = { "--offer-tone": color } as CSSProperties;
  const partner = offer.partner?.trim();
  const title = offer.titolo?.trim() || partner || "Convenzione";
  const description = offer.descrizione?.trim();
  const benefit = offer.vantaggio?.trim();
  const href = offer.link?.trim();
  const hasLink = href && href !== "#";
  const copy = useRef<HTMLParagraphElement>(null);
  const saving = useRef<HTMLSpanElement>(null);
  const [clipped, setClipped] = useState(false);
  const [open, setOpen] = useState(false);

  // The actual number of lines depends on the loaded font and the width of the card.
  useEffect(() => {
    const texts = [copy.current, saving.current].filter(el => el !== null);
    if (!texts.length) return;
    const measure = () => setClipped(texts.some(el => el.scrollHeight > el.clientHeight + 1));
    const observer = new ResizeObserver(measure);
    texts.forEach(el => observer.observe(el));
    measure();
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [description, benefit]);

  const category = (
    <span className={styles.category}>
      <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
      {label}
    </span>
  );
  const byline = partner && partner !== title && <p className={styles.partner}>{partner}</p>;

  return (
    <article className={styles.card} style={theme}>
      {category}
      <h2 className={styles.title}>{title}</h2>
      {byline}
      {benefit && (
        <p className={styles.saving}>
          <Tag aria-hidden="true" size={16} />
          <span ref={saving}>{benefit}</span>
        </p>
      )}
      {description && <p ref={copy} className={styles.copy}>{description}</p>}
      {(clipped || open || hasLink) && (
        <div className={styles.actions}>
          {(clipped || open) && (
            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Trigger className={styles.trigger} aria-label={`Scopri di più su ${title}`}>
                Scopri di più <ArrowRight size={16} aria-hidden="true" />
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className={styles.overlay} />
                <Dialog.Content className={styles.dialog} style={theme} aria-describedby={undefined}>
                  <div className={styles.top}>
                    {category}
                    <Dialog.Close className={styles.close} aria-label="Chiudi dettagli">
                      <X size={20} aria-hidden="true" />
                    </Dialog.Close>
                  </div>
                  <div className={styles.body} tabIndex={0} role="region" aria-label="Dettagli della convenzione">
                    <Dialog.Title className={styles.title}>{title}</Dialog.Title>
                    {byline}
                    {benefit && (
                      <p className={styles.benefit}>
                        <Tag size={18} aria-hidden="true" />
                        <span>{benefit}</span>
                      </p>
                    )}
                    {description && <p className={styles.description}>{description}</p>}
                  </div>
                  {hasLink && (
                    <div className={styles.footer}>
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        Vai al sito del partner <ArrowUpRight size={18} aria-hidden="true" />
                      </a>
                    </div>
                  )}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          )}
          {hasLink && (
            <a className={styles.external} href={href} target="_blank" rel="noopener noreferrer"
              aria-label={`Sito partner, ${partner || title} (nuova scheda)`}>
              Sito partner <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </article>
  );
}
