import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const ping = z.object({
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/),
  path: z.string().max(300).transform((p) => (p.startsWith("/") ? p : "/").slice(0, 120)),
});

/** Guest heartbeat: one upsert per open tab per minute; display-only, never trusted for anything else. */
export const pingLive = createServerFn({ method: "POST" })
  .inputValidator((d) => ping.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("live_visitors").upsert({ visitor_id: data.visitorId, path: data.path, last_seen: new Date().toISOString() }, { onConflict: "visitor_id" });
    return { ok: true };
  });

/** Signed-in heartbeat: same row, tagged with the verified account so the admin sees who is online. */
export const pingLiveUser = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => ping.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("live_visitors").upsert({ visitor_id: data.visitorId, user_id: context.userId, path: data.path, last_seen: new Date().toISOString() }, { onConflict: "visitor_id" });
    return { ok: true };
  });

export type LivePerson = { user_id: string | null; name: string; pin: string; path: string; last_seen: string };

/** Admin: visitors seen in the last 2 minutes and lifetime paid users. */
export const liveStats = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await (await import("./admin.server")).requireAdminGate(context);
    const { data, error } = await db.rpc("admin_live_stats", { _window_seconds: 120 });
    if (error) throw new Error("Live stats unavailable");
    const r = (data ?? {}) as { live?: number; live_signed_in?: number; paid?: number; people?: LivePerson[] };
    return { live: Number(r.live ?? 0), signedIn: Number(r.live_signed_in ?? 0), paid: Number(r.paid ?? 0), people: r.people ?? [] };
  });
