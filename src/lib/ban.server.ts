import { getRequest } from "@tanstack/react-start/server";
import { DEVICE_RE } from "./ban-rules";

async function db() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin as any; }

/** Browser device id from the arafat_did cookie (random per browser, never a hardware model). */
export function requestDeviceId(): string | null {
  try {
    const m = /(?:^|;\s*)arafat_did=([^;]+)/.exec(getRequest().headers.get("cookie") ?? "");
    const v = m ? decodeURIComponent(m[1] ?? "") : "";
    return DEVICE_RE.test(v) ? v : null;
  } catch { return null; }
}

/** Bans or unbans an account together with every browser it was seen on. */
export async function applyBan(userId: string, banned: boolean, extraDevice?: string | null) {
  const d = await db();
  await d.from("profiles").update({ banned }).eq("id", userId);
  if (!banned) { await d.from("banned_devices").delete().eq("user_id", userId); return; }
  const { data } = await d.from("user_devices").select("device_id").eq("user_id", userId).limit(50);
  const ids = new Set<string>((data ?? []).map((r: { device_id: string }) => r.device_id));
  if (extraDevice) ids.add(extraDevice);
  if (ids.size) await d.from("banned_devices").upsert([...ids].map((device_id) => ({ device_id, user_id: userId })), { onConflict: "device_id" });
}

/** Chat filter hook: on abuse, ban instantly and stop the message. */
export async function enforceCleanChat(userId: string, body: string) {
  const { findProfanity } = await import("./profanity");
  const hit = findProfanity(body);
  if (!hit) return;
  await applyBan(userId, true, requestDeviceId());
  const { logAlert } = await import("./alerts.server");
  await logAlert(userId, "auto_ban_abuse", { term: hit, message: body.slice(0, 300) });
  throw new Error("BANNED");
}
