import { isValidName } from "@/lib/name-rules";
import { GoogleLogo } from "@/components/EmptyOrderNow";
import appleLogo from "@/assets/apple-logo.webp";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { googleReturnUrl, usesManagedGoogleAuth } from "@/lib/google-auth-rules";
import logo from "@/assets/arafat-logo.webp";
import { User, Mail, Lock, Eye, EyeOff, KeyRound } from "lucide-react";
import { useT } from "@/i18n";
import { useServerFn } from "@tanstack/react-start";
import { Turnstile } from "@/components/Turnstile";
import { secureSignIn, secureSignUp, resendSignupOtp, verifyCustomOtp, sendResetLink } from "@/lib/turnstile.functions";

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "লগইন ও রেজিস্ট্রেশন - ARAFAT SHOP | Free Fire Like অ্যাকাউন্ট" },
      {
        name: "description",
        content:
          "ARAFAT SHOP-এ লগইন করুন বা নতুন অ্যাকাউন্ট খুলুন। Google বা ইমেইল OTP দিয়ে সাইন ইন করে Free Fire Like, TCP ও Glory অর্ডার, ওয়ালেট ও রিফারেল বোনাস ব্যবহার করুন।",
      },
      { property: "og:title", content: "লগইন ও রেজিস্ট্রেশন - ARAFAT SHOP | Free Fire Like অ্যাকাউন্ট" },
      {
        property: "og:description",
        content:
          "ARAFAT SHOP-এ লগইন করুন বা নতুন অ্যাকাউন্ট খুলুন। Google বা ইমেইল OTP দিয়ে সাইন ইন করে Free Fire Like, TCP ও Glory অর্ডার, ওয়ালেট ও রিফারেল বোনাস ব্যবহার করুন।",
      },
      { property: "og:url", content: "https://fflikesbd.shop/auth" },
      { name: "twitter:title", content: "লগইন ও রেজিস্ট্রেশন - ARAFAT SHOP | Free Fire Like অ্যাকাউন্ট" },
      {
        name: "twitter:description",
        content:
          "ARAFAT SHOP-এ লগইন করুন বা নতুন অ্যাকাউন্ট খুলুন। Google বা ইমেইল OTP দিয়ে সাইন ইন করে Free Fire Like, TCP ও Glory অর্ডার, ওয়ালেট ও রিফারেল বোনাস ব্যবহার করুন।",
      },
    ],
    links: [{ rel: "canonical", href: "https://fflikesbd.shop/auth" }],
  }),
  component: AuthPage,
});

