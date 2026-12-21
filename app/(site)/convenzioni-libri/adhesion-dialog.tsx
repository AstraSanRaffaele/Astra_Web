"use client";

import { Spinner } from "@/components/ui/spinner";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  Building2,
  CheckCircle2,
  CreditCard,
  LockKeyhole,
  MapPin,
  Package,
  ShoppingBag,
  UserRound,
  X,
} from "lucide-react";
import {
  BOOK_CONVENTION_BANK_DETAILS,
  BOOK_YEAR_LABELS,
  DELIVERY_MODE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  BALANCE_PAYMENT_METHODS,
  requiresMinisterialCode,
  validateBookCustomerDetails,
  validateBookPaymentDetails,
  allocateBookPayments,
  type BookCustomerDetails,
  type BalancePaymentMethod,
  type BookBundleItem,
  type BookConventionCatalogBook,
  type BookConventionSubmitResponse,
  type BookYear,
  type DeliveryMode,
  type PaymentMethod,
} from "@/lib/book-convention";
import styles from "./adhesion-dialog.module.css";

function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

function formatPrice(value: number) {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

function getOriginalPrice(product: BookConventionCatalogBook) {
  if (
    typeof product.price !== "number" ||
    !Number.isFinite(product.price) ||
    typeof product.original_price !== "number" ||
    !Number.isFinite(product.original_price) ||
    product.original_price <= product.price
  ) {
    return null;
  }

  return product.original_price;
}

function BundleItemsSummary({ items }: { items: BookBundleItem[] }) {
  if (items.length === 0) return null;

  return (
    <ul className={styles.bundleItems}>
      {items.map((item, index) => (
        <li key={`${index}-${item.title}-${item.isbn ?? ""}`}>
          <span>{item.title}</span>
          {item.isbn ? (
            <span className={styles.bundleIsbn}> · ISBN {item.isbn}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function getFocusableElements(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter(
    (element) =>
      element.getClientRects().length > 0 &&
      element.getAttribute("aria-hidden") !== "true"
  );
}

export default function AdhesionDialog({
  open,
  products,
  total,
  profile,
  initialFiscalCodeOrVat,
  initialAddress,
  initialCustomerDetails,
  onClose,
  onCompleted,
  onUnauthorized,
}: {
  open: boolean;
  products: BookConventionCatalogBook[];
  total: number;
  profile?: { firstName: string; lastName: string; email: string; phone?: string };
  initialFiscalCodeOrVat?: string | null;
  initialAddress?: string | null;
  initialCustomerDetails?: BookCustomerDetails | null;
  onClose: () => void;
  onCompleted: (message: string) => void;
  onUnauthorized: () => void;
}) {
  const [chosenDelivery, setChosenDelivery] = useState<DeliveryMode | "">("");
  const [fiscalCodeOrVat, setFiscalCodeOrVat] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [ministerialCode, setMinisterialCode] = useState("");
  const [ministerialAmount, setMinisterialAmount] = useState("");
  const [balancePaymentMethod, setBalancePaymentMethod] = useState<BalancePaymentMethod | "">("");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("contanti");
  const [step, setStep] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const overlayRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const submittingRef = useRef(submitting);
  const submissionGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        conventionId: number;
        roundId: string;
        selectedYear: BookYear;
        products: BookConventionCatalogBook[];
      }
    >();

    for (const product of products) {
      if (!product.active_round_id || !product.delivery_mode) continue;

      const key = `${product.convention_id}:${product.active_round_id}:${product.reference_year}`;
      const current = groups.get(key);

      if (current) {
        current.products.push(product);
      } else {
        groups.set(key, {
          conventionId: product.convention_id,
          roundId: product.active_round_id,
          selectedYear: product.reference_year,
          products: [product],
        });
      }
    }

    return Array.from(groups.values());
  }, [products]);
  const policy = products[0]?.delivery_mode;
  const delivery = policy === "choice" ? chosenDelivery : policy;
  const requiresAddress = delivery === "home";
  const usesMinisterialCode = requiresMinisterialCode(paymentMethod);
  const normalizedMinisterialAmount = ministerialAmount.trim().replace(",", ".");
  const voucherCents = /^\d+(?:\.\d{1,2})?$/.test(normalizedMinisterialAmount)
    ? Math.round(Number(normalizedMinisterialAmount) * 100)
    : 0;
  const totalCents = Math.round((total + Number.EPSILON) * 100);
  const remainingBalance = voucherCents > 0 && voucherCents <= totalCents
    ? (totalCents - voucherCents) / 100
    : null;
  const needsBalance = remainingBalance !== null && remainingBalance > 0;
  const deliverySummary = delivery ? DELIVERY_MODE_LABELS[delivery] : "Consegna a scelta";

  onCloseRef.current = onClose;
  submittingRef.current = submitting;

  useEffect(() => {
    if (!open) return;

    setStep(0);
    setChosenDelivery("");
    setFiscalCodeOrVat(initialFiscalCodeOrVat ?? "");
    const legacyAddress = initialAddress?.match(/^(.+?),\s*(\d{5})\s+(.+)$/);
    setAddress(initialCustomerDetails?.street_address ?? legacyAddress?.[1] ?? initialAddress ?? "");
    setPostalCode(initialCustomerDetails?.postal_code ?? legacyAddress?.[2] ?? "");
    setCity(initialCustomerDetails?.city ?? legacyAddress?.[3] ?? "");
    setPhone(profile?.phone || initialCustomerDetails?.phone || "");
    setFirstName(profile?.firstName || initialCustomerDetails?.first_name || "");
    setLastName(profile?.lastName || initialCustomerDetails?.last_name || "");
    setMinisterialCode("");
    setMinisterialAmount("");
    setBalancePaymentMethod("");
    setPaymentMethod("contanti");
    setConfirmed(false);
    setError("");
  }, [initialAddress, initialFiscalCodeOrVat, initialCustomerDetails, open, profile?.firstName, profile?.lastName, profile?.email, profile?.phone]);

  useEffect(() => {
    if (!open) return;

    const overlay = overlayRef.current;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const inertedElements: Array<{ element: HTMLElement; inert: boolean }> = [];

    previousActiveElementRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    if (overlay) {
      let currentElement: HTMLElement = overlay;

      while (currentElement.parentElement) {
        const parent = currentElement.parentElement;

        Array.from(parent.children).forEach((sibling) => {
          if (
            sibling === currentElement ||
            !(sibling instanceof HTMLElement)
          ) {
            return;
          }

          inertedElements.push({ element: sibling, inert: sibling.inert });
          sibling.inert = true;
        });

        if (parent === document.body) break;
        currentElement = parent;
      }
    }

    const focusFrame = window.requestAnimationFrame(() => {
      dialog?.focus({ preventScroll: true });
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!submittingRef.current) onCloseRef.current();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusableElements = getFocusableElements(dialogRef.current);
      if (focusableElements.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (!dialogRef.current.contains(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? lastElement : firstElement).focus();
      } else if (
        event.shiftKey &&
        (activeElement === firstElement || activeElement === dialogRef.current)
      ) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      inertedElements.forEach(({ element, inert }) => {
        element.inert = inert;
      });

      const previousActiveElement = previousActiveElementRef.current;
      window.requestAnimationFrame(() => {
        if (previousActiveElement?.isConnected) {
          previousActiveElement.focus({ preventScroll: true });
        }
      });
    };
  }, [open]);

  useEffect(() => {
    if (!open || !error) return;

    const frame = window.requestAnimationFrame(() => {
      errorRef.current?.focus({ preventScroll: true });
      errorRef.current?.scrollIntoView({ block: "nearest" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [error, open]);

  if (!open) return null;

  const originalTotal = products.reduce((sum, product) => {
    return sum + (getOriginalPrice(product) ?? product.price ?? 0);
  }, 0);
  const totalSaving = Math.max(0, originalTotal - total);

  function goTo(next: number) {
    setError("");
    setConfirmed(false);
    setStep(next);
    window.requestAnimationFrame(() => {
      dialogRef.current?.focus({ preventScroll: true });
      scrollRef.current?.scrollTo(0, 0);
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError("");

    const normalizedFiscalCode = fiscalCodeOrVat
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "");

    if (!/^[A-Z0-9]{11,20}$/.test(normalizedFiscalCode)) {
      setError("Inserisci un codice fiscale o una partita IVA validi.");
      return;
    }

    if (!delivery) {
      setError("Scegli dove ricevere i libri.");
      return;
    }
    let customerDetails: BookCustomerDetails;
    try {
      customerDetails = validateBookCustomerDetails({ first_name: firstName, last_name: lastName, phone, street_address: address, postal_code: postalCode, city }, { firstName: profile?.firstName ?? "", lastName: profile?.lastName ?? "", email: profile?.email ?? "" });
      if (step === 0) return goTo(1);
      const payment = validateBookPaymentDetails(paymentMethod, ministerialCode, balancePaymentMethod);
      allocateBookPayments(paymentMethod, payment.ministerialCode, payment.balancePaymentMethod, ministerialAmount, [total]);
    } catch (validationError) {
      setError((validationError as Error).message);
      return;
    }

    if (
      submissionGroups.length === 0 ||
      submissionGroups.reduce(
        (count, group) => count + group.products.length,
        0
      ) !== products.length
    ) {
      setError(
        "Una o più proposte non sono più collegate a una raccolta attiva. Aggiorna la pagina e riprova."
      );
      return;
    }

    if (step === 1) return goTo(2);
    if (!confirmed) {
      setError(
        "Conferma i dati e la volontà di aderire prima di continuare."
      );
      return;
    }

    setSubmitting(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30_000);

    try {
      const response = await fetch("/api/book-convention", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          submissions: submissionGroups.map((group) => ({
            convention_id: group.conventionId,
            round_id: group.roundId,
            selected_year: group.selectedYear,
            selected_book_ids: group.products.map((product) => product.id),
          })),
          expected_total_cents: totalCents,
          delivery_mode: delivery,
          payment_method: paymentMethod,
          fiscal_code_or_vat: normalizedFiscalCode,
          customer_details: customerDetails,
          ministerial_code: usesMinisterialCode ? ministerialCode.trim() : null,
          ministerial_amount: usesMinisterialCode ? ministerialAmount : null,
          balance_payment_method: usesMinisterialCode ? balancePaymentMethod || null : null,
        }),
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const payload = (await response.json().catch(
        () => ({})
      )) as BookConventionSubmitResponse;

      if (!response.ok) {
        throw new Error(
          payload.error || "Non è stato possibile completare le adesioni."
        );
      }

      const completedGroups =
        payload.adhesionIds?.length ?? submissionGroups.length;
      const confirmationEmailSent = payload.emailSent === true;
      const message =
        submissionGroups.length > 1
          ? `${completedGroups} adesioni registrate correttamente.${
              confirmationEmailSent
                ? " Controlla la mail per i riepiloghi."
                : ""
            }`
          : confirmationEmailSent
            ? "Adesione registrata correttamente. Ti abbiamo inviato una mail di conferma."
            : "Adesione registrata correttamente.";

      onCompleted(message);
    } catch (submitError) {
      setError(
        submitError instanceof DOMException && submitError.name === "AbortError"
          ? "La conferma sta impiegando troppo tempo. Riprova: un ordine già registrato non verrà duplicato."
          : submitError instanceof Error
            ? submitError.message
            : "Errore di connessione. Controlla la rete e riprova."
      );
    } finally {
      window.clearTimeout(timeoutId);
      setSubmitting(false);
    }
  }

  return createPortal(
    <div
      ref={overlayRef}
      className={styles.overlay}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="adhesion-dialog-title"
        aria-describedby="adhesion-dialog-description"
        aria-busy={submitting}
        tabIndex={-1}
        className={styles.dialog}
      >

        <header className={styles.header}>
          <div className={styles.headerCopy}>
            <p className={styles.eyebrow}>Ordine libri · Passaggio {step + 1} di 3</p>
            <h2 id="adhesion-dialog-title" className={styles.title}>
              {["Dati e consegna", "Pagamento", "Conferma ordine"][step]}
            </h2>
            <p id="adhesion-dialog-description" className={styles.subtitle}>
              {deliverySummary} · {formatPrice(total)}
            </p>
          </div>

          <div className={styles.headerActions}>
            <div className={styles.headerTotal}>
              <span>Totale</span>
              <strong>{formatPrice(total)}</strong>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className={styles.closeButton}
              aria-label="Chiudi il modulo di adesione"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <form
          onSubmit={handleSubmit}
          onChange={error ? () => setError("") : undefined}
          className={styles.form}
        >
          <div ref={scrollRef} tabIndex={0} className={styles.scrollRegion}>
            <div className={styles.contentGrid}>
              <div className={styles.mainColumn}>
                {step === 0 && <>
                <section
                  className={cx(styles.panel, styles.profilePanel)}
                  aria-labelledby="checkout-profile-title"
                >
                  <div className={styles.sectionHeading}>
                    <span className={styles.sectionIcon}>
                      <UserRound size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <h3 id="checkout-profile-title">Il tuo profilo</h3>
                      <p>Dati recuperati dal tuo account ASTRA.</p>
                    </div>
                  </div>

                  <div className={styles.profileGrid}>
                    <label className={styles.field}><span>Nome</span><input name="given-name" autoComplete="given-name" value={firstName} onChange={event => setFirstName(event.target.value)} readOnly={Boolean(profile?.firstName)} required maxLength={100} disabled={submitting} /></label>
                    <label className={styles.field}><span>Cognome</span><input name="family-name" autoComplete="family-name" value={lastName} onChange={event => setLastName(event.target.value)} readOnly={Boolean(profile?.lastName)} required maxLength={100} disabled={submitting} /></label>
                    <label className={styles.field}><span>Mail</span><input type="email" name="email" autoComplete="email" value={profile?.email ?? ""} readOnly disabled={submitting} /></label>
                    <label className={styles.field}><span>Telefono</span><input type="tel" name="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} required maxLength={40} placeholder="+39 333 1234567" disabled={submitting} /></label>
                  </div>
                </section>

                <section
                  className={styles.panel}
                  aria-labelledby="checkout-billing-title"
                >
                  <div className={styles.sectionHeading}>
                    <span className={styles.sectionIcon}>
                      <MapPin size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <h3 id="checkout-billing-title">
                        Fatturazione e consegna
                      </h3>
                      <p>
                        {requiresAddress
                          ? "L’indirizzo sarà usato per fatturazione e consegna a domicilio."
                          : "Completa l’indirizzo di fatturazione anche per il ritiro in università."}
                      </p>
                    </div>
                  </div>

                  {policy === "choice" && (
                    <label className={styles.field}>
                      <span>Dove vuoi ricevere i libri?</span>
                      <select required value={chosenDelivery} onChange={event => setChosenDelivery(event.target.value as DeliveryMode)} disabled={submitting}>
                        <option value="">Scegli la consegna</option>
                        <option value="university">Ritiro in università</option>
                        <option value="home">Consegna a domicilio</option>
                      </select>
                    </label>
                  )}
                  <div
                    className={cx(styles.fieldGrid, styles.fieldGridWithAddress)}
                  >
                    <label className={styles.field}>
                      <span>Codice fiscale o Partita IVA</span>
                      <input
                        type="text"
                        name="tax-id"
                        value={fiscalCodeOrVat}
                        onChange={(event) =>
                          setFiscalCodeOrVat(event.target.value.toUpperCase())
                        }
                        placeholder="RSSMRA00A00F205X"
                        autoComplete="off"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={24}
                        required
                        disabled={submitting}
                      />
                    </label>

                    <label className={styles.field}>
                      <span>Via e numero civico</span>
                      <input name="street-address" value={address} onChange={event => setAddress(event.target.value)} placeholder="Via Roma 10" autoComplete="street-address" maxLength={300} required disabled={submitting} />
                    </label>
                    <label className={styles.field}>
                      <span>CAP</span>
                      <input name="postal-code" value={postalCode} onChange={event => setPostalCode(event.target.value)} placeholder="20100" autoComplete="postal-code" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} required disabled={submitting} />
                    </label>
                    <label className={styles.field}>
                      <span>Città</span>
                      <input name="address-level2" value={city} onChange={event => setCity(event.target.value)} placeholder="Milano" autoComplete="address-level2" maxLength={100} required disabled={submitting} />
                    </label>
                  </div>
                </section>

                </>}
                {step === 1 && <section
                  className={styles.panel}
                  aria-labelledby="checkout-payment-title"
                >
                  <div className={styles.sectionHeading}>
                    <span className={styles.sectionIcon}>
                      <CreditCard size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <h3 id="checkout-payment-title">Metodo di pagamento</h3>
                      <p>Scegli una delle modalità disponibili.</p>
                    </div>
                  </div>

                  <fieldset
                    disabled={submitting}
                    className={styles.paymentFieldset}
                  >
                    <legend>Metodo di pagamento</legend>
                    <div className={styles.paymentGrid}>
                      {PAYMENT_METHODS.map((method) => {
                        const checked = paymentMethod === method;

                        return (
                          <label
                            key={method}
                            className={cx(
                              styles.paymentOption,
                              checked && styles.paymentOptionSelected,
                              submitting && styles.controlDisabled
                            )}
                          >
                            <input
                              type="radio"
                              name="payment_method"
                              value={method}
                              checked={checked}
                              onChange={() => { setPaymentMethod(method); setMinisterialCode(""); setMinisterialAmount(""); setBalancePaymentMethod(""); }}
                            />
                            <span>{PAYMENT_METHOD_LABELS[method]}</span>
                            {checked ? (
                              <CheckCircle2 size={17} aria-hidden="true" />
                            ) : null}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>

                  {usesMinisterialCode && (
                    <div className={styles.ministerialFields}>
                      <label className={styles.field}>
                        <span>Codice del buono ministeriale</span>
                        <input name="ministerial-code" value={ministerialCode} onChange={event => setMinisterialCode(event.target.value)} autoComplete="off" spellCheck={false} autoCapitalize="none" autoCorrect="off" placeholder="Inserisci il codice del buono" maxLength={100} required disabled={submitting} />
                        <small>Inserisci il codice del buono generato per questo acquisto.</small>
                      </label>
                      <label className={styles.field}>
                        <span>Importo coperto dal buono (€)</span>
                        <input name="ministerial-amount" inputMode="decimal" value={ministerialAmount} onChange={event => setMinisterialAmount(event.target.value)} autoComplete="off" placeholder="Es. 50,00" maxLength={15} required disabled={submitting} />
                        <small>Puoi coprire tutto l’ordine o solo una parte.</small>
                      </label>
                      {remainingBalance !== null && (
                        <p className={styles.balanceSummary} role="status">
                          Saldo da pagare: <strong>{formatPrice(remainingBalance)}</strong>
                        </p>
                      )}
                      {needsBalance && (
                        <label className={styles.field}>
                          <span>Come paghi il saldo?</span>
                          <select name="balance-payment-method" value={balancePaymentMethod} onChange={event => setBalancePaymentMethod(event.target.value as BalancePaymentMethod | "")} required disabled={submitting}>
                            <option value="">Scegli un metodo</option>
                            {BALANCE_PAYMENT_METHODS.map(method => <option key={method} value={method}>{PAYMENT_METHOD_LABELS[method]}</option>)}
                          </select>
                        </label>
                      )}
                    </div>
                  )}

                  {paymentMethod === "bonifico" || (usesMinisterialCode && needsBalance && balancePaymentMethod === "bonifico") ? (
                    <div className={styles.bankDetails}>
                      <Building2 size={19} aria-hidden="true" />
                      <div>
                        <strong>Coordinate per il bonifico</strong>
                        <p>
                          {BOOK_CONVENTION_BANK_DETAILS.bank}
                          <br />
                          IBAN: <b>{BOOK_CONVENTION_BANK_DETAILS.iban}</b>
                          <br />
                          Intestatario:{" "}
                          <b>{BOOK_CONVENTION_BANK_DETAILS.accountHolder}</b>
                        </p>
                      </div>
                    </div>
                  ) : null}
                </section>}
                {step === 2 && <section className={styles.review}>
                  <h3>Riepilogo dati</h3>
                  <p>{firstName} {lastName}<br />{profile?.email} · {phone}</p>
                  <p>{address}, {postalCode} {city}<br />{fiscalCodeOrVat.toUpperCase()}</p>
                  <h3>Pagamento</h3>
                  <p>{PAYMENT_METHOD_LABELS[paymentMethod]}{usesMinisterialCode && <> · {formatPrice(voucherCents / 100)}</>}</p>
                  {usesMinisterialCode && needsBalance && balancePaymentMethod && (
                    <p>Saldo di {formatPrice(remainingBalance)} con {PAYMENT_METHOD_LABELS[balancePaymentMethod]}</p>
                  )}
                </section>}

                {error ? (
                  <div
                    ref={errorRef}
                    tabIndex={-1}
                    role="alert"
                    aria-live="assertive"
                    className={styles.errorAlert}
                  >
                    <strong>Impossibile continuare</strong>
                    <p>{error}</p>
                  </div>
                ) : null}
              </div>

              {step === 2 && <aside className={styles.summaryColumn}>
                <section
                  className={styles.summaryCard}
                  aria-labelledby="checkout-order-title"
                >
                  <div className={styles.summaryHeader}>
                    <span className={styles.summaryHeaderIcon}>
                      <ShoppingBag size={17} aria-hidden="true" />
                    </span>
                    <div>
                      <span>Riepilogo ordine</span>
                      <h3 id="checkout-order-title">La tua selezione</h3>
                    </div>
                    <b>{products.length}</b>
                  </div>

                  <div className={styles.productList}>
                    {products.map((product) => {
                      const isBundle = product.product_type === "bundle";
                      const originalPrice = getOriginalPrice(product);

                      return (
                        <article
                          key={`${product.id}:${product.reference_year}`}
                          className={styles.productRow}
                        >
                          <div className={styles.productCopy}>
                            <div className={styles.productTitleRow}>
                              <span
                                className={cx(
                                  styles.productType,
                                  isBundle && styles.bundleType
                                )}
                              >
                                {isBundle ? (
                                  <Package size={12} aria-hidden="true" />
                                ) : (
                                  <BookOpen size={12} aria-hidden="true" />
                                )}
                                {isBundle ? "Bundle" : "Libro"}
                              </span>
                              <span className={styles.productYear}>
                                {BOOK_YEAR_LABELS[product.reference_year]}
                              </span>
                            </div>
                            <h4>{product.card_title}</h4>
                            {product.isbn ? (
                              <p className={styles.productIsbn}>
                                {isBundle ? "ISBN generale" : "ISBN"}{" "}
                                {product.isbn}
                              </p>
                            ) : null}
                            {isBundle ? (
                              <BundleItemsSummary items={product.bundle_items} />
                            ) : null}
                          </div>
                          <div className={styles.productPrice}>
                            {originalPrice ? (
                              <span>{formatPrice(originalPrice)}</span>
                            ) : null}
                            <strong>{formatPrice(product.price ?? 0)}</strong>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  <div className={styles.totalBlock}>
                    <div className={styles.totalRow}>
                      <div>
                        <span>Totale ordine</span>
                        <small>IVA inclusa, se prevista</small>
                      </div>
                      <strong>{formatPrice(total)}</strong>
                    </div>
                    {totalSaving > 0 ? (
                      <div className={styles.savingRow}>
                        <span>Risparmio convenzione</span>
                        <strong>{formatPrice(totalSaving)}</strong>
                      </div>
                    ) : null}
                  </div>
                </section>

                <label
                  className={cx(
                    styles.confirmation,
                    confirmed && styles.confirmationChecked,
                    submitting && styles.controlDisabled
                  )}
                >
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                    disabled={submitting}
                  />
                  <span>
                    Confermo che dati, prodotti e modalità “{deliverySummary}”
                    sono corretti e desidero aderire.
                  </span>
                </label>

                <div className={styles.securityNote}>
                  <LockKeyhole size={14} aria-hidden="true" />
                  <span>
                    Prezzi e disponibilità saranno verificati dal server prima
                    del salvataggio.
                  </span>
                </div>
              </aside>}
            </div>
          </div>

          <footer className={styles.footer}>
            <div className={styles.footerTotal}>
              <span>Totale da confermare</span>
              <strong aria-live="polite">{formatPrice(total)}</strong>
            </div>
            <div className={styles.footerActions}>
              <button
                type="button"
                onClick={() => step === 0 ? onClose() : goTo(step - 1)}
                disabled={submitting}
                className={styles.secondaryButton}
              >
                {step === 0 ? "Annulla" : "Indietro"}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={styles.primaryButton}
              >
                {submitting ? (
                  <>
                    <Spinner size={17} aria-hidden="true" />
                    Invio in corso…
                  </>
                ) : step < 2 ? (step === 0 ? "Continua" : "Rivedi ordine") : (
                  <>
                    <CheckCircle2 size={17} aria-hidden="true" />
                    Conferma adesione
                  </>
                )}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>,
    document.body
  );
}
