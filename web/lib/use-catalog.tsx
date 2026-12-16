"use client";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "./firebase";
import { upgradeCart } from "./orders";
import { useSession } from "./session";
import type { Product } from "./types";

type Catalog = { status: "loading" | "ready" | "error"; products: Product[]; byId: Map<string, Product>; reload(): void; showImage(id: string, url: string): void };
const CatalogContext = createContext<Catalog | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const { isStaff, cart, updateCart } = useSession();
  const [base, setBase] = useState<Product[] | null>(null);
  const [chains, setChains] = useState<Record<string, string[]>>({});
  // Images uploaded in this tab, shown before the server has rebuilt the catalog.
  const [uploaded, setUploaded] = useState<Record<string, string>>({});
  const loadedAt = useRef(0);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(() => {
    setFailed(false);
    fetch("/api/catalog")
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list: Product[]) => { loadedAt.current = Date.now(); setBase(list.map((p) => ({ ...p, chains: [] }))); })
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    reload();
    // A tab left open for days must not keep ordering at old prices.
    const refresh = () => { if (document.visibilityState === "visible" && Date.now() - loadedAt.current > 600_000) reload(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [reload]);

  // Only staff can filter by chain. Without it the catalog still works, so a failure is silent.
  useEffect(() => {
    if (isStaff) apiFetch("/api/chains").then((r) => r.json()).then(setChains, () => {});
    else setChains({});
  }, [isStaff]);

  const value = useMemo<Catalog>(() => {
    const products = (base ?? []).map((p) => (chains[p.id] || uploaded[p.id] ? { ...p, chains: chains[p.id] ?? [], image: uploaded[p.id] ?? p.image } : p));
    return { status: base ? "ready" : failed ? "error" : "loading", products, byId: new Map(products.map((p) => [p.id, p])), reload, showImage: (id, url) => setUploaded((u) => ({ ...u, [id]: url })) };
  }, [base, chains, uploaded, failed, reload]);

  const { byId } = value;
  useEffect(() => {
    if (byId.size && cart) updateCart((c) => upgradeCart(c, byId));
  }, [byId, cart, updateCart]);

  return <CatalogContext value={value}>{children}</CatalogContext>;
}

export function useCatalog() {
  const catalog = use(CatalogContext);
  if (!catalog) throw new Error("useCatalog needs a CatalogProvider");
  return catalog;
}
