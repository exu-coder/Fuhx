import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Saves the profile photo only after a server-verified Turnstile check; once every 3 days (SQL-enforced). */
export const saveAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ token: z.string().min(1).max(2048), url: z.string().max(60000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { verifyTurnstile } = await import("./turnstile.server");
    const { getRequestHeader } = await import("@tanstack/react-start/server");
    const { ipFromHeaders } = await import("./edge-headers");
    const v = await verifyTurnstile(data.token, "avatar", ipFromHeaders({ get: (n) => getRequestHeader(n) ?? null }) ?? undefined);
    if (!v.ok) return v;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r, error } = await supabaseAdmin.rpc("set_avatar_for" as never, { _uid: context.userId, _url: data.url } as never);
    if (error) return { ok: false as const, error: "Could not update photo" };
    const res = String(r);
    if (res === "invalid") return { ok: false as const, error: "ছবিটি সঠিক নয়।" };
    if (res.startsWith("wait:")) {
      const at = new Date(res.slice(5)).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" });
      return { ok: false as const, error: `৩ দিনে একবার ছবি বদলানো যায়। আবার পারবেন: ${at}` };
    }
    return { ok: true as const };
  });
