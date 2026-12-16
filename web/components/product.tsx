"use client";
import clsx from "clsx";
import { Heart, Minus, Package, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, memo, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { recoverFocus } from "@/lib/dom";
import type { Key } from "@/lib/i18n";
import { useFormat, useT } from "@/lib/lang";
import { clampQuantity, formatQuantity, itemId, MAX_QUANTITY } from "@/lib/orders";
import { useSession } from "@/lib/session";
import type { Product } from "@/lib/types";
import { useCatalog } from "@/lib/use-catalog";
import { Button, IconButton } from "./ui/button";
import { Sheet } from "./ui/sheet";

export function ProductImage({ src, className, eager }: { src: string | null | undefined; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <div className={clsx("relative grid place-items-center overflow-hidden bg-white", className)}>
      {src && failed !== src
        ? <img src={src} alt="" loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(src)} className="absolute inset-0 size-full object-contain p-[inherit]" />
        : <Package className="size-1/3 max-w-12 stroke-1 text-muted/40" aria-hidden />}
    </div>
  );
}

function useSizeText() {
  const t = useT();
  return ({ size, variableWeight }: Product) => (variableWeight ? t("variableWeight") : size ? `${size.value}${size.unit ? ` ${t(`unit_${size.unit}`)}` : ""}` : "");
}

export function Price({ value, className }: { value: number | null; className?: string }) {
  const t = useT();
  const { money } = useFormat();
  return value === null ? <span className={clsx("text-sm text-muted", className)}>{t("noPrice")}</span> : <bdi className={clsx("tabular font-bold", className)}>{money(value)}</bdi>;
}

/** Describes a quantity in cases, when the product comes in cases. */
export function CaseNote({ quantity, packSize }: { quantity: number; packSize: number }) {
  const t = useT();
  const split = formatQuantity(quantity, packSize);
  if (!split?.cases) return null;
  return <span className="text-sm text-muted">{split.rest ? t("casesAndUnits", { n: split.cases, rest: split.rest }) : t("cases", { n: split.cases })}</span>;
}

export function Stepper({ product, quantity }: { product: Product; quantity: number }) {
  const t = useT();
  const { setQuantity, addQuantity } = useSession();
  const [draft, setDraft] = useState(String(quantity));
  useEffect(() => setDraft(String(quantity)), [quantity]);

  const remove = () => {
    setQuantity(product, 0);
    recoverFocus();
    toast(t("removedFromCart", { name: product.name }), { action: { label: t("undo"), onClick: () => setQuantity(product, quantity) } });
  };
  // Saved while typing, so the next tap always sees the typed quantity. An empty or zero field waits until it is left.
  const type = (text: string) => {
    setDraft(text);
    const next = clampQuantity(Number(text));
    if (next > 0 && next !== quantity) setQuantity(product, next);
  };
  // Erasing "12" passes through "1"; leaving the field empty means "never mind", so the original comes back.
  const original = useRef(quantity);
  const leave = () => {
    if (draft === "") { setQuantity(product, original.current); setDraft(String(original.current)); }
    else if (Number(draft) === 0) remove();
    else setDraft(String(quantity));
  };
  return (
    <div role="group" aria-label={`${t("quantity")}: ${product.name}`} className="flex h-11 items-center rounded-xl border border-brand bg-white">
      <IconButton label={quantity === 1 ? t("remove") : t("decrease")} onClick={() => (quantity <= 1 ? remove() : addQuantity(product, -1))} className="size-10.5 text-brand">
        {quantity === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
      </IconButton>
      <input value={draft} inputMode="numeric" aria-label={t("quantity")} maxLength={String(MAX_QUANTITY).length}
        onChange={(e) => type(e.target.value.replace(/\D/g, ""))} onBlur={leave} onFocus={(e) => { original.current = quantity; e.target.select(); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.select(); } }}
        className="tabular h-full w-full min-w-0 flex-1 bg-transparent text-center text-base font-bold outline-offset-0" />
      <IconButton label={t("increase")} disabled={quantity >= MAX_QUANTITY} onClick={() => addQuantity(product, 1)} data-focus-after-change className="size-10.5 text-brand"><Plus className="size-4" /></IconButton>
    </div>
  );
}

/** Add by unit or by whole case, then adjust in place. Hidden from staff, who don't order. */
export function AddToCart({ product }: { product: Product }) {
  const t = useT();
  const router = useRouter();
  const { status, user, cart, addQuantity } = useSession();
  const root = useRef<HTMLDivElement>(null);
  const used = useRef(false);
  const quantity = cart?.find((i) => itemId(i) === product.id)?.quantity ?? 0;
  const inCart = quantity > 0;
  // "Add" and the stepper replace each other; keep keyboard focus here when they do.
  useEffect(() => {
    if (used.current && !root.current?.contains(document.activeElement)) root.current?.querySelector<HTMLElement>("[data-focus-after-change]")?.focus({ preventScroll: true });
    used.current = false;
  }, [inCart]);
  if (user && user.role !== "client") return null;

  const loading = status === "loading" || (status === "ready" && !cart);
  const add = (n: number) => (user ? addQuantity(product, n) : status === "error" ? toast.error(t("networkError")) : router.push(`/login?order=1&next=${encodeURIComponent(window.location.pathname + window.location.search)}`));

  return (
    <div ref={root} onClickCapture={() => { used.current = true; }} className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
      {quantity > 0
        ? <Stepper product={product} quantity={quantity} />
        : <Button data-focus-after-change disabled={loading} onClick={() => add(1)} aria-label={`${t("addToCart")}: ${product.name}`} className="px-2"><Plus className="size-4" aria-hidden />{t("add")}</Button>}
      {product.packSize > 1 && (
        <Button variant="secondary" disabled={loading || quantity >= MAX_QUANTITY} onClick={() => add(product.packSize)} aria-label={`${t("addCaseLabel", { n: product.packSize })}: ${product.name}`} className="px-2">
          {t("addCase", { n: product.packSize })}
        </Button>
      )}
    </div>
  );
}

