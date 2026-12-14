import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { requireAdminGate } from "./admin.server";

const pinSchema = z.object({ pin: z.string().trim().regex(/^\d{4,8}$/) });

/** Admin: reseller list plus prices. */
export const getResellerAdmin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = await requireAdminGate(context);
  const [{ data: rows }, { data: cfg }] = await Promise.all([
    db.from("tcp_resellers").select("user_id,created_at,like_rate,glory_wallet").order("created_at", { ascending: false }),
    db.from("tcp_config").select("reseller_like_rate,reseller_base,normal_base").eq("id", 1).maybeSingle(),
  ]);
  const ids = (rows ?? []).map((r: { user_id: string }) => r.user_id);
  const { data: profs } = ids.length ? await db.from("profiles").select("id,display_name,support_pin,balance,telegram_id").in("id", ids) : { data: [] };
  const map = new Map((profs ?? []).map((p: any) => [p.id, p]));
  return {
    likeRate: Number(cfg?.reseller_like_rate ?? 2.5),
    tcpReseller: Number(cfg?.reseller_base ?? 200),
    tcpNormal: Number(cfg?.normal_base ?? 400),
    resellers: (rows ?? []).map((r: any) => ({ user_id: r.user_id, since: r.created_at, likeRate: r.like_rate == null ? null : Number(r.like_rate), gloryWallet: !!r.glory_wallet, name: map.get(r.user_id)?.display_name ?? "", pin: map.get(r.user_id)?.support_pin ?? "", telegram: !!map.get(r.user_id)?.telegram_id })),
  };
});

/** Admin: find a user by Support PIN. */
export const findUserByPin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => pinSchema.parse(d)).handler(async ({ data, context }) => {
  const db = await requireAdminGate(context);
  const { data: p } = await db.from("profiles").select("id,display_name,support_pin,balance,telegram_id,banned,created_at").eq("support_pin", data.pin).maybeSingle();
  if (!p) return { found: false as const };
  const { data: r } = await db.from("tcp_resellers").select("user_id").eq("user_id", p.id).maybeSingle();
  return { found: true as const, user: { id: p.id, name: p.display_name ?? "", pin: p.support_pin, balance: Number(p.balance), telegram: !!p.telegram_id, banned: p.banned, reseller: !!r } };
});

/** Admin: assign or remove reseller by Support PIN, with audit. */
export const setResellerByPin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => pinSchema.extend({ enabled: z.boolean() }).parse(d)).handler(async ({ data, context }) => {
  const db = await requireAdminGate(context);
  const { data: p } = await db.from("profiles").select("id").eq("support_pin", data.pin).maybeSingle();
  if (!p) throw new Error("User not found");
  const r = data.enabled ? await db.from("tcp_resellers").upsert({ user_id: p.id }) : await db.from("tcp_resellers").delete().eq("user_id", p.id);
  if (r.error) throw new Error("Reseller update failed");
  await db.from("admin_audit_log").insert({ admin_id: context.userId, action: data.enabled ? "reseller_assign" : "reseller_remove", target: p.id, details: { pin: data.pin } });
  return { ok: true };
});

/** Admin: set an individual reseller's like rate per 220 likes (null = default rate). */
export const setResellerLikeRate = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => pinSchema.extend({ likeRate: z.number().positive().max(1000).nullable() }).parse(d)).handler(async ({ data, context }) => {
  const db = await requireAdminGate(context);
  const { data: p } = await db.from("profiles").select("id").eq("support_pin", data.pin).maybeSingle();
  if (!p) throw new Error("User not found");
  const { data: row, error } = await db.from("tcp_resellers").update({ like_rate: data.likeRate }).eq("user_id", p.id).select("user_id").maybeSingle();
  if (error || !row) throw new Error("Reseller not found");
  await db.from("admin_audit_log").insert({ admin_id: context.userId, action: "reseller_like_rate", target: p.id, details: data });
  return { ok: true };
});

