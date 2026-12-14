import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";

// Warning-only deterrent: never bans, blocks, or changes orders. Detection is heuristic.
// Not dismissible: stays while the developer panel appears open, hides when it closes.
export function DevToolsWarning() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const isDesktop = window.matchMedia("(pointer: fine)").matches;
    if (!isDesktop) return;
    const panelOpen = () =>
      window.outerWidth - window.innerWidth > 200 || window.outerHeight - window.innerHeight > 250;
    let keyUntil = 0;
    const check = () => setShow(panelOpen() || Date.now() < keyUntil);
    const key = (e: KeyboardEvent) => {
      const k = e.key.toUpperCase();
      if (k === "F12" || ((e.ctrlKey || e.metaKey) && e.shiftKey && ["I", "J", "C"].includes(k)) || ((e.ctrlKey || e.metaKey) && k === "U")) {
        keyUntil = Date.now() + 3000;
        setShow(true);
      }
    };
    check();
    const timer = window.setInterval(check, 1000);
    window.addEventListener("resize", check);
    window.addEventListener("keydown", key);
    return () => { window.clearInterval(timer); window.removeEventListener("resize", check); window.removeEventListener("keydown", key); };
  }, []);
  if (!show) return null;
  return (
    <div role="alert" className="fixed inset-x-0 top-3 z-[9999] mx-auto flex w-[min(92vw,420px)] items-center gap-3 rounded-xl border border-destructive bg-background p-3 text-foreground shadow-lg">
      <ShieldAlert className="h-5 w-5 shrink-0 text-destructive" />
      <p className="flex-1 text-sm font-semibold">Developer option বন্ধ করুন</p>
    </div>
  );
}
