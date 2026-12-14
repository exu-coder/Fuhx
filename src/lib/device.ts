// Random per-browser device id kept in cookie + localStorage + IndexedDB, so clearing one store is not enough.
// It is never derived from the phone model, so two people with the same phone are never confused.
const KEY = "arafat_did";
const LOCK = "arafat_lock";
const YEARS5 = 60 * 60 * 24 * 365 * 5;

function cookie(name: string) {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(document.cookie);
  return m ? decodeURIComponent(m[1] ?? "") : null;
}
function setCookie(name: string, v: string) {
  document.cookie = `${name}=${encodeURIComponent(v)}; Max-Age=${YEARS5}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
}
function idb<T>(fn: (s: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode): Promise<T | null> {
  return new Promise((res) => {
    try {
      const r = indexedDB.open("arafat", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onerror = () => res(null);
      r.onsuccess = () => {
        try {
          const q = fn(r.result.transaction("kv", mode).objectStore("kv"));
          q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null);
        } catch { res(null); }
      };
    } catch { res(null); }
  });
}
const ok = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{16,80}$/i.test(v);

export async function ensureDeviceId(): Promise<string> {
  let ls: string | null = null;
  try { ls = localStorage.getItem(KEY); } catch { /* storage blocked */ }
  const fromIdb = await idb<string>((s) => s.get(KEY), "readonly");
  const id = [cookie(KEY), ls, fromIdb].find(ok) ?? crypto.randomUUID();
  setCookie(KEY, id);
  try { localStorage.setItem(KEY, id); } catch { /* storage blocked */ }
  if (fromIdb !== id) await idb((s) => s.put(id, KEY), "readwrite");
  return id;
}

export function readLock(): string | null {
  try { const v = localStorage.getItem(LOCK); if (v) return v; } catch { /* storage blocked */ }
  return cookie(LOCK);
}
export function writeLock(redirect: string) {
  try { localStorage.setItem(LOCK, redirect); } catch { /* storage blocked */ }
  setCookie(LOCK, redirect);
}
export function clearLock() {
  try { localStorage.removeItem(LOCK); } catch { /* storage blocked */ }
  document.cookie = `${LOCK}=; Max-Age=0; Path=/`;
}

/** Call after a failed chat send: a "BANNED" reply makes the lock screen appear immediately. */
export function banCheck(e: unknown) {
  if ((e as Error)?.message === "BANNED") window.dispatchEvent(new Event("arafat:ban-check"));
}
