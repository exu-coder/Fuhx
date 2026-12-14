import { useEffect, useRef } from 'react';
import { experience, subscribeMotion, wakeMotion } from '@/lib/experience';
import { observeViewport } from '@/lib/viewport';
import { deviceTilt, scrollDepth } from '@/lib/motion';

/** Category-only decorative layers; the homepage's scene is untouched. */
export function CategoryAtmosphere() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    let visible = false, dirty = true, x = 0, y = 0;
    const unobserve = observeViewport(el, inView => {
      visible = inView; dirty = true; el.dataset['offscreen'] = String(!visible);
      if (visible) wakeMotion();
    });
    const off = subscribeMotion(dt => {
      if (!visible) return false;
      if (experience.reduced) { dirty = true; if (el.style.transform !== 'none') el.style.transform = 'none'; return false; }
      const tx = (deviceTilt.enabled ? deviceTilt.x : experience.x) * 7;
      const ty = (deviceTilt.enabled ? deviceTilt.y : experience.y) * 5 + scrollDepth(experience.scroll) * 22;
      if (!dirty && Math.abs(tx-x) + Math.abs(ty-y) < .01) return false;
      dirty = false; const k = 1 - Math.exp(-4 * dt); x += (tx - x) * k; y += (ty - y) * k;
      el.style.transform = `translate3d(${x}px,${y}px,0)`;
      return Math.abs(tx-x) + Math.abs(ty-y) > .01;
    });
    return () => { unobserve(); off(); };
  }, []);
  return <div ref={ref} className="collection-atmosphere" aria-hidden="true"><span className="collection-orbit"/><span className="collection-orbit collection-orbit-back"/><span className="collection-prism"/><span className="collection-prism collection-prism-back"/><span className="collection-spark"/><span className="collection-spark collection-spark-back"/></div>;
}