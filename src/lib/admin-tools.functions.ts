import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Ctx = { supabase: any; userId: string };
type Srv = typeof import("./admin.server");
async function gate(context: Ctx, srv: Srv) {
  const db = await srv.requireAdminGate(context);
  const ip = srv.clientIp();
  const audit = (action: string, target: string, details: Record<string, unknown> = {}) =>
    db.from("admin_audit_log").insert({ admin_id: context.userId, action, target, details: details as never, ip });
  return { db, ip, audit };
}

export const searchUsers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ q: z.string().trim().max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    const q = data.q.replace(/[,()%*]/g, "");
    let ids: string[] = [];
    if (q) {
      // Player UID: match both instant orders and auto-like memberships. A membership
      // UID is not always in orders (e.g. merged packages), so check both tables.
      if (/^\d{5,16}$/.test(q)) {
        const [byOrder, bySub] = await Promise.all([
          db.from("orders").select("user_id").eq("player_uid", q).limit(20),
          db.from("auto_like_subscriptions").select("user_id").eq("player_uid", q).limit(20),
        ]);
        ids = [...(byOrder.data ?? []).map((o) => o.user_id), ...(bySub.data ?? []).map((s) => s.user_id)];
      }
      if (q.includes("@")) {
        const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
        ids.push(...(list?.users ?? []).filter((u) => u.email?.toLowerCase().includes(q.toLowerCase())).map((u) => u.id));
      }
    }
    let query = db.from("profiles").select("id,display_name,phone,support_pin,balance,bonus_balance,total_spend,ref_code,ref_earned,telegram_id,chat_id,avatar_url,banned,created_at").order("created_at", { ascending: false }).limit(50);
    if (q) {
      const ors = [`display_name.ilike.%${q}%`, `phone.ilike.%${q}%`, `support_pin.eq.${q}`, `telegram_id.eq.${q}`, `ref_code.ilike.%${q}%`, `chat_id.ilike.%${q}%`];
      if (ids.length) ors.push(`id.in.(${[...new Set(ids)].join(",")})`);
      if (/^[0-9a-f-]{36}$/.test(q)) ors.push(`id.eq.${q}`);
      query = query.or(ors.join(","));
    }
    const { data: rows } = await query;
    return Promise.all((rows ?? []).map(async (r) => {
      const { data: u } = await db.auth.admin.getUserById(r.id);
      // Telegram-linked users keep their real balance in Firebase, not profiles.balance.
      const balance = r.telegram_id ? await (await import("./firebase.server")).fbGetBalance(r.telegram_id).catch(() => Number(r.balance)) : Number(r.balance);
      return { ...r, balance, email: u.user?.email ?? "", last_sign_in: u.user?.last_sign_in_at ?? null };
    }));
  });

export const adjustBalance = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), amount: z.number().min(-100000).max(100000).refine((v) => v !== 0), reason: z.string().trim().min(3).max(200), target: z.enum(["main", "bonus"]).default("main") }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, ip } = await gate(context, await import("./admin.server"));
    void db;
    const money = await import("./money.server");
    const r = data.target === "bonus"
      ? await money.adjustUserBonus(data.userId, data.amount, data.reason, context.userId, ip)
      : await money.adjustUserBalance(data.userId, data.amount, data.reason, context.userId, ip);
    return { balance: Number(r.balance ?? 0), target: r.target, message: r.message };
  });

export const setBanned = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), banned: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    if (data.userId === context.userId) throw new Error("You cannot ban yourself");
    await (await import("./ban.server")).applyBan(data.userId, data.banned);
    await audit(data.banned ? "user_ban" : "user_unban", data.userId);
    return { ok: true };
  });

