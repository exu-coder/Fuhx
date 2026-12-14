import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { API_KEY_RE, API_RATE_PER_MIN, hashApiKey } from "@/lib/api-rules";
import { smsInput } from "@/lib/sms-rules";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type" };
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS } });

const q = z.object({ key: z.string().trim().regex(API_KEY_RE), request_id: z.string().uuid().optional() });

async function handle(params: Record<string, string>) {
  const { siteIsDown } = await import("@/lib/guard.server");
  if (await siteIsDown()) return json(503, { status: 0, error: "maintenance", message: "Service temporarily unavailable" });
  if (!params["key"]) return json(401, { status: 0, error: "invalid_key", message: "API key required" });
  const k0 = q.safeParse(params);
  if (!k0.success) {
    const bad = k0.error.issues[0]?.path[0];
    return bad === "key" ? json(401, { status: 0, error: "invalid_key", message: "Invalid API key" }) : json(400, { status: 0, error: "invalid_request", message: "request_id must be a UUID" });
  }
  const msg = smsInput.safeParse({ number: params["number"] ?? "", message: params["msg"] ?? params["message"] ?? "" });
  if (!msg.success) {
    const bad = msg.error.issues[0]?.path[0];
    return json(400, { status: 0, error: bad === "number" ? "invalid_number" : "invalid_message", message: bad === "number" ? "number must be a Bangladesh mobile number like 017XXXXXXXX" : "msg is required, max 1000 characters" });
  }
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: k } = await db.from("api_keys").select("id,user_id").eq("key_hash", await hashApiKey(k0.data.key)).is("revoked_at", null).maybeSingle();
  if (!k) return json(401, { status: 0, error: "invalid_key", message: "Unknown or revoked API key" });
  const { data: admitted, error: ae } = await db.rpc("admit_api_request", { _key: k.id });
  if (ae || admitted === null) return json(503, { status: 0, error: "server_error", message: "Temporary error; try again in a moment" });
  if (admitted < 0) return json(401, { status: 0, error: "invalid_key", message: "Unknown or revoked API key" });
  if (admitted > API_RATE_PER_MIN) return json(429, { status: 0, error: "rate_limited", message: admitted > 61 ? "Rate limit: 60+ requests in 30 seconds. Key locked for 60 seconds." : "Max 60 requests per minute", retry_after: 60 });

  const { apiAccessFor } = await import("@/lib/api.server");
  let access;
  try { access = await apiAccessFor(k.user_id); } catch { return json(503, { status: 0, error: "server_error", message: "Temporary error; try again in a moment" }); }
  if (access.verifyPending) return json(503, { status: 0, error: "server_error", message: "Temporary error; try again in a moment" });
  if (access.banned || !access.eligible) return json(403, { status: 0, error: "account_unavailable", message: "Account not allowed to use the API" });
  try { await (await import("@/lib/spam.server")).spamWatch(k.user_id, "sms"); }
  catch { return json(429, { status: 0, error: "rate_limited", message: "Too many SMS in a short time; wait a minute" }); }

  const { runSms } = await import("@/lib/sms.server");
  try {
    const r = await runSms(k.user_id, msg.data.number, msg.data.message, k0.data.request_id ?? crypto.randomUUID());
    const { data: p } = await db.from("profiles").select("balance").eq("id", k.user_id).maybeSingle();
    const balance = access.telegramId ? undefined : Number(p?.balance ?? 0);
    if (r.status === "sent") return json(200, { status: 1, result: "sent", Number: msg.data.number, Charged: r.price, Balance: balance, SmsId: r.id });
    if (r.status === "refunded") return json(502, { status: 0, error: "sms_failed", message: "Gateway rejected the SMS; refunded", Charged: 0, Balance: balance, SmsId: r.id });
    return json(202, { status: 3, result: "uncertain", message: "Gateway did not confirm. Do not resend; check SMS history on the website.", Charged: r.price, Balance: balance, SmsId: r.id });
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (m === "Insufficient balance") return json(402, { status: 0, error: "insufficient_balance", message: "Wallet balance too low" });
    if (m.includes("maintenance")) return json(503, { status: 0, error: "maintenance", message: "Custom SMS is under maintenance" });
    return json(500, { status: 0, error: "server_error", message: "Temporary error; nothing charged unless it appears in SMS history" });
  }
}

export const Route = createFileRoute("/api/public/v1/sms")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => handle(Object.fromEntries(new URL(request.url).searchParams)),
      POST: async ({ request }) => {
        let body: Record<string, string> = {};
        try {
          const ct = request.headers.get("content-type") ?? "";
          if (ct.includes("json")) { const j = await request.json(); if (j && typeof j === "object") body = Object.fromEntries(Object.entries(j).map(([a, b]) => [a, String(b)])); }
          else body = Object.fromEntries((await request.formData()).entries()) as Record<string, string>;
        } catch { return json(400, { status: 0, error: "invalid_request", message: "Send JSON or form body" }); }
        return handle({ ...Object.fromEntries(new URL(request.url).searchParams), ...body });
      },
    },
  },
});
