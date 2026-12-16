import { describe, expect, it } from "vitest";
import { generatePassword, inviteText, validatePerson, whatsappUrl } from "./people";

describe("people", () => {
  it("generates readable passwords of sufficient strength", () => {
    const all = new Set(Array.from({ length: 50 }, generatePassword));
    expect(all.size).toBe(50);
    // Starting with a digit would reorder the groups inside Hebrew text.
    for (const p of all) expect(p).toMatch(/^[a-hjkmnp-z][a-hjkmnp-z2-9]{3}(-[a-hjkmnp-z2-9]{4}){2}$/);
  });
  it("turns Israeli numbers into WhatsApp links", () => {
    expect(whatsappUrl("054-123 4567", "שלום")).toBe("https://wa.me/972541234567?text=%D7%A9%D7%9C%D7%95%D7%9D");
    expect(whatsappUrl("+972 54 1234567")).toBe("https://wa.me/972541234567");
    expect(whatsappUrl("")).toBe("https://wa.me/");
  });
  it("validates", () => {
    expect(validatePerson({ name: " ", email: "bad", phone: "12" })).toEqual({ name: "required", email: "invalidEmail", phone: "invalidPhone" });
    expect(validatePerson({ name: "דנה", email: "a@b.co", phone: "" })).toEqual({});
  });
  it("builds an invite with everything needed to sign in", () => {
    const text = inviteText("he", { name: "דנה", email: "a@b.co", password: "pw", url: "https://x.y" });
    for (const s of ["דנה", "a@b.co", "pw", "https://x.y/login"]) expect(text).toContain(s);
  });
});
