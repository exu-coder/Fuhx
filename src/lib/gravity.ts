/** Lightweight axis-aligned box physics for the decorative Gravity Mode. Pure, no DOM. */
export type Body = { x: number; y: number; w: number; h: number; vx: number; vy: number; held?: boolean; gone?: boolean };
export type World = { width: number; height: number; gx: number; gy: number; restitution: number };

const G = 2200;
/** The box has an open top: bodies that leave above it are marked gone. */
export function step(bodies: Body[], world: World, rawDt: number) {
  const dt = Math.min(rawDt, 1 / 30);
  const drag = Math.exp(-1.6 * dt);
  for (const b of bodies) {
    if (b.held || b.gone) continue;
    b.vx = (b.vx + world.gx * G * dt) * drag;
    b.vy = (b.vy + world.gy * G * dt) * drag;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y + b.h < -20) b.gone = true;
  }
  const live = bodies.filter((b) => !b.gone);
  for (let it = 0; it < 3; it++) {
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) collide(live[i]!, live[j]!, world.restitution);
    for (const b of live) walls(b, world);
  }
}
export const allGone = (bodies: Body[]) => bodies.length > 0 && bodies.every((b) => b.gone);
function walls(b: Body, w: World) {
  const r = w.restitution;
  if (b.x < 0) { b.x = 0; if (b.vx < 0) b.vx = -b.vx * r; }
  if (b.x + b.w > w.width) { b.x = w.width - b.w; if (b.vx > 0) b.vx = -b.vx * r; }
  if (b.y + b.h > w.height) { b.y = w.height - b.h; if (b.vy > 0) b.vy = -b.vy * r; b.vx *= 0.92; }
}
function collide(a: Body, b: Body, r: number) {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (ox <= 0 || oy <= 0) return;
  const ma = a.held ? 0 : 1, mb = b.held ? 0 : 1, total = ma + mb;
  if (!total) return;
  if (ox < oy) {
    const s = a.x + a.w / 2 < b.x + b.w / 2 ? -1 : 1;
    a.x += s * ox * (ma / total); b.x -= s * ox * (mb / total);
    const rel = a.vx - b.vx; if (rel * s < 0) { const imp = rel * (1 + r) / total; a.vx -= imp * ma; b.vx += imp * mb; }
  } else {
    const s = a.y + a.h / 2 < b.y + b.h / 2 ? -1 : 1;
    a.y += s * oy * (ma / total); b.y -= s * oy * (mb / total);
    const rel = a.vy - b.vy; if (rel * s < 0) { const imp = rel * (1 + r) / total; a.vy -= imp * ma; b.vy += imp * mb; }
    const fr = (a.vx - b.vx) * 0.08; a.vx -= fr * ma; b.vx += fr * mb;
  }
}
/** Phone orientation (degrees) to a unit-ish gravity vector; flat or missing reads as straight down. */
export function tiltGravity(beta: number | null, gamma: number | null) {
  if (beta == null || gamma == null) return { gx: 0, gy: 1 };
  const r = Math.PI / 180, b = beta * r, g = Math.max(-90, Math.min(90, gamma)) * r;
  // Full-range: phone upside down (beta < 0) pulls cards up; flat phone keeps a gentle pull.
  let gx = Math.sin(g) * Math.cos(b), gy = Math.sin(b);
  const m = Math.hypot(gx, gy);
  if (m < 0.2) { const k = m ? 0.2 / m : 0; gx = m ? gx * k : 0; gy = m ? gy * k : 0.2; }
  return { gx, gy };
}
