/** Owner log bot: activity messages with an inline "details" button. Never throws. */
const esc = (s: unknown) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
export { esc };

export async function tgCall(method: string, body: unknown) {
  const token = process.env["TG_LOG_BOT_TOKEN"];
  if (!token) return null;
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
  });
  return r.json().catch(() => null);
}

/** Website one-click switch; missing setting = bot ON. */
export async function tgBotEnabled() {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.from("settings").select("value").eq("key", "tg_bot_enabled").maybeSingle();
    return data?.value !== false;
  } catch { return true; }
}

export async function tgLog(title: string, lines: Record<string, unknown>, userId?: string | null, extra: { text: string; callback_data: string }[][] = []) {
  try {
    const chat = process.env["TG_LOG_CHAT_ID"];
    if (!chat) return;
    if (!(await tgBotEnabled())) return;
    let email = "";
    if (userId) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: prof } = await supabaseAdmin.from("profiles").select("display_name").eq("id", userId).maybeSingle();
      // Email is not sent in activity logs; owner can open it via the verified "User info" button.
      email = prof?.display_name?.trim() || `user ${userId.slice(0, 8)}`;
    }
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "medium" }).format(new Date());
    const body = Object.entries({ ...(email ? { User: email } : {}), ...lines })
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`).join("\n");
    await tgCall("sendMessage", {
      chat_id: chat, parse_mode: "HTML", text: `<b>${esc(title)}</b>\n${body}\n<i>${time} (BD)</i>`,
      ...(userId ? { reply_markup: { inline_keyboard: [...extra, [{ text: "User info", callback_data: `u:${userId}` }, { text: "Orders", callback_data: `o:${userId}` }], [{ text: "Recharges", callback_data: `d:${userId}` }, { text: "Devices", callback_data: `v:${userId}` }]] } } : {}),
    });
  } catch (e) { console.error("tg log failed", e); }
}

const fmt = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });

/** Detail text for a button press; only called after the owner chat is verified. */
export async function tgDetails(kind: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/.test(userId)) return "Invalid user";
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  if (kind === "u") {
    const [{ data: u }, { data: p }] = await Promise.all([db.auth.admin.getUserById(userId), db.from("profiles").select("*").eq("id", userId).maybeSingle()]);
    const pr = p as { display_name?: string | null; phone?: string | null; telegram_id?: string | null; balance?: number; banned?: boolean; support_pin?: string; ref_code?: string | null } | null;
    const bal = pr?.telegram_id ? await (await import("./firebase.server")).fbGetBalance(pr.telegram_id).then((b) => `${b} (Telegram)`).catch(() => `${pr?.balance} (Telegram read failed)`) : pr?.balance;
    return [`<b>User info</b>`, `Email: ${esc(u.user?.email)}`, `Name: ${esc(pr?.display_name)}`, `Phone: ${esc(pr?.phone)}`, `Telegram ID: ${esc(pr?.telegram_id)}`,
      `Balance: ৳${esc(bal)}`, `Banned: ${pr?.banned ? "yes" : "no"}`, `Support PIN: ${esc(pr?.support_pin)}`, `Ref code: ${esc(pr?.ref_code)}`,
      `Provider: ${esc(u.user?.app_metadata?.provider)}`, `Joined: ${u.user?.created_at ? fmt(u.user.created_at) : ""}`, `Last sign-in: ${u.user?.last_sign_in_at ? fmt(u.user.last_sign_in_at) : ""}`, `ID: <code>${userId}</code>`].join("\n");
  }
  if (kind === "o") {
    const { data } = await db.from("orders").select("id,package_name,likes,delivered_likes,price,status,player_uid,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(15);
    if (!data?.length) return "No orders";
    return `<b>Last orders</b>\n` + data.map((o) => `#${o.id} ${esc(o.package_name)} · UID ${esc(o.player_uid)} · ৳${o.price} · ${o.delivered_likes ?? "-"}/${o.likes} · ${esc(o.status)} · ${fmt(o.created_at)}`).join("\n");
  }
  if (kind === "d") {
    const { data } = await db.from("deposits").select("id,amount,method,status,trx_id,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(15);
    const { data: direct } = await db.from("payment_intents").select("kind,amount,transaction_id,paid_at").eq("user_id", userId).eq("status", "paid").neq("kind", "deposit").order("paid_at", { ascending: false }).limit(10);
    if (!data?.length && !direct?.length) return "No recharges";
    return `<b>Recharges</b>\n` + (data ?? []).map((d) => `#${d.id} ৳${d.amount} · ${esc(d.method)} · ${esc(d.trx_id)} · ${esc(d.status)} · ${fmt(d.created_at)}`).join("\n")
      + (direct?.length ? `\n\n<b>Direct Pay</b>\n` + direct.map((d) => `${esc(d.kind)} ৳${d.amount} · ${esc(d.transaction_id ?? "-")} · paid · ${d.paid_at ? fmt(d.paid_at) : "-"}`).join("\n") : "");
  }
  if (kind === "v") {
    const { data } = await db.from("user_devices").select("device_id,last_seen,model,platform,browser,ip,country").eq("user_id", userId).order("last_seen", { ascending: false }).limit(10);
    if (!data?.length) return "No devices recorded";
    return `<b>Devices</b>\n` + data.map((d) => `<b>${esc(d.model || "Unknown")}</b> · ${esc(d.platform || "-")} · ${esc(d.browser || "-")}\nIP ${esc(d.ip || "-")} ${esc(d.country || "")} · ${fmt(d.last_seen)}\n<code>${esc(d.device_id)}</code>`).join("\n\n");
  }
  return "Unknown";
}
