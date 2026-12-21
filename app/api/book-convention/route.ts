// app/api/book-convention/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  createClient as createSupabaseClient,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import { cookies } from "next/headers";
import nodemailer from "nodemailer";
import {
  BOOK_CONVENTION_BANK_DETAILS,
  bookStoreIsOpen,
  type BookStoreCollection,
  BOOK_YEARS_BY_STUDY_AREA,
  BOOK_YEAR_LABELS,
  BOOK_YEARS,
  DELIVERY_MODE_LABELS,
  DELIVERY_MODES,
  PAYMENT_METHODS,
  PRODUCT_TYPE_LABELS,
  PRODUCT_TYPES,
  STUDY_AREAS,
  normalizeBookBundleItems,
  normalizeBookConventionCoverUrl,
  normalizeBookYears,
  normalizeBookCustomerDetails,
  validateBookCustomerDetails,
  validateBookPaymentDetails,
  bookCustomerAddress,
  formatBookPaymentMethod,
  allocateBookPayments,
  type BookCustomerDetails,
  type BalancePaymentMethod,
  type BookConventionAdhesion,
  type BookConventionBook,
  type BookConventionCatalogBook,
  type BookConventionSummary,
  type BookYear,
  type DeliveryMode,
  type PaymentMethod,
  type ProductType,
  type SelectedBookSnapshot,
  type StudyArea,
} from "@/lib/book-convention";

type BookReceiptProfile = {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
};

type BookProfileRow = {
  nome: string | null;
  cognome: string | null;
  email_istituzionale: string | null;
  numero_telefono?: string | null;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === "string" && PAYMENT_METHODS.includes(value as PaymentMethod);
}

function cleanRequiredString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function cleanBookIds(value: unknown) {
  if (!Array.isArray(value)) return [];

  return Array.from(
    new Set(
      value
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item > 0)
    )
  );
}

function hasOnlyValidUniqueBookIds(value: unknown) {
  if (!Array.isArray(value)) return false;

  const parsedIds: number[] = [];

  for (const item of value) {
    if (
      !(
        typeof item === "number" ||
        (typeof item === "string" && item.trim().length > 0)
      )
    ) {
      return false;
    }

    const parsedId = Number(item);
    if (!Number.isInteger(parsedId) || parsedId <= 0) return false;
    parsedIds.push(parsedId);
  }

  return new Set(parsedIds).size === parsedIds.length;
}

function isBookYear(value: unknown): value is BookYear {
  return typeof value === "string" && BOOK_YEARS.includes(value as BookYear);
}

function isProductType(value: unknown): value is ProductType {
  return typeof value === "string" && PRODUCT_TYPES.includes(value as ProductType);
}

function isStudyArea(value: unknown): value is StudyArea {
  return typeof value === "string" && STUDY_AREAS.includes(value as StudyArea);
}

function isDeliveryMode(value: unknown): value is DeliveryMode {
  return (
    typeof value === "string" && DELIVERY_MODES.includes(value as DeliveryMode)
  );
}

function parseDatabasePrice(value: unknown) {
  if (
    value === null ||
    value === undefined ||
    (typeof value === "string" && !value.trim())
  ) {
    return null;
  }

  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function normalizeIsbn(value: unknown) {
  const isbn = cleanRequiredString(value)
    .toUpperCase()
    .replace(/[\s-]/g, "");

  return /^(?:[0-9]{13}|[0-9]{9}[0-9X])$/.test(isbn) ? isbn : null;
}

function normalizeConventionRow(value: unknown): BookConventionSummary | null {
  if (!value || typeof value !== "object") return null;

  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  const titolo = cleanRequiredString(row.titolo);
  const ordine = Number(row.ordine);

  if (!Number.isInteger(id) || id <= 0 || !titolo) return null;

  return {
    id,
    titolo,
    descrizione: cleanRequiredString(row.descrizione) || null,
    attiva: row.attiva === true,
    ordine: Number.isInteger(ordine) ? ordine : 0,
  };
}

function normalizeBookRow(value: unknown): BookConventionBook | null {
  if (!value || typeof value !== "object") return null;

  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  const conventionId = Number(row.convention_id);
  const title = cleanRequiredString(row.title);

  if (
    !Number.isInteger(id) ||
    id <= 0 ||
    !Number.isInteger(conventionId) ||
    conventionId <= 0 ||
    !title ||
    !isBookYear(row.reference_year) ||
    !isProductType(row.product_type) ||
    !isStudyArea(row.study_area)
  ) {
    return null;
  }

  const sortOrder = Number(row.sort_order);
  const price = parseDatabasePrice(row.price);
  const originalPrice = parseDatabasePrice(row.original_price);
  const referenceYear = row.reference_year as BookYear;
  const studyArea = row.study_area as StudyArea;
  const referenceYears = normalizeBookYears(
    row.reference_years,
    referenceYear
  );
  const hasInvalidStoredYears =
    row.reference_years !== undefined &&
    row.reference_years !== null &&
    (!Array.isArray(row.reference_years) ||
      row.reference_years.length !== referenceYears.length);

  if (
    hasInvalidStoredYears ||
    referenceYears.length === 0 ||
    referenceYears.some(
      (year) =>
        !(BOOK_YEARS_BY_STUDY_AREA[studyArea] as readonly BookYear[]).includes(year)
    )
  ) {
    return null;
  }

  return {
    id,
    convention_id: conventionId,
    title,
    card_title: cleanRequiredString(row.card_title) || title,
    price,
    reference_year: referenceYear,
    reference_years: referenceYears,
    description: cleanRequiredString(row.description) || null,
    sort_order: Number.isInteger(sortOrder) ? sortOrder : null,
    product_type: row.product_type,
    bundle_items: normalizeBookBundleItems(row.bundle_items),
    study_area: studyArea,
    is_active: row.is_active === true,
    cover_image: normalizeBookConventionCoverUrl(row.cover_image),
    isbn: normalizeIsbn(row.isbn),
    original_price:
      originalPrice !== null && (price === null || originalPrice >= price)
        ? originalPrice
        : null,
  };
}

function normalizeSelectedBookSnapshot(
  value: unknown
): SelectedBookSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const row = value as Record<string, unknown>;
  const id = Number(row.id);
  const title = cleanRequiredString(row.title);
  const price = parseDatabasePrice(row.price);
  const originalPrice = parseDatabasePrice(row.original_price);

  return {
    id: Number.isInteger(id) && id > 0 ? id : undefined,
    title: title || undefined,
    card_title: cleanRequiredString(row.card_title) || undefined,
    price,
    reference_year: isBookYear(row.reference_year)
      ? row.reference_year
      : undefined,
    reference_years: normalizeBookYears(
      row.reference_years,
      isBookYear(row.reference_year) ? row.reference_year : null
    ),
    description: cleanRequiredString(row.description) || null,
    product_type: isProductType(row.product_type)
      ? row.product_type
      : undefined,
    bundle_items: normalizeBookBundleItems(row.bundle_items),
    study_area: isStudyArea(row.study_area) ? row.study_area : undefined,
    cover_image: normalizeBookConventionCoverUrl(row.cover_image),
    isbn: normalizeIsbn(row.isbn),
    original_price:
      originalPrice !== null && (price === null || originalPrice >= price)
        ? originalPrice
        : null,
  };
}

