/** True on local dev or the sandbox preview origin, where Turnstile is skipped so the preview stays usable. */
export function isDevPreviewHost() {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  return h === "localhost" || h === "127.0.0.1" || h.startsWith("id-preview--") || h.endsWith(".lovable.app");
}
/** Guests browse freely; bot/DDoS protection is handled at the Cloudflare network edge. */
export function guestNeedsCheck(_path: string) {
  return false;
}
/** Signed-in users (email, Google, Telegram) are never shown a site-wide robot check (owner request). */
export function signedInNeedsCheck(_path: string) {
  return false;
}
