import { describe, expect, it } from "vitest";
import { cartTotals, nextStatuses, normalizeItem, orderCsv, orderNumber, parsePrice, priceDrift, setCartQuantity, toOrder, toCartItem, resolveCart, formatQuantity } from "./orders";
import type { Product } from "./types";

const product = (over: Partial<Product> = {}): Product => ({
  id: "111", sku: "1", barcode: "111", type: "wine", name: "יין", brand: "GCF", category: "יין", country: "צרפת", description: "",
  price: 93, packSize: 6, isNew: false, kosher: "yes", size: null, specs: [], chains: [], image: "/products/111.webp", ...over,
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
  it("flags lines that differ from today's price list", () => {
    const o = toOrder("x", legacy);
    expect(priceDrift(o.items, new Map([["1", product({ price: 140 })], ["2", product({ price: null })]]))).toEqual(new Map([["1", 140]]));
  });
  it("exports CSV that Excel opens in Hebrew and that cannot run formulas", () => {
    const csv = orderCsv(toOrder("x", { ...legacy, items: [{ barcode: "1", name: '=HYPERLINK("x")', quantity: 2, unitPrice: 5 }] }), ["a", "b", "c", "d", "e", "f"]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain("10.00");
  });
});
