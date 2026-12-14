import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { hashApiKey, maskApiKey, newApiKey } from "./api-rules";

/** Authenticated personal key-panel state only; generic documentation is public separately. */
export const getApiDocs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { apiAccessFor, walletBalance, todayApiUsage } = await import("./api.server");
    const a = await apiAccessFor(context.userId);
    if (a.verifyPending || !a.eligible || a.banned)
      return { locked: true as const, recharged: a.recharged, remaining: a.remaining, progress: a.progress, verifyPending: a.verifyPending };
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const [{ data: key }, balance, usage] = await Promise.all([
      db.from("api_keys").select("last4,created_at,revoked_at").eq("user_id", context.userId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      walletBalance(context.userId, a.telegramId).catch(() => 0),
      todayApiUsage(context.userId),
    ]);
    return {
      locked: false as const, reseller: a.reseller, balance, usage,
      key: key ? { masked: maskApiKey(key.last4), created_at: key.created_at, revoked_at: key.revoked_at } : null,
    };
  });

async function requireEligible(userId: string) {
  const { apiAccessFor } = await import("./api.server");
  const a = await apiAccessFor(userId);
  if (a.verifyPending) throw new Error("Could not verify Telegram top-ups right now; try again in a moment");
  if (!a.eligible || a.banned) throw new Error("API access requires ৳200 lifetime recharge");
}

/** Creates or regenerates the key; the full key is returned exactly once, only its hash is stored. */
export const createApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireEligible(context.userId);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const key = newApiKey();
    const { data: id, error } = await db.rpc("swap_api_key", { _user: context.userId, _hash: await hashApiKey(key), _prefix: key.slice(0, 8), _last4: key.slice(-4) });
    if (error || !id) throw new Error("Could not create key");
    return { key, masked: maskApiKey(key.slice(-4)) };
  });

export const revokeApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { error } = await db.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("user_id", context.userId).is("revoked_at", null);
    if (error) throw new Error("Could not revoke key");
    return { ok: true };
  });
