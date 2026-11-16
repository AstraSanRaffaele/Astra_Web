import {
  BOOK_YEARS,
  BOOK_YEAR_LABELS,
  DELIVERY_MODE_LABELS,
  PRODUCT_TYPES,
  normalizeBookBundleItems,
  normalizeBookConventionCoverUrl,
  normalizeBookYears,
  normalizeBookCustomerDetails,
  bookCustomerAddress,
  formatBookPaymentMethod,
  type BookYear,
  type DeliveryMode,
  type ProductType,
} from "@/lib/book-convention";
import type {
  AdminBookAdhesion,
  AdminBookConvention,
  AdminBookConventionProduct,
  AdminBookConventionRound,
  AdminProfile,
  DisplaySelectedProduct,
  SelectedProductSnapshot,
} from "./types";

export function toFiniteNumber(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const normalized = typeof value === "number" ? value : Number(value);
  return Number.isFinite(normalized) ? normalized : null;
}

export function formatPrice(value: number | string | null | undefined) {
  const normalized = toFiniteNumber(value);
  if (normalized === null) return "—";

  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(normalized);
}

export function formatPaymentMethod(value: string | null | undefined, balance?: string | null) {
  return formatBookPaymentMethod(value, balance);
}

export function getAdhesionCustomer(adhesion: AdminBookAdhesion) {
  return normalizeBookCustomerDetails(adhesion.customer_details) ?? {
    first_name: adhesion.profiles?.nome?.trim() || "",
    last_name: adhesion.profiles?.cognome?.trim() || "",
    email: adhesion.profiles?.email_istituzionale?.trim() || "",
    phone: adhesion.profiles?.numero_telefono?.trim() || "",
    street_address: "", postal_code: "", city: "",
  };
}

export function getAdhesionAddress(adhesion: AdminBookAdhesion) {
  const saved = normalizeBookCustomerDetails(adhesion.customer_details);
  return saved?.street_address && saved.postal_code && saved.city ? bookCustomerAddress(saved) : adhesion.billing_shipping_address || "";
}

export function getAdhesionFullName(adhesion: AdminBookAdhesion) {
  const customer = getAdhesionCustomer(adhesion);
  return [customer.first_name, customer.last_name].filter(Boolean).join(" ") || "Utente senza nome";
}

export function buildPublisherCsvRows(adhesions: AdminBookAdhesion[], catalog: AdminBookConventionProduct[]): (string | number)[][] {
  const amountCell = (value: number | string | null | undefined) => toFiniteNumber(value)?.toFixed(2).replace(".", ",") ?? "";
  return [["Nome", "Cognome", "Via CAP città", "Telefono", "Mail", "Codice fiscale", "Anno", "Importo da pagare", "Quota bonus", "Saldo da pagare", "Tipologia libri", "Modalità pagamento", "Codice ministeriale"],
    ...adhesions.map(adhesion => {
      const customer = getAdhesionCustomer(adhesion);
      const products = getSelectedProducts(adhesion, catalog);
      return [customer.first_name, customer.last_name, getAdhesionAddress(adhesion), customer.phone, customer.email,
        adhesion.fiscal_code_or_vat || "", formatBookYear(getAdhesionSelectedYear(adhesion)), getAdhesionTotal(adhesion, catalog).toFixed(2).replace(".", ","),
        amountCell(adhesion.ministerial_amount), amountCell(adhesion.balance_amount),
        products.map(product => product.bundle_items.length ? `${product.title}: ${product.bundle_items.map(item => item.title).join(", ")}` : product.title).join(" | "),
        formatPaymentMethod(adhesion.payment_method, adhesion.balance_payment_method), adhesion.ministerial_code || ""];
    })];
}

export function formatDeliveryMode(value: string | null | undefined) {
  if (!value) return "—";
  return DELIVERY_MODE_LABELS[value as DeliveryMode] ?? value.replaceAll("_", " ");
}

