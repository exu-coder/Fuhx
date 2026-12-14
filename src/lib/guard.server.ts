/** Server-only guards: site-down enforcement for public APIs and failure-based throttles. */

/** True when the owner switched the site to "down" (missing setting = down). Fails open on DB errors. */
export async function siteIsDown(): Promise<boolean> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("settings").select("value").eq("key", "site_down").maybeSingle();
    return !data || data.value === true;
  } catch { return false; }
}

/** Counts recent alerts of `kind` for a user; used to throttle brute-force style attempts. */
export async function recentAlertCount(userId: string, kind: string, minutes: number): Promise<number> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - minutes * 60_000).toISOString();
    const { count } = await supabaseAdmin.from("security_alerts").select("id", { count: "exact", head: true })
      .eq("user_id", userId).eq("kind", kind).gte("created_at", since);
    return count ?? 0;
  } catch { return 0; }
}

export const COUPON_FAIL_LIMIT = 5;
export const COUPON_FAIL_WINDOW_MIN = 10;
