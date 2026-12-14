import { useEffect, useState } from "react";
import { getCachedBanner, saveCachedBanner } from "@/lib/banner-cache";
import { ImageOff } from "lucide-react";
import { KELLY_GIF } from "./KellyLoader";

/** Player banner: full image always visible (contain) over a blurred copy that fills empty space on any screen. Retries once on slow-host failure. */
export function PlayerBanner({ uid, className = "" }: { uid: string; className?: string }) {
  const [state, setState] = useState<"load" | "ok" | "err">("load");
  const [tries, setTries] = useState(0);
  const [cached, setCached] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    let url: string | null = null, live = true;
    setChecked(false); setCached(null); setState("load"); setTries(0);
    getCachedBanner(uid).then((b) => {
      if (!live) return;
      if (b) { url = URL.createObjectURL(b); setCached(url); }
      setChecked(true);
    }).catch(() => live && setChecked(true));
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [uid]);
  const remote = `/api/public/banner/${uid}${tries ? `?r=${tries}` : ""}`;
  const src = cached ?? remote;
  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-gold bg-muted ${className}`} style={{ aspectRatio: "2707 / 400", minHeight: 56 }}>
      <span aria-hidden className="tilt-glare" />
      {state === "ok" && (
        <img loading="lazy" decoding="async" src={src} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-lg" />
      )}
      {state === "load" && (
        <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-xs font-bold text-muted-foreground">
          <img loading="lazy" decoding="async" src={KELLY_GIF} alt="" className="h-8 w-auto" />
          <span>Banner loading…</span>
        </div>
      )}
      {state === "err" ? (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs text-muted-foreground"><ImageOff className="h-4 w-4" /> Banner unavailable</div>
      ) : checked && (
        <img loading="lazy" key={`${uid}-${tries}-${cached ? "c" : "n"}`} src={src} alt={`Free Fire banner for UID ${uid}`} decoding="async"
          onLoad={(e) => { setState("ok"); if (!cached) void saveCachedBanner(uid, e.currentTarget); }}
          onError={() => (cached ? setCached(null) : tries < 1 ? setTries(tries + 1) : setState("err"))}
          className={`relative h-full w-full object-contain transition-opacity duration-500 ${state === "ok" ? "opacity-100" : "opacity-0"}`} />
      )}
    </div>
  );
}
