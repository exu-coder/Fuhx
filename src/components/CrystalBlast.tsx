import { useEffect, useRef } from "react";
import { sfx } from "@/lib/sfx";

/** One-shot neon crystal burst on a canvas from the receipt centre; ~1.4s then stops (no idle cost). */
export function CrystalBlast({ delay = 1500, quiet = false }: { delay?: number; quiet?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    let raf = 0;
    const timer = setTimeout(() => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      const g = cv.getContext("2d"); if (!g) return; g.scale(dpr, dpr);
      const cs = getComputedStyle(document.documentElement);
      const cols = ["--primary", "--gold", "--accent", "--success"].map((v) => cs.getPropertyValue(v).trim()).filter(Boolean);
      const palette: string[] = cols.length ? cols : ["#3D7EAE", "#e7c46a", "#5de2a3"]; const c0 = palette[0] ?? "#3D7EAE";
      const cx = w / 2, cy = h / 2, N = w < 500 ? 46 : 70;
      const ps = Array.from({ length: N }, () => { const a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 9; return { x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, r: 3 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: palette[(Math.random() * palette.length) | 0] ?? c0 }; });
      if (!quiet) { sfx.blast(); setTimeout(() => sfx.success(), 120); }
      const t0 = performance.now(), D = 1400;
      const draw = (now: number) => {
        const p = (now - t0) / D; g.clearRect(0, 0, w, h);
        if (p >= 1) return;
        if (p < 0.25) { g.globalAlpha = (0.25 - p) * 2.4; const rg = g.createRadialGradient(cx, cy, 0, cx, cy, 40 + p * 900); rg.addColorStop(0, c0); rg.addColorStop(1, "transparent"); g.fillStyle = rg; g.fillRect(0, 0, w, h); }
        g.globalAlpha = 1 - p;
        for (const q of ps) {
          q.x += q.vx; q.y += q.vy; q.vx *= 0.97; q.vy = q.vy * 0.97 + 0.18; q.rot += q.vr;
          g.save(); g.translate(q.x, q.y); g.rotate(q.rot); g.fillStyle = q.c;
          g.beginPath(); g.moveTo(0, -q.r * 1.6); g.lineTo(q.r, 0); g.lineTo(0, q.r * 1.6); g.lineTo(-q.r, 0); g.closePath(); g.fill();
          g.restore();
        }
        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [delay, quiet]);
  return <canvas ref={ref} aria-hidden className="txs-blast" />;
}