export const searchOrders = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ q: z.string().trim().max(60).default(""), status: z.string().max(20).default(""), from: z.string().max(10).default(""), to: z.string().max(10).default("") }).parse(d))
  .handler(async ({ data, context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    let q = db.from("orders").select("id,user_id,package_name,category_name,likes,delivered_likes,price,refunded_amount,player_uid,nickname,status,note,created_at").order("created_at", { ascending: false }).limit(100);
    if (data.status) q = q.eq("status", data.status);
    if (data.from) q = q.gte("created_at", new Date(Date.parse(data.from + "T00:00:00+06:00")).toISOString());
    if (data.to) q = q.lt("created_at", new Date(Date.parse(data.to + "T00:00:00+06:00") + 86400_000).toISOString());
    const s = data.q.replace(/[,()%*]/g, "");
    if (s) q = /^\d+$/.test(s) ? q.or(`player_uid.eq.${s},id.eq.${s.length < 12 ? s : 0}`) : q.or(`package_name.ilike.%${s}%,category_name.ilike.%${s}%,nickname.ilike.%${s}%`);
    return (await q).data ?? [];
  });

export const refundOrder = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int().positive() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, ip } = await gate(context, await import("./admin.server"));
    const { canAdminRefund } = await import("./rules");
    const { data: o } = await db.from("orders").select("status,delivered_likes,price,refunded_amount").eq("id", data.id).maybeSingle();
    if (!o || !canAdminRefund(o)) throw new Error("Only failed orders with no delivered likes can be refunded");
    const r = await (await import("./money.server")).refundWholeOrder(data.id, context.userId, ip);
    if (!r.ok) throw new Error(r.message);
    return { refunded: r.amount, message: r.message };
  });

export const autoLikeRuns = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    return (await db.from("auto_like_runs").select("*").eq("subscription_id", data.id).order("created_at", { ascending: false }).limit(60)).data ?? [];
  });

export const autoLikeAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), action: z.enum(["send", "add", "refund"]), likes: z.number().int().min(-100000).max(100000).default(0) }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, ip, audit } = await gate(context, await import("./admin.server"));
    if (data.action === "send") {
      const { sendAutoLikeBatch } = await import("./orders.server");
      const r = await sendAutoLikeBatch(data.id, "manual");
      await audit("autolike_send", data.id, { delivered: r.delivered });
      return { message: r.queued ? `Queued · ${r.left} likes left` : "Package is not active" };
    }
    if (data.action === "add") {
      const { data: s } = await db.from("auto_like_subscriptions").select("likes_left,likes_total,status").eq("id", data.id).single();
      if (!s) throw new Error("Not found");
      const left = Math.max(0, s.likes_left + data.likes);
      await db.from("auto_like_subscriptions").update({ likes_left: left, likes_total: Math.max(0, s.likes_total + data.likes), status: left > 0 && s.status === "completed" ? "active" : left === 0 ? "completed" : s.status }).eq("id", data.id);
      await audit("autolike_adjust", data.id, { likes: data.likes });
      return { message: `${left} likes left` };
    }
    await (await import("./money.server")).logRefund("confirm", "admin", null, null, 0, `Package ${data.id}`);
    const r = await (await import("./money.server")).refundSubscription(data.id, context.userId, ip);
    return { message: r.message };
  });

export const testLikeApi = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), uid: z.string().regex(/^\d{5,16}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const { data: api } = await db.from("like_apis").select("id").eq("id", data.id).single();
    if (!api) throw new Error("API not found");
    const { enqueueLikeJob } = await import("./like-queue.server");
    const job = await enqueueLikeJob({ key: `test:${crypto.randomUUID()}`, kind: "test", uid: data.uid, likes: 200, source: "test", targetApi: data.id });
    await audit("api_test_queued", data.id, { job });
    return { status: 202, delivered: 0, job, body: `Queued test: ${job}` };
  });

export const getLikeQueue = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await gate(context, await import('./admin.server'));
    const { data, error } = await db.from('like_delivery_queue')
      .select('id,kind,uid,requested,status,attempt,started_at,created_at,result')
      .order('seq', { ascending: false }).limit(100);
    if (error) throw new Error('Could not read delivery queue');
    return data ?? [];
  });

export const resolveLikeQueue = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), delivered: z.number().int().min(0).max(1000000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { audit } = await gate(context, await import('./admin.server'));
    const { queueRpc, wakeLikeQueue } = await import('./like-queue.server');
    await queueRpc('resolve_uncertain_like_job', { _job: data.id, _delivered: data.delivered });
    await audit('queue_delivery_verified', data.id, { delivered: data.delivered });
    await wakeLikeQueue();
    return { message: 'Delivery verified; queue resumed' };
  });

