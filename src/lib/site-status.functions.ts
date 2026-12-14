import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Public: is the site in "fake dead domain" mode? Missing setting = down (owner asked to keep it down). */
// Shares one cached settings read with the geo check, so most visits skip the database entirely.
export const getSiteDown = createServerFn({ method: "GET" }).handler(async () => {
  const { gateSettings } = await import("./gate-settings.server");
  return { down: (await gateSettings()).down };
});

export const setSiteDown = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ down: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const srv = await import("./admin.server");
    const db = await srv.requireAdminGate(context as never);
    await db.from("settings").upsert({ key: "site_down", value: data.down });
    (await import("./gate-settings.server")).clearGateCache();
    await db.from("admin_audit_log").insert({ admin_id: (context as { userId: string }).userId, action: "site_down", target: "settings", details: data as never, ip: srv.clientIp() });
    return { ok: true };
  });

const GEO_KEYS = { bdOnly: "geo_bd_only", vpnBlock: "geo_vpn_block" } as const;

export const getGeoSettings = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const srv = await import("./admin.server");
    const db = await srv.requireAdminGate(context as never);
    const { data } = await db.from("settings").select("key,value").in("key", Object.values(GEO_KEYS));
    const m = new Map((data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]));
    return { bdOnly: m.get(GEO_KEYS.bdOnly) === true, vpnBlock: m.get(GEO_KEYS.vpnBlock) === true };
  });

export const setGeoSetting = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ which: z.enum(["bdOnly", "vpnBlock"]), on: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const srv = await import("./admin.server");
    const db = await srv.requireAdminGate(context as never);
    await db.from("settings").upsert({ key: GEO_KEYS[data.which], value: data.on });
    await db.from("admin_audit_log").insert({ admin_id: (context as { userId: string }).userId, action: "geo_setting", target: "settings", details: data as never, ip: srv.clientIp() });
    (await import("./geo-settings.server")).clearGeoCache();
    return { ok: true };
  });
