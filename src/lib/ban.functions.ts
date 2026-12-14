import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ipFromHeaders, countryFromHeaders } from "./edge-headers";
import { DEFAULT_BAN_REDIRECT, DEVICE_RE, isValidRedirect } from "./ban-rules";

const device = z.string().regex(DEVICE_RE);
async function db() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin as any; }
async function redirectUrl(d: any) {
  const { data } = await d.from("settings").select("value").eq("key", "ban_redirect_url").maybeSingle();
  return typeof data?.value === "string" && isValidRedirect(data.value) ? data.value : DEFAULT_BAN_REDIRECT;
}

/** Public: is this browser locked? Only an exact random device id can match. */
export const checkDeviceBan = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ deviceId: device }).parse(d))
  .handler(async ({ data }) => {
    const d = await db();
    const { data: row, error } = await d.from("banned_devices").select("device_id").eq("device_id", data.deviceId).maybeSingle();
    // A lookup failure must not unlock a banned browser; the client keeps its saved lock.
    if (error) throw new Error("ban check unavailable");
    return { banned: !!row, redirect: row ? await redirectUrl(d) : null };
  });

/** Signed in: remember this browser; a banned account locks it, a locked browser bans the account using it. */
export const registerDevice = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ deviceId: device, model: z.string().max(80).optional(), platform: z.string().max(40).optional(), device: z.string().trim().max(1500).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const d = await db();
    const { applyBan } = await import("./ban.server");
    const { getRequest } = await import("@tanstack/react-start/server");
    let ua = "", ip: string | null = null, country: string | null = null;
    try { const h = getRequest().headers; ua = (h.get("user-agent") ?? "").slice(0, 400); ip = ipFromHeaders(h); country = countryFromHeaders(h); } catch { /* none */ }
    const { parseDevice } = await import("./device-info");
    const info = parseDevice(ua, { model: data.model, platform: data.platform });
    await d.from("user_devices").upsert({ user_id: context.userId, device_id: data.deviceId, last_seen: new Date().toISOString(), ...info, ip, country, user_agent: ua || null, ...(data.device ? { details: data.device } : {}) }, { onConflict: "user_id,device_id" });
    const { data: p } = await d.from("profiles").select("banned").eq("id", context.userId).maybeSingle();
    let banned = !!p?.banned;
    if (!banned) {
      const { data: row } = await d.from("banned_devices").select("device_id").eq("device_id", data.deviceId).maybeSingle();
      const { data: isAdmin } = await d.rpc("has_role", { _user_id: context.userId, _role: "admin" });
      if (row && !isAdmin) { banned = true; (await import("./alerts.server")).logAlert(context.userId, "ban_evasion", { device: data.deviceId }); }
    }
    if (banned) await applyBan(context.userId, true, data.deviceId);
    return { banned, redirect: banned ? await redirectUrl(d) : null };
  });

export const getBanRedirect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const d = await (await import("./admin.server")).requireAdminGate(context);
    return { url: await redirectUrl(d) };
  });

export const saveBanRedirect = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ url: z.string().trim().max(300).refine(isValidRedirect, "Enter a full https:// link") }).parse(d))
  .handler(async ({ data, context }) => {
    const srv = await import("./admin.server");
    const d = await srv.requireAdminGate(context);
    await d.from("settings").upsert({ key: "ban_redirect_url", value: data.url });
    await d.from("admin_audit_log").insert({ admin_id: context.userId, action: "ban_redirect", target: "settings", details: data as never, ip: srv.clientIp() });
    return { ok: true };
  });

/** Admin: profile card for a live-chat customer. */
export const adminChatUser = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const d = await (await import("./admin.server")).requireAdminGate(context);
    const { data: p } = await d.from("profiles").select("id,display_name,avatar_url,support_pin,balance,banned,created_at,telegram_id,phone").eq("id", data.userId).maybeSingle();
    if (!p) return null;
    const { data: u } = await d.auth.admin.getUserById(data.userId);
    const { count } = await d.from("orders").select("id", { count: "exact", head: true }).eq("user_id", data.userId);
    const balance = p.telegram_id ? await (await import("./firebase.server")).fbGetBalance(p.telegram_id).catch(() => Number(p.balance)) : Number(p.balance);
    return { ...p, balance, email: u?.user?.email ?? null, orders: count ?? 0 };
  });
