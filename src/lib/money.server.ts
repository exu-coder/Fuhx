/**
 * Single place for admin/API money movements. Telegram-linked accounts keep their
 * balance in Firebase; everyone else uses the Lovable Cloud wallet. Every refund or
 * balance add MUST go through here so the two balances never drift apart.
 */
const db = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

export type RefundStage = "preview" | "confirm" | "success" | "failure";
/** Refund funnel analytics + Telegram notify for success/failure. Never throws. */
export async function logRefund(stage: RefundStage, source: string, userId: string | null, uid: string | null, amount: number, detail = "") {
  try {
    await (await db()).from("refund_events").insert({ stage, source, user_id: userId, uid, amount, detail: detail.slice(0, 300) });
    if (stage === "success" || stage === "failure") {
      const { tgLog } = await import("./tg-log.server");
      await tgLog(stage === "success" ? "Refund successful" : "Refund FAILED", { Source: source, UID: uid ?? "", Amount: `৳${amount}`, Detail: detail }, userId);
    }
  } catch (e) { console.error("refund log failed", e); }
}
const srcOf = (ip: string) => (ip === "public-api" ? "api" : ip === "telegram-bot" ? "telegram" : "admin");

export type MoneyResult = { ok: boolean; amount: number; target: "telegram" | "wallet" | "bonus"; balance: number | null; message: string };

async function telegramOf(userId: string) {
  const { data } = await (await db()).from("profiles").select("telegram_id,balance").eq("id", userId).maybeSingle();
  if (!data) throw new Error("User not found");
  return { tg: (data.telegram_id as string | null) || null, wallet: Number(data.balance) };
}

/** Firebase credit with retries; the idempotency key makes retries safe. */
async function fbCredit(tg: string, amount: number, key: string, userId: string) {
  const fb = await import("./firebase.server");
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try { const r = await fb.fbCreditBalance(tg, amount, key); if (r.ok) return r.balance; } catch (e) { last = e; }
  }
  const { logAlert } = await import("./alerts.server");
  await logAlert(userId, "firebase_credit_failed", { amount, key, error: String(last ?? "") }).catch(() => undefined);
  return null;
}

/** Add (or subtract) balance for any user, routed to the right database.
 * idempotencyKey (optional): when given, Telegram/Firebase credits use it as
 * the Firebase receipt key, so a retried credit returns the stored receipt
 * instead of crediting twice. Wallet credits go through admin_adjust_balance,
 * which takes no key — the caller's SQL claim is the only double-spend
 * protection there. Defaults to a random key (previous behaviour). */
export async function adjustUserBalance(userId: string, amount: number, reason: string, adminId: string | null, ip: string, idempotencyKey?: string): Promise<MoneyResult> {
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100000) throw new Error("Invalid amount");
  const { tg } = await telegramOf(userId);
  const d = await db();
  if (tg) {
    const fb = await import("./firebase.server");
    const key = idempotencyKey ?? `adm-${crypto.randomUUID()}`;
    const r = amount > 0 ? await fb.fbCreditBalance(tg, amount, key) : await fb.fbDeductBalance(tg, -amount, key, await (await import("./credit.server")).isCreditUser(userId));
    await d.from("admin_audit_log").insert({ admin_id: adminId, action: "balance_adjust", target: userId, details: { amount, reason, target: "telegram", ok: r.ok, balance: r.balance } as never, ip });
    if (!r.ok) throw new Error("Balance cannot go below 0");
    return { ok: true, amount, target: "telegram", balance: r.balance, message: `Telegram balance now ৳${r.balance}` };
  }
  const { data: b, error } = await d.rpc("admin_adjust_balance", { _user: userId, _amount: amount, _reason: reason, _admin: adminId as string, _ip: ip });
  if (error) throw new Error(error.message.includes("BALANCE_INVALID") ? "Balance cannot go below 0" : "Could not update balance");
  return { ok: true, amount, target: "wallet", balance: Number(b), message: `Wallet balance now ৳${b}` };
}

