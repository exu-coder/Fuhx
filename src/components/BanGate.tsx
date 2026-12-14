import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowDown } from "lucide-react";
import { DevToolsWarning } from "./DevToolsWarning";
import { supabase } from "@/integrations/supabase/client";
import { checkDeviceBan, registerDevice } from "@/lib/ban.functions";
import { liveDevice } from "@/lib/live-device";
import { ensureDeviceId, readLock, writeLock, clearLock } from "@/lib/device";
import { BAN_MESSAGE, BAN_REDIRECT_SECONDS, DEFAULT_BAN_REDIRECT, isValidRedirect } from "@/lib/ban-rules";
import scamSound from "@/assets/sounds/for-scammer.ogg";

async function deviceHints(): Promise<{ model?: string | undefined; platform?: string | undefined }> {
  try {
    const uad = (navigator as unknown as { userAgentData?: { getHighEntropyValues: (k: string[]) => Promise<{ model?: string; platform?: string; platformVersion?: string }> } }).userAgentData;
    if (!uad) return {};
    const v = await uad.getHighEntropyValues(["model", "platformVersion"]);
    return { model: v.model?.slice(0, 80) || undefined, platform: v.platform ? `${v.platform} ${v.platformVersion ?? ""}`.trim().slice(0, 40) : undefined };
  } catch { return {}; }
}

/** Covers the whole store for banned accounts and locked browsers. */
export function BanGate({ children }: { children: ReactNode }) {
  const [redirect, setRedirect] = useState<string | null>(null);
  // Rich device snapshot (same string support chat sends) — probed once per
  // page load so the 30s re-checks don't re-run WebGL/battery probes.
  const deviceRef = useRef<string | null>(null);
  const deviceStr = useCallback(async () => {
    if (deviceRef.current == null) {
      try { deviceRef.current = await liveDevice(); } catch { deviceRef.current = ""; }
    }
    return deviceRef.current || undefined;
  }, []);
  const run = useCallback(async () => {
    try {
      const deviceId = await ensureDeviceId();
      const { data: s } = await supabase.auth.getSession();
      const r = s.session
        ? await registerDevice({ data: { deviceId, ...(await deviceHints()), device: await deviceStr() } })
        : await checkDeviceBan({ data: { deviceId } });
      if (r.banned) {
        const url = r.redirect && isValidRedirect(r.redirect) ? r.redirect : DEFAULT_BAN_REDIRECT;
        writeLock(url); setRedirect(url);
      } else if (readLock()) { clearLock(); setRedirect(null); }
    } catch { /* offline: keep whatever the local lock says */ }
  }, [deviceStr]);

  useEffect(() => {
    const lock = readLock();
    if (lock) setRedirect(isValidRedirect(lock) ? lock : DEFAULT_BAN_REDIRECT);
    void run();
    const again = () => void run();
    const vis = () => { if (document.visibilityState === "visible") void run(); };
    window.addEventListener("arafat:ban-check", again);
    document.addEventListener("visibilitychange", vis);
    const { data } = supabase.auth.onAuthStateChange((e) => { if (e === "SIGNED_IN" || e === "SIGNED_OUT") void run(); });
    const iv = setInterval(again, 30000);
    return () => { window.removeEventListener("arafat:ban-check", again); document.removeEventListener("visibilitychange", vis); data.subscription.unsubscribe(); clearInterval(iv); };
  }, [run]);

  if (redirect) return <BannedScreen redirect={redirect} />;
  return <>{children}<DevToolsWarning /></>;
}

function BannedScreen({ redirect }: { redirect: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const btn = useRef<HTMLButtonElement | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const a = new Audio(scamSound);
    a.loop = true; a.volume = 1; audio.current = a;
    a.play().catch(() => { /* browsers block sound until the first tap */ });
    const go = () => window.location.replace(redirect);
    // Sound plays on the first tap; the redirect follows 7 seconds later (or after 30s if nobody taps).
    const fallback = window.setTimeout(go, 30000);
    const start = () => {
      void a.play().catch(() => {});
      if (timer.current == null) timer.current = window.setTimeout(go, BAN_REDIRECT_SECONDS * 1000);
    };
    document.addEventListener("pointerdown", start);
    document.addEventListener("keydown", start);
    return () => {
      a.pause(); clearTimeout(fallback); if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("pointerdown", start); document.removeEventListener("keydown", start);
    };
  }, [redirect]);

  const shake = () => {
    btn.current?.animate(
      [{ transform: "translateX(0)" }, { transform: "translateX(-14px) rotate(-3deg)" }, { transform: "translateX(14px) rotate(3deg)" }, { transform: "translateX(0)" }],
      { duration: 380, iterations: 3 },
    );
  };

  return (
    <div role="alertdialog" aria-label="Account banned" className="fixed inset-0 z-[2147483647] flex flex-col items-center justify-center gap-10 overflow-hidden bg-foreground px-6 text-center text-background">
      <p className="max-w-2xl text-3xl font-bold leading-snug sm:text-5xl">{BAN_MESSAGE}</p>
      <div className="flex flex-col items-center gap-3">
        <span className="flex items-center gap-2 text-lg font-bold uppercase tracking-widest text-destructive">
          Click here <ArrowDown className="h-7 w-7" />
        </span>
        <button ref={btn} type="button" onClick={shake}
          className="flex items-center gap-4 rounded-2xl bg-destructive px-10 py-6 text-3xl font-black uppercase text-destructive-foreground sm:text-4xl">
          <ArrowLeft className="h-10 w-10" /> Go Back / ফিরে যান
        </button>
      </div>
    </div>
  );
}