export const auditLog = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await gate(context, await import("./admin.server"));
  return (await db.from("admin_audit_log").select("*").order("created_at", { ascending: false }).limit(100)).data ?? [];
});

export const saveAnnouncement = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ text: z.string().trim().max(300), active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    await db.from("settings").upsert({ key: "announcement", value: data });
    await audit("announcement", "settings", data);
    return { ok: true };
  });

const popupBase = z.object({ active: z.boolean(), image_url: z.string().trim().max(400000).refine((u) => !u || u === "none" || /^(https:\/\/|\/)/.test(u) || /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(u), "Image must be https or an uploaded photo"), title: z.string().trim().max(120), text: z.string().trim().max(600), btn_text: z.string().trim().max(40), btn_url: z.string().trim().max(500).refine((u) => !u || /^(https:\/\/|\/)/.test(u), "Link must be https or /path"), version: z.number().int().min(1) });
const popupSchema = popupBase.extend({ ends_at: z.string().datetime().optional(), after: popupBase.optional() });
export type WelcomePopup = z.infer<typeof popupSchema>;

export const saveWelcomePopup = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => popupSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    await db.from("settings").upsert({ key: "welcome_popup", value: data });
    await audit("welcome_popup", "settings", data);
    return { ok: true };
  });

/** Public: every visitor sees the admin-set entry popup. Only the popup setting is returned. */
let popCache: { at: number; v: WelcomePopup | null } | null = null;
export const getWelcomePopup = createServerFn({ method: "GET" })
  .handler(async () => {
    if (popCache && Date.now() - popCache.at < 30_000) return popCache.v;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { pickPopup } = await import("./popup-rules");
      const v = (await supabaseAdmin.from("settings").select("value").eq("key", "welcome_popup").abortSignal(AbortSignal.timeout(800)).maybeSingle()).data?.value as WelcomePopup | undefined;
      const shown = pickPopup(v);
      popCache = { at: Date.now(), v: shown ? { active: shown.active, image_url: shown.image_url, title: shown.title, text: shown.text, btn_text: shown.btn_text, btn_url: shown.btn_url, version: shown.version } : null };
      return popCache.v;
    } catch { return popCache?.v ?? null; }
  });

const csvCell = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const exportCsv = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ kind: z.enum(["orders", "deposits"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const cols = data.kind === "orders"
      ? ["id", "created_at", "status", "package_name", "category_name", "player_uid", "nickname", "likes", "delivered_likes", "price", "refunded_amount", "note"]
      : ["id", "created_at", "status", "method", "amount", "trx_id", "user_id"];
    const { data: rows } = await db.from(data.kind).select(cols.join(",")).order("created_at", { ascending: false }).limit(10000);
    await audit("csv_export", data.kind);
    return [cols.join(","), ...((rows ?? []) as unknown as Record<string, unknown>[]).map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n");
  });

/** Force Like: run a batch for every active package now. "missed" only targets UIDs that got 0 likes today. */
export const forceLike = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ mode: z.enum(["all", "missed"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const { quotaDay: dhakaDate, isMissedToday } = await import("./rules");
    const { sendAutoLikeBatch } = await import("./orders.server");
    const today = dhakaDate();
    const { data: subs } = await db.from("auto_like_subscriptions").select("id").eq("status", "active").gt("likes_left", 0).limit(40);
    let ids = (subs ?? []).map((s) => s.id);
    let skipped = 0;
    if (data.mode === "missed" && ids.length) {
      const { data: runs } = await db.from("auto_like_runs").select("subscription_id,delivered").eq("run_date", today).in("subscription_id", ids);
      const got = new Map<string, number>();
      for (const r of runs ?? []) got.set(r.subscription_id, (got.get(r.subscription_id) ?? 0) + r.delivered);
      const before = ids.length;
      ids = ids.filter((id) => isMissedToday(got.get(id) ?? 0));
      skipped = before - ids.length;
    }
    let queued = 0;
    for (const id of ids) {
      const r = await sendAutoLikeBatch(id, "manual", false);
      if (r.queued) queued++;
    }
    if (queued) { const { wakeLikeQueue } = await import("./like-queue.server"); await wakeLikeQueue(); }
    await audit("force_like", data.mode, { queued, skipped });
    return { message: `Queued ${queued} packages · ${skipped} skipped` };
  });

/** Reset Today Likes: lets today's daily job run again for packages that already ran today. */
export const resetTodayLikes = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ confirm: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const { quotaDay: dhakaDate } = await import("./rules");
    const today = dhakaDate();
    const { count } = await db.from("auto_like_subscriptions").select("id", { count: "exact", head: true }).eq("last_run_date", today);
    if (!data.confirm) return { message: `${count ?? 0} packages locked today`, count: count ?? 0 };
    await db.from("auto_like_subscriptions").update({ last_run_date: null }).eq("last_run_date", today);
    await audit("reset_today_likes", today, { count });
    return { message: `Unlocked ${count ?? 0} packages`, count: count ?? 0 };
  });