/** Admin Bonus balance add/minus (profiles.bonus_balance for every account, Telegram-linked too). Bonus is spent on like orders only. */
export async function adjustUserBonus(userId: string, amount: number, reason: string, adminId: string | null, ip: string): Promise<MoneyResult> {
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100000) throw new Error("Invalid amount");
  const { data: b, error } = await (await db()).rpc("admin_adjust_bonus", { _user: userId, _amount: amount, _reason: reason, _admin: adminId as string, _ip: ip });
  if (error) throw new Error(error.message.includes("BONUS_INVALID") ? "Bonus balance cannot go below 0" : "Could not update bonus balance");
  return { ok: true, amount, target: "bonus", balance: Number(b), message: `Bonus balance now ৳${b}` };
}

const refundError = (m: string) =>
  m.includes("DELIVERY_IN_PROGRESS") ? "Likes are being delivered right now; try again in a minute"
  : m.includes("NOT_REFUNDABLE") ? "Nothing left to refund" : "Refund failed";

/**
 * Refund the undelivered part of an auto-like package at the price the buyer actually
 * paid (reseller or normal): order_price * likes_left / likes_total, rounded to paisa.
 */
export async function refundSubscription(subId: string, adminId: string | null, ip: string): Promise<MoneyResult> {
  const d = await db();
  const { data: s } = await d.from("auto_like_subscriptions").select("user_id,player_uid,order_id").eq("id", subId).maybeSingle();
  if (!s) throw new Error("Package not found");
  try {
    const { tg } = await telegramOf(s.user_id);
    const { data: amt, error } = await d.rpc("admin_refund_auto_like", { _sub: subId, _admin: adminId as string, _ip: ip });
    if (error) throw new Error(refundError(error.message));
    const r = await settle(s.user_id, tg, Number(amt), `alrefund-${subId}`);
    await logRefund(r.ok ? "success" : "failure", srcOf(ip), s.user_id, s.player_uid, r.amount, `Package #${s.order_id}: ${r.message}`);
    return r;
  } catch (e) {
    await logRefund("failure", srcOf(ip), s.user_id, s.player_uid, 0, `Package #${s.order_id}: ${e instanceof Error ? e.message : "failed"}`);
    throw e;
  }
}

/** Full refund of a wallet/Telegram-paid order (admin rule checks happen in callers). */
export async function refundWholeOrder(orderId: number, adminId: string | null, ip: string): Promise<MoneyResult> {
  const d = await db();
  const { data: o } = await d.from("orders").select("user_id,player_uid").eq("id", orderId).maybeSingle();
  if (!o) throw new Error("Order not found");
  try {
    const { tg } = await telegramOf(o.user_id);
    const { data: amt, error } = await d.rpc("admin_refund_order", { _id: orderId, _admin: adminId as string, _ip: ip });
    if (error) throw new Error(refundError(error.message));
    const r = await settle(o.user_id, tg, Number(amt), `ordrefund-${orderId}`);
    await logRefund(r.ok ? "success" : "failure", srcOf(ip), o.user_id, o.player_uid, r.amount, `Order #${orderId}: ${r.message}`);
    return r;
  } catch (e) {
    await logRefund("failure", srcOf(ip), o.user_id, o.player_uid, 0, `Order #${orderId}: ${e instanceof Error ? e.message : "failed"}`);
    throw e;
  }
}

async function settle(userId: string, tg: string | null, amount: number, key: string): Promise<MoneyResult> {
  if (!tg) {
    const { wallet } = await telegramOf(userId);
    return { ok: true, amount, target: "wallet", balance: wallet, message: `Refunded ৳${amount} to wallet` };
  }
  if (amount <= 0) return { ok: true, amount, target: "telegram", balance: null, message: "Nothing to refund" };
  const bal = await fbCredit(tg, amount, key, userId);
  return bal === null
    ? { ok: false, amount, target: "telegram", balance: null, message: `Package refunded ৳${amount} but Telegram balance credit failed — add it manually (alert logged)` }
    : { ok: true, amount, target: "telegram", balance: bal, message: `Refunded ৳${amount} to Telegram balance` };
}