function normalizeAdhesionRow(value: unknown): BookConventionAdhesion | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const row = value as Record<string, unknown>;
  const id = cleanRequiredString(row.id);
  const conventionId = Number(row.convention_id);
  const createdAt = cleanRequiredString(row.created_at);

  if (
    !id ||
    !Number.isInteger(conventionId) ||
    conventionId <= 0 ||
    !createdAt
  ) {
    return null;
  }

  const selectedBookIds = Array.isArray(row.selected_book_ids)
    ? cleanBookIds(row.selected_book_ids)
    : null;
  const selectedBooks = Array.isArray(row.selected_books)
    ? row.selected_books
        .map((book) => normalizeSelectedBookSnapshot(book))
        .filter((book): book is SelectedBookSnapshot => book !== null)
    : null;

  return {
    id,
    convention_id: conventionId,
    round_id: cleanRequiredString(row.collection_id) || null,
    order_delivery: isDeliveryMode(row.order_delivery) ? row.order_delivery : null,
    selected_year: isBookYear(row.selected_year)
      ? row.selected_year
      : selectedBooks?.[0]?.reference_year ?? BOOK_YEARS[0],
    selected_book_ids: selectedBookIds,
    selected_books: selectedBooks,
    total_price: parseDatabasePrice(row.total_price),
    fiscal_code_or_vat: cleanRequiredString(row.fiscal_code_or_vat) || null,
    billing_shipping_address:
      cleanRequiredString(row.billing_shipping_address) || null,
    payment_method: cleanRequiredString(row.payment_method) || null,
    customer_details: normalizeBookCustomerDetails(row.customer_details),
    ministerial_code: cleanRequiredString(row.ministerial_code) || null,
    balance_payment_method: ["carta", "contanti", "bonifico"].includes(String(row.balance_payment_method)) ? row.balance_payment_method as BalancePaymentMethod : null,
    ministerial_amount: parseDatabasePrice(row.ministerial_amount),
    balance_amount: parseDatabasePrice(row.balance_amount),
    created_at: createdAt,
  };
}

function priceToCents(price: number) {
  return Math.round((price + Number.EPSILON) * 100);
}

function groupBooksByYear(books: BookConventionBook[]) {
  return BOOK_YEARS.reduce<Record<BookYear, BookConventionBook[]>>(
    (acc, year) => {
      acc[year] = books.filter((book) => book.reference_years.includes(year));
      return acc;
    },
    {
      primo_anno: [],
      secondo_anno: [],
      terzo_anno: [],
      quarto_anno: [],
      quinto_anno: [],
      sesto_anno: [],
    }
  );
}

