import { ORDER_STATUSES, type Order, type OrderItem, type OrderStatus, type Product, type Role, type StoredItem } from "./types";
import { normalizeText } from "./catalog";
import { parsePrice } from "./price";

export { parsePrice };

export const MAX_QUANTITY = 9999;
export const MAX_LINES = 1000;

// ---------- cart ----------

export const itemId = (item: StoredItem) => item.productId || item.barcode || "";
export const clampQuantity = (n: number) => Math.min(MAX_QUANTITY, Math.max(0, Math.floor(n) || 0));

export function toCartItem(p: Product, quantity: number): StoredItem {
  const pricelist = p.price === null ? null : String(p.price);
  return {
    productId: p.id, barcode: p.barcode || p.sku, sku: p.sku, name: p.name, quantity,
    unitPrice: p.price, packSize: p.packSize,
    // Read by v1:
    price: 0, pricelist, מחירון: pricelist, category: p.category, image: `tl/${p.barcode}.jpg`,
    addedAt: new Date().toISOString(),
  };
}

const sameName = (a: string, b: string) => normalizeText(a) === normalizeText(b);
type Reference = Pick<OrderItem, "productId" | "sku" | "barcode" | "name">;

/** The catalog product a stored line refers to. v1 lines have only a barcode, which a few products share; then the name decides. */
export function findProduct(line: Reference, products: Map<string, Product>): Product | null {
  const direct = products.get(line.productId);
  if (direct && (line.sku ? direct.sku === line.sku : sameName(direct.name, line.name))) return direct;
  const candidates = [...products.values()].filter((p) => (line.sku ? p.sku === line.sku : p.barcode === line.barcode || p.id === line.productId));
  return candidates.find((p) => sameName(p.name, line.name)) ?? (candidates.length === 1 ? candidates[0]! : null);
}

/** Rewrites v1 lines, and lines whose product id changed, with current ids. Returns the same array when there is nothing to do. */
export function upgradeCart(cart: StoredItem[], products: Map<string, Product>): StoredItem[] {
  let changed = false;
  const next = cart.map((raw) => {
    const product = findProduct(normalizeItem(raw), products);
    if (product ? raw.productId === product.id && raw.sku === product.sku : raw.productId) return raw;
    changed = true;
    return product ? { ...toCartItem(product, clampQuantity(Number(raw.quantity))), addedAt: raw.addedAt } : { ...raw, productId: `unknown-${raw.barcode}-${raw.name}` };
  });
  return changed ? next : cart;
}

/** Sets a product's quantity; zero removes the line. */
export function setCartQuantity(cart: StoredItem[], product: Product, quantity: number): StoredItem[] {
  const q = clampQuantity(quantity);
  const index = cart.findIndex((i) => itemId(i) === product.id);
  if (q === 0) return cart.filter((_, i) => i !== index);
  const line = toCartItem(product, q);
  return index < 0 ? [...cart, line] : cart.map((old, i) => (i === index ? { ...line, addedAt: old.addedAt ?? line.addedAt } : old));
}

export type CartLine = OrderItem & { product: Product | null; available: boolean };

/** Cart lines at today's catalog prices. */
export function resolveCart(cart: StoredItem[], products: Map<string, Product>): CartLine[] {
  return cart.map((raw) => {
    const item = normalizeItem(raw);
    const product = findProduct(item, products);
    return product
      ? { ...item, name: product.name, unitPrice: product.price, packSize: product.packSize, product, available: true }
      : { ...item, product, available: false };
  });
}

const sumItems = (items: OrderItem[]) => ({
  units: items.reduce((n, i) => n + i.quantity, 0),
  amount: Math.round(items.reduce((n, i) => n + (i.unitPrice ?? 0) * i.quantity, 0) * 100) / 100,
  unpriced: items.filter((i) => i.unitPrice === null).length,
});

export function cartTotals(lines: CartLine[]) {
  const available = lines.filter((l) => l.available);
  return { ...sumItems(available), unavailable: lines.length - available.length };
}

export const formatQuantity = (quantity: number, packSize: number) =>
  packSize > 1 ? { cases: Math.floor(quantity / packSize), rest: quantity % packSize } : null;

// ---------- orders ----------

const toDate = (v: unknown): Date | null =>
  v instanceof Date ? v : typeof (v as { toDate?: unknown })?.toDate === "function" ? (v as { toDate(): Date }).toDate() : null;
