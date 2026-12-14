import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isSupportOpen } from "@/lib/rules";

const body = z.string().trim().min(1).max(1000);

export const startSupport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    device: z.string().trim().max(1500),
  }).parse(d))
  .handler(async ({ data, context }) => {
    if (!isSupportOpen()) throw new Error("OFFLINE");
    { const rl = await import("./rate-limit.server");
      if (await rl.burstLimit(`supmsg:${context.userId}`, 1, 3_000, 3_000)) throw new Error("একটু ধীরে পাঠান — ৩ সেকেন্ডে ১টি মেসেজ।"); }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { clientIp } = await import("./admin.server");
    const { data: p } = await supabaseAdmin.from("profiles").select("display_name,phone").eq("id", context.userId).maybeSingle();
    const email = (context.claims as { email?: string } | undefined)?.email ?? "";
    const name = (p?.display_name || email.split("@")[0] || "Player").slice(0, 60);
    const { data: t, error } = await supabaseAdmin.from("support_threads")
      .upsert({ user_id: context.userId, name, phone: p?.phone || email || "-", device: data.device, ip: clientIp() }, { onConflict: "user_id" })
      .select("id").single();
    if (error) throw new Error("Could not start chat");
    return { id: t.id };
  });

export const sendSupport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ body, device: z.string().trim().max(1500).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    if (!isSupportOpen()) throw new Error("OFFLINE");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: t } = await supabaseAdmin.from("support_threads").select("id,admin_unread").eq("user_id", context.userId).maybeSingle();
    if (!t) throw new Error("Start the chat first");
    await (await import("./ban.server")).enforceCleanChat(context.userId, data.body);
    await supabaseAdmin.from("support_messages").insert({ thread_id: t.id, user_id: context.userId, body: data.body });
    await supabaseAdmin.from("support_threads").update({ admin_unread: t.admin_unread + 1, last_at: new Date().toISOString(), status: "open", ...(data.device ? { device: data.device, ip: (await import("./admin.server")).clientIp() } : {}) }).eq("id", t.id);
    const { data: th } = await supabaseAdmin.from("support_threads").select("name").eq("id", t.id).maybeSingle();
    await (await import("./tg-log.server")).tgLog("New Support Message", { From: th?.name ?? "-", Message: data.body.slice(0, 500), Unread: t.admin_unread + 1, Reply: "Tap Reply below or Admin Panel > Support & Chat" }, context.userId, [[{ text: "Reply", callback_data: `rp:${context.userId}` }]]).catch(() => undefined);
    return { ok: true };
  });

export const markSupportRead = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("support_threads").update({ user_unread: 0 }).eq("user_id", context.userId);
    return { ok: true };
  });

export const adminReplySupport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ threadId: z.string().uuid(), body: z.string().trim().max(1000), imageUrl: z.string().max(400_000).regex(/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/).optional() }).refine((x) => x.body || x.imageUrl, "Empty message").parse(d))
  .handler(async ({ data, context }) => {
    const srv = await import("./admin.server");
    const db = await srv.requireAdminGate(context);
    const { data: t } = await db.from("support_threads").select("id,user_id,user_unread").eq("id", data.threadId).single();
    if (!t) throw new Error("Chat not found");
    await db.from("support_messages").insert({ thread_id: t.id, user_id: t.user_id, from_admin: true, body: data.body || "[Photo]", image_url: data.imageUrl ?? null });
    await db.from("support_threads").update({ user_unread: t.user_unread + 1, admin_unread: 0, last_at: new Date().toISOString() }).eq("id", t.id);
    return { ok: true };
  });

export const adminReadSupport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ threadId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await (await import("./admin.server")).requireAdminGate(context);
    await db.from("support_threads").update({ admin_unread: 0 }).eq("id", data.threadId);
    return { ok: true };
  });

/** Start or continue a conversation with any user (found by PIN, Gmail, name, UID...) from the admin panel. */
export const adminMessageUser = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), body }).parse(d))
  .handler(async ({ data, context }) => {
    await (await import("./admin.server")).requireAdminGate(context);
    return (await import("./support.server")).adminMessageUser(data.userId, data.body, null, "web", context.userId);
  });
