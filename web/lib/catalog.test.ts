import { describe, expect, it } from "vitest";
import { applyFilters, facets, mergeProducts, normalizeText, parseSheet, sortProducts, NO_FILTERS } from "./catalog";
import type { Product } from "./types";

const alcohol = `מקט,ברקוד,גורם אירוז,IsNew,AM-PM,שם פריט אוטומטי,מחירון,כשרות,כשר לפסח,נפח,חוזק אלכוהול,מדינה,תאור,קבוצה / מותג אוטומטי,קטגוריה אוטומטי
1020020001,3459280566459,6,TRUE,TRUE,קוניאק VS ABK 6," ₪1,135.00",לא כשר ,,0.7,40.00%,צרפת ,"טעם, עשיר",ABK6,ג'ין פרמיום
1020020002,3459280566466,6,FALSE,FALSE,"ג""ין לונדון",,כשל"פ,,1 ליטר,40%,גואטמלה,,ABK6,ג'ין פרימיום
1020020003,,6,FALSE,FALSE,,,,,,,,,,`;
const whiskey = `פריט,ברקוד,תיאור פריט,IsNew,מחירון,גורם אירוז,מותג,סוג,שנות יישון,נפח (ליטר),מדינה,אחוז אלכוהול,הערות מקצועיות
1030000054,5021349701019,ויסקי טומינטול 10 שנה,FALSE, ₪170.00,6,טומינטול,סינגל מאלט,10 שנה,0.7,סקוטלנד,40%,עדין
1030000055,אין ברקוד ,ויסקי אחר,FALSE,,12,אחר,בלנדד,-,0.7,סקוטלנד,40%,`;
const food = `מקט,ברקוד,גורם אירוז,IsNew,שם פריט אוטומטי,מחירון,כשרות,משקל,מדינה,קבוצה / מותג אוטומטי,קטגוריה אוטומטי
1,111,6,FALSE,סירופ, ₪75.00,כשר,1.32,איטליה,טוסקי,סירופ
2,222,6,FALSE,גבינה, ₪5.00,כשר חלבי ,150,איטליה,מותג,גבינה
3,333,6,FALSE,גבינה גדולה, ₪50.00,כשר,3.1,איטליה,מותג,גבינה`;

describe("parseSheet", () => {
  const [a, b, ...rest] = parseSheet("alcohol", alcohol);
  it("normalizes a spirits row", () => {
    expect(a).toMatchObject({
      id: "3459280566459", sku: "1020020001", type: "alcohol", name: "קוניאק VS ABK 6", price: 1135, packSize: 6,
      isNew: true, kosher: "no", country: "צרפת", brand: "ABK6", description: "טעם, עשיר",
      category: "ג'ין פרימיום", size: { value: 0.7, unit: "l" }, chains: ["AM-PM"],
    });
  });
  it("handles escaped quotes, missing price, passover and aliases", () => {
    expect(b).toMatchObject({ name: 'ג"ין לונדון', price: null, kosher: "passover", country: "גואטמאלה", size: { value: 1, unit: "l" } });
  });
  it("skips rows without a name", () => expect(rest).toEqual([]));
  it("maps whisky columns and falls back to the SKU when there is no barcode", () => {
    const [w, x] = parseSheet("whiskey", whiskey);
    expect(w).toMatchObject({ name: "ויסקי טומינטול 10 שנה", category: "סינגל מאלט", brand: "טומינטול", description: "עדין" });
    expect(w!.specs).toContainEqual({ key: "age", value: "10 שנה" });
    expect(x).toMatchObject({ id: "1030000055", barcode: "" });
    expect(x!.specs.some((s) => s.key === "age")).toBe(false);
  });
  it("ignores impossible volumes", () =>
    expect(parseSheet("alcohol", alcohol.replace(",0.7,40.00%", ",0.011,40.00%"))[0]!.size).toBeNull());
  it("reads weights as grams, kilos or litres", () => {
    expect(parseSheet("food", food).map((p) => p.size)).toEqual([
      { value: 1.32, unit: "l" }, { value: 150, unit: "g" }, { value: 3.1, unit: "kg" },
    ]);
  });
});

