/** Once per BD day, after the daily auto-like batch fully settles, sends a summary to the owner log bot. Never moves money. */
export async function reportDailyAutoLike() {
  const { supabaseAdmin: d } = await import("@/integrations/supabase/client.server");
  const { quotaDay } = await import("./rules");
  const day = quotaDay();
  const { data: st } = await d.from("like_api_state").select("last_batch_day").eq("id", 1).maybeSingle();
  if (String(st?.last_batch_day ?? "") !== day) return { skipped: "batch not run" };
  const { data: sent } = await d.from("settings").select("value").eq("key", "auto_like_report_day").maybeSingle();
  if (sent?.value === day) return { skipped: "already sent" };
  const { count: open } = await d.from("like_delivery_queue").select("id", { count: "exact", head: true })
    .eq("kind", "subscription").in("status", ["pending", "ready", "calling", "failed_attempt", "settling", "uncertain"]);
  if (open) return { skipped: "still delivering", open };
  const { data: runs } = await d.from("auto_like_runs").select("subscription_id,delivered,note").eq("run_date", day).limit(5000);
  if (!runs?.length) return { skipped: "no runs" };
  const ids = [...new Set(runs.map((r) => r.subscription_id))];
  const { data: subs } = await d.from("auto_like_subscriptions").select("id,order_id,player_uid,nickname").in("id", ids);
  const sm = new Map((subs ?? []).map((s) => [s.id, s]));
  const got = new Map<string, number>();
  for (const r of runs) got.set(r.subscription_id, (got.get(r.subscription_id) ?? 0) + r.delivered);
  const failed = ids.filter((id) => (got.get(id) ?? 0) === 0);
  const total = [...got.values()].reduce((a, b) => a + b, 0);
  const { error } = await d.from("settings").upsert({ key: "auto_like_report_day", value: day as never });
  if (error) return { skipped: "lock failed" };
  const { esc, tgCall, tgBotEnabled } = await import("./tg-log.server");
  const chat = process.env["TG_LOG_CHAT_ID"];
  if (!chat || !(await tgBotEnabled())) return { skipped: "bot off" };
  const lines = failed.map((id) => { const s = sm.get(id); const n = runs.find((r) => r.subscription_id === id)?.note ?? ""; return `#${s?.order_id ?? "-"} <code>${s?.player_uid ?? "-"}</code> ${esc(s?.nickname ?? "")} · ${esc(n)}`; });
  const text = [`<b>Daily Auto-like Report</b> (${day})`, `IDs sent: ${ids.length}`, `Success: ${ids.length - failed.length}`, `Failed: ${failed.length}`, `Total likes delivered: ${total.toLocaleString("en-US")}`,
    ...(failed.length ? ["", "<b>Failed IDs</b>", ...lines] : [])].join("\n");
  await tgCall("sendMessage", { chat_id: chat, parse_mode: "HTML", text: text.slice(0, 4000) });
  return { sent: true, ids: ids.length, failed: failed.length, total };
}

/** Pure decision for the auto-like miss monitor (testable): true when the batch must be alerted as missed. */
export function autoLikeMissed(day: string, lastBatchDay: string | null, runsToday: number, alreadyAlertedDay: string | null, minutesBD: number): boolean {
  if (minutesBD < 6 * 60) return false; // before 06:00 BD the batch may still be running
  if (lastBatchDay === day) return false; // batch ran
  if (runsToday > 0) return false; // runs exist, batch ran
  if (alreadyAlertedDay === day) return false; // alerted once already
  return true;
}

/** Auto-like monitor (owner order 2026-12-03): if the daily 04:30 batch never ran, alert the owner log bot on Telegram once per day (after 06:00 BD). Called hourly from queue-reconciliation. Never moves money; the normal daily report still covers a batch that ran. */
export async function monitorAutoLikeMiss(now = Date.now()) {
  const { supabaseAdmin: d } = await import("@/integrations/supabase/client.server");
  const { quotaDay } = await import("./rules");
  const day = quotaDay(now);
  const dhaka = new Date(now + 6 * 3600_000);
  const minutesBD = dhaka.getUTCHours() * 60 + dhaka.getUTCMinutes();
  const { data: st } = await d.from("like_api_state").select("last_batch_day").eq("id", 1).maybeSingle();
  const lastBatchDay = st?.last_batch_day != null ? String(st.last_batch_day) : null;
  const { count: runs } = await d.from("auto_like_runs").select("id", { count: "exact", head: true }).eq("run_date", day);
  const { data: sent } = await d.from("settings").select("value").eq("key", "auto_like_missed_day").maybeSingle();
  const already = typeof sent?.value === "string" ? sent.value : null;
  if (!autoLikeMissed(day, lastBatchDay, runs ?? 0, already, minutesBD)) return { skipped: true };
  const { tgCall, tgBotEnabled } = await import("./tg-log.server");
  const chat = process.env["TG_LOG_CHAT_ID"];
  if (!chat || !(await tgBotEnabled())) return { skipped: "bot off" };
  const { error } = await d.from("settings").upsert({ key: "auto_like_missed_day", value: day as never });
  if (error) return { skipped: "lock failed" };
  await tgCall("sendMessage", { chat_id: chat, parse_mode: "HTML", text: `<b>⚠️ Auto-like did not run today (${day})</b>\nThe 04:30 batch never started — no runs recorded. Check Inngest (enqueue-daily-auto-likes) and the Worker. Missed likes carry forward to the next batch.` });
  return { alerted: true, day };
}
