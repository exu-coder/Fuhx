import { useEffect, useRef, useState } from "react";

export const TURNSTILE_SITE_KEY = "0x4AAAAAAGnYSGN1WV6qd6SP";

type TS = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id: string) => void;
};
declare global { interface Window { turnstile?: TS } }

let loader: Promise<TS> | null = null;
/** The challenge script is third-party and render-blocking in spirit: start it
 * only once the browser is idle (or shortly after), so the auth form paints
 * first. The widget still renders identically — just after first paint. */
function loadTurnstile(): Promise<TS> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loader) {
    loader = new Promise((res, rej) => {
      const start = () => {
        const s = document.createElement("script");
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.async = true;
        s.onload = () => (window.turnstile ? res(window.turnstile) : rej(new Error("no turnstile")));
        s.onerror = () => { loader = null; rej(new Error("load failed")); };
        document.head.appendChild(s);
      };
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
      if (ric) ric(start, { timeout: 1500 });
      else setTimeout(start, 0);
    });
  }
  return loader;
}

/** Genuine Cloudflare Turnstile widget. `onToken(null)` fires on expiry/error. `resetKey` change re-renders a fresh challenge. */
export function Turnstile({ action, onToken, resetKey = 0 }: { action: string; onToken: (t: string | null) => void; resetKey?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let id: string | null = null;
    let dead = false;
    setFailed(false);
    loadTurnstile().then((ts) => {
      if (dead || !ref.current) return;
      id = ts.render(ref.current, {
        sitekey: TURNSTILE_SITE_KEY, action,
        theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
        callback: (t: string) => cb.current(t),
        "expired-callback": () => cb.current(null),
        "error-callback": () => { cb.current(null); setFailed(true); },
      });
    }).catch(() => !dead && setFailed(true));
    return () => { dead = true; if (id && window.turnstile) window.turnstile.remove(id); };
  }, [action, resetKey, attempt]);
  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={ref} className="min-h-[65px]" />
      {failed && (
        <div className="text-center text-xs text-muted-foreground">
          <p>Verification could not load. Check your connection.</p>
          <button type="button" onClick={() => setAttempt((a) => a + 1)} className="mt-1 font-semibold text-primary underline">Retry</button>
        </div>
      )}
    </div>
  );
}