function AuthPage() {
  const nav = useNavigate();
  const t = useT();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [tsToken, setTsToken] = useState<string | null>(null);
  const [tsReset, setTsReset] = useState(0);
  const signIn = useServerFn(secureSignIn);
  const signUp = useServerFn(secureSignUp);
  const verifyOtp = useServerFn(verifyCustomOtp);
  const [forgot, setForgot] = useState(false);
  const [fEmail, setFEmail] = useState("");
  const [fBusy, setFBusy] = useState(false);
  const [fToken, setFToken] = useState<string | null>(null);
  const [fReset, setFReset] = useState(0);
  const resetFn = useServerFn(sendResetLink);
  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    if (!fToken) { toast.error("Please complete the security check."); return; }
    setFBusy(true);
    const r = await resetFn({ data: { token: fToken, email: fEmail.trim(), origin: window.location.origin } });
    setFBusy(false); setFToken(null); setFReset((n) => n + 1);
    if (r.ok) toast.success("এই Gmail আমাদের সাইটে রেজিস্টার থাকলে লিংক পাঠানো হয়েছে, Gmail চেক করুন"); else toast.error(r.error);
  }
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpSentAt, setOtpSentAt] = useState(0);
  const [otpLeft, setOtpLeft] = useState(0);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMsg, setResendMsg] = useState("");
  const resendWait = otpSentAt ? Math.max(0, otpLeft - 100) : 0;
  useEffect(() => {
    if (!otpSentAt) return;
    const tick = () => setOtpLeft(Math.max(0, Math.ceil((otpSentAt + 120_000 - Date.now()) / 1000)));
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, [otpSentAt]);
  const [lockLeft, setLockLeft] = useState(0);
  // Seed from a lock left by a previous visit (e.g. after a reload).
  useEffect(() => {
    setLockLeft(Math.max(0, Math.ceil((Number(localStorage.getItem(LOCK_KEY) || 0) - Date.now()) / 1000)));
  }, []);
  // Tick only while a lock is active. The timer starts when a lock appears
  // (stored lock on mount, or a fresh lock after failed sign-ins) and stops
  // on expiry — no perpetual 1s timer when there is no lock.
  useEffect(() => {
    if (lockLeft <= 0) return;
    const tick = () => setLockLeft(Math.max(0, Math.ceil((Number(localStorage.getItem(LOCK_KEY) || 0) - Date.now()) / 1000)));
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockLeft > 0]);

  // The SDK consumes OAuth return tokens before exposing a session. Only then
  // enter the protected account page; never send the provider there directly.
  useEffect(() => {
    let stopped = false;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session && !stopped) void nav({ to: "/account", replace: true });
    });
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (session && !stopped) void nav({ to: "/account", replace: true });
    });
    const params = new URLSearchParams(window.location.hash.slice(1));
    const error = params.get("error") || new URLSearchParams(window.location.search).get("error");
    if (error) {
      toast.error(t("auth.googleFail"));
      window.history.replaceState(null, "", window.location.pathname);
    }
    return () => { stopped = true; data.subscription.unsubscribe(); };
  }, [nav, t]);

  // Email-link login: when the link is opened anywhere, this waiting screen signs in automatically.
  useEffect(() => {
    if (!otpStep || !email || !password) return;
    let stop = false;
    const id = setInterval(async () => {
      if (stop) return;
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error && !stop) { stop = true; clearInterval(id); toast.success("ইমেইল ভেরিফাই হয়েছে, লগইন হচ্ছে"); nav({ to: "/account" }); }
    }, 4000);
    const end = setTimeout(() => { stop = true; clearInterval(id); }, 15 * 60_000);
    return () => { stop = true; clearInterval(id); clearTimeout(end); };
  }, [otpStep, email, password, nav]);

  async function verifyCode(e?: React.FormEvent, code = otp) {
    e?.preventDefault();
    if (code.length !== 6 || otpBusy) return;
    if (otpLeft <= 0) { toast.error("কোডের মেয়াদ শেষ। আবার পাঠান।"); return; }
    setOtpBusy(true);
    const r = await verifyOtp({ data: { email, code } });
    setOtpBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    // Server verify creates no browser session, so sign in with the password directly.
    // (The polling effect below keeps retrying as a backup.)
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) toast.success("ইমেইল ভেরিফাই হয়েছে, লগইন হচ্ছে");
    else nav({ to: "/account" });
  }

  async function resendCode() {
    if (resendBusy || resendWait > 0) return;
    setResendBusy(true); setResendMsg("কোড পাঠানো হচ্ছে…");
    try {
      const r = await resendSignupOtp({ data: { email } });
      if (!r.ok) { setResendMsg(r.error); toast.error(r.error); }
      else { setOtp(""); setOtpSentAt(Date.now()); setResendMsg("নতুন কোড পাঠানো হয়েছে। Inbox না পেলে Spam/Promotions ফোল্ডার দেখুন।"); toast.success("নতুন কোড পাঠানো হয়েছে"); }
    } catch { setResendMsg("কোড পাঠানো যায়নি। ইন্টারনেট চেক করে আবার চেষ্টা করুন।"); }
    finally { setResendBusy(false); }
  }

  if (otpStep) {
    return (
      <div className="mx-auto max-w-md">
        <form onSubmit={verifyCode} className="dx-form space-y-4">
          <img src={logo} alt="" className="mx-auto h-16 w-16 rounded-2xl object-cover glow" />
          <h1 className="text-center text-2xl font-bold">Email Verify</h1>
          <p className="text-center text-sm text-muted-foreground">{email}-এ পাঠানো ৬ সংখ্যার কোড দিন, অথবা ইমেইলের লিংকে ক্লিক করুন — এই পেজে নিজে থেকেই লগইন হবে</p>
          <label className={`otp-pop ${otp.length === 6 ? "otp-done" : ""}`}>
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} autoFocus aria-label="Verification code"
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                setOtp(v);
                if (v.length === 6 && v !== otp) void verifyCode(undefined, v); // auto-verify on the 6th digit
              }} />
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className={`otp-slot ${otp[i] ? "is-filled" : ""} ${i === Math.min(otp.length, 5) && otp.length < 6 ? "is-active" : ""}`}>
                {otp[i] ? <b key={otp[i] + i}>{otp[i]}</b> : null}
              </span>
            ))}
          </label>
          <p className={`text-center text-sm font-semibold ${otpLeft > 0 ? "text-primary" : "text-destructive"}`}>{otpLeft > 0 ? `কোডের মেয়াদ: ${fmt(otpLeft)}` : "কোডের মেয়াদ শেষ — আবার পাঠান"}</p>
          <button disabled={otpBusy || otp.length !== 6 || otpLeft <= 0} className="dx-btn dx-primary">{otpBusy ? t("auth.wait") : "Verify"}</button>
          {resendMsg && <p role="status" className="text-center text-xs text-muted-foreground">{resendMsg}</p>}
          <button type="button" onClick={resendCode} disabled={resendBusy || resendWait > 0} className="w-full text-sm text-primary disabled:opacity-60">
            {resendBusy ? "পাঠানো হচ্ছে…" : resendWait > 0 ? `${resendWait} সেকেন্ড পর আবার পাঠাতে পারবেন` : "কোড আসেনি? আবার পাঠান"}
          </button>
          <button type="button" onClick={() => { setOtpStep(false); setOtp(""); }} className="w-full text-sm text-muted-foreground">ফিরে যান</button>
        </form>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "up") {
      const next: Record<string, string> = {};
      if (!isValidName(name)) next["name"] = t("auth.errName");
      if (!/^\S+@\S+\.\S+$/.test(email)) next["email"] = t("auth.errEmail");
      if (password.length < 6) next["password"] = t("auth.errPass");
      setErrors(next);
      if (Object.keys(next).length) return;
    }
    if (mode === "in" && lockLeft > 0) { toast.error(`খুব বেশি ভুল চেষ্টা! ${fmt(lockLeft)} পর আবার চেষ্টা করুন`); return; }
    if (!tsToken) { toast.error("Please complete the security check."); return; }
    setBusy(true);
    try {
      if (mode === "in") {
        const r = await signIn({ data: { token: tsToken, email, password } });
        if (!r.ok) { toast.error(r.error); if (/invalid|credential|password/i.test(r.error)) registerFail(setLockLeft); }
        else {
          localStorage.removeItem(FAIL_KEY);
          const { error } = await supabase.auth.setSession({ access_token: r.access_token, refresh_token: r.refresh_token });
          if (error) toast.error(error.message); else nav({ to: "/account" });
        }
      } else {
        const r = await signUp({ data: { token: tsToken, email, password, name: name.trim(), origin: window.location.origin } });
        if (!r.ok) toast.error(r.error); else { setOtpStep(true); setOtpSentAt(Date.now()); toast.success("Gmail-এ ৬ সংখ্যার কোড পাঠানো হয়েছে"); }
      }
    } catch {
      toast.error("Verification service unavailable. Please retry.");
    } finally {
      setTsToken(null); setTsReset((k) => k + 1); setBusy(false);
    }
  }

  async function google() {
    try {
      if (usesManagedGoogleAuth(window.location.origin, import.meta.env.DEV)) {
        const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
        if (r.error) toast.error(t("auth.googleFail"));
        else if (!r.redirected) void nav({ to: "/account" });
        return;
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: googleReturnUrl(window.location.origin) },
      });
      if (error) toast.error(t("auth.googleFail"));
    } catch {
      toast.error(t("auth.googleFail"));
    }
  }

  async function apple() {
    toast("Apple Sign In এখন বন্ধ আছে", { description: "Google দিয়ে লগইন করা হচ্ছে…" });
    await new Promise((r) => setTimeout(r, 1000));
    await google();
  }

  const field = "dx-input";
  const iconField = "dx-input !pl-11";
  const Err = ({ k }: { k: string }) => errors[k] ? <p className="mt-1 text-xs text-destructive">{errors[k]}</p> : null;
  const Wrap = ({ icon: Icon, label, k, children }: { icon: typeof User; label: string; k: string; children: React.ReactNode }) => (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className="relative block"><Icon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />{children}</span>
      <Err k={k} />
    </label>
  );
  return (
    <div className="mx-auto max-w-md">
      <section className="ax-hero">
        <div className="ax-hero-copy">
          <p className="ax-kicker"><span className="ax-dot" />SECURE ACCOUNT ACCESS</p>
          <h1 className="ax-title">{mode === "in" ? <>Welcome<br /><span>Back</span></> : <>Create<br /><span>Account</span></>}</h1>
          <p className="ax-sub">Fast, secure and simple access to your ARAFAT SHOP account.</p>
          <span className="ax-bar" />
        </div>
        <div className="ax-phone" aria-hidden>
          <span className="ax-notch" />
          <img src={logo} alt="" className="ax-avatar" />
          <span className="ax-line" /><span className="ax-line short" />
          <span className="ax-shield"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3z"/></svg></span>
        </div>
      </section>
      <div className="dx-form ax-card space-y-4">
        <div className="ax-card-head">
          <span className="ax-badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3z"/></svg></span>
          <div><h2>{mode === "in" ? "Sign in to continue" : t("auth.create")}</h2><p>{mode === "in" ? "Access your account securely" : t("auth.createSub")}</p></div>
        </div>
        <div className="dx-tabs" data-mode={mode}>
          <span className="dx-tab-pill" aria-hidden />
          <button type="button" className={mode === "in" ? "on" : ""} onClick={() => { setMode("in"); setErrors({}); setTsToken(null); }}>{t("auth.signIn")}</button>
          <button type="button" className={mode === "up" ? "on" : ""} onClick={() => { setMode("up"); setErrors({}); setTsToken(null); }}>{t("auth.signUp")}</button>
        </div>
        {mode === "in" ? (
          <form key="in" onSubmit={submit} className="dx-swap space-y-3">
            <input className={field} type="email" placeholder={t("auth.email")} value={email} onChange={(e) => setEmail(e.target.value)} required />
            <input className={field} type="password" placeholder={t("auth.password")} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
            <Turnstile key="login" action="login" onToken={setTsToken} resetKey={tsReset} />
            {lockLeft > 0 && <p role="alert" className="dx-lock">খুব বেশি ভুল চেষ্টা! {fmt(lockLeft)} পর আবার চেষ্টা করুন</p>}
            <button disabled={busy || !tsToken || lockLeft > 0} className="dx-btn dx-primary">{lockLeft > 0 ? fmt(lockLeft) : t("auth.signIn")}<svg className="dx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg></button>
          </form>
        ) : (
          <form key="up" onSubmit={submit} noValidate className="dx-swap space-y-4">
            {Wrap({ icon: User, label: t("auth.name"), k: "name", children: <input className={iconField} placeholder={t("auth.namePh")} value={name} onChange={(e) => setName(e.target.value)} maxLength={15} autoComplete="name" /> })}
            {Wrap({ icon: Mail, label: t("auth.email"), k: "email", children: <input className={iconField} type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /> })}
            {Wrap({ icon: Lock, label: t("auth.password"), k: "password", children: <>
              <input className={`${iconField} pr-12`} type={show ? "text" : "password"} placeholder={t("auth.passPh")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? t("auth.hide") : t("auth.show")} className="absolute inset-y-0 right-2 my-auto flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary transition-transform active:scale-90">{show ? <EyeOff className="h-[18px] w-[18px]" strokeWidth={2.2} /> : <Eye className="h-[18px] w-[18px]" strokeWidth={2.2} />}</button>
            </> })}
            <Turnstile key="signup" action="signup" onToken={setTsToken} resetKey={tsReset} />
            <button disabled={busy || !tsToken} className="dx-btn dx-primary">{busy ? t("auth.wait") : "Create Account"}<svg className="dx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/></svg></button>
          </form>
        )}
        <div className="dx-sep ax-sep"><div /><span>OR CONTINUE WITH</span><div /></div>
        <button onClick={google} className="ax-social"><span className="dx-ic"><GoogleLogo /></span><span className="ax-social-t"><b>Continue with Google</b><small>Quick and secure sign in</small></span><span className="ax-arrow">→</span></button>
        {mode === "in" && <>
        <button type="button" onClick={apple} className="ax-apple"><img src={appleLogo} alt="" aria-hidden="true" /><b>{t("auth.apple")}</b></button>
                </>}
        {mode === "in" && (forgot ? (
          <form onSubmit={sendLink} className="dx-swap space-y-3">
            <input className="dx-input" type="email" required placeholder="Your account email" value={fEmail} onChange={(e) => setFEmail(e.target.value)} />
            <Turnstile key="reset" action="reset" onToken={setFToken} resetKey={fReset} />
            <button disabled={fBusy || !fToken} className="dx-btn dx-primary">{fBusy ? t("auth.wait") : "Send link"}</button>
            <button type="button" onClick={() => setForgot(false)} className="w-full text-xs text-muted-foreground">Cancel</button>
          </form>
        ) : (
          <button type="button" onClick={() => setForgot(true)} className="block w-full text-center text-xs italic tracking-wide text-primary underline-offset-4 hover:underline">Forgot password?</button>
        ))}
      </div>
    </div>
  );
}

const FAIL_KEY = "arafat_auth_fails";
const LOCK_KEY = "arafat_auth_lock";
/** 5 wrong passwords within 60s locks password sign-in for 120s. */
function registerFail(setLeft: (n: number) => void, now = Date.now()) {
  const recent = (JSON.parse(localStorage.getItem(FAIL_KEY) || "[]") as number[]).filter((x) => now - x < 60_000);
  recent.push(now);
  if (recent.length >= 5) { localStorage.setItem(LOCK_KEY, String(now + 120_000)); localStorage.removeItem(FAIL_KEY); setLeft(120); }
  else localStorage.setItem(FAIL_KEY, JSON.stringify(recent));
}
function fmt(s: number) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
