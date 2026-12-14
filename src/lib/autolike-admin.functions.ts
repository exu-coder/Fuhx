import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { quotaDay, quotaDayStart, refundValue } from "./rules";

type Ctx = { supabase: any; userId: string };
type Srv = typeof import("./admin.server");
async function gate(context: Ctx, srv: Srv) {
  const db = await srv.requireAdminGate(context);
  const ip = srv.clientIp();
  const audit = (action: string, target: string, details: Record<string, unknown> = {}) =>
    db.from("admin_audit_log").insert({ admin_id: context.userId, action, target, details: details as never, ip });
  return { db, ip, audit };
}

const subFields = "id,order_id,user_id,package_name,nickname,player_uid,likes_total,likes_left,order_price,status,last_status,last_run_date,last_delivered,created_at";

type TodayRun = { requested: number; delivered: number; note: string | null; source: string; created_at: string };
export type AutoLikeRow = {
  id: string; order_id: number | null; user_id: string; package_name: string; nickname: string | null;
  player_uid: string; likes_total: number; likes_left: number; order_price: number; status: string;
  last_status: string; last_run_date: string | null; created_at: string;
  user_name: string; telegram_id: string | null;
  today: TodayRun | null; todayState: "delivered" | "missed" | "none";
};

/** Admin: every membership with today's delivery state (latest run of the quota day). */
export const listAutoLikeToday = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    const day = quotaDay();
    const { data: subs } = await db.from("auto_like_subscriptions").select(subFields)
      .neq("status", "merged").order("created_at", { ascending: false }).limit(200);
    const list = subs ?? [];
    const userIds = [...new Set(list.map((s: any) => s.user_id))];
    const subIds = list.map((s: any) => s.id);
    const [{ data: profs }, { data: runs }] = await Promise.all([
      userIds.length ? db.from("profiles").select("id,display_name,telegram_id").in("id", userIds) : Promise.resolve({ data: [] }),
      subIds.length ? db.from("auto_like_runs").select("subscription_id,requested,delivered,note,source,created_at")
        .in("subscription_id", subIds).eq("run_date", day).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    ]);
    const profById = new Map((profs ?? []).map((p: any) => [p.id, p]));
    const latestBySub = new Map<string, TodayRun>();
    for (const r of runs ?? []) {
      if (!latestBySub.has(r.subscription_id)) {
        latestBySub.set(r.subscription_id, { requested: r.requested, delivered: r.delivered, note: r.note, source: r.source, created_at: r.created_at });
      }
    }
    const rows: AutoLikeRow[] = list.map((s: any) => {
      const p = profById.get(s.user_id) as any;
      const today = latestBySub.get(s.id) ?? null;
      const todayState: AutoLikeRow["todayState"] = !today ? "none" : today.delivered > 0 ? "delivered" : "missed";
      return {
        id: s.id, order_id: s.order_id, user_id: s.user_id, package_name: s.package_name, nickname: s.nickname,
        player_uid: s.player_uid, likes_total: s.likes_total, likes_left: s.likes_left, order_price: Number(s.order_price),
        status: s.status, last_status: s.last_status, last_run_date: s.last_run_date, created_at: s.created_at,
        user_name: p?.display_name ?? "—", telegram_id: p?.telegram_id ?? null, today, todayState,
      };
    });
    return { day, rows };
  });

export type AutoLikeDetail = {
  sub: { id: string; order_id: number | null; user_id: string; package_name: string; nickname: string | null; player_uid: string; likes_total: number; likes_left: number; order_price: number; status: string; created_at: string };
  user: { name: string; telegram_id: string | null; email: string | null; balance: number; total_spend: number; since: string; support_pin: string | null };
  day: string;
  runs: { id: number; requested: number; delivered: number; note: string | null; source: string; created_at: string }[];
  queue: { id: string; requested: number; status: string; attempt: number; result: { delivered?: number; note?: string; body?: Record<string, number> } | null; started_at: string | null; finished_at: string | null }[];
  refund: { missed: number; amount: number; alreadyRefunded: boolean };
};