const text = (v: unknown) => (typeof v === "string" ? v : "");
/** Only the entries that are objects: the rules cannot check every entry of a list. */
const list = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const toStatus = (v: unknown): OrderStatus => (ORDER_STATUSES.includes(v as OrderStatus) ? (v as OrderStatus) : "pending");

export function normalizeItem(raw: StoredItem): OrderItem {
  return {
    productId: itemId(raw),
    sku: text(raw.sku),
    barcode: text(raw.barcode),
    name: text(raw.name),
    quantity: clampQuantity(Number(raw.quantity)),
    unitPrice: parsePrice(raw.unitPrice) ?? parsePrice(raw.pricelist) ?? parsePrice(raw["מחירון"]) ?? parsePrice(raw.price),
    packSize: Number(raw.packSize) || 1,
  };
}

/** Reads an order written by v1 or v2. */
export function toOrder(id: string, d: Record<string, any>): Order {
  const items = list(d.items).map(normalizeItem);
  const { units, amount, unpriced } = sumItems(items);
  return {
    id, items, units, unpriced, total: amount,
    clientId: text(d.clientId),
    clientEmail: text(d.clientEmail),
    customer: text(d.clientName) || text(d.clientEmail),
    agentId: text(d.agentId) || null,
    status: toStatus(d.status),
    notes: text(d.notes),
    staffNote: text(d.staffNote),
    delivery: d.delivery && typeof d.delivery === "object" ? { contactName: text(d.delivery.contactName), phone: text(d.delivery.phone), address: text(d.delivery.address) } : null,
    history: list(d.history).map((h) => ({ status: toStatus(h.status), at: toDate(h.at), by: text(h.by) })),
    documents: list(d.documents).map((x) => ({ name: text(x.name), pathname: text(x.pathname), size: Number(x.size) || 0 })),
    createdAt: toDate(d.createdAt),
    updatedAt: toDate(d.updatedAt),
  };
}

export const orderNumber = (id: string) => id.slice(0, 6).toUpperCase();

const STAFF_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["processing", "cancelled"],
  processing: ["shipped", "completed", "cancelled"],
  shipped: ["completed", "processing"],
  completed: ["processing"],
  cancelled: ["processing"],
};

export function nextStatuses(status: OrderStatus, role: Role): OrderStatus[] {
  if (role === "client") return status === "pending" ? ["cancelled"] : [];
  return STAFF_TRANSITIONS[status];
}

/** "mismatch": not the catalog's product, or an impossible quantity. `price`: today's list price, when it differs. */
export type LineIssue = "mismatch" | { price: number };

/** Problems by line number. Order lines arrive from the customer's browser, so staff see anything that disagrees with the catalog. */
export function lineIssues(items: OrderItem[], products: Map<string, Product>): Map<number, LineIssue> {
  const issues = new Map<number, LineIssue>();
  items.forEach((item, i) => {
    const product = findProduct(item, products);
    const same = product && (product.barcode || product.sku) === item.barcode && sameName(product.name, item.name);
    if (!same || item.quantity < 1 || (product.price === null && item.unitPrice !== null)) issues.set(i, "mismatch");
    else if (product.price !== null && product.price !== item.unitPrice) issues.set(i, { price: product.price });
  });
  return issues;
}

type Cell = string | number | { formula: string };
const csvCell = (v: Cell) => {
  const s = typeof v === "object" ? v.formula : String(v);
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n']/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Keeps Excel from turning a 13-digit barcode into 5.02E+12. */
const asText = (code: string) => (/^\d+$/.test(code) ? { formula: `="${code}"` } : code);

/** headers: barcode, name, quantity, unit price, line total, grand total */
export function orderCsv(order: Order, headers: [string, string, string, string, string, string], details: [string, string][]): string {
  const [barcode, name, quantity, price, lineTotal, grandTotal] = headers;
  const rows: Cell[][] = [
    ...details,
    [],
    [barcode, name, quantity, price, lineTotal],
    ...order.items.map((i) => [asText(i.barcode), i.name, i.quantity, i.unitPrice?.toFixed(2) ?? "", i.unitPrice === null ? "" : (i.unitPrice * i.quantity).toFixed(2)]),
    ["", grandTotal, order.units, "", order.total.toFixed(2)],
  ];
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}
