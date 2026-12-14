// Captures the browser install prompt once so any button can trigger it.
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;
const subs = new Set<() => void>();
let started = false;

export function initInstallCapture() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BIP;
    subs.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => { deferred = null; subs.forEach((f) => f()); });
}
export const onInstallChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const canPrompt = () => !!deferred;
export const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
export const isIOS = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);

/** Returns "installed" | "dismissed" | "ios" | "manual" */
export async function promptInstall(): Promise<string> {
  if (deferred) {
    const d = deferred;
    deferred = null;
    await d.prompt();
    const r = await d.userChoice;
    return r.outcome === "accepted" ? "installed" : "dismissed";
  }
  return isIOS() ? "ios" : "manual";
}
