/** Reads "₪1,135.50", "93" or 93. Anything missing, non-numeric or zero means "no list price". */
export function parsePrice(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : parseFloat(String(raw ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}
