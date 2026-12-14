import { useEffect, useState } from "react";
import kellyGif from "@/assets/kelly-running.gif";

export const KELLY_GIF = kellyGif;

/** Full-screen loader: Kelly running with a 0-100% red progress bar. */
export function KellyLoader({ label = "Loading", done = false }: { label?: string; done?: boolean }) {
  const [expired, setExpired] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setExpired(true), 12000); return () => clearTimeout(timer); }, []);
  const [p, setP] = useState(0);
  useEffect(() => {
    if (done) { setP(100); return; }
    const id = setInterval(() => setP((v) => (v < 92 ? v + Math.max(1, (92 - v) / 12) : v)), 80);
    return () => clearInterval(id);
  }, [done]);
  if (expired) return <div role="status" className="loading-status">{label}…</div>;
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[100] flex items-center justify-center bg-background/60 backdrop-blur-sm">
      <div className="kelly-card flex w-56 flex-col items-center rounded-2xl border bg-card px-5 py-4">
        <img src={KELLY_GIF} alt="" className="h-14 w-auto" />
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-muted">
          <div className="kelly-bar h-full transition-[width] duration-150" style={{ width: `${p}%` }} />
        </div>
        <p className="mt-2 flex w-full justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span className="truncate">{label}</span><span className="tabular-nums">{Math.round(p)}%</span>
        </p>
      </div>
    </div>
  );
}
