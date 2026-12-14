// Server-only helpers for the ARAFAT Like API. Never import from client code.
import { apiEligibility, lifetimeRecharge, shortfall } from "./api-rules";
import { INSTANT_MAX_LIKES, quotaDayStart, normalizeLikeResponseMap, parseLikeResponse } from "./rules";

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

/** Site credits do not write the bot ledger: approved site deposits + canonical bot deposits. */
export async function apiAccessFor(userId: string) {
  const db = await admin();
  // Read every page: Data API's row cap must not truncate lifetime recharge.
  const approvedSiteTotal = async () => {
    let total = 0;
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.from('deposits').select('amount').eq('user_id', userId).eq('status', 'approved').order('id').range(offset, offset + 999);
      if (error) throw new Error('Could not verify API eligibility');
      total += (data ?? []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
      if (!data || data.length < 1000) return total;
    }
  };
  const [profileResult, depositResult, resellerResult] = await Promise.all([
    db.from("profiles").select("telegram_id,balance,banned").eq("id", userId).single(),
    approvedSiteTotal(),
    db.from("tcp_resellers").select("user_id").eq("user_id", userId).maybeSingle(),
  ]);
  if (profileResult.error || resellerResult.error) throw new Error("Could not verify API eligibility");
  const profile = profileResult.data;
  const siteTotal = depositResult;
  const telegramId = (profile?.telegram_id as string | null) ?? null;
  let botTotal: number | null = null;
  let verifyPending = false;
  if (telegramId) {
    const { fbGetDepositTotal } = await import("./firebase.server");
    try { botTotal = await fbGetDepositTotal(telegramId); }
    catch { verifyPending = true; }
  }
  const eligibility = apiEligibility(lifetimeRecharge(siteTotal, botTotal), !!resellerResult.data);
  return { ...eligibility, eligible: !verifyPending && eligibility.eligible, verifyPending, telegramId, banned: !!profile?.banned };
}

export async function walletBalance(userId: string, telegramId: string | null) {
  if (telegramId) {
    const { fbGetBalance } = await import("./firebase.server");
    return Number(await fbGetBalance(telegramId));
  }
  const db = await admin();
  const { data } = await db.from("profiles").select("balance").eq("id", userId).single();
  return Number(data?.balance ?? 0);
}

/** All active like packages. Instant (<=200 single) answers with delivery; bigger/membership becomes auto-like. */
export async function apiPackages() {
  const db = await admin();
  const { data: cats } = await db.from("categories").select("id").eq("fulfillment", "likes").eq("active", true);
  const ids = (cats ?? []).map((c) => c.id);
  if (!ids.length) return [];
  const { data } = await db.from("packages").select("id,name,likes,price,kind,category_id,days").eq("active", true).in("category_id", ids).order("price");
  const rows = (data ?? []).filter((p) => p.likes > 0 && (p.kind === "single" || p.kind === "membership"));
  const mapped = rows.map((p) => {
    const instant = p.kind === "single" && p.likes <= INSTANT_MAX_LIKES;
    const days = Number((p as { days?: number | null }).days ?? 0);
    return { id: p.id, name: p.name, likes: p.likes, price: Number(p.price), type: instant ? "instant" as const : "auto" as const, totalLikes: p.kind === "membership" ? p.likes * Math.max(1, days) : p.likes };
  });
  // Default (no package param) stays the cheapest instant package.
  return [...mapped.filter((p) => p.type === "instant"), ...mapped.filter((p) => p.type === "auto")];
}

