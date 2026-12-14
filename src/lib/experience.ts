/** Browser lifecycle owned by ExperienceManager; no module-scope browser access. */
export const experience = { x: 0, y: 0, scroll: 0, reduced: false, lite: false, hidden: false, visible: true };
const listeners = new Set<(dt: number) => boolean | void>();
let wake: (() => void) | undefined;
export function subscribeMotion(callback: (dt: number) => boolean | void) { listeners.add(callback); wake?.(); return () => { listeners.delete(callback); }; }
export function wakeMotion() { wake?.(); }
export function connectMotion(start: () => void) { wake = start; return () => { wake = undefined; }; }
export function updateMotion(dt: number) { let moving = false; listeners.forEach(fn => { if (fn(dt)) moving = true; }); return moving; }
export function scrollVisibility(y: number, previous: number, anchor: number, hidden: boolean) {
  if (y < 60) return { hidden: false, anchor: y };
  const reversed = (y > previous && y < anchor) || (y < previous && y > anchor);
  const base = reversed ? previous : anchor;
  if (y - base > 46) return { hidden: true, anchor: y };
  if (base - y > 22) return { hidden: false, anchor: y };
  return { hidden, anchor: base };
}
