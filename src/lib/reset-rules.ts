/** Forgot-password limits: 2 sends per day per phone/IP/email; 5 blocked attempts after that = ban. */
export const RESET_DAILY = 2;
export const RESET_BAN_AFTER = 5;
export const RESET_COOLDOWN_MS = 60_000;
export const DAY_MS = 86_400_000;

export type ResetDecision = "ban" | "blocked" | "cooldown" | "send";
/** sent = sends in last 24h (max over device/IP/email); blocked = rejected attempts after the limit; lastAt = last send time. */
export function resetDecision(sent: number, blocked: number, lastAt: number | null, now = Date.now()): ResetDecision {
  if (sent >= RESET_DAILY) return blocked + 1 >= RESET_BAN_AFTER ? "ban" : "blocked";
  if (lastAt !== null && now - lastAt < RESET_COOLDOWN_MS) return "cooldown";
  return "send";
}
