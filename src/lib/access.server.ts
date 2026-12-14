import { isPaidUser } from "./paid-rules";

/** Server-side truth for the recharge gate; the browser only mirrors it for display. */
export async function accessFor(userId: string): Promise<{ paid: boolean; credit: boolean }> {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const [{ data: p }, { count }] = await Promise.all([
    db.from("profiles").select("balance,total_spend,telegram_id").eq("id", userId).maybeSingle(),
    db.from("deposits").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "approved"),
  ]);
  const { isCreditUser } = await import("./credit.server");
  return {
    paid: isPaidUser({ balance: p?.balance, total_spend: p?.total_spend, telegram_id: p?.telegram_id, approvedDeposits: count ?? 0 }),
    credit: await isCreditUser(userId),
  };
}
