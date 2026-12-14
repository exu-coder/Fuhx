import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider, useI18n, type Lang } from "@/i18n";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  document.documentElement.lang = "en";
});

function observeLocale() {
  const locales: Lang[] = [];
  function Probe() {
    locales.push(useI18n().lang);
    return null;
  }
  render(<I18nProvider><Probe /></I18nProvider>);
  return locales;
}

describe("fixed Bengali UI locale", () => {
  it("uses Bengali on a fresh visit", () => {
    expect(observeLocale()).toEqual(["bn"]);
    expect(document.documentElement.lang).toBe("bn");
  });

  it("does not restore an older English choice after reopening", () => {
    localStorage.setItem("arafat-lang", "en");
    expect(observeLocale()).toEqual(["bn"]);
    cleanup();
    expect(observeLocale()).toEqual(["bn"]);
  });

  it("keeps Bengali when browser storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(observeLocale()).toEqual(["bn"]);
    expect(document.documentElement.lang).toBe("bn");
  });
});