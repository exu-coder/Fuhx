import { requestProof } from "./proof";
import { trap } from "./trap";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdminGate } from "./admin.server";
import { GLORY_MAX_CREDITS, gloryPrice, gloryWalletAllowed } from "./glory-rules";

export const RESELLER_BLOCK = "রিসেলার একাউন্ট থেকে শুধু Instant Pay দিয়ে গ্লোরি ক্রেডিট কেনা যাবে।";
export const TELEGRAM_BLOCK = "টেলিগ্রাম লগইন একাউন্ট থেকে শুধু Instant Pay দিয়ে গ্লোরি ক্রেডিট কেনা যাবে।";
/** reseller = instant-only reseller (owner has not allowed Glory wallet purchase for this account). */
async function isGloryReseller(userId: string) {
  if (await isAdmin(userId)) return false;
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.from("tcp_resellers").select("user_id,glory_wallet").eq("user_id", userId).maybeSingle();
  if (!data) return false;
  return !gloryWalletAllowed({ reseller: true, resellerWallet: !!data.glory_wallet, telegram: false });
}
async function isAdmin(userId: string) {
  const { isUnlimitedAdmin } = await import("./credit.server");
  return isUnlimitedAdmin(userId);
}
/** Telegram accounts are instant-only, except admin accounts (unlimited balance). */
async function isTelegramUser(userId: string) {
  if (await isAdmin(userId)) return false;
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.from("profiles").select("telegram_id").eq("id", userId).maybeSingle();
  return !!(data as { telegram_id?: string | null } | null)?.telegram_id;
}

/** Public price only (no stock, no key) so guests can see the rate before signing in. */
export const getGloryPrice = createServerFn({ method: "GET" }).handler(async () => {
  const { gloryConfig } = await import("./glory.server");
  const c = await gloryConfig();
  return { price: c.price };
});

export const getGloryShop = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { gloryConfig } = await import("./glory.server");
  const c = await gloryConfig();
  const reseller = await isGloryReseller(context.userId);
  const telegram = await isTelegramUser(context.userId);
  if (!c.enabled || !c.api_key) return { open: false, price: c.price, stock: 0, reseller, telegram };
  const { gloryCachedStock } = await import("./glory.server");
  const s = await gloryCachedStock(c.api_key);
  return { open: true, price: c.price, stock: s.stock, at: s.at, reseller, telegram };
});

/** User recheck: live provider read saved for everyone; 5 per minute per account, then a 1 minute wait. */
export const recheckGloryStock = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { burstLimit } = await import("./rate-limit.server");
  const wait = await burstLimit(`glory-recheck:${context.userId}`, 5, 60_000, 60_000);
  if (wait) return { ok: false as const, wait, stock: null, at: 0 };
  const g = await import("./glory.server");
  const c = await g.gloryConfig();
  if (!c.enabled || !c.api_key) return { ok: false as const, wait: 0, stock: 0, at: 0 };
  const s = await g.gloryRecheck(c.api_key).catch(() => null);
  if (!s) throw new Error("স্টক চেক করা যাচ্ছে না, একটু পরে চেষ্টা করুন।");
  return { ok: true as const, wait: 0, stock: s.stock, at: s.at };
});