function groupBooksByArea(books: BookConventionCatalogBook[]) {
  return STUDY_AREAS.reduce<Record<StudyArea, Record<BookYear, BookConventionCatalogBook[]>>>(
    (areas, area) => {
      areas[area] = BOOK_YEARS.reduce<Record<BookYear, BookConventionCatalogBook[]>>(
        (years, year) => {
          years[year] = books.filter(
            (book) => book.study_area === area && book.reference_years.includes(year)
          );
          return years;
        },
        {
          primo_anno: [],
          secondo_anno: [],
          terzo_anno: [],
          quarto_anno: [],
          quinto_anno: [],
          sesto_anno: [],
        }
      );
      return areas;
    },
    {
      medicina_chirurgia: {
        primo_anno: [],
        secondo_anno: [],
        terzo_anno: [],
        quarto_anno: [],
        quinto_anno: [],
        sesto_anno: [],
      },
      odontoiatria_igiene_dentale: {
        primo_anno: [],
        secondo_anno: [],
        terzo_anno: [],
        quarto_anno: [],
        quinto_anno: [],
        sesto_anno: [],
      },
      professioni_sanitarie: {
        primo_anno: [],
        secondo_anno: [],
        terzo_anno: [],
        quarto_anno: [],
        quinto_anno: [],
        sesto_anno: [],
      },
    }
  );
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatEuro(value: number) {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

function getUserProfileForReceipt(
  user: User,
  profile: BookProfileRow | null
): BookReceiptProfile {
  const metadata = user.user_metadata ?? {};

  const firstName =
    cleanRequiredString(profile?.nome) ||
    cleanRequiredString(metadata.nome) ||
    cleanRequiredString(metadata.name) ||
    cleanRequiredString(metadata.first_name) ||
    "";

  const lastName =
    cleanRequiredString(profile?.cognome) ||
    cleanRequiredString(metadata.cognome) ||
    cleanRequiredString(metadata.surname) ||
    cleanRequiredString(metadata.last_name) ||
    "";

  return {
    firstName,
    lastName,
    email: cleanRequiredString(profile?.email_istituzionale) || user.email || "",
    phone: cleanRequiredString(profile?.numero_telefono) || cleanRequiredString(metadata.numero_telefono) || cleanRequiredString(metadata.phone),
  };
}

function buildBookConventionReceiptHtml(params: {
  profile: BookReceiptProfile;
  fiscalCodeOrVat: string;
  billingShippingAddress: string | null;
  paymentMethod: PaymentMethod;
  balancePaymentMethod?: BalancePaymentMethod | null;
  ministerialAmount?: number;
  balanceAmount?: number;
  selectedBooks: BookConventionBook[];
  totalPrice: number;
  activeRounds: { id: string; starts_at: string; delivery_mode: DeliveryMode }[];
}) {
  const {
    profile,
    fiscalCodeOrVat,
    billingShippingAddress,
    paymentMethod,
    balancePaymentMethod,
    ministerialAmount,
    balanceAmount,
    selectedBooks,
    totalPrice,
    activeRounds,
  } = params;

  const originalTotalInCents = selectedBooks.reduce((sum, book) => {
    const conventionPrice = book.price ?? 0;
    const originalPrice = book.original_price;

    return (
      sum +
      priceToCents(
        typeof originalPrice === "number" && originalPrice >= conventionPrice
          ? originalPrice
          : conventionPrice
      )
    );
  }, 0);
  const totalSavings =
    Math.max(0, originalTotalInCents - priceToCents(totalPrice)) / 100;

  const orderedBooksRows = selectedBooks
    .map((book) => {
      const price =
        typeof book.price === "number" && Number.isFinite(book.price)
          ? book.price
          : 0;
      const originalPrice =
        typeof book.original_price === "number" &&
        Number.isFinite(book.original_price)
          ? book.original_price
          : null;
      const saving =
        originalPrice !== null && originalPrice > price
          ? originalPrice - price
          : 0;
      const bundleContents =
        book.product_type === "bundle" && book.bundle_items.length > 0
          ? `<div style="margin-top: 6px; color: #6b7280; font-size: 12px;">
              <strong>Include:</strong>
              <ul style="margin: 4px 0 0; padding-left: 18px;">
                ${book.bundle_items
                  .map(
                    (item) =>
                      `<li>${escapeHtml(item.title)}${
                        item.isbn
                          ? ` <span style="color: #8a909d;">(ISBN ${escapeHtml(item.isbn)})</span>`
                          : ""
                      }</li>`
                  )
                  .join("")}
              </ul>
            </div>`
          : "";
      const isbn = book.isbn
        ? `<div style="margin-top: 4px; color: #6b7280; font-size: 12px;">${
            book.product_type === "bundle" ? "ISBN generale bundle" : "ISBN"
          } ${escapeHtml(book.isbn)}</div>`
        : "";
      const savingLabel =
        saving > 0
          ? `<div style="margin-top: 3px; color: #16794b; font-size: 11px; font-weight: 600;">Risparmio ${escapeHtml(formatEuro(saving))}</div>`
          : "";

      return `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">
            <strong>${escapeHtml(book.card_title || book.title)}</strong>
            ${isbn}
            ${bundleContents}
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">
            ${escapeHtml(PRODUCT_TYPE_LABELS[book.product_type])}<br />
            <span style="color: #6b7280; font-size: 12px;">${escapeHtml(BOOK_YEAR_LABELS[book.reference_year])}</span>
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #e5e7eb; text-align: right; color: #6b7280;">
            ${originalPrice === null ? "—" : `<span style="text-decoration: ${saving > 0 ? "line-through" : "none"};">${escapeHtml(formatEuro(originalPrice))}</span>`}
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #e5e7eb; text-align: right;">
            <strong>${escapeHtml(formatEuro(price))}</strong>
            ${savingLabel}
          </td>
        </tr>
      `;
    })
    .join("");

  const ibanBlock =
    (paymentMethod === "bonifico" || balancePaymentMethod === "bonifico")
      ? `
        <div style="margin-top: 24px; padding: 16px; border-radius: 12px; background: #eef4ff; border: 1px solid #c7d7fe;">
          <h3 style="margin: 0 0 8px; color: #0f2f6e; font-size: 16px;">Coordinate per il bonifico</h3>
          <p style="margin: 0; color: #1f2937;">
            Banca: <strong>${escapeHtml(BOOK_CONVENTION_BANK_DETAILS.bank)}</strong><br />
            IBAN: <strong>${escapeHtml(BOOK_CONVENTION_BANK_DETAILS.iban)}</strong><br />
            Intestatario: <strong>${escapeHtml(BOOK_CONVENTION_BANK_DETAILS.accountHolder)}</strong><br />
            Causale: <strong>Adesione convenzione libri - ${escapeHtml(profile.firstName)} ${escapeHtml(profile.lastName)}</strong>
          </p>
        </div>
      `
      : "";

  const deliveryModes = Array.from(
    new Set(activeRounds.map((round) => round.delivery_mode))
  );
  const deliveryLabel =
    deliveryModes.length === 1
      ? DELIVERY_MODE_LABELS[deliveryModes[0]]
      : "Consegna in università e a domicilio";
  const deliveryAddressRow =
    deliveryModes.includes("home")
      ? `
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;"><strong>Indirizzo di consegna</strong></td>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb; white-space: pre-line;">${escapeHtml(billingShippingAddress || "-")}</td>
              </tr>
        `
      : "";
  const roundLabel =
    activeRounds.length === 1
      ? `Aperta dal ${new Date(activeRounds[0].starts_at).toLocaleDateString("it-IT")}`
      : `${activeRounds.length} raccolte attive`;
  const savingsTotalRow =
    totalSavings > 0
      ? `
              <tr>
                <td colspan="3" style="padding: 8px 10px; text-align: right; color: #16794b;"><strong>Risparmio totale</strong></td>
                <td style="padding: 8px 10px; text-align: right; color: #16794b;"><strong>${escapeHtml(formatEuro(totalSavings))}</strong></td>
              </tr>
        `
      : "";

  return `
    <div style="font-family: Arial, Helvetica, sans-serif; line-height: 1.5; color: #111827; background: #f7f7f7; padding: 24px;">
      <div style="max-width: 720px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e5e7eb;">
        <div style="background: #0f2f6e; color: #ffffff; padding: 24px;">
          <h1 style="margin: 0; font-size: 22px;">Conferma adesione convenzione libri</h1>
          <p style="margin: 8px 0 0;">La tua adesione è stata registrata correttamente.</p>
        </div>

        <div style="padding: 24px;">
          <h2 style="margin: 0 0 12px; color: #0f2f6e; font-size: 18px;">Dati adesione</h2>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
            <tbody>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb; width: 42%;"><strong>Nome</strong></td>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(profile.firstName || "-")}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;"><strong>Cognome</strong></td>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(profile.lastName || "-")}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;"><strong>Email</strong></td>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(profile.email || "-")}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;"><strong>Codice fiscale / Partita IVA</strong></td>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(fiscalCodeOrVat)}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;"><strong>Modalità di consegna</strong></td>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(deliveryLabel)}</td>
              </tr>
              ${deliveryAddressRow}
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;"><strong>Metodo di pagamento</strong></td>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(formatBookPaymentMethod(paymentMethod, balancePaymentMethod))}</td>
              </tr>
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;"><strong>Raccolta</strong></td>
                <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${escapeHtml(roundLabel)}</td>
              </tr>
            </tbody>
          </table>

          <h2 style="margin: 0 0 12px; color: #0f2f6e; font-size: 18px;">Libri/promozioni ordinati</h2>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
            <thead>
              <tr>
                <th align="left" style="padding: 10px; border-bottom: 2px solid #d1d5db; background: #f9fafb;">Titolo</th>
                <th align="left" style="padding: 10px; border-bottom: 2px solid #d1d5db; background: #f9fafb;">Tipologia</th>
                <th align="right" style="padding: 10px; border-bottom: 2px solid #d1d5db; background: #f9fafb;">Originale</th>
                <th align="right" style="padding: 10px; border-bottom: 2px solid #d1d5db; background: #f9fafb;">Convenzione</th>
              </tr>
            </thead>
            <tbody>
              ${orderedBooksRows}
              <tr>
                <td colspan="3" style="padding: 12px 10px; text-align: right;"><strong>Totale</strong></td>
                <td style="padding: 12px 10px; text-align: right;"><strong>${escapeHtml(formatEuro(totalPrice))}</strong></td>
              </tr>
              ${ministerialAmount ? `<tr><td colspan="3" style="padding: 8px 10px; text-align: right;">Coperto dal buono</td><td style="padding: 8px 10px; text-align: right;">${escapeHtml(formatEuro(ministerialAmount))}</td></tr><tr><td colspan="3" style="padding: 8px 10px; text-align: right;">Saldo da pagare</td><td style="padding: 8px 10px; text-align: right;">${escapeHtml(formatEuro(balanceAmount ?? 0))}</td></tr>` : ""}
              ${savingsTotalRow}
            </tbody>
          </table>

          ${ibanBlock}

          <p style="margin: 24px 0 0; color: #6b7280; font-size: 13px;">
            Questa email è una ricevuta riepilogativa automatica dell’adesione alla convenzione libri.
          </p>
        </div>
      </div>
    </div>
  `;
}

async function sendBookConventionReceiptEmail(params: {
  to: string;
  profile: BookReceiptProfile;
  fiscalCodeOrVat: string;
  billingShippingAddress: string | null;
  paymentMethod: PaymentMethod;
  balancePaymentMethod?: BalancePaymentMethod | null;
  ministerialAmount?: number;
  balanceAmount?: number;
  selectedBooks: BookConventionBook[];
  totalPrice: number;
  activeRounds: { id: string; starts_at: string; delivery_mode: DeliveryMode }[];
}) {
  if (!params.to) return false;

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM;

  if (!host || !user || !pass || !from) {
    console.warn("SMTP non configurato: email ricevuta convenzione libri non inviata.");
    return false;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user,
      pass,
    },
  });

  await transporter.sendMail({
    from,
    to: params.to,
    subject: "Conferma adesione convenzione libri ASTRA",
    html: buildBookConventionReceiptHtml({
      profile: params.profile,
      fiscalCodeOrVat: params.fiscalCodeOrVat,
      billingShippingAddress: params.billingShippingAddress,
      paymentMethod: params.paymentMethod,
      balancePaymentMethod: params.balancePaymentMethod,
      ministerialAmount: params.ministerialAmount,
      balanceAmount: params.balanceAmount,
      selectedBooks: params.selectedBooks,
      totalPrice: params.totalPrice,
      activeRounds: params.activeRounds,
    }),
  });

  return true;
}