/** Force Transfer: move the round-robin pointer to the next or previous API (quota untouched). */
export const forceTransferApi = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dir: z.union([z.literal(1), z.literal(-1)]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const { queueRpc, wakeLikeQueue } = await import("./like-queue.server");
    const pair = Number(await queueRpc("shift_like_queue_pair", { _dir: data.dir }));
    if (pair < 0) throw new Error("No active API");
    await audit("api_transfer", String(pair), { dir: data.dir });
    await wakeLikeQueue();
    return { message: `Active pair: ${pair * 2 + 1}, ${pair * 2 + 2}` };
  });

/** Like API pool — server-only. URLs never leave the server; the panel gets domain-only masks. */
export const listLikeApis = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await gate(context, await import("./admin.server"));
  const { maskApiUrl } = await import("./rules");
  const [{ data: apis }, { data: st }] = await Promise.all([
    db.from("like_apis").select("*").order("queue_position"),
    db.from("like_api_state").select("active_pair,next_member").eq("id", 1).maybeSingle(),
  ]);
  const nextPosition = (st?.active_pair ?? 0) * 2 + (st?.next_member ?? 0) + 1;
  const currentId = apis?.find(a => a.queue_position === nextPosition)?.id ?? null;
  return (apis ?? []).map((a) => ({
    id: a.id, name: a.name, position: a.queue_position, masked: maskApiUrl(a.url), daily_limit: a.daily_limit, used_today: a.used_today, used_total: a.used_total,
    delivered_today: a.delivered_today, success_count: a.success_count, fail_count: a.fail_count, last_error: a.last_error,
    quota_mode: a.quota_mode, active: a.active, current: a.id === currentId, consecutive_fails: a.consecutive_fails,
    cooldown_until: a.cooldown_until && Date.parse(a.cooldown_until) > Date.now() ? a.cooldown_until : null,
  }));
});

const apiUrl = z.string().trim().max(1000).regex(/^https?:\/\//);
export const saveLikeApi = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    id: z.string().uuid().optional(), name: z.string().trim().min(1).max(60), url: z.union([apiUrl, z.literal("")]),
    daily_limit: z.number().int().min(0).max(10_000_000).nullable(), quota_mode: z.enum(["daily", "fixed"]).default("daily"),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const row: Record<string, unknown> = { name: data.name, daily_limit: data.daily_limit, quota_mode: data.quota_mode };
    if (data.url) row["url"] = data.url; // blank URL on edit keeps the current one
    if (data.id) {
      const { error } = await db.from("like_apis").update(row as never).eq("id", data.id);
      if (error) throw new Error("Could not update API");
    } else {
      if (!data.url) throw new Error("URL is required");
      const { error } = await db.from("like_apis").insert(row as never);
      if (error) throw new Error("Could not add API");
    }
    await audit(data.id ? "api_edit" : "api_add", data.id ?? data.name, { urlChanged: !!data.url });
    return { ok: true };
  });

export const likeApiAction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), action: z.enum(["enable", "disable", "reset", "delete"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const q = db.from("like_apis");
    const { error } = data.action === "delete" ? await q.delete().eq("id", data.id)
      : data.action === "reset" ? await q.update({ used_today: 0, used_total: 0, delivered_today: 0, consecutive_fails: 0, cooldown_until: null }).eq("id", data.id)
      : await q.update({ active: data.action === "enable" }).eq("id", data.id);
    if (error) throw new Error("Action failed");
    await audit(`api_${data.action}`, data.id);
    return { ok: true };
  });