/** Auto-like / membership status for an API key owner. Nickname is the one saved at order time. */
export async function apiMemberships(userId: string, uid?: string, includeFinished = false) {
  const db = await admin();
  let q = db.from("auto_like_subscriptions").select("id,order_id,package_name,player_uid,nickname,likes_total,likes_left,likes_per_day,days_total,days_left,status,last_status,last_delivered,last_run_date,last_sent_at,created_at").eq("user_id", userId).neq("status", "merged").order("created_at", { ascending: false }).limit(200);
  if (uid) q = q.eq("player_uid", uid);
  if (!includeFinished) q = q.eq("status", "active");
  const { data, error } = await q;
  if (error) throw new Error("membership read failed");
  const list = (data ?? []).map((s) => ({
    OrderNo: s.order_id, UID: s.player_uid, PlayerNickname: s.nickname ?? "", Package: s.package_name,
    TotalLikes: s.likes_total, DeliveredLikes: Math.max(0, s.likes_total - s.likes_left), RemainingLikes: s.likes_left,
    LikesPerDay: s.likes_per_day, ProgressPercent: s.likes_total > 0 ? Math.round(((s.likes_total - s.likes_left) / s.likes_total) * 100) : 0,
    EstimatedDaysLeft: Math.ceil(s.likes_left / Math.max(1, s.likes_per_day)), Status: s.status,
    LastBatchLikes: s.last_delivered, LastBatchStatus: s.last_status, LastBatchDate: s.last_run_date, LastSentAt: s.last_sent_at,
    NextBatch: s.status === "active" ? "Daily 04:30 AM Asia/Dhaka" : null, CreatedAt: s.created_at,
  }));
  const sum = (k: "TotalLikes" | "DeliveredLikes" | "RemainingLikes") => list.reduce((a, m) => a + Number(m[k] || 0), 0);
  return { status: 1, Count: list.length, ActiveCount: list.filter((m) => m.Status === "active").length, TotalLikes: sum("TotalLikes"), DeliveredLikes: sum("DeliveredLikes"), RemainingLikes: sum("RemainingLikes"), Memberships: list };
}

export async function todayApiUsage(userId: string) {
  const db = await admin();
  const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("source", "api").gte("created_at", quotaDayStart().toISOString());
  return count ?? 0;
}

type Json = Record<string, unknown>;
export type ApiResult = { http: number; body: Json };

type ApiOrderInput = { userId: string; telegramId: string | null; uid: string; server: string; packageId?: string | undefined; days?: number | undefined; ip?: string | undefined; keyLabel?: string | undefined };

export async function runApiOrder(input: ApiOrderInput): Promise<ApiResult> {
  // No-balance spam guard: 10 insufficient-balance calls in 1 min lock this account for 5 min and alert the owner once.
  const { failureCount, recordFailure, lockRemaining, setLock } = await import("./rate-limit.server");
  const { NO_BALANCE_WINDOW_MS, NO_BALANCE_LOCK_MS, NO_BALANCE_LIMIT, noBalanceShouldLock } = await import("./api-rules");
  const balActor = `nobal:${input.userId}`;
  const locked = await lockRemaining(balActor, NO_BALANCE_LOCK_MS);
  if (locked > 0) return { http: 429, body: { status: 0, error: "rate_limited", message: `Insufficient balance spam: ${NO_BALANCE_LIMIT}+ calls in 1 minute without balance. Locked for 5 minutes. Please recharge.`, retry_after: locked } };
  const r = await runApiOrderInner(input);
  const b = r.body as Record<string, unknown>;
  if (b?.["error"] === "insufficient_balance") {
    try {
      await recordFailure(balActor);
      const n = await failureCount(balActor, NO_BALANCE_WINDOW_MS);
      if (noBalanceShouldLock(n)) {
        await setLock(balActor);
        await alertNoBalanceSpam(input, n, b);
      }
    } catch (e) { console.error("no-balance guard failed", e instanceof Error ? e.message : e); }
  }
  if (b && b["OrderNo"]) {
    const { tgLog } = await import("./tg-log.server");
    await tgLog(`New API order #${b["OrderNo"]}`, { UID: input.uid, Package: b["Package"] ?? "", Likes: b["LikesGivenByAPI"] ?? "", Charged: b["Charged"] !== undefined ? `৳${b["Charged"]}` : "", Status: b["status"], Message: b["message"] ?? "" }, input.userId).catch(() => undefined);
  }
  return r;
}
async function alertNoBalanceSpam(input: ApiOrderInput, calls: number, b: Record<string, unknown>) {
  const db = await admin();
  const { data: p } = await db.from("profiles").select("support_pin,telegram_id,balance,bonus_balance").eq("id", input.userId).maybeSingle();
  const { tgLog } = await import("./tg-log.server");
  await tgLog("API no-balance spam: locked 5 min", {
    Calls: `${calls} in last 1 minute (no balance)`,
    "Support PIN": p?.support_pin ?? "",
    "Telegram ID": input.telegramId ?? p?.telegram_id ?? "",
    "User ID": input.userId,
    "API key": input.keyLabel ?? "",
    IP: input.ip ?? "",
    UID: input.uid,
    Order: input.days ? `${input.days} days auto-like` : input.packageId ? `package ${input.packageId}` : "instant 220",
    Balance: b["balance"] !== undefined ? `৳${b["balance"]}` : "",
    Bonus: p?.bonus_balance !== undefined && p?.bonus_balance !== null ? `৳${p.bonus_balance}` : "",
    Required: b["required"] !== undefined ? `৳${b["required"]}` : "",
    Lock: "5 minutes (HTTP 429)",
  }, input.userId).catch(() => undefined);
}

