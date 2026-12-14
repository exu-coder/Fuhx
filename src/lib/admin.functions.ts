import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dhakaDayStart, INSTANT_MAX_LIKES } from "./rules";

const deviceInput = z.object({
  deviceKey: z.string().min(32).max(128),
  info: z.record(z.string(), z.union([z.string().max(300), z.number(), z.boolean(), z.null()])).default({}),
});

/** Is there already a valid admin session for this device? */
export const adminStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdminGate } = await import("./admin.server");
    try { await requireAdminGate(context); return { unlocked: true }; } catch { return { unlocked: false }; }
  });

export const enterAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => deviceInput.extend({ password: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const deny = { ok: false as const };
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) return deny;
    const srv = await import("./admin.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip = srv.clientIp();
    const since = new Date(Date.now() - 15 * 60_000).toISOString();
    const { count, error: countError } = await supabaseAdmin.from("admin_login_attempts").select("id", { count: "exact", head: true }).eq("ok", false).gte("created_at", since).or(`user_id.eq.${context.userId},ip.eq.${ip}`);
    if (countError || (count ?? 0) >= 5) return deny;
    const good = srv.passwordMatches(data.password);
    await supabaseAdmin.from("admin_login_attempts").insert({ user_id: context.userId, ip, ok: good });
    if (!good) return deny;

    const hash = srv.hashDevice(data.deviceKey);
    const ua = (await import("@tanstack/react-start/server")).getRequestHeader("user-agent");
    const info = { ...data.info, ip };
    const { data: existing } = await supabaseAdmin.from("admin_devices").select("id,status").eq("device_hash", hash).maybeSingle();
    let status = existing?.status;
    if (existing) {
      await supabaseAdmin.from("admin_devices").update({ last_seen: new Date().toISOString(), ip, user_agent: ua ?? null, info }).eq("id", existing.id);
    } else {
      const { count: approved } = await supabaseAdmin.from("admin_devices").select("id", { count: "exact", head: true }).eq("status", "approved");
      status = (approved ?? 0) === 0 ? "approved" : "pending"; // first device bootstraps the owner
      await supabaseAdmin.from("admin_devices").insert({ user_id: context.userId, device_hash: hash, status, ip, user_agent: ua ?? null, info, decided_at: status === "approved" ? new Date().toISOString() : null });
    }
    if (status !== "approved") return deny;
    const s = await srv.adminSession();
    await s.update({ uid: context.userId, dh: hash });
    return { ok: true as const };
  });

export const leaveAdmin = createServerFn({ method: "POST" }).handler(async () => {
  const { adminSession } = await import("./admin.server");
  await (await adminSession()).clear();
  return { ok: true };
});

