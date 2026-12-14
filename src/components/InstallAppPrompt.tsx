import { useEffect, useState } from "react";
import { initInstallCapture, isStandalone, promptInstall } from "@/lib/pwa-install";
import { toast } from "sonner";

const KEY = "arafat_install_hint_seen";

export function installHelp(r: string) {
  if (r === "ios") toast("iPhone: নিচের Share বাটন চাপুন, তারপর \"Add to Home Screen\"");
  else if (r === "manual") toast("ব্রাউজারের মেনু (⋮) থেকে \"Install app\" / \"Add to Home screen\" চাপুন");
}

export function InstallAppPrompt() {
  const [show, setShow] = useState(false);
  const [fade, setFade] = useState(false);
  useEffect(() => {
    initInstallCapture();
    if (isStandalone()) return;
    try { if (localStorage.getItem(KEY)) return; localStorage.setItem(KEY, "1"); } catch { /* ignore */ }
    setShow(true);
    const a = setTimeout(() => setFade(true), 4000);
    const b = setTimeout(() => setShow(false), 4700);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      onClick={async () => { setShow(false); installHelp(await promptInstall()); }}
      className={`fixed bottom-24 left-3 z-50 flex items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-3 py-2.5 text-left text-sm font-bold text-foreground shadow-xl backdrop-blur-xl transition-opacity duration-700 animate-in fade-in slide-in-from-bottom-4 ${fade ? "opacity-0" : "opacity-100"}`}
    >
      <img loading="lazy" decoding="async" src="/icon-192.png" alt="ARAFAT SHOP" width={32} height={32} className="h-8 w-8 rounded-lg" />
      <span>আমাদের অ্যাপ ইন্সটল করুন !</span>
    </button>
  );
}
