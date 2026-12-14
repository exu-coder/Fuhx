import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const id = z.string().uuid();
type Conn = { id: string; requester: string; addressee: string; status: string; created_at: string; last_at: string };
import { DAILY_DM_LIMIT, dhakaDayStart } from "./rules";

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}
async function names(db: Awaited<ReturnType<typeof admin>>, ids: string[]) {
  if (!ids.length) return new Map<string, { name: string; avatar: string | null; chat_id: string | null }>();
  const { data } = await db.from("profiles").select("id,display_name,avatar_url,chat_id").in("id", [...new Set(ids)]);
  return new Map((data ?? []).map((p) => [p.id, { name: p.display_name || "Player", avatar: p.avatar_url, chat_id: p.chat_id }]));
}
async function mine(db: Awaited<ReturnType<typeof admin>>, connId: string, me: string) {
  const { data } = await db.from("chat_connections").select("*").eq("id", connId).maybeSingle();
  if (!data || (data.requester !== me && data.addressee !== me)) throw new Error("Chat not found");
  return data as Conn;
}

export const addChat = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ chatId: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{20}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    if (await (await import("./alerts.server")).isBanned(context.userId)) throw new Error("Your account is suspended");
    const { data: peer } = await db.from("profiles").select("id").eq("chat_id", data.chatId).maybeSingle();
    if (!peer) throw new Error("No user with this Chat ID");
    if (peer.id === context.userId) throw new Error("That is your own Chat ID");
    const { data: rows } = await db.from("chat_connections").select("*")
      .or(`and(requester.eq.${context.userId},addressee.eq.${peer.id}),and(requester.eq.${peer.id},addressee.eq.${context.userId})`);
    const ex = rows?.[0] as Conn | undefined;
    const now = new Date().toISOString();
    if (ex?.status === "accepted") throw new Error("Already connected");
    if (ex?.status === "pending") throw new Error("Request already pending");
    if (ex) await db.from("chat_connections").update({ requester: context.userId, addressee: peer.id, status: "pending", updated_at: now, last_at: now }).eq("id", ex.id);
    else await db.from("chat_connections").insert({ requester: context.userId, addressee: peer.id });
    return { ok: true };
  });

export const respondChat = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id, accept: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const c = await mine(db, data.id, context.userId);
    if (c.addressee !== context.userId || c.status !== "pending") throw new Error("Request not available");
    await db.from("chat_connections").update({ status: data.accept ? "accepted" : "declined", updated_at: new Date().toISOString() }).eq("id", c.id);
    return { ok: true };
  });

export const revokeChat = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const c = await mine(db, data.id, context.userId);
    await db.from("chat_connections").update({ status: "revoked", updated_at: new Date().toISOString() }).eq("id", c.id);
    return { ok: true };
  });

export const sendDirect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id, body: z.string().trim().min(1).max(1000) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { isBanned } = await import("./alerts.server");
    if (await isBanned(context.userId)) throw new Error("Your account is suspended");
    const c = await mine(db, data.id, context.userId);
    if (c.status !== "accepted") throw new Error("Not connected");
    { const rl = await import("./rate-limit.server");
      if (await rl.burstLimit(`dm:${context.userId}`, 1, 3_000, 3_000)) throw new Error("একটু ধীরে পাঠান — ৩ সেকেন্ডে ১টি মেসেজ।"); }
    await (await import("./ban.server")).enforceCleanChat(context.userId, data.body);
    const { count } = await db.from("direct_messages").select("id", { count: "exact", head: true })
      .eq("connection_id", c.id).eq("sender", context.userId).gte("created_at", dhakaDayStart().toISOString());
    if ((count ?? 0) >= DAILY_DM_LIMIT) throw new Error(`Daily limit reached: ${DAILY_DM_LIMIT} messages per chat per day`);
    await db.from("direct_messages").insert({ connection_id: c.id, sender: context.userId, body: data.body });
    await db.from("chat_connections").update({ last_at: new Date().toISOString() }).eq("id", c.id);
    return { ok: true };
  });

export const myChats = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const me = context.userId;
    const { data } = await db.from("chat_connections").select("*").or(`requester.eq.${me},addressee.eq.${me}`)
      .in("status", ["pending", "accepted"]).order("last_at", { ascending: false }).limit(100);
    const rows = (data ?? []) as Conn[];
    const peers = await names(db, rows.map((r) => (r.requester === me ? r.addressee : r.requester)));
    return rows.map((r) => {
      const pid = r.requester === me ? r.addressee : r.requester;
      const p = peers.get(pid);
      return { id: r.id, status: r.status, incoming: r.addressee === me, peerName: p?.name ?? "Player", peerAvatar: p?.avatar ?? null, last_at: r.last_at };
    });
  });

export const adminAllChats = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await (await import("./admin.server")).requireAdminGate(context);
    const { data } = await db.from("chat_connections").select("*").order("last_at", { ascending: false }).limit(200);
    const rows = (data ?? []) as Conn[];
    const ids = rows.map((r) => r.id);
    const counts = new Map<string, number>();
    if (ids.length) {
      const { data: m } = await db.from("direct_messages").select("connection_id").in("connection_id", ids).limit(5000);
      for (const x of m ?? []) counts.set(x.connection_id, (counts.get(x.connection_id) ?? 0) + 1);
    }
    const ppl = await names(db, rows.flatMap((r) => [r.requester, r.addressee]));
    const who = (u: string) => ({ id: u, ...(ppl.get(u) ?? { name: "Player", avatar: null, chat_id: null }) });
    return rows.map((r) => ({ ...r, a: who(r.requester), b: who(r.addressee), count: counts.get(r.id) ?? 0 }));
  });

export const adminChatMessages = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await (await import("./admin.server")).requireAdminGate(context);
    const { data: m } = await db.from("direct_messages").select("id,sender,body,created_at").eq("connection_id", data.id).order("id").limit(500);
    return m ?? [];
  });
