"use client";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, type ReactNode } from "react";
import { translate, type Key, type Lang } from "./i18n";

const LangContext = createContext<Lang>("he");
export const LangProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <LangContext value={lang}>{children}</LangContext>;
export const useLang = () => use(LangContext);

export function useT() {
  const lang = useLang();
  return useCallback((key: Key, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
}

export function useSetLang() {
  const router = useRouter();
  return (lang: Lang) => {
    document.cookie = `lang=${lang}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
}

const locale = (lang: Lang) => (lang === "he" ? "he-IL" : "en-GB");

export function useFormat() {
  const lang = useLang();
  return {
    money: (n: number) => new Intl.NumberFormat(locale(lang), { style: "currency", currency: "ILS" }).format(n),
    number: (n: number) => new Intl.NumberFormat(locale(lang)).format(n),
    date: (d: Date | null) => (d ? new Intl.DateTimeFormat(locale(lang), { dateStyle: "medium" }).format(d) : ""),
    dateTime: (d: Date | null) => (d ? new Intl.DateTimeFormat(locale(lang), { dateStyle: "medium", timeStyle: "short" }).format(d) : ""),
  };
}