async function getSupabase() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
      },
    }
  );
}

function getServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Configurazione Supabase server mancante.");
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function getCurrentCollection(client: SupabaseClient) {
  const { data, error } = await client.from("book_store_collections").select("*")
    .order("number", { ascending: false }).limit(1).single<BookStoreCollection>();
  if (error) throw error;
  return data;
}

function privateJson(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}

function logRouteError(context: string, error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : undefined;
  console.error(context, code ? { code } : error instanceof Error ? error.message : "Errore del servizio libri");
}

// GET /api/book-convention
// Restituisce la convenzione libri, le raccolte disponibili, i libri collegati e l'eventuale adesione dell'utente.
export async function GET() {
  const authClient = await getSupabase();

  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return privateJson({ error: "Non autenticato." }, 401);
  }

  try {
    const serviceClient = getServiceClient();
    const { data: conventionRows, error: conventionError } = await serviceClient
      .from("book_conventions")
      .select("id, titolo, descrizione, attiva, ordine")
      .order("ordine", { ascending: true })
      .order("id", { ascending: true });

    if (conventionError) throw conventionError;

    const allConventions = (conventionRows ?? [])
      .map((item) => normalizeConventionRow(item))
      .filter(
        (item): item is BookConventionSummary => item !== null
      );

    const store = await getCurrentCollection(serviceClient);
    const storeOpen = bookStoreIsOpen(store);
    const enabled = new Set((conventionRows ?? []).filter(row => row.attiva).map(row => Number(row.id)));
    const adhesionFields =
      "id, convention_id, collection_id, order_delivery, selected_year, selected_book_ids, selected_books, total_price, fiscal_code_or_vat, billing_shipping_address, payment_method, customer_details, ministerial_code, balance_payment_method, ministerial_amount, balance_amount, created_at";

    const [roundsResult, booksResult, adhesionsResult, profileResult] = await Promise.all([
      serviceClient.from("book_store_collections").select("id,number,opened_at,closed_at")
        .order("number", { ascending: false }),
      storeOpen && store.book_ids.length ? serviceClient
        .from("book_convention_books")
        .select(
          "id, convention_id, title, card_title, price, original_price, isbn, reference_year, reference_years, description, sort_order, product_type, bundle_items, study_area, is_active, cover_image"
        )
        .in("id", store.book_ids)
        .eq("is_active", true)
        .order("study_area", { ascending: true })
        .order("reference_year", { ascending: true })
        .order("sort_order", { ascending: true })
        .order("title", { ascending: true }) : { data: [], error: null },
      serviceClient
        .from("book_convention_adhesions")
        .select(adhesionFields)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(200),
      serviceClient
        .from("profiles")
        .select("nome, cognome, email_istituzionale, numero_telefono")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    if (roundsResult.error) throw roundsResult.error;
    if (booksResult.error) throw booksResult.error;
    if (adhesionsResult.error) throw adhesionsResult.error;
    if (profileResult.error) throw profileResult.error;

    const rounds = roundsResult.data ?? [];
    const activeRounds = storeOpen ? rounds.filter(round => round.id === store.id) : [];

    const adhesions = (adhesionsResult.data ?? [])
      .map((adhesion) => normalizeAdhesionRow(adhesion))
      .filter(
        (adhesion): adhesion is BookConventionAdhesion => adhesion !== null
      );
    const activeAdhesions = adhesions.filter(adhesion => storeOpen && adhesion.round_id === store.id);

    const normalizedBooks = (booksResult.data ?? [])
      .map((book) => normalizeBookRow(book))
      .filter((book): book is BookConventionBook => book !== null)
      .filter((book) => enabled.has(book.convention_id) &&
        book.reference_years.every((year) =>
          (BOOK_YEARS_BY_STUDY_AREA[book.study_area] as readonly BookYear[]).includes(
            year
          )
        )
      );

    const catalogBooks: BookConventionCatalogBook[] = normalizedBooks.map((book) => {
      let availabilityReason: BookConventionCatalogBook["availability_reason"] = null;
      const adheredYears = activeAdhesions.filter(adhesion => adhesion.convention_id === book.convention_id)
        .map(adhesion => adhesion.selected_year).filter(year => book.reference_years.includes(year));
      if (book.price === null) availabilityReason = "price_unavailable";
      else if (adheredYears.length === book.reference_years.length) {
        availabilityReason = "already_adhered";
      }

      return {
        ...book,
        is_available: availabilityReason === null,
        availability_reason: availabilityReason,
        adhered_years: normalizeBookYears(adheredYears),
        active_round_id: store.id,
        delivery_mode: store.policy,
      };
    });

    // Compatibilità con la modale esistente: `books` contiene solo elementi selezionabili.
    const selectableBooks = catalogBooks.filter(
      (book) =>
        book.is_available &&
        book.reference_years.some((year) => !book.adhered_years.includes(year))
    );
    const activeAdhesion = activeAdhesions[0] ?? null;
    const latestAdhesion = adhesions[0] ?? null;
    const receiptProfile = getUserProfileForReceipt(
      user,
      (profileResult.data as BookProfileRow | null) ?? null
    );

    const visibleIds = new Set([...catalogBooks, ...adhesions].map(row => row.convention_id));
    const conventions = allConventions.filter(row => visibleIds.has(row.id));
    return privateJson({
      ok: true,
      storeOpen,
      convention: conventions[0] ?? null,
      conventions,
      activeRound: activeRounds[0] ?? null,
      activeRounds,
      rounds,
      canAdhere: selectableBooks.length > 0,
      books: selectableBooks,
      booksByYear: groupBooksByYear(selectableBooks),
      catalogBooks,
      catalogByArea: groupBooksByArea(catalogBooks),
      studyAreas: STUDY_AREAS,
      hasAdhered: Boolean(activeAdhesion),
      adhesion: activeAdhesion ?? latestAdhesion,
      activeAdhesion,
      activeAdhesions,
      latestAdhesion,
      profile: {
        firstName: receiptProfile.firstName,
        lastName: receiptProfile.lastName,
        email: receiptProfile.email,
        phone: receiptProfile.phone,
      },
    });
  } catch (error) {
    logRouteError("Errore caricamento convenzione libri", error);
    return privateJson(
      { error: "Non è stato possibile caricare la convenzione libri." },
      500
    );
  }
}

type GroupedAdhesionInput = {
  conventionId: number;
  roundId: string;
  selectedYear: BookYear;
  bookIds: number[];
};

async function submitGroupedAdhesions(params: {
  serviceClient: SupabaseClient;
  user: User;
  submissions: unknown[];
  requestedDelivery: unknown;
  expectedTotalCents: unknown;
  store: BookStoreCollection;
  paymentMethod: PaymentMethod;
  balancePaymentMethod?: BalancePaymentMethod | null;
  fiscalCodeOrVat: string;
  billingShippingAddress: string;
  customerDetails: BookCustomerDetails;
  ministerialCode: string | null;
  ministerialAmount: unknown;
}) {
  const {
    serviceClient,
    user,
    submissions,
    store,
    requestedDelivery,
    paymentMethod,
    fiscalCodeOrVat,
    billingShippingAddress,
    customerDetails,
    ministerialCode,
    ministerialAmount,
    balancePaymentMethod,
  } = params;

  if (submissions.length === 0 || submissions.length > 50) {
    return privateJson({ error: "Selezione delle raccolte non valida." }, 400);
  }

  const normalizedGroups: GroupedAdhesionInput[] = [];

  for (const rawSubmission of submissions) {
    if (
      !rawSubmission ||
      typeof rawSubmission !== "object" ||
      Array.isArray(rawSubmission)
    ) {
      return privateJson({ error: "Selezione delle raccolte non valida." }, 400);
    }

    const row = rawSubmission as Record<string, unknown>;
    const rawConventionId = row.convention_id;
    if (
      !(
        typeof rawConventionId === "number" ||
        (typeof rawConventionId === "string" && rawConventionId.trim().length > 0)
      )
    ) {
      return privateJson({ error: "Convenzione non valida." }, 400);
    }

    const conventionId = Number(rawConventionId);
    const roundId = cleanRequiredString(row.round_id);
    const selectedYear = row.selected_year;

    if (!hasOnlyValidUniqueBookIds(row.selected_book_ids)) {
      return privateJson({ error: "Selezione delle proposte non valida." }, 400);
    }

    const bookIds = cleanBookIds(row.selected_book_ids);

    if (!Number.isInteger(conventionId) || conventionId <= 0) {
      return privateJson({ error: "Convenzione non valida." }, 400);
    }

    if (!UUID_PATTERN.test(roundId)) {
      return privateJson({ error: "Raccolta non valida." }, 400);
    }

    if (!isBookYear(selectedYear)) {
      return privateJson({ error: "Anno di corso non valido." }, 400);
    }

    if (bookIds.length === 0) {
      return privateJson({ error: "Seleziona almeno una proposta." }, 400);
    }

    normalizedGroups.push({ conventionId, roundId, selectedYear, bookIds });
  }

  const groupKeys = normalizedGroups.map(
    (group) => `${group.conventionId}:${group.roundId}:${group.selectedYear}`
  );
  if (new Set(groupKeys).size !== groupKeys.length) {
    return privateJson({ error: "La stessa raccolta è presente più di una volta." }, 400);
  }

  const selectedBookIds = normalizedGroups.flatMap((group) => group.bookIds);
  if (selectedBookIds.length > 50) {
    return privateJson({ error: "La selezione contiene troppe proposte." }, 400);
  }
  const uniqueSelectedBookIds = Array.from(new Set(selectedBookIds));

  const conventionIds = Array.from(
    new Set(normalizedGroups.map((group) => group.conventionId))
  );
  const { data: conventionRows, error: conventionsError } = await serviceClient
    .from("book_conventions")
    .select("id, attiva")
    .in("id", conventionIds);

  if (conventionsError) throw conventionsError;

  const activeConventionIds = new Set(
    (conventionRows ?? [])
      .filter((convention) => convention.attiva === true)
      .map((convention) => Number(convention.id))
  );
  if (conventionIds.some((conventionId) => !activeConventionIds.has(conventionId))) {
    return privateJson(
      { error: "Una o più convenzioni non sono più disponibili." },
      409
    );
  }

  if (!bookStoreIsOpen(store) || normalizedGroups.some(group => group.roundId !== store.id)) {
    return privateJson({ error: "La raccolta è cambiata. Ricarica il catalogo." }, 409);
  }
  const delivery = requestedDelivery ?? store.policy;
  if (!isDeliveryMode(delivery) || (store.policy !== "choice" && delivery !== store.policy)) {
    return privateJson({ error: "Scegli una modalità di consegna disponibile." }, 409);
  }
  const requiresAddress = delivery === "home";

  if (
    requiresAddress &&
    (billingShippingAddress.length < 8 || billingShippingAddress.length > 1000)
  ) {
    return privateJson(
      { error: "Inserisci un indirizzo di consegna completo." },
      400
    );
  }

  const [booksResult, existingResult] = await Promise.all([
    serviceClient
      .from("book_convention_books")
      .select(
        "id, convention_id, title, card_title, price, original_price, isbn, reference_year, reference_years, description, sort_order, product_type, bundle_items, study_area, is_active, cover_image"
      )
      .eq("is_active", true)
      .in("id", uniqueSelectedBookIds),
    serviceClient
      .from("book_convention_adhesions")
      .select("id, convention_id, round_id:collection_id, selected_year")
      .eq("user_id", user.id)
      .in("convention_id", conventionIds)
      .eq("collection_id", store.id),
  ]);

  if (booksResult.error) throw booksResult.error;
  if (existingResult.error) throw existingResult.error;

  const normalizedBooks = (booksResult.data ?? [])
    .map((book) => normalizeBookRow(book))
    .filter((book): book is BookConventionBook => book !== null);
  const booksById = new Map(normalizedBooks.map((book) => [book.id, book]));
  const availableIds = new Set(store.book_ids);
  const existingByGroup = new Map(
    (existingResult.data ?? []).map((adhesion) => [
      `${Number(adhesion.convention_id)}:${String(adhesion.round_id)}:${String(adhesion.selected_year)}`,
      String(adhesion.id),
    ])
  );

  for (const group of normalizedGroups) {
    const selectedBooks = group.bookIds
      .map((bookId) => booksById.get(bookId))
      .filter((book): book is BookConventionBook => Boolean(book));

    if (
      selectedBooks.length !== group.bookIds.length ||
      selectedBooks.some((book) => book.convention_id !== group.conventionId) ||
      selectedBooks.some(
        (book) =>
          !book.reference_years.includes(group.selectedYear) ||
          !(BOOK_YEARS_BY_STUDY_AREA[book.study_area] as readonly BookYear[]).includes(
            group.selectedYear
          )
      ) ||
      selectedBooks.some((book) => book.price === null) ||
      group.bookIds.some(
        (bookId) =>
          !availableIds.has(bookId)
      )
    ) {
      return privateJson(
        { error: "Una o più proposte selezionate non sono disponibili." },
        409
      );
    }
  }

  const receiptRound = { id: store.id, starts_at: store.opened_at!, delivery_mode: delivery };
  const preparedGroups = normalizedGroups.map((group) => {
    const selectedBooks = group.bookIds.map((bookId) => booksById.get(bookId)!);

    return {
      ...group,
      selectedBooks,
      totalPrice:
        selectedBooks.reduce(
          (sum, book) => sum + priceToCents(book.price ?? 0),
          0
        ) / 100,
      existingAdhesionId:
        existingByGroup.get(
          `${group.conventionId}:${group.roundId}:${group.selectedYear}`
        ) ?? null,
    };
  });

  if (params.expectedTotalCents !== undefined && params.expectedTotalCents !==
      preparedGroups.reduce((sum, group) => sum + priceToCents(group.totalPrice), 0)) {
    return privateJson({ error: "Il prezzo del carrello è cambiato. Aggiorna la pagina e ricontrolla il totale." }, 409);
  }
  const groupsToInsert = preparedGroups.filter(
    (group) => !group.existingAdhesionId
  );
  let payments: ReturnType<typeof allocateBookPayments> = [];
  if (groupsToInsert.length > 0) {
    try {
      payments = allocateBookPayments(paymentMethod, ministerialCode, balancePaymentMethod ?? null, ministerialAmount, groupsToInsert.map(group => group.totalPrice));
    } catch (paymentError) {
      return privateJson({ error: (paymentError as Error).message }, 400);
    }
  }
  let insertedRows: Array<{
    id: string;
    convention_id: number;
    round_id: string;
    selected_year: BookYear;
  }> = [];

  if (groupsToInsert.length > 0) {
    const { data: inserted, error: insertError } = await serviceClient
      .from("book_convention_adhesions")
      .insert(
        groupsToInsert.map((group, index) => ({
          user_id: user.id,
          convention_id: group.conventionId,
          collection_id: group.roundId,
          order_delivery: delivery,
          selected_year: group.selectedYear,
          selected_book_ids: group.selectedBooks.map((book) => book.id),
          selected_books: group.selectedBooks.map((book) => ({
            id: book.id,
            title: book.title,
            card_title: book.card_title,
            price: book.price,
            reference_year: group.selectedYear,
            reference_years: book.reference_years,
            description: book.description,
            product_type: book.product_type,
            bundle_items: book.bundle_items,
            study_area: book.study_area,
            cover_image: book.cover_image,
            isbn: book.isbn,
            original_price: book.original_price,
          })),
          total_price: group.totalPrice,
          fiscal_code_or_vat: fiscalCodeOrVat,
          billing_shipping_address: billingShippingAddress,
          customer_details: customerDetails,
          ...payments[index],
        }))
      )
      .select("id, convention_id, round_id:collection_id, selected_year");

    if (insertError) {
      if (insertError.code === "P0001") return privateJson({ error: "Il catalogo è cambiato. Ricarica la pagina." }, 409);
      if (insertError.code === "23505") {
        const { data: concurrentRows, error: concurrentError } =
          await serviceClient
            .from("book_convention_adhesions")
            .select("id, convention_id, round_id:collection_id, selected_year")
            .eq("user_id", user.id)
            .in("convention_id", conventionIds)
            .eq("collection_id", store.id)
            .in(
              "selected_year",
              normalizedGroups.map((group) => group.selectedYear)
            );

        if (concurrentError) throw concurrentError;

        const concurrentIdsByGroup = new Map(
          (concurrentRows ?? []).map((row) => [
            `${Number(row.convention_id)}:${String(row.round_id)}:${String(row.selected_year)}`,
            String(row.id),
          ])
        );
        const concurrentAdhesionIds = preparedGroups
          .map((group) =>
            concurrentIdsByGroup.get(
              `${group.conventionId}:${group.roundId}:${group.selectedYear}`
            )
          )
          .filter((id): id is string => Boolean(id));

        if (concurrentAdhesionIds.length === preparedGroups.length) {
          return privateJson({
            ok: true,
            hasAdhered: true,
            adhesionIds: concurrentAdhesionIds,
            message: "Le adesioni selezionate risultano già registrate.",
          });
        }

        return privateJson(
          {
            error:
              "Una delle adesioni è stata registrata nel frattempo. Aggiorna la pagina e riprova per le altre proposte.",
          },
          409
        );
      }
      throw insertError;
    }

    insertedRows = (inserted ?? []).map((row) => ({
      id: String(row.id),
      convention_id: Number(row.convention_id),
      round_id: String(row.round_id),
      selected_year: isBookYear(row.selected_year)
        ? row.selected_year
        : BOOK_YEARS[0],
    }));
  }

  const adhesionIds = [
    ...preparedGroups
      .map((group) => group.existingAdhesionId)
      .filter((id): id is string => Boolean(id)),
    ...insertedRows.map((row) => row.id),
  ];

  if (groupsToInsert.length === 0) {
    return privateJson({
      ok: true,
      hasAdhered: true,
      adhesionIds,
      message: "Le adesioni selezionate risultano già registrate.",
    });
  }

  let emailSent = false;

  try {
    const profile: BookReceiptProfile = { firstName: customerDetails.first_name, lastName: customerDetails.last_name, email: customerDetails.email, phone: customerDetails.phone };
    const insertedBooks = groupsToInsert.flatMap((group) =>
      group.selectedBooks.map((book) => ({
        ...book,
        reference_year: group.selectedYear,
      }))
    );
    const insertedTotal = groupsToInsert.reduce(
      (sum, group) => sum + priceToCents(group.totalPrice),
      0
    ) / 100;
    emailSent = await sendBookConventionReceiptEmail({
      to: profile.email,
      profile,
      fiscalCodeOrVat,
      billingShippingAddress,
      balancePaymentMethod: payments.some(payment => payment.balance_amount > 0) ? balancePaymentMethod : null,
      ministerialAmount: payments.reduce((sum, payment) => sum + priceToCents(payment.ministerial_amount), 0) / 100,
      balanceAmount: payments.reduce((sum, payment) => sum + priceToCents(payment.balance_amount), 0) / 100,
      paymentMethod,
      selectedBooks: insertedBooks,
      totalPrice: insertedTotal,
      activeRounds: [receiptRound],
    });
  } catch (mailError) {
    logRouteError(
      `Errore invio email ricevuta convenzioni libri (${insertedRows
        .map((row) => row.id)
        .join(",")})`,
      mailError
    );
  }

  return privateJson({
    ok: true,
    hasAdhered: true,
    adhesionIds,
    emailSent,
    message: emailSent
      ? "Adesione registrata correttamente. Ti abbiamo inviato una mail di conferma."
      : "Adesione registrata correttamente. La mail di conferma non è al momento disponibile.",
  });
}

// POST /api/book-convention
// Crea una nuova adesione alla convenzione libri per l'utente loggato.
export async function POST(req: NextRequest) {
  const authClient = await getSupabase();

  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return privateJson({ error: "Non autenticato." }, 401);
  }

  let body: {
    submissions?: unknown;
    delivery_mode?: unknown;
    expected_total_cents?: unknown;
    convention_id?: unknown;
    round_id?: unknown;
    selected_year?: unknown;
    selected_book_ids?: unknown;
    payment_method?: unknown;
    fiscal_code_or_vat?: unknown;
    billing_shipping_address?: unknown;
    customer_details?: unknown;
    ministerial_code?: unknown;
    balance_payment_method?: unknown;
    ministerial_amount?: unknown;
  } = {};

  try {
    const parsedBody: unknown = await req.json();
    if (
      parsedBody &&
      typeof parsedBody === "object" &&
      !Array.isArray(parsedBody)
    ) {
      body = parsedBody;
    }
  } catch {
    body = {};
  }

  const conventionId =
    typeof body.convention_id === "number" ||
    typeof body.convention_id === "string"
      ? Number(body.convention_id)
      : null;
  const requestedRoundId = cleanRequiredString(body.round_id);
  const requestedSelectedYear = body.selected_year;
  const selectedBookIds = cleanBookIds(body.selected_book_ids);
  const paymentMethod = body.payment_method;
  const fiscalCodeOrVat = cleanRequiredString(body.fiscal_code_or_vat)
    .toUpperCase()
    .replace(/\s+/g, "");
  let billingShippingAddress = "";
  let customerDetails: BookCustomerDetails;
  let ministerialCode: string | null;
  let balancePaymentMethod: BalancePaymentMethod | null;

  if (!/^[A-Z0-9]{11,20}$/.test(fiscalCodeOrVat)) {
    return privateJson({ error: "Inserisci un codice fiscale o una partita IVA validi." }, 400);
  }

  if (!isPaymentMethod(paymentMethod)) {
    return privateJson({ error: "Metodo di pagamento non valido." }, 400);
  }

  try {
    const { data: profileData, error: profileError } = await getServiceClient()
      .from("profiles").select("nome, cognome, email_istituzionale, numero_telefono")
      .eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    const profile = getUserProfileForReceipt(user, profileData as BookProfileRow | null);
    try {
      customerDetails = validateBookCustomerDetails(body.customer_details, profile);
      const payment = validateBookPaymentDetails(paymentMethod, body.ministerial_code, body.balance_payment_method);
      ministerialCode = payment.ministerialCode;
      balancePaymentMethod = payment.balancePaymentMethod;
      billingShippingAddress = bookCustomerAddress(customerDetails);
    } catch (validationError) {
      return privateJson({ error: validationError instanceof Error ? validationError.message : "Controlla i dati dell’ordine." }, 400);
    }
  } catch (profileError) {
    logRouteError("Errore lettura dati del profilo per l’ordine libri", profileError);
    return privateJson({ error: "Impossibile recuperare i dati del tuo profilo. Riprova tra poco." }, 503);
  }

  if (requestedSelectedYear !== undefined && !isBookYear(requestedSelectedYear)) {
    return privateJson({ error: "Anno di corso non valido." }, 400);
  }

  try {
    const serviceClient = getServiceClient();
    const store = await getCurrentCollection(serviceClient);
    if (!bookStoreIsOpen(store)) return privateJson({ error: "La raccolta ordini è chiusa." }, 409);
    let submissions = body.submissions;
    if (submissions === undefined) {
      let year = requestedSelectedYear;
      if (year === undefined && selectedBookIds.length) {
        const { data, error } = await serviceClient.from("book_convention_books")
          .select("reference_year").eq("id", selectedBookIds[0]).maybeSingle();
        if (error) throw error;
        year = data?.reference_year;
      }
      submissions = [{ convention_id: conventionId, round_id: requestedRoundId || store.id,
        selected_year: year, selected_book_ids: body.selected_book_ids }];
    }
    if (!Array.isArray(submissions)) return privateJson({ error: "Selezione non valida." }, 400);
    return await submitGroupedAdhesions({ serviceClient, user, store, submissions,
      requestedDelivery: body.delivery_mode, expectedTotalCents: body.expected_total_cents,
      paymentMethod, fiscalCodeOrVat, billingShippingAddress,
      customerDetails, ministerialCode, ministerialAmount: body.ministerial_amount, balancePaymentMethod });
  } catch (error) {
    logRouteError("Errore registrazione ordine libri", error);
    return privateJson({ error: "Non è stato possibile registrare l’ordine. Riprova tra poco." }, 500);
  }
}
