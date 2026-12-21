export const PAYMENT_METHODS = [
  "contanti",
  "bonifico",
  "carta",
  "bonus_cultura",
  "carta_del_docente",
  "bonus_di_merito",
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  contanti: "Contanti",
  bonifico: "Bonifico",
  carta: "Carta",
  bonus_cultura: "Bonus ministeriale",
  carta_del_docente: "Carta del docente",
  bonus_di_merito: "Carta del merito",
};

export const BALANCE_PAYMENT_METHODS = ["carta", "contanti", "bonifico"] as const;
export type BalancePaymentMethod = (typeof BALANCE_PAYMENT_METHODS)[number];
export type BookCustomerDetails = {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  street_address: string;
  postal_code: string;
  city: string;
};

export function requiresMinisterialCode(method: string | null | undefined) {
  return ["bonus_cultura", "carta_del_docente", "bonus_di_merito"].includes(method ?? "");
}

export function normalizeBookCustomerDetails(value: unknown): BookCustomerDetails | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const field = (key: keyof BookCustomerDetails) => typeof row[key] === "string" ? row[key].trim().replace(/\s+/g, " ") : "";
  return { first_name: field("first_name"), last_name: field("last_name"), email: field("email"), phone: field("phone"), street_address: field("street_address"), postal_code: field("postal_code"), city: field("city") };
}

export function validateBookCustomerDetails(value: unknown, profile: { firstName: string; lastName: string; email: string }): BookCustomerDetails {
  const input = normalizeBookCustomerDetails(value);
  if (!input) throw new Error("Completa i dati di fatturazione.");
  // Account names and email take precedence over any values sent by the browser.
  const result = { ...input, first_name: profile.firstName.trim() || input.first_name, last_name: profile.lastName.trim() || input.last_name, email: profile.email.trim() };
  if ([result.first_name, result.last_name].some(name => name.length < 1 || name.length > 100)) throw new Error("Inserisci nome e cognome.");
  if (!result.email || result.email.length > 254) throw new Error("Controlla la mail del tuo account.");
  const digits = result.phone.replace(/\D/g, "");
  if (!/^[+\d ()/.-]+$/.test(result.phone) || digits.length < 7 || digits.length > 15 || result.phone.length > 40) throw new Error("Inserisci un numero di telefono valido.");
  if (result.street_address.length < 4 || result.street_address.length > 300) throw new Error("Inserisci via e numero civico.");
  if (!/^\d{5}$/.test(result.postal_code)) throw new Error("Inserisci un CAP di 5 cifre.");
  if (result.city.length < 2 || result.city.length > 100) throw new Error("Inserisci la città.");
  return result;
}

export function bookCustomerAddress(customer: BookCustomerDetails) {
  return `${customer.street_address}, ${customer.postal_code} ${customer.city}`;
}

export function validateBookPaymentDetails(method: PaymentMethod, code: unknown, balance: unknown) {
  if (!requiresMinisterialCode(method)) return { ministerialCode: null, balancePaymentMethod: null };
  const ministerialCode = typeof code === "string" ? code.trim() : "";
  if (ministerialCode.length < 3 || ministerialCode.length > 100 || /[\s\u0000-\u001f\u007f<>]/.test(ministerialCode)) throw new Error("Inserisci il codice del buono ministeriale, senza spazi.");
  if (balance !== null && balance !== undefined && balance !== "" && !BALANCE_PAYMENT_METHODS.includes(balance as BalancePaymentMethod)) throw new Error("Scegli una modalità valida per l’eventuale saldo.");
  return { ministerialCode, balancePaymentMethod: balance ? balance as BalancePaymentMethod : null };
}

export function formatBookPaymentMethod(method: string | null | undefined, balance?: string | null) {
  if (!method) return "—";
  const label = PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method.replaceAll("_", " ");
  return requiresMinisterialCode(method) && balance && BALANCE_PAYMENT_METHODS.includes(balance as BalancePaymentMethod)
    ? `${label} + ${PAYMENT_METHOD_LABELS[balance as BalancePaymentMethod]}` : label;
}