describe("food sizes and chains", () => {
  const row = (name: string, weight: string, pack = "6", category = "גבינה") =>
    parseSheet("food", `מקט,ברקוד,גורם אירוז,שם פריט אוטומטי,משקל,קטגוריה אוטומטי\n1,111,${pack},${name},${weight},${category}`)[0]!;
  it("trusts the amount in the name over the weight column, which often holds the carton's weight", () => {
    expect(row("עוגיות masini 200 גרם", "3.35").size).toEqual({ value: 200, unit: "g" });
    expect(row("ריבה 1 ק״ג", "6.45").size).toEqual({ value: 1, unit: "kg" });
    expect(row("בילטונג 60 גר'", "10").size).toEqual({ value: 60, unit: "g" });
    expect(row("פנינים 130ג", "5.355").size).toEqual({ value: 130, unit: "g" });
    expect(row("מאפינס 720 גר (12 יח' של 60 גרם)", "1").size).toEqual({ value: 720, unit: "g" });
    expect(row("חטיף 3 יח' של 55 גרם", "165").size).toEqual({ value: 165, unit: "g" });
    expect(row(`"חמאה מנות 10 גרם, 2 ק""ג בקרטון"`, "2").size).toEqual({ value: 2, unit: "kg" });
    expect(row("משקה תות 180 מ״ל", "0.18", "6", "משקה").size).toEqual({ value: 0.18, unit: "l" });
  });
  it("marks variable-weight products and never invents a case for them", () => {
    expect(row("גאודה גלגל משקל משתנה", "משתנה", "12")).toMatchObject({ variableWeight: true, packSize: 1, size: null });
    expect(row("סלמון פרוס 350 גרם", "350", "0.35")).toMatchObject({ variableWeight: false, packSize: 1, size: { value: 350, unit: "g" } });
    expect(row("גבינה פרוסה", "150")).toMatchObject({ variableWeight: false, packSize: 6 });
  });
  it("joins chains whose headers are spelled differently", () => {
    const chains = (header: string) => parseSheet("food", `מקט,ברקוד,שם פריט אוטומטי,${header}\n1,111,א,TRUE`)[0]!.chains;
    expect(chains("מחסני השוק (בנוני)")).toEqual(chains("מחסני השוק (בינוני)"));
    expect(chains("סיטי מרקט (SO GOOD )")).toEqual(chains("סיטי מרקט (SO GOOD)"));
  });
});

describe("mergeProducts", () => {
  it("keeps ids unique: a repeated barcode falls back to the SKU, exact repeats are dropped", () => {
    const p = (sku: string, name: string) => ({ ...parseSheet("food", food)[0]!, id: "111", sku, name });
    expect(mergeProducts([[p("1", "א")], [p("9", "ב"), p("1", "א")]]).map((x) => x.id)).toEqual(["111", "9"]);
  });
  it("gives the same ids however the sheet is sorted", () => {
    const p = (sku: string) => ({ ...parseSheet("food", food)[0]!, id: "111", sku });
    const ids = (list: Product[]) => Object.fromEntries(mergeProducts([list]).map((x) => [x.sku, x.id]));
    expect(ids([p("9"), p("1")])).toEqual(ids([p("1"), p("9")]));
  });
});

describe("filter, facets and sort", () => {
  const all: Product[] = mergeProducts([parseSheet("alcohol", alcohol), parseSheet("whiskey", whiskey), parseSheet("food", food)]);
  const ids = (f: Partial<typeof NO_FILTERS>) => applyFilters(all, { ...NO_FILTERS, ...f }).map((p) => p.sku);
  it("searches every word across fields, ignoring quotes and case", () => {
    expect(normalizeText(`ג"ין  Dry`)).toBe("גין dry");
    expect(ids({ q: "גין לונדון" })).toEqual(["1020020002"]);
    expect(ids({ q: "abk6 צרפת" })).toEqual(["1020020001"]);
    expect(ids({ q: "5021349701019" })).toEqual(["1030000054"]);
  });
  it("combines filters", () => {
    expect(ids({ type: "food", category: "גבינה" })).toEqual(["2", "3"]);
    expect(ids({ isNew: true })).toEqual(["1020020001"]);
    expect(ids({ chain: "AM-PM" })).toEqual(["1020020001"]);
    expect(ids({ kosher: "yes" })).toEqual(["1020020002", "1", "2", "3"]);
    expect(ids({ kosher: "passover" })).toEqual(["1020020002"]);
  });
  it("offers only options that still lead to results, keeping the facet's own alternatives", () => {
    const f = facets(all, { ...NO_FILTERS, type: "food", category: "גבינה" });
    expect(f.category).toEqual(["גבינה", "סירופ"]);
    expect(f.brand).toEqual(["מותג"]);
    expect(facets(all, { ...NO_FILTERS, type: "whiskey" }).kosher).toEqual([]);
    expect(facets(all, { ...NO_FILTERS, type: "food", kosher: "no" }).kosher).toEqual(["no", "yes"]);
  });
  it("sorts by price with unpriced products last", () => {
    expect(sortProducts(all, "price-asc").at(-1)!.price).toBeNull();
    expect(sortProducts(all, "price-desc")[0]!.price).toBe(1135);
    expect(sortProducts(all, "price-desc").at(-1)!.price).toBeNull();
  });
});
