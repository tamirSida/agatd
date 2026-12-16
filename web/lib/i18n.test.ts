import { describe, expect, it } from "vitest";
import { dictionaries, translate } from "./i18n";
describe("i18n", () => {
  it("has the same placeholders in both languages", () => {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of Object.keys(dictionaries.he) as (keyof typeof dictionaries.he)[]) {
      expect(dictionaries.en[k], k).toBeTruthy();
      expect(vars(dictionaries.en[k]), k).toEqual(vars(dictionaries.he[k]));
    }
  });
  it("fills placeholders", () => expect(translate("en", "caseOf", { n: 6 })).toContain("6"));
});
