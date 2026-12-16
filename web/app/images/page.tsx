"use client";
import { ImageUp, LoaderCircle, SearchX, Sparkles, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Guard } from "@/components/guard";
import { ProductImage } from "@/components/product";
import { Button } from "@/components/ui/button";
import { ErrorMessage, Message, PageHeader, Pills, SkeletonList } from "@/components/ui/states";
import { applyFilters, NO_FILTERS } from "@/lib/catalog";
import { refreshCatalog, uploadProductImage } from "@/lib/image-actions";
import { useT } from "@/lib/lang";
import type { Product } from "@/lib/types";
import { useCatalog } from "@/lib/use-catalog";

const PAGE = 60;

function Images() {
  const t = useT();
  const { status, products, reload } = useCatalog();
  const [filter, setFilter] = useState<"missing" | "all">("missing");
  const [search, setSearch] = useState("");
  const [count, setCount] = useState(PAGE);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  // Shown straight away, without waiting for the catalog to be rebuilt.
  const [fresh, setFresh] = useState<Record<string, string>>({});
  const many = useRef<HTMLInputElement>(null);
  const single = useRef<HTMLInputElement>(null);
  const target = useRef<Product | null>(null);

  const imageOf = (p: Product) => fresh[p.id] ?? p.image;
  const shown = applyFilters(products, { ...NO_FILTERS, q: search }).filter((p) => filter === "all" || !p.image);

  const upload = async (jobs: { product: Product; file: File }[]) => {
    let saved = 0;
    setProgress({ done: 0, of: jobs.length });
    for (const [i, { product, file }] of jobs.entries()) {
      try {
        const url = await uploadProductImage(product.id, file);
        setFresh((f) => ({ ...f, [product.id]: url }));
        saved++;
      } catch (error) {
        console.error(error);
      }
      setProgress({ done: i + 1, of: jobs.length });
    }
    setProgress(null);
    if (saved) {
      toast.success(jobs.length === 1 ? t("imageSaved") : t("imagesUploaded", { n: saved }));
      refreshCatalog().catch(console.error);
    }
    if (saved < jobs.length) toast.error(t("imagesFailed", { n: jobs.length - saved }));
  };
  const uploadMany = (files: File[]) => {
    const byCode = new Map(products.flatMap((p) => [[p.barcode, p], [p.sku, p], [p.id, p]] as const).filter(([code]) => code));
    const jobs = files.flatMap((file) => {
      const product = byCode.get(file.name.replace(/\.[^.]+$/, "").trim());
      return product ? [{ product, file }] : [];
    });
    if (jobs.length < files.length) toast.warning(t("imagesUnmatched", { n: files.length - jobs.length }));
    if (jobs.length) upload(jobs);
  };

  return (
    <>
      <PageHeader title={t("imagesTitle")}>
        <Button busy={!!progress} onClick={() => many.current?.click()}>{!progress && <Upload className="size-4" aria-hidden />}{progress ? `${progress.done}/${progress.of}` : t("uploadMany")}</Button>
      </PageHeader>
      <p className="-mt-2 mb-5 max-w-prose text-muted">{t("imagesBody")}</p>
      <input ref={many} type="file" accept="image/*" multiple hidden onChange={(e) => { uploadMany([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <input ref={single} type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; if (file && target.current) upload([{ product: target.current, file }]); e.target.value = ""; }} />
      <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_20rem]">
        <Pills label={t("filters")} value={filter} onChange={(f) => { setFilter(f); setCount(PAGE); }} options={[{ value: "missing", label: t("missingOnly"), count: products.filter((p) => !imageOf(p)).length }, { value: "all", label: t("all"), count: products.length }]} />
        <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setCount(PAGE); }} aria-label={t("search")} placeholder={t("searchPlaceholder")} className="h-11 w-full rounded-xl border border-line bg-white px-3 text-base hover:border-brand/50 focus:border-brand" />
      </div>
      {status === "error" ? <ErrorMessage onRetry={() => reload()} />
        : status === "loading" ? <SkeletonList />
        : !shown.length ? (search ? <Message icon={SearchX} title={t("noResultsTitle")} body={t("noResultsBody")} /> : <Message icon={Sparkles} title={t("allHaveImages")} />)
        : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {shown.slice(0, count).map((p) => (
              <li key={p.id}>
                <button type="button" disabled={!!progress} onClick={() => { target.current = p; single.current?.click(); }} aria-label={`${t(imageOf(p) ? "replaceImage" : "addImage")}: ${p.name}`}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-white text-start shadow-card transition-shadow hover:shadow-lift">
                  <span className="relative block w-full">
                    <ProductImage src={imageOf(p)} className="aspect-square w-full p-3" />
                    <span className="absolute end-2 bottom-2 grid size-9 place-items-center rounded-full bg-brand text-white">{progress && target.current?.id === p.id ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}</span>
                  </span>
                  <span className="grid gap-0.5 p-3 pt-1"><span className="line-clamp-2 text-sm font-medium"><bdi>{p.name}</bdi></span><bdi className="tabular text-xs text-muted">{p.barcode || p.sku}</bdi></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      {count < shown.length && <div className="mt-5 text-center"><Button variant="secondary" onClick={() => setCount(count + PAGE)}>{t("loadMore")}</Button></div>}
    </>
  );
}

export default function ImagesPage() {
  return <Guard roles={["admin"]}>{() => <Images />}</Guard>;
}