export const dashboardStats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdminGate } = await import("./admin.server");
    const db = await requireAdminGate(context);
    const today = dhakaDayStart().toISOString();
    const [users, ordersToday, completed, subs, pendingDep, depToday, manual] = await Promise.all([
      db.from("profiles").select("id", { count: "exact", head: true }),
      db.from("orders").select("id", { count: "exact", head: true }).gte("created_at", today),
      db.from("orders").select("price,refunded_amount,likes,updated_at,category_name").eq("status", "completed").limit(100000),
      db.from("auto_like_subscriptions").select("id", { count: "exact", head: true }).eq("status", "active"),
      db.from("deposits").select("amount").eq("status", "pending"),
      db.from("deposits").select("amount").eq("status", "approved").gte("created_at", today),
      db.from("orders").select("id", { count: "exact", head: true }).eq("status", "processing"),
    ]);
    const rows = completed.data ?? [];
    const isToday = (r: { updated_at: string }) => r.updated_at >= today;
    const sum = (a: { amount: number }[] | null) => (a ?? []).reduce((t, d) => t + Number(d.amount), 0);
    const [instToday, runsToday, runsAll, refunds, apis] = await Promise.all([
      db.from("orders").select("likes,delivered_likes").gte("updated_at", today).in("status", ["completed", "refunded"]).not("delivered_likes", "is", null).limit(100000),
      db.from("auto_like_runs").select("requested,delivered").gte("created_at", today).limit(100000),
      db.from("auto_like_runs").select("delivered").limit(100000),
      db.from("orders").select("refunded_amount").gte("updated_at", today).gt("refunded_amount", 0).limit(100000),
      db.from("like_apis").select("success_count,fail_count"),
    ]);
    const weekStart = new Date(dhakaDayStart().getTime() - 6 * 86400000).toISOString();
    const [weekOrders, tcpWeek, smsWeek] = await Promise.all([
      db.from("orders").select("price,refunded_amount,category_name,updated_at").eq("status", "completed").gte("updated_at", weekStart).limit(100000),
      db.from("tcp_orders").select("price,created_at,status").gte("created_at", weekStart).limit(100000),
      db.from("sms_messages").select("price,created_at,status").eq("status", "sent").gte("created_at", weekStart).limit(100000),
    ]);
    const dayKey = (iso: string) => new Date(new Date(iso).getTime() + 6 * 3600000).toISOString().slice(0, 10);
    const days: { day: string; total: number }[] = Array.from({ length: 7 }, (_, i) => ({ day: dayKey(new Date(dhakaDayStart().getTime() - (6 - i) * 86400000 + 3600000).toISOString()), total: 0 }));
    const breakdown: Record<string, number> = {};
    const add = (iso: string, amt: number, cat: string) => { const d = days.find((x) => x.day === dayKey(iso)); if (d) d.total += amt; breakdown[cat] = (breakdown[cat] ?? 0) + amt; };
    for (const o of weekOrders.data ?? []) add(o.updated_at, Number(o.price) - Number(o.refunded_amount), o.category_name || "FF ID Like");
    for (const t of tcpWeek.data ?? []) if (!["refunded", "charge_failed", "awaiting_charge"].includes(t.status)) add(t.created_at, Number(t.price), "TCP Bot");
    for (const m of smsWeek.data ?? []) add(m.created_at, Number(m.price), "Custom SMS");
    const instRows = (instToday.data ?? []).filter((r) => r.likes <= INSTANT_MAX_LIKES);
    const likesToday = instRows.reduce((t, r) => t + (r.delivered_likes ?? 0), 0) + (runsToday.data ?? []).reduce((t, r) => t + r.delivered, 0);
    const orderedToday = instRows.reduce((t, r) => t + r.likes, 0) + (runsToday.data ?? []).reduce((t, r) => t + r.requested, 0);
    const likeRows = rows.filter((r) => (!r.category_name || r.category_name === "FF ID Like") && r.likes <= INSTANT_MAX_LIKES);
    const okC = (apis.data ?? []).reduce((t, a) => t + a.success_count, 0), badC = (apis.data ?? []).reduce((t, a) => t + a.fail_count, 0);
    return {
      users: users.count ?? 0,
      ordersToday: ordersToday.count ?? 0,
      revenueToday: rows.filter(isToday).reduce((t, r) => t + Number(r.price) - Number(r.refunded_amount), 0),
      totalRevenue: rows.reduce((t, r) => t + Number(r.price) - Number(r.refunded_amount), 0),
      likesToday,
      orderedToday,
      likesAll: likeRows.reduce((t, r) => t + (r.likes || 0), 0) + (runsAll.data ?? []).reduce((t, r) => t + r.delivered, 0),
      activeAutoLikes: subs.count ?? 0,
      pendingFunds: sum(pendingDep.data),
      depositsToday: sum(depToday.data),
      pendingOrders: manual.count ?? 0,
      refundsToday: (refunds.data ?? []).reduce((t, r) => t + Number(r.refunded_amount), 0),
      apiSuccess: okC + badC ? Math.round((okC / (okC + badC)) * 100) : 0,
      week: days.map((d) => ({ day: d.day, total: Math.round(d.total * 100) / 100 })),
      breakdown: Object.entries(breakdown).map(([name, total]) => ({ name, total: Math.round(total * 100) / 100 })).sort((a, b) => b.total - a.total),
    };
  });

export const listDevices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdminGate } = await import("./admin.server");
    const db = await requireAdminGate(context);
    const { data } = await db.from("admin_devices").select("id,status,ip,user_agent,info,created_at,last_seen").neq("status", "declined").order("created_at", { ascending: false });
    return data ?? [];
  });

