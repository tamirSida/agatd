import { translate, type Key, type Lang } from "./i18n";

// No look-alikes (i, l, o, 0, 1): people retype these from a phone.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function generatePassword(): string {
  const chars: string[] = [];
  while (chars.length < 12) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0]!;
    if (byte >= 256 - (256 % ALPHABET.length)) continue;
    const char = ALPHABET[byte % ALPHABET.length]!;
    // A leading digit would make Hebrew text display the groups out of order.
    if (chars.length || /[a-z]/.test(char)) chars.push(char);
  }
  return [0, 4, 8].map((i) => chars.slice(i, i + 4).join("")).join("-");
}

export const digits = (phone: string) => phone.replace(/\D/g, "");

export function whatsappUrl(phone: string, message = ""): string {
  const number = digits(phone).replace(/^0/, "972");
  return `https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}

export const isPhone = (phone: string) => digits(phone).length >= 9;

export type PersonErrors = Partial<Record<"name" | "email" | "phone", Key>>;

export function validatePerson(p: { name: string; email: string; phone: string }): PersonErrors {
  const errors: PersonErrors = {};
  if (!p.name.trim()) errors.name = "required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) errors.email = "invalidEmail";
  if (p.phone.trim() && !isPhone(p.phone)) errors.phone = "invalidPhone";
  return errors;
}

export const inviteText = (lang: Lang, p: { name: string; email: string; password: string; url: string }) =>
  translate(lang, "inviteMessage", { ...p, url: `${p.url}/login` });
