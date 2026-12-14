import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
// Bangladesh has no DST, so a fixed +06:00 offset is exact.
const dhaka = (ymd: string) => new Date(`${ymd}T00:00:00+06:00`);
const round2 = (n: number) => Math.round(n * 100) / 100;

export type ReportRow = { date: string; source: string; name: string; amount: number; count: number };

/**
 * Admin revenue report for a date range (Dhaka time, inclusive).
 * Returns totals per source, a per-product breakdown and a per-day breakdown.
 */
export const revenueReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ from: z.string().regex(DAY), to: z.string().regex(DAY) }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireAdminGate } = await import("./admin.server");
    const db = await requireAdminGate(context);

    const start = dhaka(data.from).toISOString();
    const end = new Date(dhaka(data.to).getTime() + 86400000).toISOString();
    const dayOf = (iso: string) => new Date(new Date(iso).getTime() + 6 * 3600000).toISOString().slice(0, 10);

    const [orders, tcp, sms, deps] = await Promise.all([
      db.from("orders").select("price,refunded_amount,package_name,category_name,updated_at")
        .eq("status", "completed").gte("updated_at", start).lt("updated_at", end).limit(100000),
      db.from("tcp_orders").select("price,created_at,status,name")
        .gte("created_at", start).lt("created_at", end).limit(100000),
      db.from("sms_messages").select("price,created_at,status")
        .eq("status", "sent").gte("created_at", start).lt("created_at", end).limit(100000),
      db.from("deposits").select("amount,created_at,status")
        .eq("status", "approved").gte("created_at", start).lt("created_at", end).limit(100000),
    ]);

    const rows: ReportRow[] = [];
    for (const o of orders.data ?? []) {
      const amt = Number(o.price) - Number(o.refunded_amount ?? 0);
      rows.push({ date: dayOf(o.updated_at), source: "Like Orders", name: o.package_name || o.category_name || "FF ID Like", amount: amt, count: 1 });
    }
    for (const t of tcp.data ?? []) {
      if (["refunded", "charge_failed", "awaiting_charge"].includes(t.status)) continue;
      rows.push({ date: dayOf(t.created_at), source: "TCP Bot", name: t.name || "TCP Bot", amount: Number(t.price), count: 1 });
    }
    for (const m of sms.data ?? []) {
      rows.push({ date: dayOf(m.created_at), source: "Custom SMS", name: "SMS", amount: Number(m.price), count: 1 });
    }
    const depositTotal = (deps.data ?? []).reduce((t, d) => t + Number(d.amount), 0);

    const bySource: Record<string, { amount: number; count: number }> = {};
    const byName: Record<string, { source: string; amount: number; count: number }> = {};
    const byDay: Record<string, number> = {};
    for (const r of rows) {
      bySource[r.source] ??= { amount: 0, count: 0 };
      bySource[r.source]!.amount += r.amount;
      bySource[r.source]!.count += r.count;
      const key = `${r.source}|${r.name}`;
      byName[key] ??= { source: r.source, amount: 0, count: 0 };
      byName[key]!.amount += r.amount;
      byName[key]!.count += r.count;
      byDay[r.date] = (byDay[r.date] ?? 0) + r.amount;
    }

    const sales = rows.reduce((t, r) => t + r.amount, 0);
    return {
      from: data.from,
      to: data.to,
      totals: { sales: round2(sales), deposits: round2(depositTotal), orders: rows.length },
      sources: Object.entries(bySource).map(([name, v]) => ({ name, amount: round2(v.amount), count: v.count }))
        .sort((a, b) => b.amount - a.amount),
      products: Object.entries(byName).map(([k, v]) => ({ name: k.split("|")[1]!, source: v.source, amount: round2(v.amount), count: v.count }))
        .sort((a, b) => b.amount - a.amount),
      days: Object.entries(byDay).map(([day, amount]) => ({ day, amount: round2(amount) })).sort((a, b) => a.day.localeCompare(b.day)),
    };
  });