export function LikeButton({ product, className }: { product: Product; className?: string }) {
  const t = useT();
  const { user, likes, toggleLike } = useSession();
  if (user?.role !== "client") return null;
  const liked = likes.has(product.id);
  return (
    <IconButton label={`${t(liked ? "removeFromFavorites" : "addToFavorites")}: ${product.name}`} aria-pressed={liked} onClick={() => toggleLike(product.id)} className={className}>
      <Heart className={clsx("size-5 transition-transform", liked && "scale-110 fill-danger text-danger")} />
    </IconButton>
  );
}

export const ProductCard = memo(function ProductCard({ product, onOpen }: { product: Product; onOpen(id: string): void }) {
  const t = useT();
  const sizeText = useSizeText();
  return (
    <li className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card transition-shadow hover:shadow-lift [contain-intrinsic-size:auto_380px] [content-visibility:auto]">
      <button type="button" onClick={() => onOpen(product.id)} className="flex flex-1 flex-col text-start -outline-offset-3">
        <ProductImage src={product.image} className="aspect-square w-full p-4" />
        <span className="flex flex-1 flex-col gap-1 px-3 sm:px-4">
          <span className="line-clamp-2 leading-snug font-medium"><bdi>{product.name}</bdi></span>
          <span className="line-clamp-1 text-sm text-muted">{[product.brand, product.country, sizeText(product)].filter(Boolean).map((part, i) => <Fragment key={i}>{i > 0 && " · "}<bdi>{part}</bdi></Fragment>)}</span>
          <span className="mt-auto pt-1"><Price value={product.price} className={product.price === null ? "" : "text-lg"} /></span>
        </span>
      </button>
      <div className="p-3 pt-2 sm:px-4 sm:pb-4"><AddToCart product={product} /></div>
      {product.isNew && <span className="pointer-events-none absolute start-3 top-3 z-10 rounded-full bg-brand px-2.5 py-0.5 text-sm font-bold text-white">{t("isNew")}</span>}
      <LikeButton product={product} className="absolute end-1 top-1 z-10 bg-white/85" />
    </li>
  );
});

export function ProductSheet({ id, onClose }: { id: string | null; onClose(): void }) {
  const t = useT();
  const sizeText = useSizeText();
  const { byId } = useCatalog();
  const product = id ? byId.get(id) : undefined;
  if (!product) return null;
  const specs: [Key, string][] = [
    ["brand", product.brand], ["category", product.category], ["country", product.country], ["size", sizeText(product)],
    ["kosher", product.kosher ? t(`kosher_${product.kosher}`) : ""],
    ...product.specs.map((s): [Key, string] => [`spec_${s.key}`, s.value]),
    ["chain", product.chains.join(", ")], ["barcode", product.barcode], ["sku", product.sku],
  ];
  return (
    <Sheet open wide onClose={onClose} title={product.name}>
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="relative">
          <ProductImage src={product.image} eager className="aspect-square max-h-72 w-full sm:max-h-none" />
          <LikeButton product={product} className="absolute end-0 top-0" />
        </div>
        <div className="grid content-start gap-4">
          <div>
            <Price value={product.price} className={product.price === null ? "" : "text-2xl"} />
            <p className="text-sm text-muted">{[product.price !== null && (product.variableWeight ? t("listPrice") : `${t("listPrice")} ${t("perUnit")}`), product.packSize > 1 && t("caseOf", { n: product.packSize })].filter(Boolean).join(" · ")}</p>
          </div>
          {product.variableWeight && <p className="rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900">{t("variableWeightNote")}</p>}
          <AddToCart product={product} />
          {product.description && <p className="leading-relaxed" dir="auto">{product.description}</p>}
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px]">
            {specs.filter(([, value]) => value).map(([key, value]) => (
              <div key={key} className="contents"><dt className="text-muted">{t(key)}</dt><dd className="min-w-0 break-words"><bdi>{value}</bdi></dd></div>
            ))}
          </dl>
        </div>
      </div>
    </Sheet>
  );
}

/** The open product lives in the URL, so Back closes it and it can be shared. */
export function useProductSheet() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const sync = () => setId(new URLSearchParams(window.location.search).get("p"));
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const urlWith = (p: string | null) => {
    const url = new URL(window.location.href);
    if (p) url.searchParams.set("p", p);
    else url.searchParams.delete("p");
    return url;
  };
  const [open] = useState(() => (next: string) => {
    window.history.pushState({ productSheet: true }, "", urlWith(next));
    setId(next);
  });
  const close = () => {
    if (window.history.state?.productSheet) window.history.back();
    else window.history.replaceState(null, "", urlWith(null));
    setId(null);
  };
  return { id, open, close };
}

export const PRODUCT_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5";