export const decideDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), action: z.enum(["approve", "decline", "remove"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireAdminGate } = await import("./admin.server");
    const db = await requireAdminGate(context);
    if (data.action === "approve") {
      // The database function locks the device table and enforces the 3-device cap atomically.
      const { error: approveError } = await db.rpc("approve_admin_device", { _id: data.id });
      if (approveError) throw new Error(approveError.message.includes("DEVICE_LIMIT") ? "3 devices already approved. Remove one first." : approveError.message);
    } else {
      const { error } = await db.from("admin_devices").update({ status: "declined", decided_at: new Date().toISOString() }).eq("id", data.id);
      if (error) throw new Error(error.message);
    }
    await db.from("admin_audit_log").insert({ admin_id: context.userId, action: "device_" + data.action, target: data.id });
    return { ok: true };
  });

export const listAutoLikes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdminGate } = await import("./admin.server");
    const db = await requireAdminGate(context);
    const { data } = await db.from("auto_like_subscriptions").select("*").order("created_at", { ascending: false }).limit(200);
    return data ?? [];
  });

export const setAutoLike = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), status: z.enum(["active", "paused", "cancelled"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireAdminGate } = await import("./admin.server");
    const db = await requireAdminGate(context);
    await db.from("auto_like_subscriptions").update({ status: data.status }).eq("id", data.id).in("status", ["active", "paused"]);
    return { ok: true };
  });

/** True when the signed-in user is the shop owner (checked on the server only). */
export const amIOwner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const srv = await import("./admin.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    return { owner: srv.ownerEmailOk(u?.user?.email) && !!u?.user?.email_confirmed_at };
  });


/** Password-free entry only for the owner's verified Gmail account. */
export const ownerEnter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => deviceInput.parse(d))
  .handler(async ({ data, context }) => {
    const deny = { ok: false as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const user = u?.user;
    const srv = await import("./admin.server");
    const gmailOk = srv.ownerEmailOk(user?.email) && !!user?.email_confirmed_at;
    if (!user || !gmailOk) return deny;
    await supabaseAdmin.from("user_roles").upsert({ user_id: context.userId, role: "admin" }, { onConflict: "user_id,role" });
    const hash = srv.hashDevice(data.deviceKey);
    const ip = srv.clientIp();
    const ua = (await import("@tanstack/react-start/server")).getRequestHeader("user-agent");
    const info = { ...data.info, ip, via: "owner-email" };
    const now = new Date().toISOString();
    const { data: existing } = await supabaseAdmin.from("admin_devices").select("id").eq("device_hash", hash).maybeSingle();
    if (existing) await supabaseAdmin.from("admin_devices").update({ status: "approved", last_seen: now, decided_at: now, ip, user_agent: ua ?? null, info }).eq("id", existing.id);
    else await supabaseAdmin.from("admin_devices").insert({ user_id: context.userId, device_hash: hash, status: "approved", ip, user_agent: ua ?? null, info, decided_at: now });
    const s = await srv.adminSession();
    await s.update({ uid: context.userId, dh: hash });
    return { ok: true as const };
  });

/** Admin: read-only counters for panel badges and service status lights. */
export const adminBadges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { requireAdminGate } = await import("./admin.server");
    const db = await requireAdminGate(context);
    const [dep, ord, sup, set] = await Promise.all([
      db.from("deposits").select("id", { count: "exact", head: true }).eq("status", "pending"),
      db.from("orders").select("id", { count: "exact", head: true }).eq("status", "processing"),
      db.from("support_threads").select("id", { count: "exact", head: true }).gt("admin_unread", 0),
      db.from("settings").select("key,value").in("key", ["auto_like_paused", "tg_bot_enabled", "site_down"]),
    ]);
    const v = new Map((set.data ?? []).map((r) => [r.key, r.value as unknown]));
    const on = (k: string, dflt: boolean) => { const x = v.get(k); if (typeof x === "boolean") return x; const o = (x as { on?: unknown } | null)?.on; return typeof o === "boolean" ? o : dflt; };
    return {
      deposits: dep.count ?? 0, orders: ord.count ?? 0, support: sup.count ?? 0,
      services: [
        { name: "Auto Like", ok: !on("auto_like_paused", false) },
        { name: "Telegram Bot", ok: on("tg_bot_enabled", true) },
        { name: "Website", ok: v.has("site_down") && v.get("site_down") !== true },
      ],
    };
  });