/** Maintenance Mode: blocks new orders server-side with a custom message. */
export const getMaintenance = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { db } = await gate(context, await import("./admin.server"));
  const { data } = await db.from("settings").select("value").eq("key", "maintenance").maybeSingle();
  const v = (data?.value ?? {}) as { on?: boolean; message?: string };
  return { on: !!v.on, message: v.message ?? "" };
});
export const setMaintenance = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ on: z.boolean(), message: z.string().trim().max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    await db.from("settings").upsert({ key: "maintenance", value: data as never });
    await audit("maintenance", data.on ? "on" : "off", { message: data.message });
    return { ok: true };
  });

export const listSecurityAlerts = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    const { data } = await db.from("security_alerts").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(100);
    const rows = data ?? [];
    const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))] as string[];
    const { data: profs } = ids.length ? await db.from("profiles").select("id,display_name,phone,avatar_url,balance,banned").in("id", ids) : { data: [] };
    const emails = new Map<string, string>();
    for (const id of ids) { const { data: u } = await db.auth.admin.getUserById(id); if (u?.user?.email) emails.set(id, u.user.email); }
    const pm = new Map((profs ?? []).map((p) => [p.id, p]));
    return rows.map((r) => ({ ...r, profile: r.user_id ? pm.get(r.user_id) ?? null : null, email: r.user_id ? emails.get(r.user_id) ?? null : null }));
  });

export const dismissSecurityAlert = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    await db.from("security_alerts").update({ status: "dismissed" }).eq("id", data.id);
    await audit("alert_dismiss", String(data.id));
    return { ok: true };
  });

/** Customer 360: one card with money, orders and devices. */
export const customer360 = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    const id = data.userId;
    const [deps, orders, recent, tcp, devs, rate] = await Promise.all([
      db.from("deposits").select("amount").eq("user_id", id).eq("status", "approved").limit(10000),
      db.from("orders").select("id", { count: "exact", head: true }).eq("user_id", id).eq("status", "completed"),
      db.from("orders").select("id,package_name,player_uid,price,status,created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(5),
      db.from("tcp_orders").select("id", { count: "exact", head: true }).eq("user_id", id),
      db.from("user_devices").select("device_id,model,platform,browser,ip,country,last_seen,details").eq("user_id", id).order("last_seen", { ascending: false }).limit(5),
      db.from("tcp_resellers").select("like_rate").eq("user_id", id).maybeSingle(),
    ]);
    const { data: paid } = await db.from("payment_intents").select("amount").eq("user_id", id).eq("status", "paid").eq("kind", "deposit").limit(10000);
    const [subs, glory, depList, acts, credit, role, prof, au] = await Promise.all([
      db.from("auto_like_subscriptions").select("id,package_name,player_uid,nickname,status,days_left,days_total,likes_left,likes_total,created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(10),
      db.from("glory_orders").select("id,credits,price,status,created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(5),
      db.from("payment_intents").select("amount,kind,status,transaction_id,created_at").eq("user_id", id).eq("status", "paid").order("created_at", { ascending: false }).limit(5),
      db.from("user_activity").select("kind,ok,created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(8),
      db.from("credit_accounts").select("enabled").eq("user_id", id).maybeSingle(),
      db.from("user_roles").select("role").eq("user_id", id),
      db.from("profiles").select("referred_by").eq("id", id).maybeSingle(),
      db.auth.admin.getUserById(id),
    ]);
    const refBy = prof.data?.referred_by ? (await db.from("profiles").select("display_name,support_pin").eq("id", prof.data.referred_by).maybeSingle()).data : null;
    const sum = (a: { amount: number }[] | null) => (a ?? []).reduce((t, r) => t + Number(r.amount), 0);
    return {
      deposited: Math.round((sum(deps.data) + sum(paid)) * 100) / 100,
      completedOrders: orders.count ?? 0,
      tcpOrders: tcp.count ?? 0,
      recent: recent.data ?? [],
      devices: devs.data ?? [],
      email: au.data.user?.email ?? null,
      reseller: rate.data ? { likeRate: rate.data.like_rate } : null,
      emailVerified: !!au.data.user?.email_confirmed_at,
      roles: (role.data ?? []).map((r) => r.role as string),
      credit: credit.data ? !!credit.data.enabled : null,
      referredBy: refBy ? `${refBy.display_name ?? "User"} (PIN ${refBy.support_pin})` : null,
      subs: subs.data ?? [],
      glory: glory.data ?? [],
      payments: depList.data ?? [],
      activity: acts.data ?? [],
    };
  });

/** Checkouts still pending: the owner can ask the provider to re-verify. Never credits without provider confirmation. */
export const pendingPayments = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    const since = new Date(Date.now() - 3 * 86400000).toISOString();
    const { data } = await db.from("payment_intents").select("id,user_id,kind,amount,created_at,payment_url").eq("status", "pending").not("payment_url", "is", null).gte("created_at", since).order("created_at", { ascending: false }).limit(50);
    const ids = [...new Set((data ?? []).map((r) => r.user_id))];
    const { data: ps } = ids.length ? await db.from("profiles").select("id,display_name,support_pin").in("id", ids) : { data: [] };
    const pm = new Map((ps ?? []).map((p) => [p.id, p]));
    return (data ?? []).map((r) => ({ id: r.id, kind: r.kind, amount: Number(r.amount), created_at: r.created_at, name: pm.get(r.user_id)?.display_name ?? "User", pin: pm.get(r.user_id)?.support_pin ?? "" }));
  });

