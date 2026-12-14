import type { Coupon } from "./rules";

export async function findUsableCoupon(db: any, userId: string, code: string, amount: number) {
  const { data: c } = await db.from("deposit_coupons").select("*").ilike("code", code.trim()).maybeSingle();
  if (!c || !c.active || (c.expires_at && new Date(c.expires_at) <= new Date())) throw new Error("Invalid or expired coupon.");
  if (c.max_uses != null && c.used_count >= c.max_uses) throw new Error("This coupon is fully used.");
  if (amount < Number(c.min_deposit)) throw new Error(`Minimum deposit ৳${c.min_deposit} for this coupon.`);
  const { count } = await db.from("deposit_coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", c.id).eq("user_id", userId);
  if ((count ?? 0) >= c.per_user) throw new Error("You already used this coupon.");
  return c as Coupon & { id: string; code: string; title: string };
}

