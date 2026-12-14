import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { requireAdminGate } from "./admin.server";

async function balanceOf(userId: string, tg: string | null, wallet: number) {
  if (!tg) return wallet;
  const { fbGetBalance } = await import("./firebase.server");
  return await fbGetBalance(tg).catch(() => null);
}

/** Admin: every credit (baki) account with live balance and total dues. */
export const getCreditBook = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = await requireAdminGate(context);
  const { data: rows } = await db.from("credit_accounts").select("user_id,enabled,note,created_at").order("created_at", { ascending: false });
  const ids = (rows ?? []).map((r) => r.user_id);
  const { data: profs } = ids.length ? await db.from("profiles").select("id,display_name,support_pin,balance,telegram_id").in("id", ids) : { data: [] };
  const map = new Map((profs ?? []).map((p) => [p.id, p]));
  const accounts = await Promise.all((rows ?? []).map(async (r) => {
    const p = map.get(r.user_id);
    const balance = p ? await balanceOf(r.user_id, p.telegram_id, Number(p.balance)) : null;
    return { user_id: r.user_id, enabled: r.enabled, since: r.created_at, name: p?.display_name ?? "", pin: p?.support_pin ?? "", telegram: !!p?.telegram_id, balance };
  }));
  const due = accounts.reduce((s, a) => s + (a.balance != null && a.balance < 0 ? -a.balance : 0), 0);
  return { accounts, totalDue: Math.round(due * 100) / 100 };
});

/** Admin: add/enable/disable an account for baki by Support PIN. */
export const setCreditByPin = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ pin: z.string().trim().regex(/^\d{4,8}$/), enabled: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await requireAdminGate(context);
    const { data: p } = await db.from("profiles").select("id").eq("support_pin", data.pin).maybeSingle();
    if (!p) throw new Error("এই Support PIN-এ কোনো user নেই");
    const { error } = await db.from("credit_accounts").upsert({ user_id: p.id, enabled: data.enabled, updated_at: new Date().toISOString() });
    if (error) throw new Error("Update failed");
    await db.from("credit_ledger").insert({ user_id: p.id, kind: data.enabled ? "enabled" : "disabled", amount: 0, note: data.enabled ? "বাকির সুবিধা চালু" : "বাকির সুবিধা বন্ধ", admin_id: context.userId });
    await db.from("admin_audit_log").insert({ admin_id: context.userId, action: "credit_toggle", target: p.id, details: { enabled: data.enabled } as never });
    return { ok: true };
  });

/** Admin: full statement — purchases, deposits/add money and owner entries, newest first. */
export const getCreditStatement = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await requireAdminGate(context);
    const { data: acc } = await db.from("credit_accounts").select("created_at").eq("user_id", data.userId).maybeSingle();
    if (!acc) throw new Error("Not a baki account");
    const since = acc.created_at;
    const [{ data: orders }, { data: deps }, { data: intents }, { data: led }, { data: p }] = await Promise.all([
      db.from("orders").select("id,package_name,likes,price,refunded_amount,status,player_uid,nickname,source,created_at").eq("user_id", data.userId).gte("created_at", since).order("created_at", { ascending: false }).limit(1000),
      db.from("deposits").select("id,amount,method,status,created_at").eq("user_id", data.userId).eq("status", "approved").gte("created_at", since).limit(500),
      db.from("payment_intents").select("id,amount,kind,status,paid_at,created_at").eq("user_id", data.userId).eq("kind", "deposit").eq("status", "paid").gte("created_at", since).limit(500),
      db.from("credit_ledger").select("id,kind,amount,balance_after,note,created_at").eq("user_id", data.userId).order("created_at", { ascending: false }).limit(500),
      db.from("profiles").select("display_name,support_pin,balance,telegram_id").eq("id", data.userId).maybeSingle(),
    ]);
    type Row = { key: string; at: string; type: "buy" | "add" | "payment" | "charge" | "info"; title: string; detail: string; amount: number };
    const rows: Row[] = [];
    for (const o of orders ?? []) {
      const net = Math.round((Number(o.price) - Number(o.refunded_amount || 0)) * 100) / 100;
      rows.push({ key: `o${o.id}`, at: o.created_at, type: "buy", title: `#${o.id} ${o.package_name}`, detail: `UID ${o.player_uid}${o.nickname ? ` · ${o.nickname}` : ""} · ${o.status}${Number(o.refunded_amount) > 0 ? ` · ফেরত ৳${o.refunded_amount}` : ""}${o.source === "api" ? " · API" : ""}`, amount: -net });
    }
    for (const d of deps ?? []) rows.push({ key: `d${d.id}`, at: d.created_at, type: "add", title: "Add Money", detail: d.method, amount: Number(d.amount) });
    for (const i of intents ?? []) rows.push({ key: `i${i.id}`, at: i.paid_at ?? i.created_at, type: "add", title: "Add Money (NagorikPay)", detail: "Auto", amount: Number(i.amount) });
    for (const l of led ?? []) rows.push({ key: `l${l.id}`, at: l.created_at, type: l.kind === "payment" ? "payment" : l.kind === "charge" ? "charge" : "info", title: l.kind === "payment" ? "বাকি পরিশোধ (হিসাব কমানো)" : l.kind === "charge" ? "বাকি যোগ (মাইনাস)" : l.note, detail: l.kind === "payment" || l.kind === "charge" ? `${l.note}${l.balance_after != null ? ` · পরে ব্যালেন্স ৳${l.balance_after}` : ""}` : "", amount: Number(l.amount) });
    rows.sort((a, b) => b.at.localeCompare(a.at));
    const bought = rows.filter((r) => r.type === "buy").reduce((s, r) => s - r.amount, 0);
    const paid = rows.filter((r) => r.type === "add" || r.type === "payment").reduce((s, r) => s + r.amount, 0);
    const balance = p ? await balanceOf(data.userId, p.telegram_id, Number(p.balance)) : null;
    return { name: p?.display_name ?? "", pin: p?.support_pin ?? "", balance, bought: Math.round(bought * 100) / 100, paid: Math.round(paid * 100) / 100, rows };
  });

/** Admin: record cash received (raises balance) or add dues (lowers balance). */
export const recordCreditEntry = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), kind: z.enum(["payment", "charge"]), amount: z.number().positive().max(100000), note: z.string().trim().max(200).default("") }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await requireAdminGate(context);
    const { data: acc } = await db.from("credit_accounts").select("user_id").eq("user_id", data.userId).maybeSingle();
    if (!acc) throw new Error("Not a baki account");
    const { adjustUserBalance } = await import("./money.server");
    const signed = data.kind === "payment" ? data.amount : -data.amount;
    const r = await adjustUserBalance(data.userId, signed, `Baki khata: ${data.kind} ${data.note}`.trim(), context.userId, "admin-panel");
    await db.from("credit_ledger").insert({ user_id: data.userId, kind: data.kind, amount: signed, balance_after: r.balance, note: data.note, admin_id: context.userId });
    return { balance: r.balance };
  });
