/** Shared server-side burst limiter backed by tool_hits. N hits in a window triggers a lockout. */
import { getRequest } from "@tanstack/react-start/server";
import { ipFromHeaders } from "./edge-headers";

export function clientIp(): string {
  try {
    const h = getRequest().headers;
    // ipFromHeaders only accepts IPv4/IPv6 characters, so a spoofed header cannot inject arbitrary actor keys.
    return ipFromHeaders(h) ?? "unknown";
  }
  catch { return "unknown"; }
}

const since = (ms: number) => new Date(Date.now() - ms).toISOString();

/** Returns seconds remaining when blocked, otherwise 0 (and records the hit). */
export async function burstLimit(actor: string, limit: number, windowMs: number, lockMs: number): Promise<number> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const lockKey = `lock:${actor}`;
  const { data: lock } = await db.from("tool_hits").select("created_at").eq("actor", lockKey)
    .gte("created_at", since(lockMs)).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (lock) return Math.max(1, Math.ceil((Date.parse(lock.created_at) + lockMs - Date.now()) / 1000));
  const { count } = await db.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", actor).gte("created_at", since(windowMs));
  if ((count ?? 0) >= limit) {
    await db.from("tool_hits").insert({ actor: lockKey });
    return Math.ceil(lockMs / 1000);
  }
  await db.from("tool_hits").insert({ actor });
  return 0;
}

/** Failure-only counter: blocked when `limit` failures happened in the window. */
export async function failuresBlocked(actor: string, limit: number, windowMs: number) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { count } = await db.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", `fail:${actor}`).gte("created_at", since(windowMs));
  return (count ?? 0) >= limit;
}
export async function recordFailure(actor: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  await db.from("tool_hits").insert({ actor: `fail:${actor}` });
}

/** Number of recorded failures for `actor` inside the window. */
export async function failureCount(actor: string, windowMs: number) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { count } = await db.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", `fail:${actor}`).gte("created_at", since(windowMs));
  return count ?? 0;
}
/** Seconds left on a lock set by `setLock`, or 0 when not locked. */
export async function lockRemaining(actor: string, lockMs: number) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.from("tool_hits").select("created_at").eq("actor", `lock:${actor}`).gte("created_at", since(lockMs)).order("created_at", { ascending: false }).limit(1);
  const at = (data as { created_at: string }[] | null)?.[0]?.created_at;
  return at ? Math.max(1, Math.ceil((Date.parse(at) + lockMs - Date.now()) / 1000)) : 0;
}
export async function setLock(actor: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  await db.from("tool_hits").insert({ actor: `lock:${actor}` });
}

export const rateMsg = (sec: number) => `অনেক বেশি চেষ্টা হয়েছে। ${sec} সেকেন্ড পরে আবার চেষ্টা করুন।`;
