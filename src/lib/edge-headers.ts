/**
 * Host-agnostic access to the visitor IP and country.
 *
 * On Vercel the platform sets `x-vercel-forwarded-for` / `x-vercel-ip-country` and OVERWRITES any
 * client-supplied value, so those are trustworthy. `cf-*` headers are NOT trusted on Vercel because
 * a visitor could send them directly. On Cloudflare/other hosts the old `cf-*` headers still work.
 */
const onVercel = () => typeof process !== "undefined" && !!process.env["VERCEL"];

const IP_RE = /^[0-9a-fA-F:.]{3,45}$/;

type HeaderReader = { get(name: string): string | null };

export function ipFromHeaders(h: HeaderReader): string | null {
  const candidates = onVercel()
    ? [h.get("x-vercel-forwarded-for"), h.get("x-real-ip"), h.get("x-forwarded-for")]
    : [h.get("cf-connecting-ip"), h.get("x-real-ip"), h.get("x-forwarded-for")];
  for (const raw of candidates) {
    const first = raw?.split(",")[0]?.trim();
    if (first && IP_RE.test(first)) return first;
  }
  return null;
}

export function countryFromHeaders(h: HeaderReader): string | null {
  const v = onVercel() ? h.get("x-vercel-ip-country") : h.get("cf-ipcountry");
  return v ? v.trim().toUpperCase() : null;
}
