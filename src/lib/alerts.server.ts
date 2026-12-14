import { getRequest } from "@tanstack/react-start/server";
import { ipFromHeaders } from "./edge-headers";

/** Records a suspicious action for the admin Security & Alerts tab. Never throws. */
export async function logAlert(userId: string | null, kind: string, details: Record<string, unknown> = {}) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let ip: string | null = null, ua: string | null = null;
    try {
      const h = getRequest().headers;
      ip = ipFromHeaders(h);
      ua = (h.get("user-agent") ?? "").slice(0, 400) || null;
    } catch { /* no request context */ }
    await supabaseAdmin.from("security_alerts").insert({ user_id: userId, kind, details: details as never, ip, user_agent: ua });
    try {
      const { tgLog } = await import("./tg-log.server");
      const extra = Object.fromEntries(Object.entries(details).map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : v]));
      await tgLog(`Suspicious activity: ${kind}`, { ...extra, IP: ip ?? "", Device: ua ?? "" }, userId);
    } catch { /* never break the flow */ }
  } catch { /* alerting must never break the flow */ }
}

export async function isBanned(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("profiles").select("banned").eq("id", userId).maybeSingle();
  return Boolean(data?.banned);
}
