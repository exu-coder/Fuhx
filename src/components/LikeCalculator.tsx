import { likeCompareAt, discountPct } from "@/lib/discount";
import { useEffect, useRef, useState } from "react";
import { Calculator } from "lucide-react";
import { CUSTOM_MAX, CUSTOM_MIN, LIKE_STEP, customPrice, snapCustomLikes } from "@/lib/rules";
import { cn } from "@/lib/utils";

export const CALC_MAX = CUSTOM_MAX;
const SLIDER_MAX = 99_880 + LIKE_STEP;
const PRESETS = [1540, 3300, 6600, 13200, 22000, 55000, 100000];

function useCount(target: number) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current, t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 420), e = 1 - Math.pow(1 - p, 3);
      const cur = start + (target - start) * e;
      setV(cur); from.current = cur;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

type Props = { value: string; rate: number; active: boolean; onChange: (v: string) => void; onActivate: () => void; title: string };
export function LikeCalculator({ value, rate, active, onChange, onActivate, title }: Props) {
  const likes = Math.min(CALC_MAX, snapCustomLikes(Number(value)));
  const price = customPrice(likes, rate);
  const shownLikes = useCount(likes), shownPrice = useCount(price);
  const pct = ((likes - CUSTOM_MIN) / (CALC_MAX - CUSTOM_MIN)) * 100;
  const set = (n: number) => { onActivate(); onChange(String(n)); };
  return (
    <div className={cn("like-calc mt-5", active && "is-active")} onClick={onActivate}>
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold uppercase tracking-wider">{title}</h3>
        <Calculator size={20} className="text-primary" />
      </div>
      <p className="mt-3 text-sm font-bold">Likes: {likes.toLocaleString("en-US")}</p>
      <input
        type="range" aria-label={title} min={CUSTOM_MIN} max={SLIDER_MAX} step={LIKE_STEP} value={likes === CALC_MAX ? SLIDER_MAX : likes}
        onChange={(e) => { const v = Number(e.target.value); set(v >= SLIDER_MAX ? CALC_MAX : v); }}
        className="like-calc-range mt-3 w-full" style={{ ["--p" as string]: `${pct}%` }}
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {PRESETS.map((n) => (
          <button key={n} type="button" className={cn("like-calc-pill", likes === n && "is-on")} onClick={(e) => { e.stopPropagation(); set(n); }}>
            {n.toLocaleString("en-US")}
          </button>
        ))}
      </div>
      <div className="mt-5 flex items-end justify-between border-t border-dashed border-border pt-4">
        <div>
          <span className="font-display text-4xl font-bold tabular-nums">{Math.round(shownLikes).toLocaleString("en-US")}</span>
          <span className="ml-2 text-sm text-muted-foreground">Likes</span>
          <p className="text-xs text-muted-foreground">৳{rate} / 220 likes</p>
        </div>
        <div className="text-right">
          <s className="deal-was block">৳{likeCompareAt(Math.round(shownPrice))}</s>
          <span className="font-display text-4xl font-bold text-gold tabular-nums">৳{Math.round(shownPrice)}</span>
          <p className="text-xs text-muted-foreground"><span className="deal-chip">-{discountPct(Math.round(shownPrice), likeCompareAt(Math.round(shownPrice)))}% OFF</span> Total</p>
        </div>
      </div>
    </div>
  );
}