export const reverifyPayment = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid(), transaction: z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    const { data: it } = await db.from("payment_intents").select("user_id,payment_url,status").eq("id", data.id).maybeSingle();
    if (!it) throw new Error("Not found");
    if (it.status !== "pending") return { status: it.status as string };
    const { confirmGatewayPayment } = await import("./gateway.server");
    const { transactionCandidates } = await import("./payment-rules");
    const cands = [...(data.transaction ? [data.transaction] : []), ...(it.payment_url ? transactionCandidates(it.payment_url) : [])];
    for (const c of cands) {
      try { const r = await confirmGatewayPayment(c, it.user_id); if (r.status === "paid") { await audit("payment_reverify", data.id, { result: "paid" }); return { status: "paid" }; } } catch { /* try next */ }
    }
    await audit("payment_reverify", data.id, { result: "pending" });
    return { status: "pending" };
  });

export const getServicePause = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    const [{ data: s }, { data: sms }] = await Promise.all([
      db.from("settings").select("value").eq("key", "service_pause").maybeSingle(),
      db.from("sms_config").select("maintenance").eq("id", 1).maybeSingle(),
    ]);
    const v = (s?.value ?? {}) as Record<string, boolean>;
    return { likes: !!v["likes"], tcp: !!v["tcp"], sms: !!sms?.maintenance };
  });

export const setServicePause = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ service: z.enum(["likes", "tcp", "sms"]), paused: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    if (data.service === "sms") await db.from("sms_config").update({ maintenance: data.paused, updated_at: new Date().toISOString() }).eq("id", 1);
    else {
      const { data: s } = await db.from("settings").select("value").eq("key", "service_pause").maybeSingle();
      await db.from("settings").upsert({ key: "service_pause", value: { ...((s?.value ?? {}) as object), [data.service]: data.paused } });
    }
    await audit("service_pause", data.service, { paused: data.paused });
    return { ok: true };
  });

export const listAuthEvents = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const srv = await import("./admin.server");
    const { db } = await gate(context as Ctx, srv);
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const { data } = await db.from("auth_events").select("id,kind,ok,email,detail,created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(500);
    const rows = data ?? [];
    const stats: Record<string, { ok: number; fail: number }> = {};
    for (const r of rows) { const x = (stats[r.kind] ??= { ok: 0, fail: 0 }); if (r.ok) x.ok++; else x.fail++; }
    return { stats, recent: rows.slice(0, 100) };
  });

