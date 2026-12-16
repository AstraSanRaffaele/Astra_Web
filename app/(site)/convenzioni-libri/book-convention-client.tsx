"use client";

import { SidePanel } from "@/components/ui/side-panel";
import { Spinner } from "@/components/ui/spinner";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ReceiptText,
  ArrowUpDown,
  CheckCircle2,
  CircleAlert,
  PackageCheck,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  BOOK_YEARS,
  BOOK_YEARS_BY_STUDY_AREA,
  BOOK_YEAR_LABELS,
  STUDY_AREAS,
  STUDY_AREA_LABELS,
  type BookConventionApiResponse,
  type BookConventionCatalogBook,
  type BookYear,
  type StudyArea,
} from "@/lib/book-convention";
import AdhesionDialog from "./adhesion-dialog";
import ActiveAdhesionsPanel from "./active-adhesions-panel";
import BookConventionStyles from "./book-convention-styles";
import BookProductCard from "./book-product-card";
import OrderSummary from "./order-summary";

type LoadState = "loading" | "ready" | "error";

type SelectedProduct = {
  productId: number;
  selectedYear: BookYear;
};

function isProductAvailableForYear(
  product: BookConventionCatalogBook,
  year: BookYear
) {
  return (
    product.reference_years.includes(year) &&
    product.is_available &&
    !product.adhered_years.includes(year)
  );
}

function normalizeSearchValue(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("it")
    .trim();
}

function PageSkeleton() {
  return (
    <>
      <BookConventionStyles />
      <main className="book-page" aria-busy="true" aria-label="Caricamento catalogo libri">
        <section className="book-shell book-loading">
          <h1>Convenzione libri</h1>
          <p role="status"><Spinner aria-hidden="true" /> Caricamento catalogo…</p>
          <div className="book-product-grid" aria-hidden="true">
            {[0, 1, 2].map(item => <div key={item} className="book-product-media" />)}
          </div>
        </section>
      </main>
    </>
  );
}

