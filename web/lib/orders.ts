import { ORDER_STATUSES, type Order, type OrderItem, type OrderStatus, type Product, type Role, type StoredItem } from "./types";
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
    const product = products.get(item.productId) ?? null;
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
const list = (v: unknown) => (Array.isArray(v) ? v : []);
const toStatus = (v: unknown): OrderStatus => (ORDER_STATUSES.includes(v as OrderStatus) ? (v as OrderStatus) : "pending");

export function normalizeItem(raw: StoredItem): OrderItem {
  return {
    productId: itemId(raw),
    barcode: text(raw.barcode),
    name: text(raw.name),
    quantity: Number(raw.quantity) || 0,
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
    delivery: d.delivery ? { contactName: text(d.delivery.contactName), phone: text(d.delivery.phone), address: text(d.delivery.address) } : null,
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

/** Lines whose ordered price is not today's list price → today's price. Prices arrive from the customer's browser, so staff see this. */
export function priceDrift(items: OrderItem[], products: Map<string, Product>): Map<string, number> {
  const drift = new Map<string, number>();
  for (const item of items) {
    const today = products.get(item.productId)?.price;
    if (today != null && today !== item.unitPrice) drift.set(item.productId, today);
  }
  return drift;
}

const csvCell = (v: string | number) => {
  const s = String(v);
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n']/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** headers: barcode, name, quantity, unit price, line total, grand total */
export function orderCsv(order: Order, headers: [string, string, string, string, string, string]): string {
  const [barcode, name, quantity, price, lineTotal, grandTotal] = headers;
  const rows: (string | number)[][] = [
    [barcode, name, quantity, price, lineTotal],
    ...order.items.map((i) => [i.barcode, i.name, i.quantity, i.unitPrice?.toFixed(2) ?? "", i.unitPrice === null ? "" : (i.unitPrice * i.quantity).toFixed(2)]),
    ["", grandTotal, order.units, "", order.total.toFixed(2)],
  ];
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}
