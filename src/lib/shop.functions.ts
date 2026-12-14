import { requestProof } from "./proof";
import { trap } from "./trap";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { lookupPlayer } from "./uid.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { INSTANT_MAX_LIKES } from "./rules";
import { quoteOrder, deliverLikes, startAutoLike } from "./orders.server";

const uidSchema = z
  .string()
  .trim()
  .regex(/^\d{5,16}$/, "Invalid Player UID");

export const checkUid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ uid: uidSchema }).parse(d))
  .handler(async ({ data, context }) => {
    if (!(await (await import("./access.server")).accessFor(context.userId)).paid) return { ok: false as const, error: "Add money once to unlock UID check." };
    const rl = await import("./rate-limit.server");
    const wait = await rl.burstLimit(`uid:${rl.clientIp()}`, 10, 60_000, 120_000);
    if (wait) return { ok: false as const, error: rl.rateMsg(wait) };
    const p = await lookupPlayer(data.uid);
    if (!p) return { ok: false as const, error: "Player not found. Check the UID and try again." };
    return { ok: true as const, player: p };
  });

const orderSchema = z.object({
  uid: uidSchema,
  packageId: z.string().uuid().optional(),
  customLikes: z.number().int().min(1).max(1_000_000).optional(),
});

/** Payment-first order: balance is deducted atomically, then the like API is called; failure refunds automatically. */
export const placeOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requestProof])
  .inputValidator((d) => trap(() => orderSchema.parse(d)))
  .handler(async ({ data, context }) => {

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Paying orders are unlimited; only repeated no-balance attempts get locked (5 in 1 min).
    const rl = await import("./rate-limit.server");
    const failKey = `order-nobal:${context.userId}`;
    if (await rl.failuresBlocked(failKey, 5, 60_000)) { await (await import("./alerts.server")).logAlert(context.userId, "order_spam_trap", {}).catch(() => undefined); return { ok: false as const, error: "Connection timed out. Server offline." }; }
    const { data: me } = await supabaseAdmin.from("profiles").select("banned,telegram_id").eq("id", context.userId).single();
    if (me?.banned) return { ok: false as const, error: "Your account is suspended. Contact support." };
    let quote;
    try { quote = await quoteOrder(data, context.userId); } catch(e) {return {ok:false as const,error:e instanceof Error?e.message:'Order unavailable'};}
    const {name,likes,price,fulfillment,categoryName}=quote;
    const logOrder = async <R,>(id: number, r: R): Promise<R> => {
      const { tgLog } = await import("./tg-log.server");
      const { data: o } = await supabaseAdmin.from("orders").select("status,delivered_likes,refunded_amount").eq("id", id).maybeSingle();
      await (await import("./activity.server")).logActivity(context.userId, "order", o?.status !== "Failed", { id, item: name, uid: data.uid, price, status: o?.status });
      await tgLog(`New order #${id}`, { Item: name, Category: categoryName, UID: data.uid, Player: quote.nickname, Likes: likes, Price: `৳${price}`, Payment: me?.telegram_id ? "Telegram balance" : "Wallet", Status: o?.status, Delivered: o?.delivered_likes, Refunded: Number(o?.refunded_amount) > 0 ? `৳${o?.refunded_amount}` : "", Result: (r as { error?: string })?.error }, context.userId);
      const email = (context.claims as { email?: string })?.email;
      if (email) {
        try {
          const { sendTemplateEmail } = await import("./email-templates/send-email");
          await sendTemplateEmail("order-receipt", email, {
            idempotencyKey: `order-receipt-${id}`,
            templateData: { orderId: id, item: name, category: categoryName, uid: data.uid, player: quote.nickname, likes, price, payment: me?.telegram_id ? "Telegram balance" : "Wallet", status: o?.status, delivered: o?.delivered_likes, refunded: Number(o?.refunded_amount) || 0, date: new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }) },
          });
        } catch (e) { console.error("receipt email", e); }
      }
      return r;
    };

    // Telegram-linked accounts: balance lives in Firebase. Deduct atomically there
    // (compare-and-swap + idempotency key) so the website and the Telegram bot
    // can never double-spend the same taka.
    if (me?.telegram_id) {
      const { fbDeductBalance, fbCreditBalance } = await import("./firebase.server");
      const chargeKey = `web-${crypto.randomUUID()}`;
      const { isCreditUser } = await import("./credit.server");
      const mainNow = likes > 0 ? await (await import("./firebase.server")).fbGetBalance(me.telegram_id).catch(() => 0) : 0;
      const { data: ubRaw } = likes > 0 ? await supabaseAdmin.rpc("take_bonus_after_main", { _user: context.userId, _price: price, _main: mainNow }) : { data: 0 };
      const ub = Number(ubRaw ?? 0);
      const realPart = Math.round((price - ub) * 100) / 100;
      const charge = realPart > 0 ? await fbDeductBalance(me.telegram_id, realPart, chargeKey, await isCreditUser(context.userId)) : { ok: true };
      if (!charge.ok && ub > 0) await supabaseAdmin.rpc("return_bonus", { _user: context.userId, _amount: ub });
      if (!charge.ok) { await rl.recordFailure(failKey).catch(() => undefined); await (await import("./activity.server")).logActivity(context.userId, "order_no_balance", false, { item: name, uid: data.uid, price }); return { ok: false as const, error: "Insufficient balance" }; }
      const { data: tgOrderId, error: tgError } = await supabaseAdmin.rpc("place_order_telegram_v2", {
        _user: context.userId,
        _name: name,
        _likes: likes,
        _price: price,
        _uid: data.uid,
        _nick: quote.nickname ?? "",
        _category: categoryName,
        _product: data.packageId ?? "",
      });
      if (tgError || !tgOrderId) {
        if (realPart > 0) await fbCreditBalance(me.telegram_id, realPart, `${chargeKey}-refund`).catch(console.error);
        if (ub > 0) await supabaseAdmin.rpc("return_bonus", { _user: context.userId, _amount: ub });
        return { ok: false as const, error: "Order failed; your payment has been refunded." };
      }
      if (ub > 0) await supabaseAdmin.from("orders").update({ bonus_paid: ub }).eq("id", tgOrderId as number);
      if (fulfillment === "manual") return logOrder(tgOrderId as number, { ok: true as const, orderId: tgOrderId as number });
      const { deliverLikesTelegram, startAutoLikeTelegram } = await import("./orders.server");
      if (quote.kind === "membership" || likes > INSTANT_MAX_LIKES)
        return logOrder(tgOrderId as number, await startAutoLikeTelegram(tgOrderId as number, { uid: data.uid, nickname: quote.nickname, likes, days: quote.days, name, kind: quote.kind }, me.telegram_id));
      return logOrder(tgOrderId as number, await deliverLikesTelegram(tgOrderId as number, data.uid, likes, me.telegram_id));
    }

    const { data: orderId, error } = await supabaseAdmin.rpc("place_order", {
      _user: context.userId,
      _name: name,
      _likes: likes,
      _price: price,
      _uid: data.uid,
      _nick: quote.nickname,
    });
    if (error) {
      if (error.message.includes("INSUFFICIENT")) {
        await rl.recordFailure(failKey).catch(() => undefined);
        const { logAlert } = await import("./alerts.server");
        const since = new Date(Date.now() - 5000).toISOString();
        const { count } = await supabaseAdmin.from("orders").select("id", { count: "exact", head: true }).eq("user_id", context.userId).gte("created_at", since);
        if ((count ?? 0) > 0) await logAlert(context.userId, "double_spend_attempt", { attempted: price, uid: data.uid, package: name, parallelOrders: count });
      }
      await (await import("./activity.server")).logActivity(context.userId, error.message.includes("INSUFFICIENT") ? "order_no_balance" : "order_failed", false, { item: name, uid: data.uid, price });
      return {
        ok: false as const,
        error: error.message.includes("INSUFFICIENT")
          ? "Not enough wallet balance"
          : error.message.includes("ACCOUNT_UNAVAILABLE") ? "Your account is suspended. Contact support." : "Order failed",
      };
    }

    const { error: metadataError } = await supabaseAdmin
      .from("orders")
      .update({ category_name: categoryName, product_id: data.packageId ?? null })
      .eq("id", orderId as number);
    if (metadataError) {
      await supabaseAdmin.rpc("finish_order", {
        _id: orderId as number,
        _ok: false,
        _note: "Order setup failed",
      });
      return { ok: false as const, error: "Order setup failed; your payment has been refunded." };
    }
    if (fulfillment === "manual") return logOrder(orderId as number, { ok: true as const, orderId: orderId as number });
    if (quote.kind === "membership" || likes > INSTANT_MAX_LIKES)
      return logOrder(orderId as number, await startAutoLike(orderId as number, { uid: data.uid, nickname: quote.nickname, likes, days: quote.days, name, kind: quote.kind }));

    return logOrder(orderId as number, await deliverLikes(orderId as number, data.uid, likes));
  });

