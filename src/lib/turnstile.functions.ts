import { nameSchema } from "./name-rules";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dhakaDate } from "./rules";

const token = z.string().min(1).max(2048);

async function ip() {
  const { getRequestHeader } = await import("@tanstack/react-start/server");
  const { ipFromHeaders } = await import("./edge-headers");
  return ipFromHeaders({ get: (n) => getRequestHeader(n) ?? null }) ?? undefined;
}

/** Auth funnel log for the admin analytics tab (service-only table; never blocks the auth flow). */
async function logAuth(kind: string, ok: boolean, email?: string, detail?: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("auth_events").insert({ kind, ok, email: email?.trim().toLowerCase().slice(0, 200) ?? null, detail: detail?.slice(0, 200) ?? null });
  } catch { /* ignore */ }
}

function publicClient() {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export const dailyStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { isDailyVerified } = await import("./turnstile.server");
  return { verified: await isDailyVerified(context.userId), day: dhakaDate() };
});

export const verifyDaily = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data, context }) => {
    const { verifyTurnstile } = await import("./turnstile.server");
    const r = await verifyTurnstile(data.token, "daily", await ip());
    if (!r.ok) return r;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("turnstile_daily").upsert({ user_id: context.userId, day: dhakaDate(), verified_at: new Date().toISOString() });
    if (error) return { ok: false as const, error: "Could not save verification. Please retry." };
    return { ok: true as const };
  });

export const verifyGuest = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const { verifyTurnstile } = await import("./turnstile.server");
    return verifyTurnstile(data.token, "guest", await ip());
  });

/** Turnstile is validated server-side before the password sign-in runs. */
export const secureSignIn = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token, email: z.string().email().max(200), password: z.string().min(6).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { verifyTurnstile } = await import("./turnstile.server");
    const v = await verifyTurnstile(data.token, "login", await ip());
    if (!v.ok) return v;
    const { supabaseAdmin: adb } = await import("@/integrations/supabase/client.server");
    const L = await import("./login-rules");
    const em = data.email.trim().toLowerCase();
    const sinceIso = (ms: number) => new Date(Date.now() - ms).toISOString();
    { const { count } = await adb.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", `loginlock:${em}`).gte("created_at", sinceIso(L.LOGIN_LOCK_MS));
      if ((count ?? 0) > 0) { await logAuth("login", false, em, "locked"); return { ok: false as const, error: L.LOCK_MSG }; } }
    const { data: s, error } = await publicClient().auth.signInWithPassword({ email: data.email, password: data.password });
    if (error || !s.session) {
      await logAuth("login", false, data.email, error?.message ?? "no session");
      await adb.from("tool_hits").insert({ actor: `loginfail:${em}` });
      const { count: fails } = await adb.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", `loginfail:${em}`).gte("created_at", sinceIso(L.LOGIN_FAIL_WINDOW_MS));
      if (L.shouldLock(fails ?? 0)) {
        await adb.from("tool_hits").insert({ actor: `loginlock:${em}` });
        (await import("./alerts.server")).logAlert(null, "login_bruteforce_lock", { email: em });
        return { ok: false as const, error: L.LOCK_MSG };
      }
      return { ok: false as const, error: error?.message ?? "Sign in failed" };
    }
    await logAuth("login", true, data.email);
    return { ok: true as const, access_token: s.session.access_token, refresh_token: s.session.refresh_token };
  });