/** Website + API direct calls: wait this long for the like provider before refunding. */
export const DIRECT_LIKE_TIMEOUT_MS = 40_000;

async function alertDeliveryFailure(orderId: number, uid: string, server: string, likes: number, note: string, refunded: number, userId?: string | null) {
  const { tgLog } = await import("./tg-log.server");
  await tgLog(`Like delivery failed #${orderId}`, { UID: uid, Server: server, Likes: likes, Reason: note, Refunded: `৳${refunded}`, Status: "Refunded automatically" }, userId).catch(() => undefined);
}

async function runApiOrderInner(input: ApiOrderInput): Promise<ApiResult> {
  const db = await admin();
  // `day=N` builds an N-day auto-like order (220/day) instead of a catalog package.
  const pkgs = input.days ? [] : await apiPackages();
  const pkg = input.days ? null : input.packageId ? pkgs.find((p) => p.id === input.packageId) : pkgs[0];
  if (!input.days && !pkg) return { http: 400, body: { status: 0, error: "invalid_package", message: "Package not available for API orders" } };
  const auto = input.days ? true : pkg?.type === "auto";
  const productId = pkg?.id ?? "";

   const { data: busy, error: busyError } = auto ? { data: [] as { id: number }[], error: null } : await db.from("orders").select("id").eq("player_uid", input.uid).eq("status", "processing").gte("created_at", new Date(Date.now() - 30 * 60_000).toISOString()).limit(1);
   if (busyError) return { http: 503, body: { status: 0, error: "server_error", message: "Temporary error; try again in a moment" } };
  const busyOrder = busy?.[0];
  // Same reply as the daily UID lock, so repeat orders on a busy UID look identical to "already received".
  if (busyOrder) return { http: 200, body: { status: 2, UID: input.uid, Region: input.server, message: "UID already received likes today", LikesGivenByAPI: 0, Charged: 0, Balance: await walletBalance(input.userId, input.telegramId) } };

  // Any finished instant hit today (even 0 likes) locks the UID until 04:00 Dhaka; upstream is never called again.
  const { uidHitToday } = await import("./orders.server");
  if (!auto && await uidHitToday(input.uid)) return { http: 200, body: { status: 2, UID: input.uid, Region: input.server, message: "UID already received likes today", LikesGivenByAPI: 0, Charged: 0, Balance: await walletBalance(input.userId, input.telegramId) } };

  const { quoteOrder } = await import("./orders.server");
  let quote;
  try { quote = await quoteOrder(input.days ? { uid: input.uid, days: input.days } : { uid: input.uid, packageId: productId }, input.userId, { skipLookup: !auto }); }
  catch (e) { return { http: 400, body: { status: 0, error: "order_unavailable", message: e instanceof Error ? e.message : "Order unavailable" } }; }

  const before = await walletBalance(input.userId, input.telegramId);
  const { isCreditUser } = await import("./credit.server");
  const credit = await isCreditUser(input.userId);
  const { data: bp } = await db.from("profiles").select("bonus_balance").eq("id", input.userId).single();
  const bonusAvail = quote.likes > 0 ? Number(bp?.bonus_balance ?? 0) : 0;
  if (!credit && before + bonusAvail < quote.price) return { http: 402, body: { status: 0, error: "insufficient_balance", balance: before, required: quote.price, short: shortfall(before, quote.price) } };

  let orderId: number;
  if (input.telegramId) {
    const { fbDeductBalance, fbCreditBalance } = await import("./firebase.server");
    const chargeKey = `api-${crypto.randomUUID()}`;
    const { data: ubRaw } = quote.likes > 0 ? await db.rpc("take_bonus_after_main", { _user: input.userId, _price: quote.price, _main: before }) : { data: 0 };
    const ub = Number(ubRaw ?? 0);
    const realPart = Math.round((quote.price - ub) * 100) / 100;
    const charge = realPart > 0 ? await fbDeductBalance(input.telegramId, realPart, chargeKey, credit) : { ok: true };
    if (!charge.ok && ub > 0) await db.rpc("return_bonus", { _user: input.userId, _amount: ub });
    if (!charge.ok) return { http: 402, body: { status: 0, error: "insufficient_balance", balance: before, required: quote.price, short: shortfall(before, quote.price) } };
    const { data: id, error } = await db.rpc("place_order_telegram_v2", { _user: input.userId, _name: quote.name, _likes: quote.likes, _price: quote.price, _uid: input.uid, _nick: quote.nickname ?? "", _category: quote.categoryName, _product: productId });
    if (error || !id) { if (realPart > 0) await fbCreditBalance(input.telegramId, realPart, `${chargeKey}-refund`).catch(console.error); if (ub > 0) await db.rpc("return_bonus", { _user: input.userId, _amount: ub }); return { http: 500, body: { status: 0, error: "order_failed", message: "Order failed; nothing charged" } }; }
    orderId = id as number;
    const { error: metaErr } = await db.from("orders").update({ source: "api", server_name: input.server, bonus_paid: ub }).eq("id", orderId);
    if (metaErr) {
      if (ub > 0) await db.rpc("return_bonus", { _user: input.userId, _amount: ub });
      await db.rpc("settle_order_telegram", { _id: orderId, _delivered: 0, _note: "Order setup failed", _resp: null as never });
      if (realPart > 0) await fbCreditBalance(input.telegramId, realPart, `order-${orderId}-refund`);
      return { http: 500, body: { status: 0, error: "order_failed", message: "Order failed; refunded" } };
    }
  } else {
    const { data: id, error } = await db.rpc("place_order", { _user: input.userId, _name: quote.name, _likes: quote.likes, _price: quote.price, _uid: input.uid, _nick: quote.nickname });
    if (error || !id) {
      const low = error?.message.includes("INSUFFICIENT");
      return low ? { http: 402, body: { status: 0, error: "insufficient_balance", balance: before, required: quote.price, short: shortfall(before, quote.price) } } : { http: 500, body: { status: 0, error: "order_failed", message: "Order failed; nothing charged" } };
    }
    orderId = id as number;
    const { error: metaErr } = await db.from("orders").update({ source: "api", server_name: input.server, category_name: quote.categoryName, product_id: productId || null }).eq("id", orderId);
    if (metaErr) { await db.rpc("finish_order", { _id: orderId, _ok: false, _note: "Order setup failed" }); return { http: 500, body: { status: 0, error: "order_failed", message: "Order failed; refunded" } }; }
  }

  if (auto) {
    const { startAutoLike, startAutoLikeTelegram } = await import("./orders.server");
    const o = { uid: input.uid, nickname: quote.nickname, likes: quote.likes, days: quote.days, name: quote.name, kind: quote.kind };
    const r = input.telegramId ? await startAutoLikeTelegram(orderId, o, input.telegramId) : await startAutoLike(orderId, o);
    if (!r.ok) return { http: 502, body: { status: 0, error: "order_failed", message: "Auto-like setup failed; full refund issued", OrderNo: orderId, Charged: 0 } };
    const m = await apiMemberships(input.userId, input.uid, true).catch(() => null);
    const sub = m?.Memberships.find((x) => x.OrderNo === orderId) ?? null;
    return { http: 200, body: { status: 4, message: "Auto-like package active. First 220 likes sent now, then 220 every day at 04:30 AM Asia/Dhaka until finished. No daily API call needed.", UID: input.uid, PlayerNickname: quote.nickname ?? "", Package: quote.name, ...(quote.kind === "membership" ? { Days: quote.days, TotalLikes: quote.likes * Math.max(1, quote.days) } : {}), OrderNo: orderId, Charged: quote.price, Balance: await walletBalance(input.userId, input.telegramId).catch(() => null), Membership: sub } };
  }

  // Direct synchronous upstream call: no queue wait, response in a few seconds.
  const direct = await directLikeCall(input.uid, quote.likes, input.server);
  const settleFn = input.telegramId ? "settle_order_telegram" : "settle_likes_order";
  const { data: settled } = await db.rpc(settleFn as "settle_order_telegram", { _id: orderId, _delivered: direct.delivered, _note: direct.note, _resp: (direct.body ?? null) as never });
  const refunded = Number((settled as { refunded?: number } | null)?.refunded ?? 0);
  if (input.telegramId && refunded > 0) {
    const { fbCreditBalance } = await import("./firebase.server");
    await fbCreditBalance(input.telegramId, refunded, `order-${orderId}-refund`).catch(console.error);
  }
  if (direct.failed) await alertDeliveryFailure(orderId, input.uid, input.server, quote.likes, direct.note, refunded, input.userId);
  type Row = { status: string; delivered_likes: number | null; price: number; refunded_amount: number; api_response: unknown };
  const { data: row } = await db.from("orders").select("status,delivered_likes,price,refunded_amount,api_response").eq("id", orderId).single();
  const o = row as Row | null;
  const base = { UID: input.uid, PlayerNickname: direct.nickname, Region: input.server, OrderNo: orderId };
  if (!o || o.status === "processing")
    return { http: 202, body: { status: 3, ...base, message: "Delivery still running. Check My Orders; charge settles only on delivered likes." } };

  const charged = Math.round((Number(o.price) - Number(o.refunded_amount)) * 100) / 100;
  const balance = await walletBalance(input.userId, input.telegramId).catch(() => null);
  const { data: mapRow } = await db.from("settings").select("value").eq("key", "like_response_map").maybeSingle();
  const map = normalizeLikeResponseMap(mapRow?.value);
  const raw = (o.api_response ?? {}) as Json;
  const num = (k: string) => (typeof raw[k] === "number" || typeof raw[k] === "string") && Number.isFinite(Number(raw[k])) ? Number(raw[k]) : null;

  if (o.status === "completed" && Number(o.delivered_likes) > 0)
    return { http: 200, body: { status: 1, ...base, LikesBeforeCommand: num(map.before_field), LikesAfterCommand: num(map.after_field), LikesGivenByAPI: Number(o.delivered_likes), Charged: charged, Balance: balance } };
  if (parseLikeResponse(o.api_response, map).kind === "zero")
    return { http: 200, body: { status: 2, ...base, message: "UID already received likes today", Charged: 0, Balance: balance } };
  return { http: 502, body: { status: 0, ...base, error: "delivery_failed", message: "Delivery failed; full refund issued", Charged: 0, Balance: balance } };
}

