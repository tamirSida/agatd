"use client";
import { SearchX, SlidersHorizontal } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ProductCard, PRODUCT_GRID, ProductSheet, useProductSheet } from "@/components/product";
import { Button } from "@/components/ui/button";
import { SearchField, Select, SelectField } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { ErrorMessage, Message, Pills, Skeleton } from "@/components/ui/states";
import { applyFilters, facets, NO_FILTERS, SORTS, sortProducts, type Filters, type Sort } from "@/lib/catalog";
import { usePageTitle } from "@/lib/dom";
import type { Key } from "@/lib/i18n";
import { useFormat, useT } from "@/lib/lang";
import { PRODUCT_TYPES, type ProductType } from "@/lib/types";
import { useCatalog } from "@/lib/use-catalog";

const PAGE = 40;
type View = Filters & { sort: Sort };
const DEFAULT_VIEW: View = { ...NO_FILTERS, sort: "default" };

function readView(): View {
  const params = new URLSearchParams(window.location.search);
  const view = { ...DEFAULT_VIEW, isNew: params.has("isNew") };
  for (const key of ["q", "category", "country", "brand", "chain"] as const) view[key] = params.get(key) ?? "";
  const type = params.get("type") as ProductType;
  if (PRODUCT_TYPES.includes(type)) view.type = type;
  const kosher = params.get("kosher");
  if (kosher === "yes" || kosher === "no" || kosher === "passover") view.kosher = kosher;
  const sort = params.get("sort") as Sort;
  if (SORTS.includes(sort)) view.sort = sort;
  return view;
}

function writeView(view: View) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(view)) {
    if (value && !(key === "sort" && value === "default")) url.searchParams.set(key, value === true ? "1" : String(value));
    else url.searchParams.delete(key);
  }
  // Only our own flag: with Next's internal state passed back, the router would not learn about the new URL.
  if (url.href !== window.location.href) window.history.replaceState(window.history.state?.productSheet ? { productSheet: true } : null, "", url);
}

