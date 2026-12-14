import { useEffect } from "react";
import { sfx } from "@/lib/sfx";

/** Global tactile click sound + phone-tilt CSS vars (--tilt-x/--tilt-y, -1..1). rAF-throttled, passive. */
export function FxManager() {
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0, tx = 0, ty = 0, asked = false;
    const apply = () => { raf = 0; root.style.setProperty("--tilt-x", tx.toFixed(3)); root.style.setProperty("--tilt-y", ty.toFixed(3)); };
    const queue = () => { if (!raf) raf = requestAnimationFrame(apply); };
    const onOri = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      const nx = Math.max(-1, Math.min(1, e.gamma / 30)), ny = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
      if (Math.abs(nx - tx) < 0.02 && Math.abs(ny - ty) < 0.02) return;
      tx = nx; ty = ny; queue();
    };
    const onMove = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; queue(); };
    const onDown = (e: PointerEvent) => {
      const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
      if (!asked && DOE?.requestPermission) { asked = true; DOE.requestPermission().catch(() => {}); }
      if ((e.target as Element | null)?.closest?.("button,a,[role=button]")) sfx.click();
    };
    window.addEventListener("deviceorientation", onOri, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener("deviceorientation", onOri); window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerdown", onDown); };
  }, []);
  return null;
}
