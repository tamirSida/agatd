import "server-only";
import { mergeProducts, parseSheet } from "../catalog";
import photoIds from "../photo-ids.json";
import { PRODUCT_TYPES, type Product, type ProductType } from "../types";
import { getDocument } from "./firestore";

const SHEETS: Record<ProductType, string> = {
  alcohol: "2PACX-1vRGNZzh1kbP8nYSiVNDDsd198zJoo6725-WKPz7YUE-lVWXkdjn0r97SJAEOttnLoqAH5PSJRbDbRiB",
  wine: "2PACX-1vRkUmKUxQGkMSoLEhfkgdXBU6KGDDea6Z8crHPVeFEsYajhCUmSQevyTL_9WucAyhw2UnDfoFQXURCB",
  beer: "2PACX-1vQGFPOHiYkWGPDASiBePqXkbxoikcLYiFAz1RobyVTlX2-dj71jMSCCFLgrNXOjFpOZYwS7MHCD6IrU",
  food: "2PACX-1vS5zrZyn-cmKHuk3H-nI4QG9NDJFvB-q3MjjdIUuQfk_lhtQPzTeovn_kAz46o2PnuH_aZ8Mq1zteFD",
  whiskey: "2PACX-1vSnSgqeW3W-2vKiqPwsBLpOE9vamrHELbgZCNHDYv6bGGYPnkhp44KzYvbly7qCLq3E_Rgu2VyYKMGY",
};
const cached = { next: { revalidate: 600 } };
const photos = new Set(photoIds);

async function loadSheet(type: ProductType): Promise<Product[]> {
  const response = await fetch(`https://docs.google.com/spreadsheets/d/e/${SHEETS[type]}/pub?output=csv`, { ...cached, signal: AbortSignal.timeout(20_000) });
  const products = response.ok ? parseSheet(type, await response.text()) : [];
  // An unpublished or broken sheet must not empty the shop: fail, and the last good copy keeps being served.
  if (!products.length) throw new Error(`The ${type} sheet returned no products (HTTP ${response.status})`);
  return products;
}

export async function loadCatalog(): Promise<Product[]> {
  const [sheets, images] = await Promise.all([
    Promise.all(PRODUCT_TYPES.map(loadSheet)),
    // Uploaded images are an extra; the catalog works without them.
    getDocument("catalog/images", undefined, cached).catch(() => null),
  ]);
  const uploaded = (images?.urls ?? {}) as Record<string, string>;
  return mergeProducts(sheets).map((p) => ({ ...p, image: uploaded[p.id] ?? (photos.has(p.barcode) ? `/products/${p.barcode}.webp` : null) }));
}