export const uidLookup = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ uid: z.string().trim().regex(/^\d{5,16}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    await gate(context, await import("./admin.server"));
    const money = await import("./money.server");
    const info = await money.uidOverview(data.uid);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const ids = [...new Set([...info.packages.map((p) => p.user_id), ...info.orders.map((o) => o.user_id)])];
    const { data: profs } = ids.length ? await db.from("profiles").select("id,display_name,support_pin,telegram_id,balance").in("id", ids) : { data: [] };
    const { data: res } = ids.length ? await db.from("tcp_resellers").select("user_id").in("user_id", ids) : { data: [] };
    const fb = await import("./firebase.server");
    const owners = await Promise.all((profs ?? []).map(async (p) => ({ id: p.id, name: p.display_name, pin: p.support_pin, telegram: !!p.telegram_id,
      balance: p.telegram_id ? await fb.fbGetBalance(p.telegram_id).catch(() => null) : Number(p.balance), reseller: (res ?? []).some((r) => r.user_id === p.id) })));
    return { ...info, owners };
  });

export const refundUidPackage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { ip } = await gate(context, await import("./admin.server"));
    await (await import("./money.server")).logRefund("confirm", "admin", null, null, 0, `Package ${data.id}`);
    const r = await (await import("./money.server")).refundSubscription(data.id, context.userId, ip);
    return { ok: r.ok, amount: r.amount, message: r.message };
  });

/** Website one-click controls: Telegram bot on/off, instant like limit reset, refund funnel. */
export const getBotControls = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const [{ data: s }, { data: lim }, { data: ev }] = await Promise.all([
      db.from("settings").select("value").eq("key", "tg_bot_enabled").maybeSingle(),
      db.from("settings").select("value").eq("key", "like_limit_hit").maybeSingle(),
      db.from("refund_events").select("id,created_at,stage,source,uid,amount,detail").gte("created_at", since).order("created_at", { ascending: false }).limit(2000),
    ]);
    const counts = { preview: 0, confirm: 0, success: 0, failure: 0 } as Record<string, number>; let refunded = 0;
    for (const e of ev ?? []) { counts[e.stage] = (counts[e.stage] ?? 0) + 1; if (e.stage === "success") refunded += Number(e.amount); }
    return { botEnabled: s?.value !== false, limitDay: ((lim?.value as { day?: string } | null)?.day) ?? null, counts, refunded: Math.round(refunded * 100) / 100, recent: (ev ?? []).slice(0, 30) };
  });

export const setBotEnabled = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ on: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    await db.from("settings").upsert({ key: "tg_bot_enabled", value: data.on as never }, { onConflict: "key" });
    await audit("tg_bot_enabled", "settings", { on: data.on });
    return { ok: true };
  });

export const resetInstantLimit = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { db, audit } = await gate(context, await import("./admin.server"));
    await db.from("settings").delete().eq("key", "like_limit_hit");
    await audit("instant_limit_reset", "settings", {});
    return { ok: true };
  });

export const listUserActivity = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ q: z.string().trim().max(60).default("") }).parse(d))
  .handler(async ({ data, context }) => {
    const { db } = await gate(context, await import("./admin.server"));
    let ids: string[] | null = null;
    const q = data.q.replace(/[,()%*]/g, "");
    if (q) {
      const { data: p } = await db.from("profiles").select("id").or(`display_name.ilike.%${q}%,phone.ilike.%${q}%,support_pin.eq.${q}`).limit(50);
      ids = (p ?? []).map((r) => r.id);
      if (!ids.length) return [];
    }
    let query = db.from("user_activity").select("id,user_id,kind,ok,detail,created_at").order("created_at", { ascending: false }).limit(200);
    if (ids) query = query.in("user_id", ids);
    const { data: rows } = await query;
    const uids = [...new Set((rows ?? []).map((r) => r.user_id))];
    const { data: profs } = uids.length ? await db.from("profiles").select("id,display_name,support_pin").in("id", uids) : { data: [] };
    const map = new Map((profs ?? []).map((p) => [p.id, p]));
    return (rows ?? []).map((r) => ({ ...r, detail: r.detail as Record<string, string | number | null>, name: map.get(r.user_id)?.display_name ?? "", pin: map.get(r.user_id)?.support_pin ?? "" }));
  });
