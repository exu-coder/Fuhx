import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { couponBonus } from "./rules";

const PUB = "id,code,title,bonus_type,bonus_value,max_bonus,min_deposit,expires_at,balance_target";

async function offersOn(db: any) {
  const { data } = await db.from("settings").select("value").eq("key", "deposit_offers_visible").maybeSingle();
  return data?.value !== false;
}

/** Public offers for the Add Money page (empty when the owner hid the section). */
export const listOffers = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async () => {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  if (!(await offersOn(db))) return { visible: false, offers: [] as any[] };
  const now = new Date().toISOString();
  const { data } = await db.from("deposit_coupons").select(PUB + ",max_uses,used_count").eq("active", true).eq("is_public", true)
    .or(`expires_at.is.null,expires_at.gt.${now}`).order("created_at", { ascending: false }).limit(12);
  const offers = (data ?? []).filter((c: any) => c.max_uses == null || c.used_count < c.max_uses).map(({ max_uses, used_count, ...c }: any) => c);
  return { visible: true, offers };
});

export const verifyCoupon = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ code: z.string().trim().min(2).max(40), amount: z.number().min(10).max(50000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { findUsableCoupon } = await import("./coupons.server");
    const g = await import("./guard.server");
    if ((await g.recentAlertCount(context.userId, "coupon_fail", g.COUPON_FAIL_WINDOW_MIN)) >= g.COUPON_FAIL_LIMIT)
      throw new Error("Too many wrong coupon tries. Please wait 10 minutes.");
    try {
      const c = await findUsableCoupon(db, context.userId, data.code, data.amount);
      return { code: c.code, title: c.title, bonus: couponBonus(c, data.amount), target: ((c as any).balance_target === "real" ? "real" : "bonus") as "real" | "bonus" };
    } catch (e) {
      const { logAlert } = await import("./alerts.server");
      await logAlert(context.userId, "coupon_fail", { code: data.code.slice(0, 40) });
      throw e;
    }
  });

// ---------- Admin ----------
async function admin(context: any) {
  const srv = await import("./admin.server");
  return srv.requireAdminGate(context);
}

export const adminCoupons = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = await admin(context);
  const [{ data }, visible] = await Promise.all([db.from("deposit_coupons").select("*").order("created_at", { ascending: false }), offersOn(db)]);
  return { coupons: data ?? [], visible };
});

const couponInput = z.object({
  id: z.string().uuid().optional(),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/),
  title: z.string().trim().max(80),
  bonus_type: z.enum(["percent", "fixed"]),
  bonus_value: z.number().positive().max(100000),
  max_bonus: z.number().positive().nullable(),
  min_deposit: z.number().min(0),
  max_uses: z.number().int().positive().nullable(),
  per_user: z.number().int().min(1).max(100),
  is_public: z.boolean(),
  balance_target: z.enum(["bonus", "real"]).default("bonus"),
  active: z.boolean(),
  expires_at: z.string().datetime().nullable(),
});

export const saveCoupon = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => couponInput.parse(d)).handler(async ({ data, context }) => {
    const db = await admin(context);
    const { id, ...row } = data;
    const { error } = id ? await db.from("deposit_coupons").update(row).eq("id", id) : await db.from("deposit_coupons").insert(row);
    if (error) throw new Error(error.code === "23505" ? "Code already exists." : "Could not save coupon.");
    return { ok: true };
  });

export const deleteCoupon = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d)).handler(async ({ data, context }) => {
    const db = await admin(context);
    await db.from("deposit_coupons").delete().eq("id", data.id);
    return { ok: true };
  });

export const setOffersVisible = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ visible: z.boolean() }).parse(d)).handler(async ({ data, context }) => {
    const db = await admin(context);
    await db.from("settings").upsert({ key: "deposit_offers_visible", value: data.visible });
    return { ok: true };
  });
