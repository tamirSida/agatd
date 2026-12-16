export const PRODUCT_TYPES = ["wine", "whiskey", "alcohol", "beer", "food"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export type SpecKey = "kind" | "sweetness" | "vintage" | "grapes" | "abv" | "age" | "cask" | "region" | "beerStyle";
export type Size = { value: number | string; unit: "l" | "g" | "kg" | "" };

export type Product = {
  id: string;
  sku: string;
  barcode: string;
  type: ProductType;
  name: string;
  brand: string;
  category: string;
  country: string;
  description: string;
  price: number | null;
  packSize: number;
  /** Weighed on delivery, so a list price is not the price of one piece. */
  variableWeight: boolean;
  isNew: boolean;
  kosher: "yes" | "no" | "passover" | null;
  size: Size | null;
  specs: { key: SpecKey; value: string }[];
  /** Retail chains that carry the product. */
  chains: string[];
  image: string | null;
};

/** Stored role values are v1's: "agent" is a worker, "client" is a business customer. */
export type Role = "admin" | "agent" | "client";

export type Person = { id: string; email: string; name: string; phone: string; role: Role; active: boolean };

export type ClientProfile = {
  id: string;
  email: string;
  name: string;
  agentId: string | null;
  phone: string;
  contactName: string;
  address: string;
  taxId: string;
};

export const ORDER_STATUSES = ["pending", "processing", "shipped", "completed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const OPEN: OrderStatus[] = ["pending", "processing", "shipped"];
export const CLOSED: OrderStatus[] = ["completed", "cancelled"];

/** A cart or order line as stored. v1 fields stay so both versions can read it. */
export type StoredItem = {
  productId?: string;
  barcode?: string;
  sku?: string;
  name?: string;
  quantity?: number;
  unitPrice?: number | null;
  packSize?: number;
  price?: number | string | null;
  pricelist?: string | null;
  מחירון?: string | null;
  category?: string;
  image?: string;
  addedAt?: string;
};

export type OrderItem = { productId: string; sku: string; barcode: string; name: string; quantity: number; unitPrice: number | null; packSize: number };
export type HistoryEntry = { status: OrderStatus; at: Date | null; by: string };
export type OrderDocument = { name: string; pathname: string; size: number };
export type Delivery = { contactName: string; phone: string; address: string };

export type Order = {
  id: string;
  clientId: string;
  clientEmail: string;
  customer: string;
  agentId: string | null;
  status: OrderStatus;
  items: OrderItem[];
  units: number;
  total: number;
  unpriced: number;
  notes: string;
  staffNote: string;
  delivery: Delivery | null;
  history: HistoryEntry[];
  documents: OrderDocument[];
  createdAt: Date | null;
  updatedAt: Date | null;
};
