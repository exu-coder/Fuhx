import { useSyncExternalStore } from "react";
import { toast } from "sonner";

/**
 * Offline detector. The browser's online flag alone is unreliable (network switches,
 * waking from background), so "offline" is only declared after a real server ping fails
 * twice in a row. Online starts as true so SSR and healthy users never see a flash.
 */
type State = { online: boolean; checking: boolean };
let state: State = { online: true, checking: false };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; subs.forEach((f) => f()); };
let timer: ReturnType<typeof setInterval> | null = null;
let started = false;

async function ping(ms = 8000): Promise<boolean> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(`/api/public/ping?t=${Date.now()}`, { method: "HEAD", cache: "no-store", signal: c.signal });
    return r.status < 500;
  } catch { return false; } finally { clearTimeout(t); }
}

/** Re-checks the server. Returns true when reachable. */
export async function checkConnection(): Promise<boolean> {
  set({ checking: true });
  let ok = await ping();
  if (!ok) { await new Promise((r) => setTimeout(r, 800)); ok = await ping(); }
  set({ online: ok, checking: false });
  if (ok) { if (timer) { clearInterval(timer); timer = null; } }
  else if (!timer) timer = setInterval(() => { void checkConnection(); }, 4000);
  return ok;
}

export function startNetworkWatch() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("offline", () => { void checkConnection(); });
  window.addEventListener("online", () => { void checkConnection(); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !state.online) void checkConnection(); });
  if (!navigator.onLine) void checkConnection();
}

export function useNetwork(): State {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}

/** Call right before any order or payment: confirms the server is reachable first. */
export async function requireOnline(): Promise<boolean> {
  if (state.online && navigator.onLine) return true;
  const ok = await checkConnection();
  if (!ok) toast.error("You're offline. Orders and payments are paused until the connection returns.");
  return ok;
}