/** SHA-256 hex of a 6-digit code; only the hash is ever stored, never the plain code. */
async function codeHash(code: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function newOtpCode() {
  const bytes = crypto.getRandomValues(new Uint32Array(1));
  const n = (bytes[0] ?? 0) % 900000 + 100000;
  return String(n);
}

/** Invalidates previous unused codes for the email, stores a fresh hashed code (10 min), and emails it via Resend. */
async function issueOtpCode(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const em = email.trim().toLowerCase();
  const code = newOtpCode();
  await supabaseAdmin.from("email_otp_codes").update({ used_at: new Date().toISOString() }).eq("email", em).is("used_at", null);
  const { error } = await supabaseAdmin.from("email_otp_codes").insert({
    email: em, code_hash: await codeHash(code),
    expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
  });
  if (error) return { ok: false, error: "কোড বানানো যায়নি। একটু পর আবার চেষ্টা করুন।" };
  const { sendOtpEmail } = await import("./resend.server");
  const sent = await sendOtpEmail(em, code);
  if (!sent.ok) { await logAuth("otp_send", false, em, sent.error); return { ok: false, error: sent.error }; }
  return { ok: true };
}

export const secureSignUp = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    token, email: z.string().email().max(200), password: z.string().min(6).max(200),
    name: nameSchema, origin: z.string().url(),
  }).parse(d))
  .handler(async ({ data }) => {
    const { verifyTurnstile } = await import("./turnstile.server");
    const v = await verifyTurnstile(data.token, "signup", await ip());
    if (!v.ok) return v;
    if (!/^[^@\s]+@gmail\.com$/i.test(data.email.trim())) { await logAuth("signup", false, data.email, "non-gmail"); return { ok: false as const, error: "শুধু @gmail.com দিয়ে আইডি খোলা যাবে।" }; }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    {
      const { data: exists } = await supabaseAdmin.rpc("email_registered", { _email: data.email });
      if (exists) { await logAuth("signup", false, data.email, "already registered"); return { ok: false as const, error: EXISTS_MSG }; }
    }
    if (!(await otpAllowed(data.email))) { await logAuth("signup", false, data.email, "otp limit"); return { ok: false as const, error: OTP_LIMIT_MSG }; }
    // Custom OTP: create the auth user unconfirmed; the code is verified by verifyCustomOtp.
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: data.email.trim().toLowerCase(), password: data.password, email_confirm: false,
      user_metadata: { full_name: data.name },
    });
    if (createError || !created?.user) {
      await logAuth("signup", false, data.email, createError?.message);
      // Retry after a failed send: the user exists but is still unconfirmed — just send a fresh code.
      if (/already|exists|registered/i.test(createError?.message ?? "")) {
        const { data: userId } = await supabaseAdmin.rpc("get_auth_user_id", { _email: data.email });
        if (userId) {
          const { data: confirmed } = await supabaseAdmin.rpc("email_registered", { _email: data.email });
          if (!confirmed) {
            const issued = await issueOtpCode(data.email);
            if (!issued.ok) return { ok: false as const, error: issued.error };
            return { ok: true as const };
          }
        }
        return { ok: false as const, error: EXISTS_MSG };
      }
      return { ok: false as const, error: "অ্যাকাউন্ট খোলা যায়নি। একটু পর আবার চেষ্টা করুন।" };
    }
    await logAuth("signup", true, data.email);
    const issued = await issueOtpCode(data.email);
    if (!issued.ok) return { ok: false as const, error: issued.error };
    return { ok: true as const };
  });

const EXISTS_MSG = "এই Gmail দিয়ে অলরেডি আইডি খোলা আছে। Login করুন বা \"Continue with Google\" দিয়ে ঢুকুন।";
const OTP_LIMIT_MSG = "এই Gmail-এ ৪ বার কোড পাঠানো হয়েছে। ১০ মিনিট পর আবার চেষ্টা করুন।";
/** Max 4 signup OTP emails per address per 10 minutes (server-enforced). */
async function otpAllowed(email: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const actor = `otp:${email.trim().toLowerCase()}`;
  const { count } = await supabaseAdmin.from("tool_hits").select("id", { count: "exact", head: true })
    .eq("actor", actor).gte("created_at", new Date(Date.now() - 600_000).toISOString());
  if ((count ?? 0) >= 4) return false;
  await supabaseAdmin.from("tool_hits").insert({ actor });
  return true;
}

