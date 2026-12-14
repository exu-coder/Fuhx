import { useEffect } from 'react';
import { connectMotion, experience, updateMotion, scrollVisibility } from '@/lib/experience';
import { deviceTilt, clampTilt } from '@/lib/motion';
import { MOTION_EVENT } from '@/lib/motion-pref';
export function ExperienceManager() {
  useEffect(() => {
    let frame = 0, last = 0, lastOrient = 0, previous = window.scrollY, anchor = previous;
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { const r = false; experience.reduced = r; document.documentElement.dataset['reduced'] = String(r); if (r) { deviceTilt.x = 0; deviceTilt.y = 0; } start(); };
    window.addEventListener(MOTION_EVENT, sync);
    const tick = (time: number) => {
      frame = 0;
      const dt = Math.min((time - last) / 1000 || .016, .05); last = time;
      const moving = updateMotion(dt);
       if (moving && !experience.reduced) frame = requestAnimationFrame(tick);
    };
    const start = () => { if (!frame) frame = requestAnimationFrame(tick); };
    const scroll = () => {
      const y = Math.max(0, window.scrollY);
      const next = scrollVisibility(y, previous, anchor, experience.hidden);
      anchor = next.anchor; previous = y; experience.scroll = y; experience.hidden = next.hidden;
      const nh = String(next.hidden); if (document.documentElement.dataset['navHidden'] !== nh) document.documentElement.dataset['navHidden'] = nh;
      start();
    };
    const pointer = (e: PointerEvent) => { experience.x = e.clientX / innerWidth * 2 - 1; experience.y = e.clientY / innerHeight * 2 - 1; start(); };
     const touch = (e: TouchEvent) => { const point = e.touches[0]; if (!point) return; experience.x = point.clientX / innerWidth * 2 - 1; experience.y = point.clientY / innerHeight * 2 - 1; start(); };
     const release = () => { experience.x = 0; experience.y = 0; start(); };
    const visibility = () => { experience.visible = !document.hidden; start(); };
    const setLite = () => { experience.lite = document.documentElement.dataset['effects'] === 'lite'; start(); };
    const observer = new MutationObserver(setLite); observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-effects'] });
    const disconnect = connectMotion(start);
    // Always-on phone tilt: gentle, smoothed, clamped.
    const orient = (e: DeviceOrientationEvent) => {
      if ((e.gamma == null && e.beta == null) || experience.reduced) return;
      const now = performance.now(); if (now - lastOrient < 33) return; lastOrient = now;
      deviceTilt.enabled = true;
      const tx = clampTilt((e.gamma || 0) / 20), ty = clampTilt(((e.beta || 0) - 40) / 20);
      const dx = tx - deviceTilt.x, dy = ty - deviceTilt.y; if (Math.abs(dx) < .012 && Math.abs(dy) < .012) return; deviceTilt.x += dx * .12; deviceTilt.y += dy * .12;
      start();
    };
    window.addEventListener('deviceorientation', orient, { passive: true });
    const askIos = () => {
      const api = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
      api?.requestPermission?.().catch(() => undefined);
    };
    window.addEventListener('pointerdown', askIos, { once: true, passive: true });
     window.addEventListener('scroll', scroll, { passive: true }); window.addEventListener('pointermove', pointer, { passive: true }); window.addEventListener('pointerdown', pointer, { passive: true }); window.addEventListener('touchmove', touch, { passive: true }); window.addEventListener('touchend', release, { passive: true }); window.addEventListener('touchcancel', release, { passive: true }); document.addEventListener('visibilitychange', visibility); query.addEventListener('change', sync);
    // Block browser pull-to-refresh on fast swipes at the top; inner scrollers keep working.
    let startY = 0;
    const ptrStart = (e: TouchEvent) => { startY = e.touches[0]?.clientY ?? 0; };
    const ptrMove = (e: TouchEvent) => {
      if (e.touches.length !== 1 || window.scrollY > 0) return;
      const dy = (e.touches[0]?.clientY ?? 0) - startY; if (dy <= 0) return;
      for (let n = e.target as HTMLElement | null; n && n !== document.body; n = n.parentElement) { if (n.scrollTop > 0) return; }
      if (e.cancelable) e.preventDefault();
    };
    window.addEventListener('touchstart', ptrStart, { passive: true });
    window.addEventListener('touchmove', ptrMove, { passive: false });
    sync(); scroll();
    const intro = window.setTimeout(() => { document.documentElement.dataset['introDone'] = ''; }, 1800);
     return () => { window.removeEventListener('touchstart', ptrStart); window.removeEventListener('touchmove', ptrMove); clearTimeout(intro); window.removeEventListener(MOTION_EVENT, sync); disconnect(); observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('deviceorientation', orient); window.removeEventListener('pointerdown', askIos); deviceTilt.enabled = false; window.removeEventListener('scroll', scroll); window.removeEventListener('pointermove', pointer); window.removeEventListener('pointerdown', pointer); window.removeEventListener('touchmove', touch); window.removeEventListener('touchend', release); window.removeEventListener('touchcancel', release); document.removeEventListener('visibilitychange', visibility); query.removeEventListener('change', sync); };
  }, []);
  return null;
}
