import { describe, expect, it } from "vitest";
import { cartTotals, nextStatuses, normalizeItem, lineIssues, orderCsv, orderNumber, parsePrice, setCartQuantity, toOrder, toCartItem, resolveCart, upgradeCart, formatQuantity } from "./orders";
import type { Product } from "./types";

const product = (over: Partial<Product> = {}): Product => ({
  id: "111", sku: "1", barcode: "111", type: "wine", name: "יין", brand: "GCF", category: "יין", country: "צרפת", description: "",
  price: 93, packSize: 6, variableWeight: false, isNew: false, kosher: "yes", size: null, specs: [], chains: [], image: "/products/111.webp", ...over,
});

describe("parsePrice", () => {
  it.each([[" ₪1,135.50", 1135.5], ["93", 93], [93, 93], ["", null], [null, null], ["אין", null], [0, null]])("%s → %s", (raw, want) =>
    expect(parsePrice(raw)).toBe(want));
});

describe("cart", () => {
  it("adds, replaces, clamps and removes without touching other lines", () => {
    const other = toCartItem(product({ id: "222", barcode: "222" }), 3);
    let cart = setCartQuantity([other], product(), 6);
    expect(cart.map((i) => i.quantity)).toEqual([3, 6]);
    cart = setCartQuantity(cart, product(), 12);
    expect(cart).toHaveLength(2);
    expect(cart[1]!.quantity).toBe(12);
    expect(setCartQuantity(cart, product(), 99999)[1]!.quantity).toBe(9999);
    expect(setCartQuantity(cart, product(), 0)).toEqual([other]);
  });
  it("writes the fields v1 reads", () =>
    expect(toCartItem(product(), 2)).toMatchObject({ barcode: "111", quantity: 2, pricelist: "93", מחירון: "93", price: 0, image: "tl/111.jpg" }));
  it("reprices from the live catalog and flags products that are gone", () => {
    const lines = resolveCart([{ barcode: "111", name: "ישן", quantity: 2, pricelist: "₪10.00" }, { barcode: "404", name: "נעלם", quantity: 1 }], new Map([["111", product()]]));
    expect(lines.map((l) => [l.name, l.unitPrice, l.available])).toEqual([["יין", 93, true], ["נעלם", null, false]]);
    expect(cartTotals(lines)).toEqual({ units: 2, amount: 186, unpriced: 0, unavailable: 1 });
  });
  it("matches v1 lines by name when two products share a barcode, and by SKU when an id changed", () => {
    const young = product({ id: "111", sku: "1", name: "מכפלה", price: 217 });
    const old = product({ id: "77", sku: "77", name: "מכפלה 2013", price: 310 });
    const catalog = new Map([[young.id, young], [old.id, old]]);
    const name = (raw: object) => resolveCart([{ barcode: "111", quantity: 1, ...raw }], catalog)[0]!.unitPrice;
    expect(name({ name: "מכפלה 2013" })).toBe(310);
    expect(name({ name: "מכפלה" })).toBe(217);
    expect(resolveCart([{ barcode: "111", name: "אחר", quantity: 1 }], catalog)[0]!.available).toBe(false);
    expect(name({ productId: "111", sku: "77", name: "x" })).toBe(310);
  });
  it("upgrades v1 lines once, so later edits find the right line", () => {
    const catalog = new Map([["77", product({ id: "77", sku: "77", name: "מכפלה 2013" })], ["111", product({ name: "מכפלה" })]]);
    const upgraded = upgradeCart([{ barcode: "111", name: "מכפלה 2013", quantity: 4 }], catalog);
    expect(upgraded[0]).toMatchObject({ productId: "77", sku: "77", quantity: 4 });
    expect(upgradeCart(upgraded, catalog)).toBe(upgraded);
    expect(setCartQuantity(upgraded, catalog.get("111")!, 1)).toHaveLength(2);
  });
  it("leaves a current line alone even when the product has no SKU, or the cart would be rewritten forever", () => {
    const bare = product({ sku: "" });
    const cart = [toCartItem(bare, 1)];
    expect(upgradeCart(cart, new Map([[bare.id, bare]]))).toBe(cart);
    const gone = upgradeCart([{ barcode: "5", name: "נעלם", quantity: 1 }], new Map([[bare.id, bare]]));
    expect(upgradeCart(gone, new Map([[bare.id, bare]]))).toBe(gone);
  });
  it("describes whole cases", () => {
    expect(formatQuantity(12, 6)).toEqual({ cases: 2, rest: 0 });
    expect(formatQuantity(13, 6)).toEqual({ cases: 2, rest: 1 });
    expect(formatQuantity(5, 1)).toBeNull();
  });
});

