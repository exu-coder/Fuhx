import { dhakaDate } from "./rules";

const HOSTS = [/^fflikesbd\.shop$/, /^www\.fflikesbd\.shop$/, /^[a-z0-9-]+\.vercel\.app$/, /^arafat\.shop$/, /^www\.arafat\.shop$/, /^arafat\.lovable\.app$/, /^[a-z0-9-]+\.lovable\.app$/, /^localhost$/, /^127\.0\.0\.1$/];

async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Verifies a Turnstile token with Cloudflare Siteverify, checks action + hostname, and burns it once. */
export async function verifyTurnstile(token: string, action: string, ip?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const secret = process.env["CLOUDFLARE_TURNSTILE_SECRET_KEY"];
  if (!secret) return { ok: false, error: "Verification is not configured." };
  if (!token || token.length > 2048) return { ok: false, error: "Verification missing. Please try again." };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await sha256(token);
  const { error: dup } = await supabaseAdmin.from("turnstile_used_tokens").insert({ token_hash: hash });
  if (dup) return { ok: false, error: "This verification was already used. Please verify again." };
  let r: { success?: boolean; action?: string; hostname?: string; "error-codes"?: string[] };
  try {
    const body = new URLSearchParams({ secret, response: token, idempotency_key: crypto.randomUUID() });
    if (ip) body.set("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(10000) });
    r = await res.json();
  } catch {
    return { ok: false, error: "Cloudflare is unavailable right now. Please retry." };
  }
  if (!r.success) {
    const expired = r["error-codes"]?.includes("timeout-or-duplicate");
    return { ok: false, error: expired ? "Verification expired. Please verify again." : "Verification failed. Please retry." };
  }
  if (r.action !== action) return { ok: false, error: "Verification mismatch. Please retry." };
  if (!r.hostname || !HOSTS.some((h) => h.test(r.hostname!))) return { ok: false, error: "Verification came from an unknown site." };
  return { ok: true };
}

/** Server-side check that a signed-in user passed today's (Asia/Dhaka) verification. */
export async function isDailyVerified(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("turnstile_daily").select("day").eq("user_id", userId).maybeSingle();
  return data?.day === dhakaDate();
}

export async function requireDailyVerified(userId: string) {
  if (!(await isDailyVerified(userId))) throw new Error("Daily security check required. Refresh the page and verify.");
}
