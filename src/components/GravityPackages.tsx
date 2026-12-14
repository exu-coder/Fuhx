import { useEffect, useRef, type ReactNode } from "react";
import { allGone, step, tiltGravity, type Body } from "@/lib/gravity";
import { experience } from "@/lib/experience";

type Props = { active: boolean; children: ReactNode; className?: string };

/** Visual-only physics: cards keep their DOM and handlers; transforms are removed on exit. */
export function GravityPackages({ active, children, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!active || !box) return;
    const items = Array.from(box.children).slice(0, 24) as HTMLElement[];
    const rect = box.getBoundingClientRect();
    const height = Math.max(rect.height + 140, Math.min(window.innerHeight * 0.7, 560));
    box.style.height = `${height}px`;
    const origin = items.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left - rect.left, y: r.top - rect.top }; });
    const bodies: Body[] = items.map((el, i) => ({ x: origin[i]!.x, y: origin[i]!.y, w: el.offsetWidth, h: el.offsetHeight, vx: (Math.random() - 0.5) * 700, vy: -100 - Math.random() * 200 }));
    const world = { width: rect.width, height, gx: 0, gy: 1, restitution: experience.reduced ? 0 : 0.32 };
    let frame = 0, last = performance.now(), held: { b: Body; dx: number; dy: number; px: number; py: number; t: number } | null = null;
    let respawnAt = 0;
    const loop = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      step(bodies, world, dt);
      if (allGone(bodies) && !respawnAt) respawnAt = now + 450;
      if (respawnAt && now >= respawnAt) {
        // Every package left through the open top: drop them back into their slots.
        respawnAt = 0;
        bodies.forEach((b, i) => { b.gone = false; b.held = false; b.x = origin[i]!.x; b.y = origin[i]!.y - 60; b.vy = 200; b.vx = 0; });
        held = null;
      }
      bodies.forEach((b, i) => {
        const tilt = experience.reduced ? 0 : Math.max(-12, Math.min(12, b.vx * 0.02));
        items[i]!.style.transform = `translate3d(${b.x - origin[i]!.x}px,${b.y - origin[i]!.y}px,0) rotate(${tilt}deg)`;
      });
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const orient = (e: DeviceOrientationEvent) => { const g = tiltGravity(e.beta, e.gamma); world.gx = g.gx; world.gy = g.gy; };
    window.addEventListener("deviceorientation", orient);
    const local = (e: PointerEvent) => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = (e: PointerEvent) => {
      const p = local(e);
      const b = [...bodies].reverse().find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
      if (!b) return;
      e.preventDefault(); box.setPointerCapture(e.pointerId);
      b.held = true; b.vx = b.vy = 0; held = { b, dx: p.x - b.x, dy: p.y - b.y, px: p.x, py: p.y, t: performance.now() };
    };
    const move = (e: PointerEvent) => {
      if (!held) return;
      const p = local(e), now = performance.now(), dt = Math.max((now - held.t) / 1000, 0.008);
      held.b.vx = (p.x - held.px) / dt; held.b.vy = (p.y - held.py) / dt;
      held.b.x = Math.max(0, Math.min(world.width - held.b.w, p.x - held.dx));
      held.b.y = Math.max(-held.b.h * 2, Math.min(world.height - held.b.h, p.y - held.dy));
      held.px = p.x; held.py = p.y; held.t = now;
    };
    const up = () => { if (held) { held.b.held = false; held.b.vx = Math.max(-1600, Math.min(1600, held.b.vx)); held.b.vy = Math.max(-1600, Math.min(1600, held.b.vy)); held = null; } };
    box.addEventListener("pointerdown", down); box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("deviceorientation", orient);
      box.removeEventListener("pointerdown", down); box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up); box.removeEventListener("pointercancel", up);
      box.style.height = "";
      items.forEach((el) => { el.style.transform = ""; });
    };
  }, [active]);
  return <div ref={ref} className={className} data-gravity={active || undefined}>{children}</div>;
}

/** iOS needs an explicit permission request from a tap; other browsers resolve immediately. */
export async function requestTiltPermission() {
  const D = (globalThis as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  try { if (D?.requestPermission) return (await D.requestPermission()) === "granted"; } catch { return false; }
  return true;
}