export const resendSignupOtp = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().email().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count: recent } = await supabaseAdmin.from("tool_hits").select("id", { count: "exact", head: true })
      .eq("actor", `otp:${data.email.trim().toLowerCase()}`).gte("created_at", new Date(Date.now() - 20_000).toISOString());
    if ((recent ?? 0) > 0) return { ok: false as const, error: "২০ সেকেন্ড পর আবার চেষ্টা করুন।" };
    const { data: userId } = await supabaseAdmin.rpc("get_auth_user_id", { _email: data.email });
    if (!userId) { await logAuth("otp_resend", false, data.email, "no user"); return { ok: false as const, error: "কোড পাঠানো যায়নি। একটু পর আবার চেষ্টা করুন।" }; }
    { const { data: exists } = await supabaseAdmin.rpc("email_registered", { _email: data.email });
      if (exists) return { ok: false as const, error: EXISTS_MSG }; }
    if (!(await otpAllowed(data.email))) { await logAuth("otp_resend", false, data.email, "otp limit"); return { ok: false as const, error: OTP_LIMIT_MSG }; }
    const issued = await issueOtpCode(data.email);
    if (!issued.ok) { await logAuth("otp_resend", false, data.email, issued.error); return { ok: false as const, error: issued.error }; }
    await logAuth("otp_resend", true, data.email);
    return { ok: true as const };
  });

/** Verifies a custom email OTP code (max 5 wrong tries per code) and confirms the auth user. */
export const verifyCustomOtp = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ email: z.string().email().max(200), code: z.string().regex(/^\d{6}$/) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const em = data.email.trim().toLowerCase();
    const { data: rows } = await supabaseAdmin.from("email_otp_codes")
      .select("id, code_hash, expires_at, attempts")
      .eq("email", em).is("used_at", null)
      .order("created_at", { ascending: false }).limit(1);
    const row = rows?.[0];
    if (!row || Date.parse(row.expires_at) <= Date.now()) {
      if (row) await supabaseAdmin.from("email_otp_codes").update({ used_at: new Date().toISOString() }).eq("id", row.id);
      await logAuth("otp_verify", false, em, "expired");
      return { ok: false as const, error: "কোডের মেয়াদ শেষ। আবার পাঠান।" };
    }
    if (row.attempts >= 5) {
      await supabaseAdmin.from("email_otp_codes").update({ used_at: new Date().toISOString() }).eq("id", row.id);
      await logAuth("otp_verify", false, em, "too many attempts");
      return { ok: false as const, error: "কোডের মেয়াদ শেষ। আবার পাঠান।" };
    }
    if ((await codeHash(data.code)) !== row.code_hash) {
      await supabaseAdmin.from("email_otp_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
      await logAuth("otp_verify", false, em, "wrong code");
      return { ok: false as const, error: "কোড ভুল বা মেয়াদ শেষ। আবার চেষ্টা করুন।" };
    }
    await supabaseAdmin.from("email_otp_codes").update({ used_at: new Date().toISOString() }).eq("id", row.id);
    const { data: userId } = await supabaseAdmin.rpc("get_auth_user_id", { _email: em });
    if (!userId) { await logAuth("otp_verify", false, em, "no user"); return { ok: false as const, error: "কোডের মেয়াদ শেষ। আবার পাঠান।" }; }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { email_confirm: true });
    if (error) { await logAuth("otp_verify", false, em, error.message); return { ok: false as const, error: "ভেরিফাই করা যায়নি। একটু পর আবার চেষ্টা করুন।" }; }
    await logAuth("otp_verify", true, em);
    return { ok: true as const };
  });

