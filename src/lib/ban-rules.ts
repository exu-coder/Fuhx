export const DEFAULT_BAN_REDIRECT = "https://fflikesbd.shop/banned";
export const BAN_REDIRECT_SECONDS = 7;
export const BAN_MESSAGE = "কিরে আমার পোলা! তোমার আব্বুর কথা মনে পড়ছে নাকি ? আবার এইখানে আসলা ";
export const DEVICE_RE = /^[a-z0-9-]{16,80}$/i;

export function isValidRedirect(url: string) {
  try { const u = new URL(url); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; }
}