export function formatDate(value: string) {
  return new Date(value).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateOnly(value: string) {
  return new Date(value).toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function getConventionTitle(convention: AdminBookConvention | null | undefined) {
  return convention?.titolo?.trim() || "Convenzione libri";
}

export function getAdhesionConvention(adhesion: AdminBookAdhesion) {
  return adhesion.book_conventions ?? adhesion.book_convention_rounds?.book_conventions ?? null;
}

export function getAdhesionConventionTitle(adhesion: AdminBookAdhesion) {
  return getConventionTitle(getAdhesionConvention(adhesion));
}

export function formatRoundLabel(
  round: Pick<AdminBookConventionRound, "starts_at" | "ends_at"> | null | undefined
) {
  if (!round) return "Senza raccolta";

  const now = Date.now();
  const startsAt = new Date(round.starts_at).getTime();
  const endsAt = new Date(round.ends_at).getTime();

  if (startsAt <= now && now < endsAt) {
    return `Aperta dal ${formatDateOnly(round.starts_at)}`;
  }

  return `${formatDateOnly(round.starts_at)} – ${formatDateOnly(round.ends_at)}`;
}

export function getFullName(profile: AdminProfile | null | undefined) {
  return [profile?.nome, profile?.cognome].filter(Boolean).join(" ") || "Utente senza nome";
}

export function getProfileEmail(profile: AdminProfile | null | undefined) {
  return profile?.email_istituzionale?.trim() || "—";
}

export function getProfilePhone(profile: AdminProfile | null | undefined) {
  return profile?.numero_telefono?.trim() || "—";
}

export function getProfileCourse(profile: AdminProfile | null | undefined) {
  return profile?.corso_di_laurea?.trim() || "—";
}

export function getProfileYear(profile: AdminProfile | null | undefined) {
  return profile?.anno_di_laurea ?? "—";
}

function isProductType(value: unknown): value is ProductType {
  return typeof value === "string" && PRODUCT_TYPES.includes(value as ProductType);
}

function findCatalogProduct(
  snapshot: SelectedProductSnapshot,
  catalog: AdminBookConventionProduct[]
) {
  if (typeof snapshot.id === "number") {
    const byId = catalog.find((product) => product.id === snapshot.id);
    if (byId) return byId;
  }

  const title = String(snapshot.title ?? "").trim().toLowerCase();
  return title
    ? catalog.find((product) => product.title.trim().toLowerCase() === title)
    : undefined;
}

function normalizeSnapshot(
  snapshot: SelectedProductSnapshot,
  catalog: AdminBookConventionProduct[]
): DisplaySelectedProduct | null {
  const catalogProduct = findCatalogProduct(snapshot, catalog);
  const title = String(snapshot.title ?? catalogProduct?.title ?? "").trim();
  if (!title) return null;

  const bundleItems = Object.prototype.hasOwnProperty.call(snapshot, "bundle_items")
    ? normalizeBookBundleItems(snapshot.bundle_items)
    : normalizeBookBundleItems(catalogProduct?.bundle_items);
  const productType = isProductType(snapshot.product_type)
    ? snapshot.product_type
    : catalogProduct?.product_type ?? (bundleItems.length > 0 ? "bundle" : "book");
  const snapshotHasPrice = Object.prototype.hasOwnProperty.call(snapshot, "price");
  const snapshotHasOriginalPrice = Object.prototype.hasOwnProperty.call(
    snapshot,
    "original_price"
  );
  const snapshotHasIsbn = Object.prototype.hasOwnProperty.call(snapshot, "isbn");
  const snapshotHasReferenceYear = Object.prototype.hasOwnProperty.call(
    snapshot,
    "reference_year"
  );
  const snapshotHasReferenceYears = Object.prototype.hasOwnProperty.call(
    snapshot,
    "reference_years"
  );
  const snapshotHasDescription = Object.prototype.hasOwnProperty.call(snapshot, "description");
  const snapshotHasCover = Object.prototype.hasOwnProperty.call(snapshot, "cover_image");
  const referenceYears = snapshotHasReferenceYears
    ? normalizeBookYears(
        snapshot.reference_years,
        snapshot.reference_year ?? catalogProduct?.reference_year
      )
    : snapshotHasReferenceYear
      ? normalizeBookYears(undefined, snapshot.reference_year)
      : normalizeBookYears(
          catalogProduct?.reference_years,
          catalogProduct?.reference_year
        );

  return {
    id: typeof snapshot.id === "number" ? snapshot.id : catalogProduct?.id,
    title,
    price: toFiniteNumber(snapshotHasPrice ? snapshot.price : catalogProduct?.price),
    original_price: toFiniteNumber(
      snapshotHasOriginalPrice ? snapshot.original_price : catalogProduct?.original_price
    ),
    isbn: String(snapshotHasIsbn ? snapshot.isbn ?? "" : catalogProduct?.isbn ?? "").trim() || null,
    reference_year:
      snapshot.reference_year ?? referenceYears[0] ?? catalogProduct?.reference_year,
    reference_years: referenceYears,
    description: snapshotHasDescription
      ? snapshot.description ?? null
      : catalogProduct?.description ?? null,
    product_type: productType,
    bundle_items: productType === "bundle" ? bundleItems : [],
    study_area: snapshot.study_area ?? catalogProduct?.study_area,
    cover_image: snapshotHasCover
      ? normalizeBookConventionCoverUrl(snapshot.cover_image)
      : normalizeBookConventionCoverUrl(catalogProduct?.cover_image),
  };
}

export function getSelectedProducts(
  adhesion: AdminBookAdhesion,
  catalog: AdminBookConventionProduct[]
): DisplaySelectedProduct[] {
  if (Array.isArray(adhesion.selected_books) && adhesion.selected_books.length > 0) {
    return adhesion.selected_books
      .map((snapshot) => normalizeSnapshot(snapshot, catalog))
      .filter((product): product is DisplaySelectedProduct => product !== null);
  }

  if (Array.isArray(adhesion.book_items) && adhesion.book_items.length > 0) {
    return adhesion.book_items
      .map((item) => normalizeSnapshot(item, catalog))
      .filter((product): product is DisplaySelectedProduct => product !== null);
  }

  if (Array.isArray(adhesion.book_titles) && adhesion.book_titles.length > 0) {
    return adhesion.book_titles
      .map((title) => normalizeSnapshot({ title }, catalog))
      .filter((product): product is DisplaySelectedProduct => product !== null);
  }

  if (Array.isArray(adhesion.selected_book_ids)) {
    return adhesion.selected_book_ids
      .map((id) => {
        const product = catalog.find((item) => item.id === id);
        return product ? normalizeSnapshot(product, catalog) : null;
      })
      .filter((product): product is DisplaySelectedProduct => product !== null);
  }

  return [];
}

function isBookYear(value: unknown): value is BookYear {
  return typeof value === "string" && BOOK_YEARS.includes(value as BookYear);
}

function getUnambiguousLegacySnapshotYear(
  snapshots: Array<SelectedProductSnapshot | undefined>
) {
  const legacyYears = new Set<BookYear>();
  let hasMultiYearSnapshot = false;

  snapshots.forEach((snapshot) => {
    if (!snapshot) return;

    const referenceYears = normalizeBookYears(snapshot.reference_years);
    if (referenceYears.length > 1) {
      // The product visibility does not identify the year chosen for the order.
      hasMultiYearSnapshot = true;
      return;
    }

    const legacyYear = referenceYears[0] ?? snapshot.reference_year;
    if (isBookYear(legacyYear)) legacyYears.add(legacyYear);
  });

  return !hasMultiYearSnapshot && legacyYears.size === 1
    ? [...legacyYears][0]
    : null;
}

export function getAdhesionSelectedYear(adhesion: AdminBookAdhesion) {
  if (isBookYear(adhesion.selected_year)) return adhesion.selected_year;

  const selectedBookSnapshots = Array.isArray(adhesion.selected_books)
    ? adhesion.selected_books
    : [];
  if (selectedBookSnapshots.length > 0) {
    return getUnambiguousLegacySnapshotYear(selectedBookSnapshots);
  }

  const legacyBookSnapshots = Array.isArray(adhesion.book_items)
    ? adhesion.book_items
    : [];
  return getUnambiguousLegacySnapshotYear(legacyBookSnapshots);
}

export function formatBookYear(value: BookYear | null | undefined) {
  return value ? BOOK_YEAR_LABELS[value] : "—";
}

export function getAdhesionTotal(
  adhesion: AdminBookAdhesion,
  catalog: AdminBookConventionProduct[]
) {
  const savedTotal = toFiniteNumber(adhesion.total_price);
  if (savedTotal !== null) return savedTotal;

  return getSelectedProducts(adhesion, catalog).reduce(
    (sum, product) => sum + (product.price ?? 0),
    0
  );
}

export function getProductSavings(product: DisplaySelectedProduct) {
  if (
    product.price === null ||
    product.original_price === null ||
    product.original_price <= product.price
  ) {
    return 0;
  }

  return product.original_price - product.price;
}

export function getAdhesionSavings(
  adhesion: AdminBookAdhesion,
  catalog: AdminBookConventionProduct[]
) {
  return getSelectedProducts(adhesion, catalog).reduce(
    (sum, product) => sum + getProductSavings(product),
    0
  );
}

export function getAdhesionOriginalTotal(
  adhesion: AdminBookAdhesion,
  catalog: AdminBookConventionProduct[]
) {
  const products = getSelectedProducts(adhesion, catalog);
  const hasOriginalPrice = products.some((product) => product.original_price !== null);
  if (!hasOriginalPrice) return null;

  return getAdhesionTotal(adhesion, catalog) +
    products.reduce((sum, product) => sum + getProductSavings(product), 0);
}

export function adhesionHasProduct(
  adhesion: AdminBookAdhesion,
  productId: number,
  catalog: AdminBookConventionProduct[]
) {
  if (adhesion.selected_book_ids?.includes(productId)) return true;
  return getSelectedProducts(adhesion, catalog).some((product) => product.id === productId);
}

export function matchesAdhesionSearch(
  adhesion: AdminBookAdhesion,
  catalog: AdminBookConventionProduct[],
  search: string
) {
  const query = search.trim().toLocaleLowerCase("it");
  if (!query) return true;

  const products = getSelectedProducts(adhesion, catalog);
  const searchable = [
    adhesion.id,
    adhesion.user_id,
    getAdhesionFullName(adhesion),
    getAdhesionCustomer(adhesion).email,
    getAdhesionCustomer(adhesion).phone,
    getProfileCourse(adhesion.profiles),
    String(getProfileYear(adhesion.profiles)),
    getAdhesionConventionTitle(adhesion),
    adhesion.fiscal_code_or_vat ?? "",
    getAdhesionAddress(adhesion),
    adhesion.ministerial_code ?? "",
    formatPaymentMethod(adhesion.payment_method, adhesion.balance_payment_method),
    formatDeliveryMode(adhesion.book_convention_rounds?.delivery_mode),
    formatBookYear(getAdhesionSelectedYear(adhesion)),
    products
      .flatMap((product) => [
        product.title,
        product.isbn ?? "",
        ...product.bundle_items.flatMap((item) => [item.title, item.isbn ?? ""]),
      ])
      .join(" "),
  ];

  return searchable.some((value) => value.toLocaleLowerCase("it").includes(query));
}

export function shortenId(value: string) {
  return value.length > 12 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value;
}