export const requestDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        amount: z.number().min(10).max(50000),
        method: z.enum(["bkash", "nagad", "rocket", "upay"]),
        trxId: z.string().trim().min(4).max(40),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { isBanned, logAlert } = await import("./alerts.server");
    if (await isBanned(context.userId)) { await logAlert(context.userId, "banned_deposit_attempt", { amount: data.amount }); return { ok: false as const, error: "Your account is suspended. Contact support." }; }
    await (await import("./spam.server")).spamWatch(context.userId, "deposit");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("deposits").insert({
      user_id: context.userId,
      amount: data.amount,
      method: data.method,
      trx_id: data.trxId,
    });
    if (error) return { ok: false as const, error: (error as any).code === "23505" ? "This transaction ID was already submitted" : "Could not submit request" };
    const { tgLog } = await import("./tg-log.server");
    await tgLog("Add Money request (pending)", { Amount: `৳${data.amount}`, Method: data.method, TrxID: data.trxId }, context.userId);
    return { ok: true as const };
  });

export const finishManualOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.number().int().positive(),
        ok: z.boolean(),
        code: z.string().max(4000).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || !admin) throw new Error("Admins only");
    const { requireAdminGate } = await import("./admin.server");
    await requireAdminGate(context).catch(() => { throw new Error("Admins only"); });
    const { error } = await context.supabase.rpc("complete_manual_order", {
      _id: data.id,
      _ok: data.ok,
      _code: data.code,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