/** Admin: full detail for one membership — user, subscription, today's runs + API responses. */
export const getAutoLikeDetail = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    const day = quotaDay();
    const { data: s } = await db.from("auto_like_subscriptions").select(subFields).eq("id", data.id).maybeSingle();
    if (!s) throw new Error("Package not found");
    const [{ data: prof }, { data: runs }, { data: jobs }, { data: refunded }] = await Promise.all([
      db.from("profiles").select("display_name,telegram_id,balance,total_spend,created_at,support_pin").eq("id", s.user_id).maybeSingle(),
      db.from("auto_like_runs").select("id,requested,delivered,note,source,created_at").eq("subscription_id", data.id).eq("run_date", day).order("created_at", { ascending: false }),
      db.from("like_delivery_queue").select("id,requested,status,attempt,result,started_at,finished_at").eq("subscription_id", data.id).eq("kind", "subscription").gte("created_at", quotaDayStart().toISOString()).order("created_at", { ascending: false }).limit(10),
      db.from("autolike_day_refund_claims").select("subscription_id").eq("subscription_id", data.id).eq("day", day).limit(1),
    ]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(s.user_id);
    const latest = (runs ?? [])[0];
    const missed = latest ? Math.max(0, latest.requested - latest.delivered) : 0;
    const detail: AutoLikeDetail = {
      sub: { id: s.id, order_id: s.order_id, user_id: s.user_id, package_name: s.package_name, nickname: s.nickname, player_uid: s.player_uid, likes_total: s.likes_total, likes_left: s.likes_left, order_price: Number(s.order_price), status: s.status, created_at: s.created_at },
      user: { name: prof?.display_name ?? "—", telegram_id: prof?.telegram_id ?? null, email: u?.user?.email ?? null, balance: Number(prof?.balance ?? 0), total_spend: Number(prof?.total_spend ?? 0), since: prof?.created_at ?? s.created_at, support_pin: prof?.support_pin ?? null },
      day,
      runs: (runs ?? []).map((r: any) => ({ id: r.id, requested: r.requested, delivered: r.delivered, note: r.note, source: r.source, created_at: r.created_at })),
      queue: (jobs ?? []).map((j: any) => ({ id: j.id, requested: j.requested, status: j.status, attempt: j.attempt, result: j.result ?? null, started_at: j.started_at, finished_at: j.finished_at })),
      refund: { missed, amount: refundValue(Number(s.order_price), missed, s.likes_total), alreadyRefunded: (refunded ?? []).length > 0 },
    };
    return detail;
  });

/**
 * Admin: refund ONLY today's missed likes — (today requested − today delivered) × per-like price.
 * Money moves through money.server.ts adjustUserBalance (Telegram → Firebase, else wallet),
 * logged in refund_events. One refund per subscription per day.
 */
export const refundAutoLikeDay = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, ip, audit } = await gate(context, await import("./admin.server"));
    const money = await import("./money.server");
    const day = quotaDay();
    const { data: s } = await db.from("auto_like_subscriptions").select("user_id,player_uid,order_price,likes_total,order_id").eq("id", data.id).maybeSingle();
    if (!s) throw new Error("Package not found");
    const { data: latest } = await db.from("auto_like_runs").select("requested,delivered").eq("subscription_id", data.id).eq("run_date", day).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!latest) throw new Error("No auto-like run today yet");
    const missed = Math.max(0, latest.requested - latest.delivered);
    if (missed <= 0) throw new Error("Nothing missed today");
    const amount = refundValue(Number(s.order_price), missed, s.likes_total);
    if (amount <= 0) throw new Error("Nothing to refund");
    // Atomic claim FIRST (before any money moves): claim_autolike_day_refund
    // inserts the (subscription, day) claim under a PRIMARY KEY, so a
    // concurrent second claim fails and no money moves. The old SELECT guard
    // raced — two requests could both pass it before either logged success.
    const { data: claimed, error: claimError } = await db.rpc("claim_autolike_day_refund", { _sub: data.id, _day: day, _user: s.user_id, _uid: s.player_uid, _amount: amount, _missed: missed });
    if (claimError) throw new Error("Could not claim refund");
    if (!claimed) throw new Error("Already refunded today");
    const detail = `day-refund sub:${data.id} day:${day} missed:${missed} amount:${amount}`;
    try {
      const r = await money.adjustUserBalance(s.user_id, amount, `Auto-like day refund ${day} UID ${s.player_uid}: ${missed} likes missed`, context.userId, ip, `aldayrefund-${data.id}-${day}`);
      if (!r.ok) throw new Error(r.message);
      await money.logRefund("success", "admin", s.user_id, s.player_uid, amount, detail);
      await audit("autolike_day_refund", data.id, { day, missed, amount });
      return { ok: true, amount, missed, message: r.message };
    } catch (e) {
      await money.logRefund("failure", "admin", s.user_id, s.player_uid, 0, `${detail} :: ${e instanceof Error ? e.message : "failed"}`);
      throw e;
    }
  });

/** Admin: cancel a membership quietly — no money back, no more daily likes. Same guard as setAutoLike. */
export const cancelAutoLike = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const { data: s } = await db.from("auto_like_subscriptions").select("status").eq("id", data.id).maybeSingle();
    if (!s) throw new Error("Package not found");
    if (s.status !== "active" && s.status !== "paused") throw new Error("Package is already closed");
    await db.from("auto_like_subscriptions").update({ status: "cancelled" }).eq("id", data.id).in("status", ["active", "paused"]);
    await audit("autolike_cancel", data.id, { status: "cancelled", refund: false });
    return { ok: true };
  });
