import Papa from "papaparse";
import { parsePrice } from "./price";
import type { Product, ProductType, Size, SpecKey } from "./types";

type Row = Record<string, string>;

const clean = (s: string | undefined) => (s ?? "").normalize("NFKC").replace(/[​-‏‪-‮﻿]/g, "").replace(/\s+/g, " ").trim();
const isTrue = (s: string | undefined) => s?.toUpperCase() === "TRUE";

const CATEGORY_ALIASES: Record<string, string> = { "ג'ין פרמיום": "ג'ין פרימיום" };
const COUNTRY_ALIASES: Record<string, string> = { גואטמלה: "גואטמאלה", דובאי: "איחוד האמירויות", קליפורניה: 'ארה"ב' };
const LIQUID_FOODS = new Set(["מיץ", "סירופ", "משקה"]);

const chainName = (header: string) => header.replace(/\s+\)/g, ")").replace("(בנוני)", "(בינוני)");
const isVariableWeight = (name: string, row: Row) => /משתנה|מזדמן/.test(`${name} ${row["משקל"] ?? ""}`);

const SPEC_COLUMNS: [SpecKey, string[]][] = [
  ["kind", ["סוג"]],
  ["sweetness", ["רמת מתיקות"]],
  ["vintage", ["בציר"]],
  ["grapes", ["זן ענב"]],
  ["beerStyle", ["סגנון בירה:"]],
  ["age", ["שנות יישון"]],
  ["cask", ["סוג חבית/סיום יישון"]],
  ["region", ["אזור גיאוגרפי"]],
  ["abv", ["חוזק אלכוהול", "אחוז אלכוהול"]],
];

/** The first non-empty column, because each sheet names the same thing differently. */
const pick = (row: Row, ...columns: string[]) => columns.map((c) => row[c]).find(Boolean) ?? "";

function parseKosher(row: Row): Product["kosher"] {
  const value = row["כשרות"] ?? "";
  if (row["כשר לפסח"]?.includes("כשר") || value === 'כשל"פ') return "passover";
  if (value.startsWith("לא")) return "no";
  return value.startsWith("כשר") ? "yes" : null;
}

/** "200 גרם", "1 ק״ג" or "180 מ״ל" inside a product's name. */
function sizeInName(name: string): Size | null {
  // Not the weight of one piece: "3 יח' של 55 גרם", "מנות 10 גרם".
  const match = name.match(/(?<!(?:של|מנות)\s*|[\d.])(\d+(?:\.\d+)?)\s*(גרם|גר|ג|ק["״]?ג|מ["״]?ל|ליטר)(?![א-ת])/);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2]!;
  if (unit.startsWith("ג")) return { value, unit: "g" };
  if (unit.startsWith("ק")) return { value, unit: "kg" };
  return { value: unit.startsWith("מ") ? value / 1000 : value, unit: "l" };
}

