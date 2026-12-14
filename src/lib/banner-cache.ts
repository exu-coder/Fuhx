/** Browser-only IndexedDB cache of compressed player banners (WebP, 7-day TTL, max 40). Call only from effects/handlers. */
const DB = "arafat_banners", STORE = "b", TTL = 7 * 864e5, MAX = 40;
type Row = { uid: string; blob: Blob; at: number };

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((res) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "uid" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
}

export async function getCachedBanner(uid: string): Promise<Blob | null> {
  const db = await open(); if (!db) return null;
  return new Promise((res) => {
    const q = db.transaction(STORE).objectStore(STORE).get(uid);
    q.onsuccess = () => { const v = q.result as Row | undefined; res(v && Date.now() - v.at < TTL ? v.blob : null); };
    q.onerror = () => res(null);
  });
}

async function compress(img: HTMLImageElement): Promise<Blob | null> {
  const w = Math.min(1200, img.naturalWidth || 1200);
  const h = Math.round(w * (img.naturalHeight / (img.naturalWidth || 1)));
  if (!w || !h) return null;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d"); if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  return new Promise((res) => c.toBlob((b) => res(b), "image/webp", 0.8));
}

export async function saveCachedBanner(uid: string, img: HTMLImageElement) {
  try {
    const blob = await compress(img); if (!blob) return;
    const db = await open(); if (!db) return;
    const tx = db.transaction(STORE, "readwrite"); const st = tx.objectStore(STORE);
    st.put({ uid, blob, at: Date.now() } satisfies Row);
    const all = st.getAll();
    all.onsuccess = () => {
      const rows = (all.result as Row[]).sort((a, b) => b.at - a.at);
      rows.forEach((r, i) => { if (i >= MAX || Date.now() - r.at >= TTL) st.delete(r.uid); });
    };
  } catch { /* cache is best-effort (tainted canvas, quota) */ }
}
