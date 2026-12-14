import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Owner-only raw editor for every row in `settings`, so any site switch/text can be changed without code. */
export const listAllSettings = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const srv = await import("./admin.server");
    const db = await srv.requireAdminGate(context as never);
    const { data, error } = await db.from("settings").select("key,value").order("key");
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: { key: string; value: unknown }) => ({ key: r.key, value: JSON.stringify(r.value ?? null, null, 2) }));
  });

export const saveAnySetting = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ key: z.string().regex(/^[a-z0-9_.-]{1,64}$/i), value: z.string().max(50_000) }).parse(d))
  .handler(async ({ data, context }) => {
    const srv = await import("./admin.server");
    const db = await srv.requireAdminGate(context as never);
    let value: unknown;
    try { value = JSON.parse(data.value); } catch { throw new Error("Value must be valid JSON (text needs \"quotes\")"); }
    const { error } = await db.from("settings").upsert({ key: data.key, value: value as never }, { onConflict: "key" });
    if (error) throw new Error(error.message);
    await db.from("admin_audit_log").insert({ admin_id: (context as { userId: string }).userId, action: "setting_edit", target: data.key, details: { key: data.key } as never, ip: srv.clientIp() });
    return { ok: true };
  });
