import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { API_KEY_RE, API_RATE_PER_MIN, hashApiKey } from "@/lib/api-rules";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" } });

const q = z.object({
  key: z.string().trim().regex(API_KEY_RE),
  uid: z.string().trim().regex(/^\d{5,16}$/).optional(),
  all: z.enum(["0", "1"]).optional(),
});

/** Read-only: the key owner's own auto-like / membership packages. Never charges. */
export const Route = createFileRoute("/api/public/v1/membership")({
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
          return json(400, { status: 0, error: "invalid_request", message: `Invalid ${String(bad ?? "request")}` });
        }
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { data: k } = await db.from("api_keys").select("id,user_id").eq("key_hash", await hashApiKey(p.data.key)).is("revoked_at", null).maybeSingle();
        if (!k) return json(401, { status: 0, error: "invalid_key", message: "Unknown or revoked API key" });
        const { data: admitted, error } = await db.rpc("admit_api_request", { _key: k.id });
        if (error || admitted === null) return json(503, { status: 0, error: "server_error", message: "Temporary error; try again in a moment" });
        if (admitted < 0) return json(401, { status: 0, error: "invalid_key", message: "Unknown or revoked API key" });
        if (admitted > API_RATE_PER_MIN) return json(429, { status: 0, error: "rate_limited", message: admitted > 61 ? "Rate limit: 60+ requests in 30 seconds. Key locked for 60 seconds." : "Max 60 requests per minute", retry_after: 60 });
        const { data: prof } = await db.from("profiles").select("banned").eq("id", k.user_id).maybeSingle();
        if (prof?.banned) return json(403, { status: 0, error: "account_unavailable", message: "Account not allowed to use the API" });
        try {
          const { apiMemberships } = await import("@/lib/api.server");
          return json(200, await apiMemberships(k.user_id, p.data.uid, p.data.all === "1"));
        } catch {
          return json(503, { status: 0, error: "server_error", message: "Temporary error; try again in a moment" });
        }
      },
    },
  },
});
