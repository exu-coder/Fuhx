import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

type Phase = "idle" | "loading" | "done" | "error";

/** Uiverse-style Download → installing ring → Open. `make` builds the file locally; `action` runs a non-file task. */
export function AnimatedDownloadButton({ make, action, filename = "download", label = "Download", doneLabel = "Open", className = "" }: { make?: () => Promise<Blob | null>; action?: () => Promise<unknown>; filename?: string; label?: string; doneLabel?: string; className?: string }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const url = useRef<string | null>(null);
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); }, []);
  async function click() {
    if (phase === "loading") return;
    if (phase === "done") { if (url.current) window.open(url.current, "_blank", "noopener"); else setPhase("idle"); return; }
    setPhase("loading");
    try {
      const wait = new Promise((r) => setTimeout(r, 3500));
      if (url.current) { URL.revokeObjectURL(url.current); url.current = null; }
      if (make) {
        const blob = await make();
        if (!blob) throw new Error("render");
        url.current = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url.current; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        // give the browser a moment to hand the file over before showing success
        await new Promise((r) => setTimeout(r, 300));
      } else if (action) await action();
      await wait;
      setPhase("done");
    } catch (e) { toast.error((e as Error)?.message && (e as Error).message !== "render" ? (e as Error).message : "Download failed"); setPhase("error"); }
  }
  return (
    <button type="button" onClick={click} data-phase={phase} className={`dlv ${className}`} aria-live="polite" aria-label={phase === "done" ? doneLabel : phase === "error" ? "Retry" : label}>
      <span className="dlv-circle" aria-hidden>
        <svg className="dlv-icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 19V5m0 14-4-4m4 4 4-4" /></svg>
        <span className="dlv-square" />
      </span>
      <span className="dlv-title dlv-main">{label}</span>
      <span className="dlv-title dlv-done">{doneLabel}</span>
      <span className="dlv-title dlv-err">আবার চেষ্টা করুন</span>
    </button>
  );
}
