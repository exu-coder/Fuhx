/** Profile photo may change once every 3 days. */
export const AVATAR_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;
export function avatarNextAllowed(lastChanged: string | null | undefined): number | null {
  if (!lastChanged) return null;
  const next = new Date(lastChanged).getTime() + AVATAR_COOLDOWN_MS;
  return Number.isFinite(next) ? next : null;
}
export function canChangeAvatar(lastChanged: string | null | undefined, now = Date.now()) {
  const n = avatarNextAllowed(lastChanged);
  return n === null || now >= n;
}
