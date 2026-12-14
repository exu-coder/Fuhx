/** Spam watcher: counts a user's actions, alerts the owner once per burst, and blocks requests above the limit (429-style error). */
import { getRequest } from "@tanstack/react-start/server";
import { parseDevice } from "./device-info";
import { ipFromHeaders, countryFromHeaders } from "./edge-headers";

export const SPAM_RULES: Record<string, { limit: number; windowSec: number; label: string }> = {
  deposit: { limit: 5, windowSec: 60, label: "Add Money requests" },
  checkout: { limit: 5, windowSec: 60, label: "Instant payment checkouts" },
  order: { limit: 8, windowSec: 60, label: "Orders" },
  sms: { limit: 10, windowSec: 60, label: "SMS sends" },
  tcp: { limit: 5, windowSec: 60, label: "TCP orders" },
  coupon: { limit: 5, windowSec: 60, label: "Coupon attempts" },
};

export async function spamWatch(userId: string, action: keyof typeof SPAM_RULES) {
  let over = false;
  try {
    await watch(userId, action, (c) => { over = c > SPAM_RULES[action]!.limit; });
  } catch (e) { console.error("spam watch failed", e); }
  if (over) throw new Error("Too many requests. Please wait a minute and try again.");
}

async function watch(userId: string, action: keyof typeof SPAM_RULES, report: (count: number) => void) {
  {
    const rule = SPAM_RULES[action]!;
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const actor = `spam:${action}:${userId}`;
    await db.from("tool_hits").insert({ actor });
    const since = new Date(Date.now() - rule.windowSec * 1000).toISOString();
    const { count } = await db.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", actor).gte("created_at", since);
    report(count ?? 0);
    if ((count ?? 0) !== rule.limit) return; // exactly once per burst
    let ip = "", country = "", ua = "";
    try { const h = getRequest().headers; ip = ipFromHeaders(h) ?? ""; country = countryFromHeaders(h) ?? ""; ua = h.get("user-agent") ?? ""; } catch { /* no request */ }
    const [{ data: u }, { data: p }, { data: dev }] = await Promise.all([
      db.auth.admin.getUserById(userId),
      db.from("profiles").select("display_name,support_pin,balance,total_spend,telegram_id,banned,phone").eq("id", userId).maybeSingle(),
      db.from("user_devices").select("model,platform,browser").eq("user_id", userId).order("last_seen", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const live = parseDevice(ua);
    const { logAlert } = await import("./alerts.server");
    await logAlert(userId, `spam_${action}`, { count, windowSec: rule.windowSec });
    const { tgCall, esc } = await import("./tg-log.server");
    const chat = process.env["TG_LOG_CHAT_ID"]; if (!chat) return;
    const lines = [
      `<b>SPAM DETECTED</b> — ${count}x ${esc(rule.label)} in ${rule.windowSec}s`,
      `<b>Email:</b> ${esc(u.user?.email)}`, `<b>Name:</b> ${esc(p?.display_name)}`, `<b>User ID:</b> <code>${userId}</code>`,
      `<b>PIN:</b> ${esc(p?.support_pin)} · <b>Phone:</b> ${esc(p?.phone || "-")} · <b>TG:</b> ${esc(p?.telegram_id || "-")}`,
      `<b>Balance:</b> ৳${esc(p?.balance)} · <b>Spent:</b> ৳${esc(p?.total_spend)}${p?.banned ? " · BANNED" : ""}`,
      `<b>Device:</b> ${esc(dev?.model && dev.model !== "Unknown" ? dev.model : live.model)} · ${esc(dev?.platform || live.platform)} · ${esc(dev?.browser || live.browser)}`,
      `<b>IP:</b> ${esc(ip || "-")} · <b>Country:</b> ${esc(country || "-")}`,
    ];
    await tgCall("sendMessage", { chat_id: chat, parse_mode: "HTML", text: lines.join("\n").slice(0, 4000),
      reply_markup: { inline_keyboard: [[{ text: "Ban user", callback_data: `ban:${userId}` }, { text: "User info", callback_data: `u:${userId}` }], [{ text: "Orders", callback_data: `o:${userId}` }, { text: "Devices", callback_data: `v:${userId}` }]] } });
  }
}

/** Service kill-switches stored in settings.service_pause. */
export async function servicePaused(name: "likes" | "tcp") {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.from("settings").select("value").eq("key", "service_pause").maybeSingle();
  return Boolean((data?.value as Record<string, boolean> | null)?.[name]);
}
