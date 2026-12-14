/** Accounts that may buy below zero balance: owner-selected "baki" (credit) accounts and admin-role accounts (unlimited). Mirrors SQL can_overdraw. */
const db = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

export async function isCreditUser(userId: string): Promise<boolean> {
  const d = await db();
  const [{ data, error }, role] = await Promise.all([
    d.from("credit_accounts").select("enabled").eq("user_id", userId).maybeSingle(),
    d.from("user_roles").select("id").eq("user_id", userId).eq("role", "admin").maybeSingle(),
  ]);
  if (!role.error && role.data) return true;
  if (error) return false;
  return !!data?.enabled;
}

/** Admin-role accounts have unlimited balance on every service (owner instruction). */
export async function isUnlimitedAdmin(userId: string): Promise<boolean> {
  const { data, error } = await (await db()).from("user_roles").select("id").eq("user_id", userId).eq("role", "admin").maybeSingle();
  return !error && !!data;
}
