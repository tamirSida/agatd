"use client";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiFetch } from "./firebase";
import { useSession } from "./session";
import type { Product } from "./types";

type Catalog = { status: "loading" | "ready" | "error"; products: Product[]; byId: Map<string, Product>; reload(fresh?: boolean): void };
const CatalogContext = createContext<Catalog | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const { isStaff } = useSession();
  const [base, setBase] = useState<Product[] | null>(null);
  const [chains, setChains] = useState<Record<string, string[]>>({});
  const [failed, setFailed] = useState(false);

  const reload = useCallback((fresh = false) => {
    setFailed(false);
    fetch("/api/catalog", fresh ? { cache: "reload" } : {})
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list: Product[]) => setBase(list.map((p) => ({ ...p, chains: [] }))))
      .catch(() => setFailed(true));
  }, []);
  useEffect(() => reload(), [reload]);

  // Only staff can filter by chain. Without it the catalog still works, so a failure is silent.
  useEffect(() => {
    if (isStaff) apiFetch("/api/chains").then((r) => r.json()).then(setChains, () => {});
    else setChains({});
  }, [isStaff]);

  const value = useMemo<Catalog>(() => {
    const products = (base ?? []).map((p) => (chains[p.id] ? { ...p, chains: chains[p.id]! } : p));
    return { status: base ? "ready" : failed ? "error" : "loading", products, byId: new Map(products.map((p) => [p.id, p])), reload };
  }, [base, chains, failed, reload]);

  return <CatalogContext value={value}>{children}</CatalogContext>;
}

export function useCatalog() {
  const catalog = use(CatalogContext);
  if (!catalog) throw new Error("useCatalog needs a CatalogProvider");
  return catalog;
}
