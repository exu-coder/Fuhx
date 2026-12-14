// Server-only data for admin insight panels: banned users, API monitor, VIP leaderboard. Read-only; never moves money.
import { lockSecondsLeft, orderNet, periodStart, rankSpenders, type SpendPeriod, type SpendRow } from "./insights-rules";

type Db = typeof import("@/integrations/supabase/client.server")["supabaseAdmin"];
type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

const API_KEY_LOCK_MS = 60_000; // admit_api_request: 60+ calls in 30s locks the key 60s
const NOBAL_LOCK_MS = 5 * 60_000; // api-rules NO_BALANCE_LOCK_MS

/** Reads every page so the Data API's 1000-row cap never truncates totals. */
async function pageAll<T>(fetch: (from: number, to: number) => Page<T>, max = 30000): Promise<T[]> {
  const out: T[] = [];
  for (let off = 0; off < max; off += 1000) {
    const { data, error } = await fetch(off, off + 999);
    if (error) throw new Error("Could not read data");
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function emailsFor(db: Db, ids: string[]) {
  const map = new Map<string, string | null>();
  await Promise.all(ids.map(async (id) => {
    const { data } = await db.auth.admin.getUserById(id);
    map.set(id, data.user?.email ?? null);
  }));
  return map;
}

export async function bannedUsers(db: Db) {
  const { data: rows, error } = await db.from("profiles")
    .select("id,display_name,phone,support_pin,balance,bonus_balance,total_spend,telegram_id,avatar_url,created_at")
    .eq("banned", true).order("created_at", { ascending: false }).limit(500);
  if (error) throw new Error("Could not read banned users");
  const ids = (rows ?? []).map((r) => r.id);
  const { count: deviceOnly } = await db.from("banned_devices").select("device_id", { count: "exact", head: true }).is("user_id", null);
  if (!ids.length) return { users: [], deviceOnly: deviceOnly ?? 0 };
  const [devs, audits, alerts, emails] = await Promise.all([
    pageAll<{ user_id: string | null }>((a, b) => db.from("banned_devices").select("user_id").in("user_id", ids).range(a, b)),
    db.from("admin_audit_log").select("target,created_at").eq("action", "user_ban").in("target", ids).order("created_at", { ascending: false }).limit(1000),
    db.from("security_alerts").select("user_id,details,created_at").eq("kind", "auto_ban_abuse").in("user_id", ids).order("created_at", { ascending: false }).limit(1000),
    emailsFor(db, ids),
  ]);
  const devCount = new Map<string, number>();
  for (const d of devs) if (d.user_id) devCount.set(d.user_id, (devCount.get(d.user_id) ?? 0) + 1);
  const byAdmin = new Map<string, string>();
  for (const a of audits.data ?? []) if (a.target && !byAdmin.has(a.target)) byAdmin.set(a.target, a.created_at);
  const byAuto = new Map<string, { at: string; term: string }>();
  for (const a of alerts.data ?? []) {
    if (!a.user_id || byAuto.has(a.user_id)) continue;
    const d = (a.details ?? {}) as Record<string, unknown>;
    byAuto.set(a.user_id, { at: a.created_at, term: String(d["term"] ?? "") });
  }
  const { fbGetBalance } = await import("./firebase.server");
  const users = await Promise.all((rows ?? []).map(async (r) => {
    const auto = byAuto.get(r.id), manual = byAdmin.get(r.id);
    const useAuto = auto && (!manual || auto.at > manual);
    const balance = r.telegram_id ? Number(await fbGetBalance(r.telegram_id).catch(() => r.balance)) : Number(r.balance);
    return {
      id: r.id, name: r.display_name || "User", email: emails.get(r.id) ?? null, phone: r.phone, pin: r.support_pin,
      telegramId: r.telegram_id, avatar: r.avatar_url, joined: r.created_at,
      balance, bonus: Number(r.bonus_balance), spent: Number(r.total_spend),
      bannedAt: useAuto ? auto.at : manual ?? null,
      reason: useAuto ? `Chat auto-ban${auto.term ? ` (word: ${auto.term})` : ""}` : manual ? "Admin ban" : "পুরনো ban (কারণ log নেই)",
      devices: devCount.get(r.id) ?? 0,
    };
  }));
  users.sort((a, b) => (b.bannedAt ?? "").localeCompare(a.bannedAt ?? ""));
  return { users, deviceOnly: deviceOnly ?? 0 };
}

type KeyRow = { id: string; user_id: string; prefix: string; last4: string; created_at: string; revoked_at: string | null };

export async function apiUsers(db: Db) {
  const now = Date.now();
  const day = new Date(now - 86_400_000).toISOString();
  const keys = await pageAll<KeyRow>((a, b) => db.from("api_keys").select("id,user_id,prefix,last4,created_at,revoked_at").order("created_at", { ascending: false }).range(a, b));
  const ids = [...new Set(keys.map((k) => k.user_id))];
  if (!ids.length) return [];
  const [profiles, req24, apiOrders, keyLocks, nobalLocks, nobalFails] = await Promise.all([
    pageAll<{ id: string; display_name: string | null; support_pin: string; telegram_id: string | null; banned: boolean; avatar_url: string | null }>((a, b) =>
      db.from("profiles").select("id,display_name,support_pin,telegram_id,banned,avatar_url").in("id", ids).range(a, b)),
    pageAll<{ key_id: string }>((a, b) => db.from("api_requests").select("key_id").gte("created_at", day).range(a, b)),
    pageAll<{ user_id: string; price: number; refunded_amount: number; status: string; created_at: string }>((a, b) =>
      db.from("orders").select("user_id,price,refunded_amount,status,created_at").eq("source", "api").order("id").range(a, b)),
    db.from("tool_hits").select("actor,created_at").like("actor", "apilock:%").gte("created_at", new Date(now - API_KEY_LOCK_MS).toISOString()).limit(1000),
    db.from("tool_hits").select("actor,created_at").like("actor", "lock:nobal:%").gte("created_at", new Date(now - NOBAL_LOCK_MS).toISOString()).limit(1000),
    pageAll<{ actor: string }>((a, b) => db.from("tool_hits").select("actor").like("actor", "fail:nobal:%").gte("created_at", day).range(a, b)),
  ]);
  const activeKeys = keys.filter((k) => !k.revoked_at);
  const lastCall = new Map<string, string>();
  await Promise.all(activeKeys.map(async (k) => {
    const { data } = await db.from("api_requests").select("created_at").eq("key_id", k.id).order("created_at", { ascending: false }).limit(1);
    const at = data?.[0]?.created_at; if (at) lastCall.set(k.id, at);
  }));
  const keyUser = new Map(keys.map((k) => [k.id, k.user_id]));
  const calls24 = new Map<string, number>();
  for (const r of req24) { const u = keyUser.get(r.key_id); if (u) calls24.set(u, (calls24.get(u) ?? 0) + 1); }
  const fails24 = new Map<string, number>();
  for (const f of nobalFails) { const u = f.actor.slice("fail:nobal:".length); fails24.set(u, (fails24.get(u) ?? 0) + 1); }
  const ord = new Map<string, { total: number; spent: number; today: number; spentToday: number; last: string | null }>();
  for (const o of apiOrders) {
    const s = ord.get(o.user_id) ?? { total: 0, spent: 0, today: 0, spentToday: 0, last: null };
    const net = orderNet(o.price, o.refunded_amount, o.status);
    s.total++; s.spent += net;
    if (o.created_at >= day) { s.today++; s.spentToday += net; }
    if (!s.last || o.created_at > s.last) s.last = o.created_at;
    ord.set(o.user_id, s);
  }
  const lockAt = (rows: { actor: string; created_at: string }[] | null, actor: string) =>
    (rows ?? []).filter((r) => r.actor === actor).map((r) => r.created_at).sort().pop() ?? null;
  const prof = new Map(profiles.map((p) => [p.id, p]));
  return ids.map((uid) => {
    const p = prof.get(uid);
    const mine = keys.filter((k) => k.user_id === uid);
    const active = mine.find((k) => !k.revoked_at) ?? null;
    const o = ord.get(uid);
    const last = [active ? lastCall.get(active.id) : undefined, o?.last ?? undefined].filter(Boolean).sort().pop() ?? null;
    return {
      userId: uid, name: p?.display_name || "User", pin: p?.support_pin ?? "-", telegramId: p?.telegram_id ?? null,
      banned: !!p?.banned, avatar: p?.avatar_url ?? null,
      key: active ? `${active.prefix}…${active.last4}` : null, keyCreated: active?.created_at ?? null, keysMade: mine.length,
      calls24: calls24.get(uid) ?? 0, noBalance24: fails24.get(uid) ?? 0,
      orders: o?.total ?? 0, spent: Math.round((o?.spent ?? 0) * 100) / 100,
      orders24: o?.today ?? 0, spent24: Math.round((o?.spentToday ?? 0) * 100) / 100,
      lastActive: last,
      keyLockSec: active ? lockSecondsLeft(lockAt(keyLocks.data, `apilock:${active.id}`), API_KEY_LOCK_MS, now) : 0,
      noBalanceLockSec: lockSecondsLeft(lockAt(nobalLocks.data, `lock:nobal:${uid}`), NOBAL_LOCK_MS, now),
    };
  }).sort((a, b) => (b.lastActive ?? "").localeCompare(a.lastActive ?? ""));
}

export type ApiEvent = { at: string; kind: "call" | "order" | "nobal" | "lock" | "key" | "alert"; title: string; detail: string; tone: "ok" | "bad" | "warn" | "info" };

export async function apiUserActivity(db: Db, userId: string) {
  const { data: keys } = await db.from("api_keys").select("id,prefix,last4,created_at,revoked_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(100);
  const keyIds = (keys ?? []).map((k) => k.id);
  const label = new Map((keys ?? []).map((k) => [k.id, `${k.prefix}…${k.last4}`]));
  const actors = [`fail:nobal:${userId}`, `lock:nobal:${userId}`, ...keyIds.map((k) => `apilock:${k}`)];
  const [prof, au, calls, orders, hits, alerts] = await Promise.all([
    db.from("profiles").select("display_name,support_pin,telegram_id,banned,balance,bonus_balance,created_at").eq("id", userId).maybeSingle(),
    db.auth.admin.getUserById(userId),
    keyIds.length ? db.from("api_requests").select("key_id,created_at").in("key_id", keyIds).order("created_at", { ascending: false }).limit(300) : Promise.resolve({ data: [] as { key_id: string; created_at: string }[] }),
    db.from("orders").select("id,package_name,player_uid,nickname,likes,delivered_likes,price,refunded_amount,status,note,created_at").eq("user_id", userId).eq("source", "api").order("created_at", { ascending: false }).limit(200),
    db.from("tool_hits").select("actor,created_at").in("actor", actors).order("created_at", { ascending: false }).limit(200),
    db.from("security_alerts").select("kind,details,ip,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(50),
  ]);
  const ev: ApiEvent[] = [];
  for (const k of keys ?? []) {
    ev.push({ at: k.created_at, kind: "key", title: "API key created", detail: `${k.prefix}…${k.last4}`, tone: "info" });
    if (k.revoked_at) ev.push({ at: k.revoked_at, kind: "key", title: "API key revoked", detail: `${k.prefix}…${k.last4}`, tone: "warn" });
  }
  for (const c of calls.data ?? []) ev.push({ at: c.created_at, kind: "call", title: "API call", detail: `Key ${label.get(c.key_id) ?? "-"}`, tone: "info" });
  for (const o of orders.data ?? []) {
    const bad = o.status === "refunded" || o.status === "failed";
    ev.push({
      at: o.created_at, kind: "order", title: `Order #${o.id} · ${o.package_name}`,
      detail: `UID ${o.player_uid}${o.nickname ? ` (${o.nickname})` : ""} · ${o.delivered_likes ?? "-"}/${o.likes} likes · ৳${o.price}${Number(o.refunded_amount) > 0 ? ` · refunded ৳${o.refunded_amount}` : ""} · ${o.status}${o.note ? ` · ${o.note}` : ""}`,
      tone: bad ? "bad" : o.status === "completed" ? "ok" : "warn",
    });
  }
  for (const h of hits.data ?? []) {
    if (h.actor.startsWith("fail:nobal:")) ev.push({ at: h.created_at, kind: "nobal", title: "Call without balance", detail: "Insufficient balance — order rejected, nothing charged", tone: "warn" });
    else if (h.actor.startsWith("lock:nobal:")) ev.push({ at: h.created_at, kind: "lock", title: "Locked 5 min (no-balance spam)", detail: "10+ no-balance calls in 1 minute", tone: "bad" });
    else ev.push({ at: h.created_at, kind: "lock", title: "Key locked 60s (burst)", detail: `60+ calls in 30 seconds · key ${label.get(h.actor.slice(8)) ?? "-"}`, tone: "bad" });
  }
  for (const a of alerts.data ?? []) ev.push({ at: a.created_at, kind: "alert", title: `Security alert: ${a.kind}`, detail: `${a.ip ? `IP ${a.ip} · ` : ""}${JSON.stringify(a.details).slice(0, 200)}`, tone: "bad" });
  ev.sort((a, b) => b.at.localeCompare(a.at));
  const p = prof.data;
  const balance = p?.telegram_id
    ? Number(await (await import("./firebase.server")).fbGetBalance(p.telegram_id).catch(() => p.balance))
    : Number(p?.balance ?? 0);
  return {
    name: p?.display_name || "User", pin: p?.support_pin ?? "-", telegramId: p?.telegram_id ?? null, banned: !!p?.banned,
    email: au.data.user?.email ?? null, joined: p?.created_at ?? null, balance, bonus: Number(p?.bonus_balance ?? 0),
    keys: (keys ?? []).map((k) => ({ label: `${k.prefix}…${k.last4}`, created: k.created_at, revoked: k.revoked_at })),
    events: ev.slice(0, 500),
  };
}

export async function topSpenders(db: Db, period: SpendPeriod, limit: number) {
  const since = periodStart(period)?.toISOString() ?? null;
  const ranged = <T>(table: "orders" | "glory_orders" | "tcp_orders" | "sms_messages", cols: string) =>
    pageAll<T>((a, b) => { let q = db.from(table).select(cols).order("created_at").range(a, b); if (since) q = q.gte("created_at", since); return q as unknown as Page<T>; });
  const [orders, glory, tcp, sms] = await Promise.all([
    ranged<{ user_id: string; price: number; refunded_amount: number; status: string }>("orders", "user_id,price,refunded_amount,status"),
    ranged<{ user_id: string; paid: number; refunded: number; status: string }>("glory_orders", "user_id,paid,refunded,status"),
    ranged<{ user_id: string; price: number; status: string }>("tcp_orders", "user_id,price,status"),
    ranged<{ user_id: string; price: number; status: string }>("sms_messages", "user_id,price,status"),
  ]);
  const rows: SpendRow[] = [
    ...orders.map((o) => ({ user_id: o.user_id, amount: orderNet(o.price, o.refunded_amount, o.status) })),
    ...glory.map((g) => ({ user_id: g.user_id, amount: orderNet(g.paid, g.refunded, g.status) })),
    ...tcp.map((t) => ({ user_id: t.user_id, amount: t.status === "refunded" ? 0 : orderNet(t.price, 0, t.status) })),
    ...sms.map((s) => ({ user_id: s.user_id, amount: s.status === "sent" ? orderNet(s.price, 0, s.status) : 0 })),
  ];
  const ranked = rankSpenders(rows, limit);
  const ids = ranked.map((r) => r.userId);
  if (!ids.length) return { period, total: 0, buyers: 0, list: [] };
  const [{ data: profs }, { data: resellers }, emails] = await Promise.all([
    db.from("profiles").select("id,display_name,support_pin,telegram_id,avatar_url,banned,created_at,balance").in("id", ids),
    db.from("tcp_resellers").select("user_id").in("user_id", ids),
    emailsFor(db, ids),
  ]);
  const pm = new Map((profs ?? []).map((p) => [p.id, p]));
  const rs = new Set((resellers ?? []).map((r) => r.user_id));
  const all = rankSpenders(rows, Number.MAX_SAFE_INTEGER);
  return {
    period,
    total: Math.round(all.reduce((t, s) => t + s.spent, 0) * 100) / 100,
    buyers: all.length,
    list: ranked.map((r, i) => {
      const p = pm.get(r.userId);
      return {
        rank: i + 1, userId: r.userId, spent: r.spent, orders: r.orders,
        name: p?.display_name || "User", pin: p?.support_pin ?? "-", telegramId: p?.telegram_id ?? null,
        email: emails.get(r.userId) ?? null, avatar: p?.avatar_url ?? null, banned: !!p?.banned, joined: p?.created_at ?? null,
        reseller: rs.has(r.userId), webBalance: p?.telegram_id ? null : Number(p?.balance ?? 0),
      };
    }),
  };
}