/** Everything known about a Free Fire UID: packages, orders, delivered/left likes and taka value left. */
export async function uidOverview(uid: string, ownerId?: string) {
  const d = await db();
  let sq = d.from("auto_like_subscriptions").select("id,order_id,user_id,package_name,nickname,likes_total,likes_left,order_price,status,last_status,last_run_date,created_at").eq("player_uid", uid).order("created_at", { ascending: false }).limit(50);
  let oq = d.from("orders").select("id,user_id,package_name,nickname,likes,delivered_likes,price,refunded_amount,status,source,created_at").eq("player_uid", uid).order("created_at", { ascending: false }).limit(50);
  if (ownerId) { sq = sq.eq("user_id", ownerId); oq = oq.eq("user_id", ownerId); }
  const [{ data: subs }, { data: orders }] = await Promise.all([sq, oq]);
  const { refundValue } = await import("./rules");
  const packages = (subs ?? []).map((s) => ({
    ...s, order_price: Number(s.order_price), delivered: s.likes_total - s.likes_left,
    refundable: s.status === "active" || s.status === "paused",
    value_left: refundValue(Number(s.order_price), s.likes_left, s.likes_total),
  }));
  const open = packages.filter((p) => p.refundable);
  return {
    uid, nickname: packages[0]?.nickname ?? orders?.[0]?.nickname ?? null,
    totals: {
      likes_bought: open.reduce((a, p) => a + p.likes_total, 0),
      likes_delivered: open.reduce((a, p) => a + p.delivered, 0),
      likes_left: open.reduce((a, p) => a + p.likes_left, 0),
      taka_left: Math.round(open.reduce((a, p) => a + p.value_left, 0) * 100) / 100,
      instant_delivered: (orders ?? []).filter((o) => !packages.some((p) => p.order_id === o.id)).reduce((a, o) => a + Number(o.delivered_likes ?? 0), 0),
    },
    packages,
    orders: (orders ?? []).map((o) => ({ ...o, price: Number(o.price), refunded_amount: Number(o.refunded_amount) })),
  };
}

/**
 * Packages with 150 or fewer likes left are closed and the rest refunded at the paid price
 * (SQL `settle_auto_like_remainders`). Telegram users get an idempotent Firebase credit;
 * the owner is told once per package. Safe to call repeatedly.
 */
export async function settleAutoLikeRemainders() {
  const d = await db();
  const { error } = await d.rpc("settle_auto_like_remainders");
  if (error) { console.error("remainder settle failed", error.message); return 0; }
  const { data: pend } = await d.from("auto_like_subscriptions").select("id,user_id,remainder_tg,remainder_refund").eq("remainder_credit_done", false).limit(100);
  for (const p of pend ?? []) {
    if (!p.remainder_tg) continue;
    const bal = await fbCredit(p.remainder_tg, Number(p.remainder_refund), `alremainder-${p.id}`, p.user_id);
    if (bal !== null) await d.from("auto_like_subscriptions").update({ remainder_credit_done: true }).eq("id", p.id);
  }
  const { data: todo } = await d.from("auto_like_subscriptions").select("id,order_id,user_id,player_uid,package_name,likes_total,remainder_likes,remainder_refund,remainder_tg,remainder_credit_done").eq("remainder_notified", false).limit(100);
  for (const s of todo ?? []) {
    const { error: ue } = await d.from("auto_like_subscriptions").update({ remainder_notified: true }).eq("id", s.id).eq("remainder_notified", false);
    if (ue) continue;
    await logRefund(s.remainder_tg && !s.remainder_credit_done ? "failure" : "success", "auto-remainder", s.user_id, s.player_uid, Number(s.remainder_refund),
      `Package #${s.order_id} ${s.package_name}: delivered ${s.likes_total - s.remainder_likes}/${s.likes_total}, ${s.remainder_likes} likes left -> ৳${Number(s.remainder_refund).toFixed(2)} to ${s.remainder_tg ? "Telegram balance" : "wallet"}`);
  }
  return (todo ?? []).length;
}