describe("orders", () => {
  const legacy = { clientId: "c", clientEmail: "a@b.co", clientName: null, agentId: null, status: "pending", notes: "",
    items: [{ barcode: "1", name: "x", quantity: 2, price: 0, pricelist: " ₪135.00", מחירון: "₪135.00" }, { barcode: "2", name: "y", quantity: 1, price: 0, pricelist: null, מחירון: null }] };
  it("reads v1 orders", () => {
    const o = toOrder("abcdef123", legacy);
    expect(o).toMatchObject({ total: 270, units: 3, unpriced: 1, customer: "a@b.co", history: [], documents: [], staffNote: "" });
    expect(orderNumber(o.id)).toBe("ABCDEF");
  });
  it("survives missing and unknown values", () => expect(toOrder("x", { status: "weird" })).toMatchObject({ status: "pending", items: [], total: 0 }));
  it("prefers the numeric unit price", () => expect(normalizeItem({ unitPrice: 12, pricelist: "₪99" }).unitPrice).toBe(12));
  it("allows only sensible transitions", () => {
    expect(nextStatuses("pending", "agent")).toEqual(["processing", "cancelled"]);
    expect(nextStatuses("processing", "admin")).toEqual(["shipped", "completed", "cancelled"]);
    expect(nextStatuses("completed", "admin")).toEqual(["processing"]);
    expect(nextStatuses("pending", "client")).toEqual(["cancelled"]);
    expect(nextStatuses("processing", "client")).toEqual([]);
  });
  it("survives malformed entries, so one bad order cannot blank the queue", () => {
    expect(toOrder("x", { items: [null, "a", { barcode: "1", quantity: -100, unitPrice: 5 }], history: [null], documents: [3], delivery: 7 }))
      .toMatchObject({ units: 0, total: 0, history: [], documents: [] });
  });
  it("flags lines that don't match today's catalog, whatever the customer's browser sent", () => {
    const catalog = new Map([["1", product({ id: "1", barcode: "1", name: "x", price: 140 })], ["9", product({ id: "9", barcode: "9", name: "זול", price: 9 })]]);
    const line = (over: object) => normalizeItem({ productId: "1", barcode: "1", name: "x", quantity: 1, unitPrice: 140, ...over });
    expect(lineIssues([line({})], catalog).size).toBe(0);
    expect(lineIssues([line({ unitPrice: 1 })], catalog).get(0)).toEqual({ price: 140 });
    expect(lineIssues([line({ productId: "nope", unitPrice: 1 })], catalog).get(0)).toEqual({ price: 140 });
    expect(lineIssues([line({ productId: "nope", barcode: "5", unitPrice: 1 })], catalog).get(0)).toBe("mismatch");
    // A cheap product's id and price under another product's name and barcode.
    expect(lineIssues([line({ productId: "9", unitPrice: 9 })], catalog).get(0)).toEqual({ price: 140 });
    expect(lineIssues([line({ productId: "9", sku: "9", unitPrice: 9 })], new Map([["9", product({ id: "9", sku: "9", barcode: "9", name: "זול", price: 9 })]])).get(0)).toBe("mismatch");
    expect(lineIssues([line({ quantity: -100 })], catalog).get(0)).toBe("mismatch");
    const unpriced = new Map([["1", product({ id: "1", barcode: "1", name: "x", price: null })]]);
    expect(lineIssues([line({ unitPrice: 1 })], unpriced).get(0)).toBe("mismatch");
    expect(lineIssues([line({ unitPrice: null })], unpriced).size).toBe(0);
  });
  it("exports CSV that Excel opens in Hebrew and that cannot run formulas", () => {
    const csv = orderCsv(toOrder("x", { ...legacy, items: [{ barcode: "1", name: '=HYPERLINK("x")', quantity: 2, unitPrice: 5 }] }), ["a", "b", "c", "d", "e", "f"], [["customer", "דנה"]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain("10.00");
    expect(csv).toContain("customer,דנה");
    expect(csv).toContain('"=""1"""'); // barcodes as text, or Excel shows 5.02E+12
    expect(orderCsv(toOrder("x", { items: [{ name: "wine\r=1+1", quantity: 1 }] }), ["a", "b", "c", "d", "e", "f"], [])).toContain('"wine\r=1+1"');
  });
});
