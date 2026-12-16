import { describe, expect, it } from "vitest";
import { safeNext } from "./navigation";
describe("safeNext", () => {
  const origin = "https://orders.example";
  it.each(["/orders", "/?q=wine&type=beer", "/orders/abc"])("keeps %s", (next) => expect(safeNext(next, origin)).toBe(origin + next));
  it.each(["", null, "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "javascript:alert(1)", "/login"])("rejects %j", (next) => expect(safeNext(next, origin)).toBeNull());
  it("never yields another site", () => expect(new URL(safeNext("/.//evil.example", origin) ?? origin).origin).toBe(origin));
});
