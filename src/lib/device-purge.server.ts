/** Device-info purge: user_devices rows are junk data — BanGate re-creates them
 * on the user's next site entry — so rows older than 5 days are deleted to keep
 * Supabase light. ONLY user_devices is touched: banned_devices, support
 * threads, orders, balances and users are never deleted. Runs at most once
 * per 5 days (settings gate), from the hourly queue-reconciliation job. */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const DEVICE_PURGE_DAYS = 5;
const KEY = "device_purge_last";

/** Pure: is a purge due given the last purge timestamp (ISO) and now? */
export function devicePurgeDue(last: string | null, nowMs: number): boolean {
  if (!last) return true;
  const t = new Date(last).getTime();
  if (!Number.isFinite(t)) return true;
  return nowMs - t >= DEVICE_PURGE_DAYS * 86400000;
}

export async function purgeOldDevices(): Promise<{ purged: number; skipped: boolean }> {
  const { data: s } = await supabaseAdmin.from("settings").select("value").eq("key", KEY).maybeSingle();
  const last = (s?.value as { at?: string } | null)?.at ?? null;
  if (!devicePurgeDue(last, Date.now())) return { purged: 0, skipped: true };
  const cutoff = new Date(Date.now() - DEVICE_PURGE_DAYS * 86400000).toISOString();
  const { error, count } = await supabaseAdmin.from("user_devices").delete({ count: "exact" }).lt("last_seen", cutoff);
  if (error) throw new Error("device purge failed");
  await supabaseAdmin.from("settings").upsert({ key: KEY, value: { at: new Date().toISOString() } as never }, { onConflict: "key" });
  return { purged: count ?? 0, skipped: false };
}