/** Forgot password: 2 sends/day per device+IP+email, registered emails only, 5 blocked retries = ban. Response never reveals whether the email exists. */
export const sendResetLink = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: z.string().min(1).max(2048), email: z.string().email().max(200), origin: z.string().url() }).parse(d))
  .handler(async ({ data }) => {
    { const { verifyTurnstile } = await import("./turnstile.server");
      const v = await verifyTurnstile(data.token, "reset", await ip());
      if (!v.ok) return { ok: false as const, error: v.error }; }
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const R = await import("./reset-rules");
    const { requestDeviceId } = await import("./ban.server");
    const email = data.email.trim().toLowerCase();
    const addr = await ip(); const dev = requestDeviceId();
    const keys = [`reset:e:${email}`, addr ? `reset:ip:${addr}` : null, dev ? `reset:d:${dev}` : null].filter(Boolean) as string[];
    const since = new Date(Date.now() - R.DAY_MS).toISOString();
    const BAN_MSG = "বারবার চেষ্টা করায় আপনাকে ব্যান করা হয়েছে।";
    if (addr) { const { count } = await db.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", `resetban:ip:${addr}`).gte("created_at", new Date(Date.now() - 7 * R.DAY_MS).toISOString());
      if ((count ?? 0) > 0) return { ok: false as const, error: BAN_MSG }; }
    if (dev) { const { data: b } = await db.from("banned_devices").select("device_id").eq("device_id", dev).maybeSingle(); if (b) return { ok: false as const, error: BAN_MSG }; }
    let sent = 0, blocked = 0, last: number | null = null;
    for (const k of keys) {
      const { data: rows } = await db.from("tool_hits").select("created_at").eq("actor", k).gte("created_at", since).order("created_at", { ascending: false }).limit(10);
      sent = Math.max(sent, rows?.length ?? 0);
      if (rows?.[0]) last = Math.max(last ?? 0, Date.parse(rows[0].created_at));
      if (k !== keys[0]) { const { count } = await db.from("tool_hits").select("id", { count: "exact", head: true }).eq("actor", `x${k}`).gte("created_at", since); blocked = Math.max(blocked, count ?? 0); }
    }
    const d = R.resetDecision(sent, blocked, last);
    if (d === "cooldown") return { ok: false as const, error: "১ মিনিট পর আবার চেষ্টা করুন।" };
    if (d === "blocked" || d === "ban") {
      await db.from("tool_hits").insert(keys.slice(1).map((k) => ({ actor: `x${k}` })));
      if (d === "ban") {
        if (addr) await db.from("tool_hits").insert({ actor: `resetban:ip:${addr}` });
        if (dev) await db.from("banned_devices").upsert({ device_id: dev, user_id: null }, { onConflict: "device_id" });
        (await import("./alerts.server")).logAlert(null, "reset_spam_ban", { email, device: dev ?? "-" });
        return { ok: false as const, error: BAN_MSG };
      }
      return { ok: false as const, error: `আজকের সর্বোচ্চ লিমিট (${R.RESET_DAILY} বার) শেষ! ২৪ ঘণ্টা পর আবার চেষ্টা করুন। বারবার চেষ্টা করলে ব্যান হবেন।` };
    }
    await db.from("tool_hits").insert(keys.map((actor) => ({ actor })));
    const { data: exists } = await db.rpc("email_registered", { _email: email });
    if (exists) {
      const ALLOWED = new Set(["https://fflikesbd.shop", "https://www.example.com", "http://localhost:8080"]);
      const okOrigin = ALLOWED.has(data.origin) ? data.origin : "https://fflikesbd.shop";
      const { error } = await publicClient().auth.resetPasswordForEmail(email, { redirectTo: `${okOrigin}/reset-password` });
      await logAuth("reset", !error, email, error?.message);
    } else await logAuth("reset", false, email, "not registered");
    return { ok: true as const };
  });

export const updateMyName = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: nameSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    { const rl = await import("./rate-limit.server");
      const w = await rl.burstLimit(`name:${context.userId}`, 5, 600_000, 600_000);
      if (w) return { ok: false as const, error: rl.rateMsg(w) }; }
    const { error } = await supabaseAdmin.from("profiles").update({ display_name: data.name }).eq("id", context.userId);
    if (error) return { ok: false as const, error: "Could not update name" };
    return { ok: true as const };
  });

/** Reset-password form: Turnstile must pass server-side before the new password is saved. */
export const verifyResetForm = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const { verifyTurnstile } = await import("./turnstile.server");
    return verifyTurnstile(data.token, "newpass", await ip());
  });