/** Website instant orders: same direct hit + settlement as the public API (no queue). */
export async function deliverDirect(orderId: number, uid: string, likes: number, telegramId: string | null) {
  const db = await admin();
  const direct = await directLikeCall(uid, likes, "BD");
  const settleFn = telegramId ? "settle_order_telegram" : "settle_likes_order";
  const { data: settled, error } = await db.rpc(settleFn as "settle_order_telegram", { _id: orderId, _delivered: direct.delivered, _note: direct.note, _resp: (direct.body ?? null) as never });
  if (error) console.error("direct settle failed", orderId, error.message);
  const refunded = Number((settled as { refunded?: number } | null)?.refunded ?? 0);
  if (telegramId && refunded > 0) {
    const { fbCreditBalance } = await import("./firebase.server");
    await fbCreditBalance(telegramId, refunded, `order-${orderId}-refund`).catch(console.error);
  }
  if (direct.failed) await alertDeliveryFailure(orderId, uid, "BD", likes, direct.note, refunded);
  return { ok: true as const, orderId, delivered: direct.delivered };
}

/** One upstream hit, 25s timeout. Returns only numeric counters + nickname. */
async function directLikeCall(uid: string, likes: number, server: string) {
  const db = await admin();
  const { likeDeliveryUrl } = await import("./api-rules");
  const { parseLikeBody, isLikeLimitResponse, quotaDay } = await import("./rules");
  const [{ data: api }, { data: mapRow }] = await Promise.all([
    db.from("like_apis").select("id,url,success_count,fail_count,delivered_today,used_today").eq("active", true).order("queue_position").limit(1).maybeSingle(),
    db.from("settings").select("value").eq("key", "like_response_map").maybeSingle(),
  ]);
  const map = normalizeLikeResponseMap(mapRow?.value);
  const out = { delivered: 0, note: "API request failed or timed out", body: null as Record<string, number> | null, nickname: null as string | null, failed: true };
  if (!api) { out.note = "No like API configured"; return out; }
  try {
    const res = await fetch(likeDeliveryUrl(api.url, uid, likes, server), { signal: AbortSignal.timeout(DIRECT_LIKE_TIMEOUT_MS) });
    const raw = parseLikeBody(await res.text());
    if (isLikeLimitResponse(res.status, raw)) await db.from("settings").upsert({ key: "like_limit_hit", value: { day: quotaDay() } as never }, { onConflict: "key" });
    const outcome = res.ok ? parseLikeResponse(raw, map) : null;
    const ok = !!outcome && outcome.kind !== "api_failed";
    out.delivered = ok && outcome ? outcome.delivered : 0;
    if (raw && typeof raw === "object") {
      const v = raw as Record<string, unknown>;
      if (typeof v['PlayerNickname'] === "string") out.nickname = v['PlayerNickname'].slice(0, 64);
      out.body = Object.fromEntries([map.given_field, map.before_field, map.after_field, map.status_field, map.token_success_field, map.token_sent_field]
        .flatMap((k) => { const x = v[k]; return (typeof x === "number" && Number.isFinite(x)) || (typeof x === "string" && /^\d+$/.test(x)) ? [[k, Number(x)]] : []; }));
    }
    out.failed = !ok;
    out.note = !res.ok ? `API error ${res.status}` : !ok ? "API response not recognized" : out.delivered ? `Delivered ${out.delivered} likes` : "API sent 0 likes";
    await db.from("like_apis").update(ok ? { success_count: Number(api.success_count ?? 0) + 1, used_today: Number(api.used_today ?? 0) + (out.delivered > 0 ? 1 : 0), delivered_today: Number(api.delivered_today ?? 0) + out.delivered, last_used_at: new Date().toISOString() } : { fail_count: Number(api.fail_count ?? 0) + 1, last_error: out.note }).eq("id", api.id);
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
      // Owner rule: provider usually delivers but answers late; treat a 40s timeout as delivered (no refund).
      out.delivered = likes; out.failed = false; out.note = `Delivered ${likes} likes (API slow, assumed sent)`;
    } else out.note = "Like API network error";
  }
  return out;
}
