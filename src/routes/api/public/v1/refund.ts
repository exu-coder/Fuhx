import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { API_KEY_RE, API_RATE_PER_MIN, hashApiKey } from "@/lib/api-rules";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type" };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });
const q = z.object({ key: z.string().trim().regex(API_KEY_RE), uid: z.string().trim().regex(/^\d{5,16}$/), preview: z.enum(["0", "1"]).optional() });

/**
 * Refund the undelivered likes of the key owner's own auto-like packages for one UID.
 * Amount = price the owner paid * likes_left / likes_total. Only the caller's packages are touched.
 */
async function handle(params: Record<string, string>) {
  const { siteIsDown } = await import("@/lib/guard.server");
  if (await siteIsDown()) return json(503, { status: 0, error: "maintenance", message: "Service temporarily unavailable" });
  if (!params["key"]) return json(401, { status: 0, error: "invalid_key", message: "API key required" });
  const p = q.safeParse(params);
  if (!p.success) {
    const bad = p.error.issues[0]?.path[0];
    return bad === "key" ? json(401, { status: 0, error: "invalid_key", message: "Invalid API key" }) : json(400, { status: 0, error: "invalid_request", message: `Invalid ${String(bad ?? "request")}` });
  }
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: k } = await db.from("api_keys").select("id,user_id").eq("key_hash", await hashApiKey(p.data.key)).is("revoked_at", null).maybeSingle();
  if (!k) return json(401, { status: 0, error: "invalid_key", message: "Unknown or revoked API key" });
  const { data: admitted, error: ae } = await db.rpc("admit_api_request", { _key: k.id });
  if (ae || admitted === null) return json(503, { status: 0, error: "server_error", message: "Temporary error; try again in a moment" });
  if (admitted < 0) return json(401, { status: 0, error: "invalid_key", message: "Unknown or revoked API key" });
  if (admitted > API_RATE_PER_MIN) return json(429, { status: 0, error: "rate_limited", message: admitted > 61 ? "Rate limit: 60+ requests in 30 seconds. Key locked for 60 seconds." : "Max 60 requests per minute", retry_after: 60 });
  const { data: prof } = await db.from("profiles").select("banned").eq("id", k.user_id).maybeSingle();
  if (!prof || prof.banned) return json(403, { status: 0, error: "account_unavailable", message: "Account not allowed to use the API" });

  const money = await import("@/lib/money.server");
  const info = await money.uidOverview(p.data.uid, k.user_id);
  const open = info.packages.filter((x) => x.refundable);
  if (!open.length) return json(404, { status: 0, error: "nothing_to_refund", message: "No active auto-like package with likes left for this UID", uid: p.data.uid });
  await money.logRefund(p.data.preview === "1" ? "preview" : "confirm", "api", k.user_id, p.data.uid, info.totals.taka_left);
  if (p.data.preview === "1")
    return json(200, { status: 1, preview: true, uid: p.data.uid, likes_left: info.totals.likes_left, refundable_amount: info.totals.taka_left,
      packages: open.map((x) => ({ order_id: x.order_id, package: x.package_name, likes_total: x.likes_total, likes_delivered: x.delivered, likes_left: x.likes_left, paid: x.order_price, refund: x.value_left })) });

  const done: unknown[] = []; let total = 0, cancelled = 0; let balance: number | null = null; const failed: unknown[] = [];
  for (const x of open) {
    try {
      const r = await money.refundSubscription(x.id, null, "public-api");
      total += r.amount; cancelled += x.likes_left; balance = r.balance ?? balance;
      done.push({ order_id: x.order_id, likes_cancelled: x.likes_left, refunded: r.amount, credited: r.ok });
      if (!r.ok) failed.push({ order_id: x.order_id, error: "credit_pending", message: "Refund saved; balance credit is being retried by support" });
    } catch (e) { failed.push({ order_id: x.order_id, error: "refund_failed", message: e instanceof Error ? e.message : "Refund failed" }); }
  }
  if (!done.length) return json(409, { status: 0, error: "refund_failed", message: "Could not refund now; try again in a minute", failed });
  return json(200, { status: 1, message: "Refund processed", uid: p.data.uid, likes_cancelled: cancelled,
    refunded_amount: Math.round(total * 100) / 100, new_balance: balance, refunds: done, ...(failed.length ? { failed } : {}) });
}

export const Route = createFileRoute("/api/public/v1/refund")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => handle(Object.fromEntries(new URL(request.url).searchParams)).catch(() => json(500, { status: 0, error: "server_error", message: "Temporary error" })),
      POST: async ({ request }) => {
        const url = Object.fromEntries(new URL(request.url).searchParams);
        const ct = request.headers.get("content-type") ?? "";
        let body: Record<string, string> = {};
        try { body = ct.includes("json") ? await request.json() : Object.fromEntries((await request.formData()) as unknown as Iterable<[string, string]>); } catch { /* use query */ }
        return handle({ ...url, ...Object.fromEntries(Object.entries(body ?? {}).map(([a, b]) => [a, String(b)])) }).catch(() => json(500, { status: 0, error: "server_error", message: "Temporary error" }));
      },
    },
  },
});