function parseSize(type: ProductType, name: string, row: Row, category: string): Size | null {
  // For food the weight column often holds the carton's weight, so the name wins.
  const named = type === "food" ? sizeInName(name) : null;
  if (named) return named;
  const volume = pick(row, "נפח", "נפח (ליטר)");
  const weight = row["משקל"] ?? "";
  const raw = volume || weight;
  if (!raw) return null;
  const match = raw.match(/^([\d.]+)\s*(?:ליטר|ל'?)?$/);
  if (!match) return { value: raw, unit: "" };
  const value = Number(match[1]);
  if (volume) return value < 0.02 || value > 100 ? null : { value, unit: "l" }; // a typo in the sheet
  if (LIQUID_FOODS.has(category)) return { value, unit: value < 20 ? "l" : "g" };
  // The sheet mixes units: small numbers are kilos, the rest are grams.
  return { value, unit: value < 10 ? "kg" : "g" };
}

function parseRow(type: ProductType, row: Row): Product | null {
  const name = type === "whiskey" ? pick(row, "תיאור פריט", "שם פריט אוטומטי") : pick(row, "שם פריט אוטומטי", "תיאור פריט");
  const sku = pick(row, "מקט", "פריט");
  const barcode = /^\d+$/.test(row["ברקוד"] ?? "") ? row["ברקוד"]! : "";
  const id = barcode || sku;
  if (!name || !/^[\w-]+$/.test(id)) return null;

  let category = type === "whiskey" ? pick(row, "סוג") : pick(row, "קטגוריה אוטומטי", "קטגוריה");
  if (category.length > 30) category = ""; // a description typed into the wrong column
  category = CATEGORY_ALIASES[category] ?? category;
  const country = row["מדינה"] ?? "";
  const variableWeight = type === "food" && isVariableWeight(name, row);

  return {
    id, sku, barcode, type, name, category,
    brand: pick(row, "קבוצה / מותג", "קבוצה / מותג אוטומטי", "מותג"),
    country: COUNTRY_ALIASES[country] ?? country,
    description: pick(row, "תאור", "הערות מקצועיות", "הערה:"),
    price: parsePrice(row["מחירון"]),
    // A fractional pack is a weight, not a number of units.
    packSize: variableWeight || !Number.isInteger(Number(row["גורם אירוז"])) ? 1 : Math.max(1, Number(row["גורם אירוז"])),
    variableWeight,
    isNew: isTrue(row["IsNew"]),
    kosher: parseKosher(row),
    size: variableWeight ? null : parseSize(type, name, row, category),
    specs: SPEC_COLUMNS.filter(([key]) => !(key === "kind" && type === "whiskey"))
      .map(([key, columns]) => ({ key, value: pick(row, ...columns) }))
      .filter((s) => s.value && s.value !== "-"),
    chains: Object.keys(row).filter((c) => c !== "IsNew" && isTrue(row[c])).map(chainName),
    image: null,
  };
}

export function parseSheet(type: ProductType, csv: string): Product[] {
  const { data } = Papa.parse<Row>(csv, { header: true, skipEmptyLines: "greedy", transformHeader: clean, transform: clean });
  return data.flatMap((row) => parseRow(type, row) ?? []);
}

/**
 * Joins the sheets with unique ids. A few barcodes are shared by different products: the lowest SKU keeps the barcode as its id
 * and the others use their SKU, so ids don't depend on how a sheet happens to be sorted.
 */
export function mergeProducts(sheets: Product[][]): Product[] {
  const products = sheets.flat();
  const owner = new Map<string, string>();
  for (const { id, sku } of products) {
    const current = owner.get(id);
    if (current === undefined || sku < current) owner.set(id, sku);
  }
  const byId = new Map<string, Product>();
  for (const product of products) {
    const id = owner.get(product.id) === product.sku ? product.id : product.sku;
    if (id && !byId.has(id)) byId.set(id, { ...product, id });
  }
  return [...byId.values()];
}

export type Filters = {
  q: string;
  type: ProductType | "";
  category: string;
  country: string;
  brand: string;
  kosher: "" | "yes" | "passover" | "no";
  chain: string;
  isNew: boolean;
};
export const NO_FILTERS: Filters = { q: "", type: "", category: "", country: "", brand: "", kosher: "", chain: "", isNew: false };

export const normalizeText = (s: string) => s.toLowerCase().normalize("NFKC").replace(/["'`׳״’”“֑-ׇ]/g, "").replace(/\s+/g, " ").trim();

const searchTexts = new WeakMap<Product, string>();
function searchText(p: Product) {
  let text = searchTexts.get(p);
  if (text === undefined) {
    text = normalizeText([p.name, p.brand, p.barcode, p.sku, p.country, p.category, p.description].join(" "));
    searchTexts.set(p, text);
  }
  return text;
}

export function applyFilters(products: Product[], f: Filters): Product[] {
  const words = normalizeText(f.q).split(" ").filter(Boolean);
  return products.filter(
    (p) =>
      (!f.type || p.type === f.type) &&
      (!f.category || p.category === f.category) &&
      (!f.country || p.country === f.country) &&
      (!f.brand || p.brand === f.brand) &&
      (!f.kosher || p.kosher === f.kosher || (f.kosher === "yes" && p.kosher === "passover")) &&
      (!f.chain || p.chains.includes(f.chain)) &&
      (!f.isNew || p.isNew) &&
      words.every((w) => searchText(p).includes(w)),
  );
}

export type Facet = "category" | "country" | "brand" | "chain" | "kosher";

/** Options for each dropdown given all the *other* active filters, so no choice leads to an empty page. */
export function facets(products: Product[], f: Filters): Record<Facet, string[]> {
  const options = (facet: Facet) => {
    const values = applyFilters(products, { ...f, [facet]: "" }).flatMap((p) =>
      facet === "chain" ? p.chains : facet === "kosher" ? (p.kosher === "passover" ? ["yes", "passover"] : (p.kosher ?? "")) : p[facet]);
    // The current choice stays listed even when another filter rules it out.
    return [...new Set([...values, f[facet]])].filter(Boolean).sort((a, b) => a.localeCompare(b, "he"));
  };
  return { category: options("category"), country: options("country"), brand: options("brand"), chain: options("chain"), kosher: options("kosher") };
}

export const SORTS = ["default", "name", "price-asc", "price-desc"] as const;
export type Sort = (typeof SORTS)[number];

export function sortProducts(products: Product[], sort: Sort): Product[] {
  if (sort === "name") return products.toSorted((a, b) => a.name.localeCompare(b.name, "he"));
  if (sort === "default") return products.toSorted((a, b) => Number(b.isNew) - Number(a.isNew) || Number(!!b.image) - Number(!!a.image));
  const direction = sort === "price-asc" ? 1 : -1;
  return products.toSorted((a, b) => {
    if (a.price === null || b.price === null) return Number(a.price === null) - Number(b.price === null);
    return (a.price - b.price) * direction;
  });
}