/** Admin: allow or block one reseller buying FFGlory from wallet (default blocked), with audit. */
export const setResellerGloryWallet = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => pinSchema.extend({ allowed: z.boolean() }).parse(d)).handler(async ({ data, context }) => {
  const db = await requireAdminGate(context);
  const { data: p } = await db.from("profiles").select("id").eq("support_pin", data.pin).maybeSingle();
  if (!p) throw new Error("User not found");
  const { data: row, error } = await db.from("tcp_resellers").update({ glory_wallet: data.allowed }).eq("user_id", p.id).select("user_id").maybeSingle();
  if (error || !row) throw new Error("Reseller not found");
  await db.from("admin_audit_log").insert({ admin_id: context.userId, action: "reseller_glory_wallet", target: p.id, details: data });
  return { ok: true };
});

/** Admin: set reseller like rate (per 220) and TCP reseller 30-day base. */
export const saveResellerPrices = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((d) => z.object({ likeRate: z.number().positive().max(1000), tcpReseller: z.number().int().min(1).max(100000) }).parse(d)).handler(async ({ data, context }) => {
  const db = await requireAdminGate(context);
  const { data: row } = await db.from("tcp_config").select("id").eq("id", 1).maybeSingle();
  if (!row) throw new Error("Save TCP settings once first");
  const { error } = await db.from("tcp_config").update({ reseller_like_rate: data.likeRate, reseller_base: data.tcpReseller }).eq("id", 1);
  if (error) throw new Error("Price save failed");
  await db.from("admin_audit_log").insert({ admin_id: context.userId, action: "reseller_prices", target: "config", details: data });
  return { ok: true };
});

/** Signed-in user: reseller rate only if they are a reseller (never leaked to normal users). */
export const getMyResellerRate = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: r } = await db.from("tcp_resellers").select("user_id,like_rate").eq("user_id", context.userId).maybeSingle();
  if (!r) return { reseller: false as const };
  const { data: cfg } = await db.from("tcp_config").select("reseller_like_rate").eq("id", 1).maybeSingle();
  return { reseller: true as const, likeRate: Number(r.like_rate ?? cfg?.reseller_like_rate ?? 0) };
});

/** Admin: per-reseller report — balance, order counts (30 days), spend, recent failed orders. */
export const getResellerReport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = await requireAdminGate(context);
  const { data: rows } = await db.from("tcp_resellers").select("user_id,like_rate");
  const ids = (rows ?? []).map((r: { user_id: string }) => r.user_id);
  if (!ids.length) return { resellers: [] };
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [{ data: profs }, { data: orders }] = await Promise.all([
    db.from("profiles").select("id,display_name,support_pin,balance,bonus_balance,telegram_id").in("id", ids),
    db.from("orders").select("id,user_id,package_name,player_uid,nickname,price,status,likes,delivered_likes,refunded_amount,note,created_at").in("user_id", ids).gte("created_at", since).order("created_at", { ascending: false }).limit(5000),
  ]);
  return {
    resellers: (profs ?? []).map((p: any) => {
      const mine = (orders ?? []).filter((o: any) => o.user_id === p.id);
      const failed = mine.filter((o: any) => o.status === "Failed" || Number(o.refunded_amount) > 0);
      return {
        user_id: p.id, name: p.display_name ?? "", pin: p.support_pin, balance: Number(p.balance), bonus: Number(p.bonus_balance), telegram: !!p.telegram_id,
        likeRate: (rows ?? []).find((r: any) => r.user_id === p.id)?.like_rate ?? null,
        orders: mine.length, completed: mine.filter((o: any) => o.status === "Completed").length, failed: failed.length,
        spent: mine.reduce((s: number, o: any) => s + Number(o.price) - Number(o.refunded_amount), 0),
        likes: mine.reduce((s: number, o: any) => s + Number(o.delivered_likes ?? 0), 0),
        recentFails: failed.slice(0, 5).map((o: any) => ({ id: o.id, item: o.package_name, uid: o.player_uid, nick: o.nickname, status: o.status, refunded: Number(o.refunded_amount), note: o.note, at: o.created_at })),
      };
    }).sort((a: any, b: any) => b.orders - a.orders),
  };
});