export function allocateBookPayments(method: PaymentMethod, code: string | null, balance: BalancePaymentMethod | null, amount: unknown, totals: number[]) {
  const cents = totals.map(total => Math.round((total + Number.EPSILON) * 100));
  const total = cents.reduce((sum, value) => sum + value, 0);
  let voucher = 0;
  if (requiresMinisterialCode(method)) {
    const raw = typeof amount === "number" ? String(amount) : typeof amount === "string" ? amount.trim().replace(",", ".") : "";
    const parsed = /^\d+(?:\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN;
    voucher = Math.round(parsed * 100);
    if (!Number.isSafeInteger(voucher) || voucher <= 0) throw new Error("Inserisci l’importo coperto dal buono, con al massimo due decimali.");
    if (voucher > total) throw new Error("L’importo del buono non può superare il totale dell’ordine.");
    if (voucher < total && !balance) throw new Error("Scegli come pagare il saldo non coperto dal buono.");
  }
  let remainingVoucher = voucher;
  return cents.map(totalCents => {
    const used = Math.min(totalCents, remainingVoucher);
    remainingVoucher -= used;
    const remaining = totalCents - used;
    const usesVoucher = used > 0 || (requiresMinisterialCode(method) && totalCents === 0);
    return {
      payment_method: usesVoucher ? method : requiresMinisterialCode(method) ? balance! : method,
      ministerial_code: usesVoucher ? code : null,
      ministerial_amount: used / 100,
      balance_amount: remaining / 100,
      balance_payment_method: used && remaining > 0 ? balance : null,
    };
  });
}

export const BOOK_YEARS = [
  "primo_anno",
  "secondo_anno",
  "terzo_anno",
  "quarto_anno",
  "quinto_anno",
  "sesto_anno",
] as const;

export type BookYear = (typeof BOOK_YEARS)[number];

export function normalizeBookYears(
  value: unknown,
  fallback?: BookYear | null
): BookYear[] {
  const requestedYears = Array.isArray(value) ? value : [];
  const selectedYears = new Set(
    requestedYears.filter(
      (year): year is BookYear =>
        typeof year === "string" && BOOK_YEARS.includes(year as BookYear)
    )
  );

  if (selectedYears.size === 0 && fallback) {
    selectedYears.add(fallback);
  }

  return BOOK_YEARS.filter((year) => selectedYears.has(year));
}

export const BOOK_YEAR_LABELS: Record<BookYear, string> = {
  primo_anno: "Primo anno",
  secondo_anno: "Secondo anno",
  terzo_anno: "Terzo anno",
  quarto_anno: "Quarto anno",
  quinto_anno: "Quinto anno",
  sesto_anno: "Sesto anno",
};

export const PRODUCT_TYPES = ["book", "bundle"] as const;

export type ProductType = (typeof PRODUCT_TYPES)[number];

export type BookBundleItem = {
  title: string;
  isbn: string | null;
};

export function normalizeBookBundleItems(value: unknown): BookBundleItem[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((item) => {
    if (typeof item === "string") {
      const title = item.trim();
      return title ? [{ title, isbn: null }] : [];
    }

    if (!item || typeof item !== "object" || Array.isArray(item)) return [];

    const row = item as Record<string, unknown>;
    const title = typeof row.title === "string" ? row.title.trim() : "";
    if (!title) return [];

    const normalizedIsbn =
      typeof row.isbn === "string"
        ? row.isbn.trim().toUpperCase().replace(/[\s-]/g, "")
        : "";
    const isbn = /^(?:[0-9]{13}|[0-9]{9}[0-9X])$/.test(normalizedIsbn)
      ? normalizedIsbn
      : null;

    return [{ title, isbn }];
  });
}

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  book: "Libro",
  bundle: "Bundle",
};

export const STUDY_AREAS = [
  "medicina_chirurgia",
  "odontoiatria_igiene_dentale",
  "professioni_sanitarie",
] as const;

export type StudyArea = (typeof STUDY_AREAS)[number];

export const STUDY_AREA_LABELS: Record<StudyArea, string> = {
  medicina_chirurgia: "Medicina e Chirurgia",
  odontoiatria_igiene_dentale: "Odontoiatria e Igiene Dentale",
  professioni_sanitarie: "Professioni sanitarie",
};

export const BOOK_YEARS_BY_STUDY_AREA = {
  medicina_chirurgia: BOOK_YEARS,
  odontoiatria_igiene_dentale: [
    "primo_anno",
    "secondo_anno",
    "terzo_anno",
  ],
  professioni_sanitarie: [
    "primo_anno",
    "secondo_anno",
    "terzo_anno",
  ],
} as const satisfies Record<StudyArea, readonly BookYear[]>;

export function isBookYearAllowedForStudyArea(
  studyArea: StudyArea,
  year: BookYear
) {
  const allowedYears = BOOK_YEARS_BY_STUDY_AREA[studyArea] as readonly BookYear[];
  return allowedYears.includes(year);
}

export const DELIVERY_MODES = ["university", "home"] as const;

export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  university: "Consegna in università",
  home: "Consegna a domicilio",
};

export const BOOK_CONVENTION_BANK_DETAILS = {
  bank: "Intesa San Paolo SPA",
  iban: "IT72D0306951150100000009695",
  accountHolder: "CP GROUP SRLS",
} as const;

const BOOK_CONVENTION_COVER_PATH =
  "/storage/v1/object/public/book-conventions/";

