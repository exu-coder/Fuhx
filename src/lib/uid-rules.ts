export type SavedUid = { uid: string; nickname: string; at: number; source: "check" | "order" };
export const RECENT_TTL_MS = 24 * 60 * 60 * 1000;
export const ORDER_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_SAVED = 10;

/** Find a Free Fire UID in OCR text: only digits right after the "UID" label count. */
const LOOKALIKE: Record<string, string> = { T: "1", I: "1", l: "1", i: "1", "|": "1", "!": "1", L: "1", S: "5", s: "5", A: "4", O: "0", o: "0", D: "0", Q: "0", B: "8", Z: "2", z: "2", G: "6", g: "9" };

export function extractUid(text: string): string | null {
  const strict = extractStrict(text);
  if (strict) return strict;
  // Fallback: OCR split the digits with spaces/dashes ("2359 1216 39").
  const sp = text.match(/(?:U\s*[I1l|tT]?|(?<![A-Za-z0-9])[Il|])\s*[D0OBbQ]\s*[^\w\s]{0,3}\s*(\d{2,6}(?:[ -]\d{2,6}){1,4})(?![\w])/);
  const joined = sp?.[1]?.replace(/[ -]/g, "") ?? "";
  return /^\d{8,12}$/.test(joined) ? joined : null;
}

function extractStrict(text: string): string | null {
  // OCR often reads digits on bright game cards as letters (e.g. "TISA1929589" = 11541929589).
  const m = text.match(/(?:U\s*[I1l|tT]?|(?<![A-Za-z0-9])[Il|])\s*[D0OBbQ]\s*[^\w\s]{0,3}\s*([0-9A-Za-z|!]{5,18})/);
  if (m?.[1]) {
    const raw = m[1];
    const d = raw.split("").map((c) => (/\d/.test(c) ? c : LOOKALIKE[c] ?? "")).join("");
    if (/^\d{8,16}$/.test(d) && d.length === raw.length) return d;
    // In-game copy icon is often glued after the digits ("2359121639C"): keep the leading digit run.
    const lead = raw.match(/^\d+/)?.[0] ?? "";
    if (/^\d{8,12}$/.test(lead)) return lead;
  }
  // No blind fallback: random numbers elsewhere on screen (likes, coins) must never become the UID.
  return null;
}

/** Drop expired checks/orders, dedupe by UID (newest wins), newest first, capped. */
export function mergeSaved(items: SavedUid[], now = Date.now()): SavedUid[] {
  const live = items.filter((i) => now - i.at < (i.source === "order" ? ORDER_TTL_MS : RECENT_TTL_MS) && /^\d{5,16}$/.test(i.uid));
  live.sort((a, b) => b.at - a.at);
  const seen = new Set<string>();
  return live.filter((i) => (seen.has(i.uid) ? false : (seen.add(i.uid), true))).slice(0, MAX_SAVED);
}

/** A name checked in this browser within 24h is reused, so the same UID never calls the checker twice a day. */
export function findCachedCheck(items: SavedUid[], uid: string, now = Date.now()): SavedUid | null {
  return items.find((i) => i.source === "check" && i.uid === uid && i.nickname && now - i.at >= 0 && now - i.at < RECENT_TTL_MS) ?? null;
}