export default function CatalogPage() {
  const t = useT();
  const { number } = useFormat();
  const { status, products, reload } = useCatalog();
  const [view, setView] = useState<View>(DEFAULT_VIEW);
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState(PAGE);
  const [showFilters, setShowFilters] = useState(false);
  const sheet = useProductSheet();
  const sentinel = useRef<HTMLDivElement>(null);

  // The filters live in the URL, so a filtered view can be shared and survives a reload.
  useEffect(() => { setView(readView()); setReady(true); }, []);
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => writeView(view), 250);
    return () => clearTimeout(timer);
  }, [view, ready]);
  useEffect(() => {
    const reset = () => { setView(DEFAULT_VIEW); setCount(PAGE); window.scrollTo(0, 0); };
    const back = () => setView(readView());
    window.addEventListener("catalog-home", reset);
    window.addEventListener("popstate", back);
    return () => { window.removeEventListener("catalog-home", reset); window.removeEventListener("popstate", back); };
  }, []);
  usePageTitle(t("catalog"));

  // The URL is written shortly after typing stops. Opening a product adds a history entry, so it can't wait: Back must find the search.
  const latest = useRef(view);
  useEffect(() => { latest.current = view; }, [view]);
  const { open } = sheet;
  const openProduct = useCallback((id: string) => { writeView(latest.current); open(id); }, [open]);

  const set = useCallback((change: Partial<View>) => { setView((v) => ({ ...v, ...change })); setCount(PAGE); }, []);
  const deferred = useDeferredValue(view);
  const options = useMemo(() => facets(products, deferred), [products, deferred]);
  const found = useMemo(() => sortProducts(applyFilters(products, deferred), deferred.sort), [products, deferred]);

  const hasMore = count < found.length;
  useEffect(() => {
    if (!hasMore || !sentinel.current) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setCount((n) => n + PAGE), { rootMargin: "800px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [hasMore, count]);

  const choice = (label: Key, values: string[]) => [{ value: "", label: t(label) }, ...values.map((v) => ({ value: v, label: v }))];
  const selects = ([
    { key: "category", options: choice("category", options.category) },
    { key: "brand", options: choice("brand", options.brand) },
    { key: "country", options: choice("country", options.country) },
    { key: "kosher", options: [{ value: "", label: t("kosher") }, ...(["yes", "passover", "no"] as const).filter((v) => options.kosher.includes(v)).map((v) => ({ value: v, label: t(`kosher_${v}`) }))] },
    { key: "chain", options: choice("chain", options.chain) },
  ] as const).filter((s) => (status === "ready" ? s.options.length > 1 : s.key !== "chain")); // whisky has no kosher data, and only staff get chains
  const sortOptions = SORTS.map((s) => ({ value: s, label: t(`sort_${s}`) }));
  const active = selects.filter((s) => view[s.key]);
  const clear = () => set({ ...NO_FILTERS, type: view.type });

  return (
    <>
      <h1 className="sr-only">{t("catalog")}</h1>
      <div className="grid gap-3">
        <div className="flex gap-2">
          <SearchField label={t("searchPlaceholder")} value={view.q} onChange={(q) => set({ q })} className="flex-1" />
          <Button variant="secondary" className="h-12 px-3 md:hidden" onClick={() => setShowFilters(true)}>
            <SlidersHorizontal className="size-4" aria-hidden />{t("filters")}
            {active.length > 0 && <span className="tabular grid size-5 place-items-center rounded-full bg-brand text-xs text-white">{active.length}</span>}
          </Button>
        </div>
        <Pills label={t("category")} value={view.isNew ? "new" : view.type || "all"}
          onChange={(v) => set({ isNew: v === "new", type: v === "all" || v === "new" ? "" : v, category: "", brand: "", country: "", kosher: "", chain: "" })}
          options={[{ value: "all", label: t("all") }, { value: "new", label: t("newOnly") }, ...PRODUCT_TYPES.map((type) => ({ value: type, label: t(`type_${type}`) }))]} />
        <div className="hidden grid-cols-5 gap-2 md:grid">
          {selects.map((s) => <Select key={s.key} aria-label={s.options[0]!.label} value={view[s.key]} active={!!view[s.key]} options={[...s.options]} onChange={(e) => set({ [s.key]: e.target.value })} />)}
        </div>
      </div>

      <div className="mt-4 mb-3 flex min-h-11 items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-muted">{status === "ready" && t("results", { n: number(found.length) })}</p>
          {(active.length > 0 || view.q) && <Button variant="ghost" size="sm" onClick={clear}>{t("clearFilters")}</Button>}
        </div>
        <Select aria-label={t("sort")} value={view.sort} options={sortOptions} onChange={(e) => set({ sort: e.target.value as Sort })} className="w-44" />
      </div>

      {status === "error" ? <ErrorMessage onRetry={() => reload()} />
        : status === "loading" ? <div role="status" aria-label={t("loading")} className={PRODUCT_GRID}>{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-80 rounded-2xl" />)}</div>
        : found.length === 0 ? <Message icon={SearchX} title={t("noResultsTitle")} body={t("noResultsBody")}><Button onClick={() => set(NO_FILTERS)}>{t("clearFilters")}</Button></Message>
        : <ul className={PRODUCT_GRID}>{found.slice(0, count).map((p) => <ProductCard key={p.id} product={p} onOpen={openProduct} />)}</ul>}
      {hasMore && <div ref={sentinel} className="grid place-items-center py-8"><Button variant="secondary" onClick={() => setCount((n) => n + PAGE)}>{t("loadMore")}</Button></div>}

      <ProductSheet id={sheet.id} onClose={sheet.close} />
      <Sheet open={showFilters} onClose={() => setShowFilters(false)} title={t("filters")}
        footer={<><Button className="flex-1" onClick={() => setShowFilters(false)}>{t("showResults", { n: number(found.length) })}</Button><Button variant="secondary" onClick={clear}>{t("clear")}</Button></>}>
        <div className="grid gap-4">
          {selects.map((s) => <SelectField key={s.key} label={s.options[0]!.label} value={view[s.key]} options={[{ value: "", label: t("all") }, ...s.options.slice(1)]} onChange={(e) => set({ [s.key]: e.target.value })} />)}
        </div>
      </Sheet>
    </>
  );
}
