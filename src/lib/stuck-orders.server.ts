import { pickStuckOrders, pruneReported, minutesStuck } from "./stuck-rules";

const KEY = "stuck_order_alerts";
const AUTO_RETRY_KEY = "stuck_order_auto_retried";
const AUTO_RETRY_PER_RUN = 5;

/** Auto-retry (owner order 2026-12-03): for like orders stuck in "processing" 10+ min, re-attempt delivery once via the same deliverDirect path as the manual Retry button. A provider reply settles the order (delivered likes logged, unsent part refunded by the existing settle RPC); the result is posted to the owner log bot. Each order is auto-retried at most once, so a lost first reply can never trigger repeated provider calls. */
export async function recoverStuckOrders() {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { tgCall, tgBotEnabled, esc } = await import("./tg-log.server");
  const chat = process.env["TG_LOG_CHAT_ID"];
  const { data: rows, error } = await db.from("orders")
    .select("id,user_id,package_name,price,player_uid,likes,source,created_at")
    .eq("status", "processing").order("id").limit(200);
  if (error) throw new Error("Stuck order recovery check failed");
  const { data: s } = await db.from("settings").select("value").eq("key", AUTO_RETRY_KEY).maybeSingle();
  const raw = (s?.value as { ids?: unknown } | null)?.ids;
  const retried = Array.isArray(raw) ? raw.filter((x): x is number => typeof x === "number") : [];
  const now = Date.now();
  const fresh = pickStuckOrders(rows ?? [], retried, now).slice(0, AUTO_RETRY_PER_RUN);
  const kept = pruneReported(retried, (rows ?? []).map((r) => r.id));
  if (!fresh.length) {
    if (kept.length !== retried.length) await db.from("settings").upsert({ key: AUTO_RETRY_KEY, value: { ids: kept } as never }, { onConflict: "key" });
    return { retried: 0 };
  }
  const { deliverDirect } = await import("./api.server");
  const lines: string[] = [];
  let deliveredTotal = 0;
  for (const r of fresh) {
    // Re-check status right before retrying: the owner may have settled it meanwhile.
    const { data: o } = await db.from("orders").select("status").eq("id", r.id).maybeSingle();
    if (!o || o.status !== "processing") continue;
    const { data: pf } = await db.from("profiles").select("telegram_id").eq("id", r.user_id).maybeSingle();
    const tg = (pf?.telegram_id as string | null) || null;
    await deliverDirect(r.id, r.player_uid, r.likes, tg).catch(() => null);
    const { data: after } = await db.from("orders").select("status,delivered_likes,refunded_amount").eq("id", r.id).maybeSingle();
    if (!after || after.status === "processing") {
      lines.push(`#${r.id} · ${esc(r.package_name)} · UID <code>${esc(r.player_uid)}</code> · auto-retry FAILED (still processing)`);
      continue;
    }
    const delivered = Number(after.delivered_likes ?? 0);
    const refunded = Number(after.refunded_amount ?? 0);
    deliveredTotal += delivered;
    lines.push(`#${r.id} · ${esc(r.package_name)} · UID <code>${esc(r.player_uid)}</code> · auto-retried, ${delivered} likes delivered${refunded > 0 ? `, ৳${refunded} refunded` : ""}`);
  }
  // Mark every attempted id as auto-retried (once only, even on failure) so the cron never loops on one order.
  await db.from("settings").upsert({ key: AUTO_RETRY_KEY, value: { ids: [...kept, ...fresh.map((r) => r.id)] } as never }, { onConflict: "key" });
  if (chat && (await tgBotEnabled()) && lines.length) {
    await tgCall("sendMessage", { chat_id: chat, parse_mode: "HTML", text: `<b>Stuck orders auto-retried (${lines.length})</b>\n\n${lines.join("\n")}` });
  }
  return { retried: lines.length, delivered: deliveredTotal };
}

/** Cron: one grouped owner-bot message for like orders stuck in "processing"; each order is reported once. */
export async function alertStuckOrders() {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { tgCall, tgBotEnabled, esc } = await import("./tg-log.server");
  const chat = process.env["TG_LOG_CHAT_ID"];
  // 3-day retention for the admin activity trail (piggybacks this existing job).
  await db.from("user_activity").delete().lt("created_at", new Date(Date.now() - 3 * 86_400_000).toISOString());
  const { data: rows, error } = await db.from("orders")
    .select("id,user_id,package_name,price,player_uid,source,created_at")
    .eq("status", "processing").order("id").limit(200);
  if (error) throw new Error("Stuck order check failed");
  const { data: s } = await db.from("settings").select("value").eq("key", KEY).maybeSingle();
  const raw = (s?.value as { ids?: unknown } | null)?.ids;
  const reported = Array.isArray(raw) ? raw.filter((x): x is number => typeof x === "number") : [];
  const now = Date.now();
  const fresh = pickStuckOrders(rows ?? [], reported, now);
  const kept = pruneReported(reported, (rows ?? []).map((r) => r.id));
  if (!fresh.length) {
    if (kept.length !== reported.length) await db.from("settings").upsert({ key: KEY, value: { ids: kept } as never }, { onConflict: "key" });
    return { stuck: 0 };
  }
  if (!chat || !(await tgBotEnabled())) return { stuck: fresh.length, sent: false };

  const ids = [...new Set(fresh.map((r) => r.user_id))];
  const { data: profs } = await db.from("profiles").select("id,display_name").in("id", ids);
  const name = new Map((profs ?? []).map((p) => [p.id, p.display_name?.trim() || `user ${p.id.slice(0, 8)}`]));
  const list = fresh.slice(0, 30).map((r) =>
    `#${r.id} · ${esc(r.package_name)} · UID <code>${esc(r.player_uid)}</code> · ৳${r.price} · ${esc(name.get(r.user_id) ?? r.user_id.slice(0, 8))} · ${r.source} · ${minutesStuck(r.created_at, now)} min`);
  const more = fresh.length > 30 ? `\n…and ${fresh.length - 30} more` : "";
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(new Date(now));
  const res = await tgCall("sendMessage", {
    chat_id: chat, parse_mode: "HTML",
    reply_markup: { inline_keyboard: fresh.slice(0, 10).map((r) => [
      { text: `#${r.id} Retry`, callback_data: `st:r:${r.id}` },
      { text: `#${r.id} Refund`, callback_data: `st:f:${r.id}` },
      { text: `#${r.id} Done`, callback_data: `st:d:${r.id}` },
    ]) },
    text: `<b>Stuck orders (${fresh.length})</b>\nProcessing 10+ min, money still held:\n\n${list.join("\n")}${more}\n\n<i>${time} (BD)</i>`,
  }) as { ok?: boolean } | null;
  if (!res?.ok) throw new Error("Stuck order alert not delivered");
  await db.from("settings").upsert({ key: KEY, value: { ids: [...kept, ...fresh.map((r) => r.id)] } as never }, { onConflict: "key" });
  return { stuck: fresh.length, sent: true };
}
