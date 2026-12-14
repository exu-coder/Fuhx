import { createFileRoute } from "@tanstack/react-router";
import { ipFromHeaders } from "@/lib/edge-headers";
import { z } from "zod";
import { API_KEY_RE, API_DAYS_MESSAGE, API_MIN_DAYS, API_MAX_DAYS, hashApiKey, parseApiDays } from "@/lib/api-rules";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });

const q = z.object({
  uid: z.string().trim().regex(/^\d{5,16}$/),
  key: z.string().trim().regex(API_KEY_RE),
  package: z.string().uuid().optional(),
  day: z.string().trim().max(12).optional(),
  days: z.string().trim().max(12).optional(),
});

function clientIpOf(request: Request) {
  return ipFromHeaders(request.headers) ?? "unknown";
}

export const Route = createFileRoute("/api/public/v1/like")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET" } }),
      GET: async ({ request }) => {
        const { siteIsDown } = await import("@/lib/guard.server");
        if (await siteIsDown()) return json(503, { status: 0, error: "maintenance", message: "Service temporarily unavailable" });
        const sp = Object.fromEntries(new URL(request.url).searchParams);
        if (!sp["key"]) return json(401, { status: 0, error: "invalid_key", message: "API key required" });
        const p = q.safeParse(sp);
        if (!p.success) {
          const bad = p.error.issues[0]?.path[0];
          if (bad === "key") return json(401, { status: 0, error: "invalid_key", message: "Invalid API key" });
          if (bad === "day" || bad === "days") return json(400, { status: 0, error: "invalid_days", message: API_DAYS_MESSAGE, min_days: API_MIN_DAYS, max_days: API_MAX_DAYS });
          return json(400, { status: 0, error: "invalid_request", message: `Invalid ${String(bad ?? "request")}` });
        }

        // day=N (7..9999): N-day auto-like order. Rejected before any key lookup or charge.
        const dayRaw = p.data.day ?? p.data.days;
        const days = dayRaw === undefined ? undefined : parseApiDays(dayRaw);
        if (days === null) return json(400, { status: 0, error: "invalid_days", message: API_DAYS_MESSAGE, min_days: API_MIN_DAYS, max_days: API_MAX_DAYS });

        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { data: k } = await db.from("api_keys").select("id,user_id,prefix,last4").eq("key_hash", await hashApiKey(p.data.key)).is("revoked_at", null).maybeSingle();
        if (!k) return json(401, { status: 0, error: "invalid_key", message: "Unknown or revoked API key" });

        // Paid like orders have no request-rate cap; only no-balance spam is locked (5 in 5 min) inside runApiOrder.

        const { apiAccessFor, runApiOrder } = await import("@/lib/api.server");
        let access;
        try { access = await apiAccessFor(k.user_id); }
        catch { return json(503, { status: 0, error: "server_error", message: "Temporary error; try again in a moment" }); }
        if (access.verifyPending) return json(503, { status: 0, error: "server_error", message: "Temporary error; try again in a moment" });
        if (access.banned || !access.eligible) {
          if (access.banned) { const { logAlert } = await import("@/lib/alerts.server"); await logAlert(k.user_id, "banned_api_attempt", { uid: p.data.uid }).catch(() => undefined); }
          return json(403, { status: 0, error: "account_unavailable", message: "Account not allowed to use the API" });
        }
        try {
          const r = await runApiOrder({ userId: k.user_id, telegramId: access.telegramId, uid: p.data.uid, server: "BD", packageId: p.data.package, days, ip: clientIpOf(request), keyLabel: `${k.prefix}…${k.last4}` });
          return json(r.http, r.body);
        } catch (e) {
          console.error("api order error", e instanceof Error ? e.message : e);
          return json(500, { status: 0, error: "server_error", message: "Temporary error; nothing charged unless the order appears in My Orders" });
        }
      },
    },
  },
});
