/** Admin-only activity trail (3-day retention via cron). Never throws. */
export async function logActivity(userId: string, kind: string, ok: boolean, detail: Record<string, unknown> = {}) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_activity").insert({ user_id: userId, kind, ok, detail: detail as never });
  } catch { /* logging must never block money flows */ }
}