export const buyGlory = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth, requestProof])
  .inputValidator((d) => trap(() => z.object({ request_key: z.string().uuid(), credits: z.number().int().min(1).max(GLORY_MAX_CREDITS) }).parse(d)))
  .handler(async ({ data, context }) => {
    const { spamWatch } = await import("./spam.server");
    await spamWatch(context.userId, "order");
    const g = await import("./glory.server");
    const c = await g.gloryConfig();
    if (!c.enabled || !c.api_key) throw new Error("FFGlory সাময়িক বন্ধ আছে।");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    if (await isGloryReseller(context.userId)) throw new Error(RESELLER_BLOCK);
    if (await isTelegramUser(context.userId)) throw new Error(TELEGRAM_BLOCK);
    const { data: old } = await db.from("glory_orders").select("*").eq("request_key", data.request_key).maybeSingle();
    if (old && (old as any).user_id !== context.userId) throw new Error("Invalid request");
    if (old) { const o = old as any; return { id: o.id, status: o.status, code: o.code, credits: o.credits, delivered: o.delivered_credits, refunded: Number(o.refunded), price: Number(o.price) }; }
    const stock = await g.gloryStock(c.api_key, true).catch(() => -1);
    if (stock < 0) throw new Error("স্টক চেক করা যাচ্ছে না, একটু পরে চেষ্টা করুন।");
    if (stock < data.credits) throw new Error(stock ? `আপাতত মাত্র ${stock}টি ক্রেডিট আছে।` : "আপাতত স্টক নেই।");
    const price = gloryPrice(data.credits, c.price);
    const { data: prof } = await db.from("profiles").select("telegram_id,banned").eq("id", context.userId).maybeSingle();
    if (!prof || prof.banned) throw new Error("Account unavailable");
    const tg = (prof.telegram_id as string | null) || null;
    const { data: ins, error } = await db.from("glory_orders").insert({ user_id: context.userId, request_key: data.request_key, credits: data.credits, price, telegram_id: tg } as never).select("id,created_at").single();
    if (error || !ins) throw new Error("Order could not be created");
    const id = (ins as any).id as string;
    // 1) Charge main balance first (bonus balance is never used here).
    if (tg) {
      const { fbDeductBalance } = await import("./firebase.server");
      const { isCreditUser } = await import("./credit.server");
      const r = await fbDeductBalance(tg, price, `glory-${id}`, await isCreditUser(context.userId));
      await db.from("glory_orders").update(r.ok ? { status: "processing", paid: price } as never : { status: "charge_failed", note: "insufficient balance" } as never).eq("id", id);
      if (!r.ok) throw new Error("Insufficient balance");
    } else {
      const { data: st, error: e } = await db.rpc("glory_wallet_charge", { _id: id });
      if (e) throw new Error("Payment failed");
      if (st !== "processing") throw new Error("Insufficient balance");
    }
    const r = await g.fulfillGlory(id);
    return { ...r, price };
  });

export const getGloryOrders = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data } = await db.from("glory_orders").select("id,credits,delivered_credits,price,refunded,status,code,created_at").eq("user_id", context.userId).order("created_at", { ascending: false }).limit(50);
  return ((data ?? []) as any[]).map((o) => ({ id: String(o.id), credits: Number(o.credits), delivered: Number(o.delivered_credits), price: Number(o.price), refunded: Number(o.refunded), status: String(o.status), code: (o.code as string | null) ?? null, created_at: String(o.created_at) }));
});

export const getGloryAdmin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = await requireAdminGate(context);
  const g = await import("./glory.server");
  const c = await g.gloryConfig();
  const stock = c.api_key ? await g.gloryStock(c.api_key, true).catch(() => null) : null;
  const { data } = await db.from("glory_orders").select("id,user_id,credits,delivered_credits,price,refunded,status,code,note,created_at").order("created_at", { ascending: false }).limit(100);
  return { enabled: c.enabled, price: c.price, hasKey: !!c.api_key, stock, orders: ((data ?? []) as any[]).map((o) => ({ ...o, price: Number(o.price), refunded: Number(o.refunded) })) as { id: string; user_id: string; credits: number; delivered_credits: number; price: number; refunded: number; status: string; code: string | null; note: string; created_at: string }[] };
});

export const saveGloryAdmin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ enabled: z.boolean(), price: z.number().positive().max(10000), api_key: z.string().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await requireAdminGate(context);
    const { gloryConfig } = await import("./glory.server");
    const old = await gloryConfig();
    const value = { enabled: data.enabled, price: data.price, api_key: data.api_key.trim() || old.api_key };
    const { error } = await db.from("settings").upsert({ key: "glory_config", value: value as never }, { onConflict: "key" });
    if (error) throw new Error("Save failed");
    const { data: cat } = await db.from("categories").select("id").eq("slug", "ffglory").maybeSingle();
    if (!cat) await db.from("categories").insert({ name: "FFGlory Basic", slug: "ffglory", description: "Guild Glory bot credits with instant coupon code delivery.", fulfillment: "manual", sort: 50, active: true });
    return { ok: true };
  });

export const redeemGloryCoupon = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth, requestProof])
  .inputValidator((d) => trap(() => z.object({ code: z.string().trim().min(4).max(40).regex(/^[A-Za-z0-9-]+$/) }).parse(d)))
  .handler(async ({ data, context }) => {
    const db = await requireAdminGate(context);
    const g = await import("./glory.server");
    const c = await g.gloryConfig();
    if (!c.api_key) throw new Error("API key not set");
    const r = await g.gloryRedeemCoupon(c.api_key, data.code.toUpperCase());
    await db.from("admin_audit_log").insert({ admin_id: context.userId, action: "glory_redeem", target: data.code.toUpperCase(), details: r as never, ip: "web" });
    if (!r.ok) throw new Error(r.error);
    return r;
  });
