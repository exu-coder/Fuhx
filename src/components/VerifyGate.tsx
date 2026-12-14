import { useEffect, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Turnstile } from "@/components/Turnstile";
import { dailyStatus, verifyDaily, verifyGuest } from "@/lib/turnstile.functions";
import { guestNeedsCheck, signedInNeedsCheck } from "@/lib/verify-policy";

/** Central verification manager: guests verify on each protected page visit; signed-in users once per Dhaka day (server-stored). */
export function VerifyGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const status = useServerFn(dailyStatus);
  const daily = useServerFn(verifyDaily);
  const guest = useServerFn(verifyGuest);
  const [hydrated, setHydrated] = useState(false);
  const [guestOkPath, setGuestOkPath] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  useEffect(() => setHydrated(true), []);
  // Leaving a page forgets the guest pass, so revisiting asks again.
  useEffect(() => { setGuestOkPath((p) => (p === pathname ? p : null)); setErr(null); }, [pathname]);

  const q = useQuery({
    queryKey: ["turnstile-daily", user?.id],
    enabled: !!user && signedInNeedsCheck(pathname),
    queryFn: () => status(),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });

  let need: "guest" | "daily" | null = null;
  if (hydrated && !loading) {
    if (user) { if (signedInNeedsCheck(pathname) && q.data && !q.data.verified) need = "daily"; }
    else if (guestNeedsCheck(pathname) && guestOkPath !== pathname) need = "guest";
  }

  async function onToken(t: string | null) {
    if (!t || busy) return;
    setBusy(true); setErr(null);
    try {
      const r = need === "daily" ? await daily({ data: { token: t } }) : await guest({ data: { token: t } });
      if (r.ok) {
        if (need === "daily") await qc.invalidateQueries({ queryKey: ["turnstile-daily"] });
        else setGuestOkPath(pathname);
      } else { setErr(r.error); setResetKey((k) => k + 1); }
    } catch {
      setErr("Verification service unavailable. Please retry."); setResetKey((k) => k + 1);
    } finally { setBusy(false); }
  }

  return (
    <>
      {children}
      {need && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/90 px-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Security check">
          <div className="glass w-full max-w-sm space-y-4 p-6 text-center">
            <ShieldCheck className="mx-auto h-10 w-10 text-primary" />
            <h2 className="text-xl font-bold">Security check</h2>
            <p className="text-sm text-muted-foreground">
              {need === "daily" ? "Verify once today to keep shopping on ARAFAT SHOP." : "Confirm you are human to open this page."}
            </p>
            <Turnstile action={need} onToken={onToken} resetKey={resetKey} />
            {busy && <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Checking...</p>}
            {err && (
              <div className="text-sm text-destructive">
                <p>{err}</p>
                <button type="button" onClick={() => { setErr(null); setResetKey((k) => k + 1); }} className="mt-1 font-semibold underline">Try again</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