export default function BookConventionClient() {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const [data, setData] = useState<BookConventionApiResponse | null>(null);
  const [activeArea, setActiveArea] = useState<StudyArea>(STUDY_AREAS[0]);
  const [activeYear, setActiveYear] = useState<BookYear>(BOOK_YEARS[0]);
  const [kind, setKind] = useState("all");
  const [order, setOrder] = useState("featured");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedItems, setSelectedItems] = useState<SelectedProduct[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const loadRequestIdRef = useRef(0);

  const goToLogin = useCallback(() => {
    window.location.replace(`/login?next=${encodeURIComponent("/convenzioni-libri")}`);
  }, []);

  const loadConvention = useCallback(
    async (quiet = false) => {
      const requestId = loadRequestIdRef.current + 1;
      loadRequestIdRef.current = requestId;
      if (!quiet) setLoadState("loading");
      setLoadError("");

      try {
        const response = await fetch("/api/book-convention", {
          method: "GET",
          cache: "no-store",
        });

        if (response.status === 401) {
          goToLogin();
          return;
        }

        const payload = (await response.json().catch(() => ({}))) as BookConventionApiResponse;

        if (requestId !== loadRequestIdRef.current) return;

        if (!response.ok) {
          throw new Error(
            payload.error || "Non è stato possibile caricare la convenzione libri."
          );
        }

        const catalog = payload.catalogBooks ?? [];
        const firstAreaWithProducts = STUDY_AREAS.find((area) =>
          catalog.some((product) => product.study_area === area)
        );

        setData(payload);
        const currentUrl = new URL(window.location.href);
        if (currentUrl.searchParams.has("convention_id")) {
          currentUrl.searchParams.delete("convention_id");
          window.history.replaceState(
            window.history.state,
            "",
            `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`
          );
        }
        setSelectedItems((current) =>
          current.filter(({ productId, selectedYear }) => {
            const product = catalog.find((item) => item.id === productId);
            return Boolean(
              product && isProductAvailableForYear(product, selectedYear)
            );
          })
        );
        setActiveArea((current) =>
          catalog.some((product) => product.study_area === current)
            ? current
            : firstAreaWithProducts ?? STUDY_AREAS[0]
        );
        setLoadState("ready");
      } catch (error) {
        if (requestId !== loadRequestIdRef.current) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Non è stato possibile caricare la convenzione libri."
        );
        setLoadState("error");
      }
    },
    [goToLogin]
  );

  useEffect(() => {
    void loadConvention();
  }, [loadConvention]);

  const catalog = useMemo(() => data?.catalogBooks ?? [], [data]);

  useEffect(() => {
    const productsInCurrentYear = catalog.some(
      (product) =>
        product.study_area === activeArea &&
        product.reference_years.includes(activeYear)
    );

    if (productsInCurrentYear) return;

    const allowedYears = BOOK_YEARS_BY_STUDY_AREA[activeArea];
    const firstYearWithProducts = allowedYears.find((year) =>
      catalog.some(
        (product) =>
          product.study_area === activeArea &&
          product.reference_years.includes(year)
      )
    );

    setActiveYear(firstYearWithProducts ?? allowedYears[0]);
  }, [activeArea, activeYear, catalog]);

  const normalizedSearch = useMemo(
    () => normalizeSearchValue(searchTerm),
    [searchTerm]
  );

  const matches = useMemo(
    () =>
      catalog.filter((product) => {
        if (
          product.study_area !== activeArea ||
          !product.reference_years.includes(activeYear)
        ) {
          return false;
        }

        if (!normalizedSearch) return true;

        return normalizeSearchValue(
          [
            product.title,
            product.isbn ?? "",
            product.description ?? "",
            product.bundle_items
              .flatMap((item) => [item.title, item.isbn ?? ""])
              .join(" "),
          ].join(" ")
        ).includes(normalizedSearch);
      }),
    [activeArea, activeYear, catalog, normalizedSearch]
  );

  const visibleProducts = useMemo(() => {
    const results = matches.filter(product => kind === "all" || product.product_type === kind);
    if (order === "title") results.sort((a, b) => a.title.localeCompare(b.title, "it"));
    if (order === "asc" || order === "desc") {
      results.sort((a, b) => {
        if (a.price == null || b.price == null) return Number(a.price == null) - Number(b.price == null);
        return (a.price - b.price) * (order === "asc" ? 1 : -1);
      });
    }
    return results;
  }, [matches, kind, order]);

  const selectedProducts = useMemo(() => {
    const productsById = new Map(catalog.map((product) => [product.id, product]));

    return selectedItems.flatMap(({ productId, selectedYear }) => {
      const product = productsById.get(productId);

      if (!product?.reference_years.includes(selectedYear)) return [];

      return [
        {
          ...product,
          reference_year: selectedYear,
        },
      ];
    });
  }, [catalog, selectedItems]);

  const total = useMemo(
    () =>
      selectedProducts.reduce(
        (sum, product) => sum + Math.round((product.price ?? 0) * 100),
        0
      ) / 100,
    [selectedProducts]
  );

  const canAdhere = Boolean(data?.canAdhere);

  function toggleProduct(productId: number, selectedYear: BookYear) {
    if (!canAdhere) return;

    const product = catalog.find((item) => item.id === productId);
    if (!product || !isProductAvailableForYear(product, selectedYear)) return;

    setSelectedItems((current) => {
      const alreadySelected = current.some(
        (item) =>
          item.productId === productId && item.selectedYear === selectedYear
      );

      return alreadySelected
        ? current.filter(
            (item) =>
              item.productId !== productId ||
              item.selectedYear !== selectedYear
          )
        : [...current, { productId, selectedYear }];
    });
  }

  function handleCompleted(message: string) {
    setDialogOpen(false);
    setSelectedItems([]);
    setSuccessMessage(message);
    void loadConvention(true);
  }

  if (loadState === "loading") return <PageSkeleton />;

  if (loadState === "error" || !data?.conventions?.length) {
    return (
      <>
        <BookConventionStyles />
        <main className="book-page">
          <section className="conv-hero book-hero book-shell">
            <Link href="/convenzioni" className="book-back-link">
              <ArrowLeft size={14} aria-hidden="true" />
              Tutte le convenzioni
            </Link>

            <div className="book-error-state">
              <CircleAlert size={30} aria-hidden="true" />
              <h1>
                Convenzione non disponibile
              </h1>
              <p>
                {loadError || "La sezione non può essere caricata in questo momento."}
              </p>
              <button
                type="button"
                onClick={() => void loadConvention()}
                className="book-retry-button"
              >
                <RotateCcw size={14} />
                Riprova
              </button>
            </div>
          </section>
        </main>
      </>
    );
  }

  const activeAdhesions = data.activeAdhesions ?? [];
  const activeRounds = data.activeRounds ?? [];
  const activeRoundHasProducts =
    activeRounds.length > 0 &&
    catalog.some((product) =>
      product.reference_years.some((year) =>
        isProductAvailableForYear(product, year)
      )
    );

  const closesAt = activeRounds.length === 1 ? Date.parse(activeRounds[0].ends_at) : NaN;
  const closingLabel = Number.isFinite(closesAt)
    ? new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }).format(closesAt)
    : "";

  return (
    <>
      <BookConventionStyles />
      <main className="book-page">
        <header className="book-shell book-heading">
          <div>
            <Link href="/convenzioni" className="book-back-link">
              <ArrowLeft size={14} aria-hidden="true" /> Tutte le convenzioni
            </Link>
            <h1>Convenzione libri</h1>
            <p className="book-status" data-open={canAdhere}>
              {canAdhere ? closingLabel ? `Ordini aperti fino al ${closingLabel}` : "Ordini aperti" :
                activeRounds.length ? "Catalogo consultabile" : "Raccolta chiusa"}
            </p>
          </div>
          <SidePanel
            title="I miei ordini"
            description="Le adesioni attive e l’ultima adesione precedente."
            trigger={<button type="button" className="book-history"><ReceiptText size={16} /> I miei ordini</button>}
          >
            {activeAdhesions.length || data.latestAdhesion ? (
              <ActiveAdhesionsPanel activeAdhesions={activeAdhesions} latestAdhesion={data.latestAdhesion}
                rounds={data.rounds ?? []} conventions={data.conventions} />
            ) : <p>Non hai ancora inviato un ordine.</p>}
          </SidePanel>
        </header>

        <div className="book-shell book-notices" aria-live="polite">
          {successMessage ? (
            <div className="book-notice success" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />
              <div>
                <strong>Adesione completata</strong>
                <p>{successMessage}</p>
              </div>
            </div>
          ) : null}

          {activeAdhesions.length > 0 && !successMessage ? (
            <div className="book-notice success" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />
              <div>
                <strong>
                  {activeAdhesions.length === 1
                    ? "Adesione già registrata"
                    : "Adesioni già registrate"}
                </strong>
                <p>
                  Gli anni per cui hai già inviato un ordine non sono più
                  selezionabili; puoi comunque aderire per gli altri anni disponibili.
                </p>
              </div>
            </div>
          ) : null}

          {!data.canAdhere && activeAdhesions.length === 0 ? (
            <div className="book-notice warning" role="status">
              <CircleAlert size={18} aria-hidden="true" />
              <div>
                <strong>
                  {activeRounds.length === 0
                    ? "Raccolta ordini non aperta"
                    : !activeRoundHasProducts
                      ? "Catalogo in aggiornamento"
                      : "Adesioni temporaneamente non disponibili"}
                </strong>
                <p>
                  {activeRounds.length === 0
                    ? "Puoi consultare prezzi e proposte, ma la selezione sarà disponibile alla prossima apertura."
                    : !activeRoundHasProducts
                      ? "La raccolta è aperta, ma al momento non contiene prodotti selezionabili."
                      : "Aggiorna la pagina tra poco oppure contatta ASTRA per maggiori informazioni."}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {catalog.length === 0 ? (
          <section className="book-shell book-shop">
            <div>
              <div className="book-empty-catalog">
                <p className="book-empty-title">
                  Nessun libro disponibile
                </p>
                <p className="book-empty-copy">
                  Il catalogo non contiene ancora proposte attive.
                </p>
              </div>
            </div>
          </section>
        ) : (
          <section className="book-shell book-shop" aria-labelledby="book-catalog-title">
            <div className="book-toolbar">
              <label>Area di studio
                <select value={activeArea} onChange={event => setActiveArea(event.target.value as StudyArea)}>
                  {STUDY_AREAS.map(area => {
                    const count = catalog.filter(product => product.study_area === area).length;
                    return <option key={area} value={area} disabled={!count}>{STUDY_AREA_LABELS[area]} ({count})</option>;
                  })}
                </select>
              </label>
              <label>Anno di corso
                <select value={activeYear} onChange={event => setActiveYear(event.target.value as BookYear)}>
                  {BOOK_YEARS_BY_STUDY_AREA[activeArea].map(year => {
                    const count = catalog.filter(product => product.study_area === activeArea && product.reference_years.includes(year)).length;
                    return <option key={year} value={year} disabled={!count}>{BOOK_YEAR_LABELS[year]} ({count})</option>;
                  })}
                </select>
              </label>
              <div>
                <label htmlFor="book-search">Cerca nel catalogo</label>
                <div className="book-search-field">
                  <Search size={17} aria-hidden="true" />
                  <input type="search" value={searchTerm} id="book-search" placeholder="Titolo, ISBN o descrizione"
                    onChange={event => setSearchTerm(event.target.value)} />
                  {searchTerm && <button type="button" onClick={() => setSearchTerm("")} aria-label="Cancella ricerca"><X size={16} /></button>}
                </div>
              </div>
            </div>

            <div className="book-shop-layout">
              <div className="book-catalog">
                <div className="book-results-head">
                  <h2 className="book-sr" id="book-catalog-title">{STUDY_AREA_LABELS[activeArea]} · {BOOK_YEAR_LABELS[activeYear]}</h2>
                  <span className="book-sr" role="status">{visibleProducts.length} proposte</span>
                  <div role="group" aria-label="Tipo di prodotto">
                    {[["all", "Tutti"], ["book", "Libri"], ["bundle", "Pacchetti"]].map(([value,label]) =>
                      <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>
                        {label} {kind === value && <small>{visibleProducts.length}</small>}
                      </button>
                    )}
                  </div>
                  <label className="book-sort">
                    <ArrowUpDown size={15} aria-hidden="true" />
                    <select aria-label="Ordina per" value={order} onChange={event => setOrder(event.target.value)}>
                      <option value="featured">In evidenza</option>
                      <option value="asc">Prezzo crescente</option>
                      <option value="desc">Prezzo decrescente</option>
                      <option value="title">Titolo A–Z</option>
                    </select>
                  </label>
                </div>

                {visibleProducts.length > 0 ? (
                  <div className="book-product-grid">
                    {visibleProducts.map((product) => (
                      <BookProductCard
                        key={product.id}
                        product={product}
                        selectedYear={activeYear}
                        selected={selectedItems.some(
                          (item) =>
                            item.productId === product.id &&
                            item.selectedYear === activeYear
                        )}
                        selectionDisabled={!canAdhere}
                        onToggle={toggleProduct}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="book-empty-catalog">
                    <p className="book-empty-title">
                      {normalizedSearch
                        ? "Nessun prodotto corrisponde alla ricerca"
                        : "Nessuna proposta per questi filtri"}
                    </p>
                    <p className="book-empty-copy compact">
                      {normalizedSearch
                        ? "Prova con un titolo, un autore o un ISBN differente."
                        : "Seleziona un’altra area di studio o un altro anno di corso."}
                    </p>
                    {normalizedSearch || kind !== "all" ? (
                      <button
                        type="button"
                        onClick={() => { setSearchTerm(""); setKind("all"); }}
                        className="book-inline-button"
                      >
                        Azzera filtri
                      </button>
                    ) : null}
                  </div>
                )}
              </div>

              <OrderSummary
                products={selectedProducts}
                total={total}
                canAdhere={canAdhere}
                onRemove={toggleProduct}
                onProceed={() => setDialogOpen(true)}
              />
            </div>
          </section>
        )}

        <section className="book-shell book-info">
          <div>
            <h2>Domande frequenti</h2>
            <details><summary>Posso scegliere testi di anni diversi?</summary>
              <p>Sì. Cambia anno e aggiungi i testi al carrello. Alla conferma, il sistema separa gli ordini per anno, convenzione e raccolta.</p>
            </details>
            <details><summary>Come uso un buono per una parte del totale?</summary>
              <p>Seleziona il tipo di buono al pagamento, inserisci il codice e l’importo coperto. Scegli come pagare il saldo tra i metodi disponibili.</p>
            </details>
            <details><summary>Dove riceverò i libri?</summary>
              <p>La modalità dipende dalla raccolta. Prima di confermare vedrai se è previsto il ritiro in università o la consegna a domicilio.</p>
            </details>
          </div>
          <p><PackageCheck size={16} aria-hidden="true" /> Distribuzione libri a cura di CP GROUP s.r.l.s.</p>
        </section>

        <AdhesionDialog
          open={dialogOpen}
          products={selectedProducts}
          total={total}
          profile={data.profile}
          initialFiscalCodeOrVat={data.latestAdhesion?.fiscal_code_or_vat}
          initialAddress={data.latestAdhesion?.billing_shipping_address}
          initialCustomerDetails={data.latestAdhesion?.customer_details}
          onClose={() => setDialogOpen(false)}
          onCompleted={handleCompleted}
          onUnauthorized={goToLogin}
        />
      </main>
    </>
  );
}