export function normalizeBookConventionCoverUrl(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) return null;

  try {
    const baseUrl = new URL(supabaseUrl);
    const coverUrl = new URL(value.trim());
    const basePath = baseUrl.pathname.replace(/\/$/, "");
    const expectedPath = `${basePath}${BOOK_CONVENTION_COVER_PATH}`;

    if (
      coverUrl.origin !== baseUrl.origin ||
      !coverUrl.pathname.startsWith(expectedPath) ||
      coverUrl.pathname.length <= expectedPath.length ||
      coverUrl.username ||
      coverUrl.password ||
      coverUrl.search ||
      coverUrl.hash
    ) {
      return null;
    }

    return coverUrl.href;
  } catch {
    return null;
  }
}

export type BookDeliveryPolicy = DeliveryMode | "choice";
export type BookStorePeriod = {
  id: string;
  number: number;
  opened_at: string | null;
  closed_at: string | null;
};
export type BookStoreCollection = BookStorePeriod & {
  policy: BookDeliveryPolicy;
  book_ids: number[];
  revision: number;
};

export function bookStoreIsOpen(period: BookStorePeriod) {
  return Boolean(period.opened_at && !period.closed_at);
}

export function bookCollectionLabel(period: BookStorePeriod) {
  if (period.number === 0) return "Archivio ordini precedenti";
  return `Raccolta ${period.number}${period.opened_at ? "" : " · in preparazione"}`;
}

export type BookConventionSummary = {
  id: number;
  titolo: string;
  descrizione: string | null;
  attiva: boolean;
  ordine: number;
};

export type BookConventionBook = {
  card_title: string;
  id: number;
  convention_id: number;
  title: string;
  price: number | null;
  reference_year: BookYear;
  reference_years: BookYear[];
  description: string | null;
  sort_order: number | null;
  product_type: ProductType;
  bundle_items: BookBundleItem[];
  study_area: StudyArea;
  is_active: boolean;
  cover_image: string | null;
  isbn: string | null;
  original_price: number | null;
};

export type BookAvailabilityReason =
  | "convention_inactive"
  | "round_inactive"
  | "not_in_round"
  | "price_unavailable"
  | "already_adhered"
  | null;

export type BookConventionCatalogBook = BookConventionBook & {
  is_available: boolean;
  availability_reason: BookAvailabilityReason;
  adhered_years: BookYear[];
  active_round_id: string | null;
  delivery_mode: BookDeliveryPolicy | null;
};

export type SelectedBookSnapshot = {
  card_title?: string;
  id?: number;
  title?: string;
  price?: number | null;
  reference_year?: BookYear;
  reference_years?: BookYear[];
  description?: string | null;
  product_type?: ProductType;
  bundle_items?: BookBundleItem[];
  study_area?: StudyArea;
  cover_image?: string | null;
  isbn?: string | null;
  original_price?: number | null;
};

export type BookConventionAdhesion = {
  order_delivery: DeliveryMode | null;
  id: string;
  convention_id: number;
  round_id: string | null;
  selected_year: BookYear;
  selected_book_ids: number[] | null;
  selected_books: SelectedBookSnapshot[] | null;
  total_price: number | null;
  fiscal_code_or_vat: string | null;
  billing_shipping_address: string | null;
  payment_method: PaymentMethod | string | null;
  customer_details: BookCustomerDetails | null;
  ministerial_code: string | null;
  balance_payment_method: BalancePaymentMethod | null;
  ministerial_amount: number | null;
  balance_amount: number | null;
  created_at: string;
};

export type BookConventionApiResponse = {
  ok?: boolean;
  convention?: BookConventionSummary;
  conventions?: BookConventionSummary[];
  storeOpen: boolean;
  activeRound?: BookStorePeriod | null;
  activeRounds?: BookStorePeriod[];
  rounds?: BookStorePeriod[];
  canAdhere?: boolean;
  books?: BookConventionCatalogBook[];
  booksByYear?: Record<BookYear, BookConventionCatalogBook[]>;
  catalogBooks?: BookConventionCatalogBook[];
  catalogByArea?: Record<
    StudyArea,
    Record<BookYear, BookConventionCatalogBook[]>
  >;
  studyAreas?: StudyArea[];
  hasAdhered?: boolean;
  adhesion?: BookConventionAdhesion | null;
  activeAdhesion?: BookConventionAdhesion | null;
  activeAdhesions?: BookConventionAdhesion[];
  latestAdhesion?: BookConventionAdhesion | null;
  profile?: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
  };
  error?: string;
};

export type BookConventionSubmitResponse = {
  ok?: boolean;
  hasAdhered?: boolean;
  adhesionId?: string;
  adhesionIds?: string[];
  emailSent?: boolean;
  message?: string;
  error?: string;
};
