import { createContext, useContext, useEffect, type ReactNode } from "react";
import { en, type Dict } from "./en";
import { bn } from "./bn";

export type Lang = "en" | "bn";
export const dictionaries: Record<Lang, Dict> = { en, bn };
export type TKey = keyof Dict;

/** Interpolates {name} placeholders; unknown keys fall back to English. */
export function translate(lang: Lang, key: TKey, vars?: Record<string, string | number>) {
  let s: string = dictionaries[lang][key] ?? en[key] ?? String(key);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
export function isLang(v: unknown): v is Lang { return v === "en" || v === "bn"; }

type Ctx = { lang: Lang; t: (key: TKey, vars?: Record<string, string | number>) => string };
const fixedLocale: Ctx = { lang: "bn", t: (k, v) => translate("bn", k, v) };
const I18nContext = createContext<Ctx>(fixedLocale);

export function I18nProvider({ children }: { children: ReactNode }) {
  // A fixed locale is identical on SSR and hydration; old account/storage choices cannot override it.
  useEffect(() => { document.documentElement.lang = fixedLocale.lang; }, []);
  return <I18nContext.Provider value={fixedLocale}>{children}</I18nContext.Provider>;
}
export function useI18n() { return useContext(I18nContext); }
export function useT() { return useContext(I18nContext).t; }
