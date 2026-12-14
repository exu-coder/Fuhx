let ctx: AudioContext | null = null;
const KEY = "arafat_sound";
let preference = true;

export function soundEnabled() {
  if (typeof window === "undefined") return true;
  try { preference = localStorage.getItem(KEY) !== "off"; } catch { /* Keep the in-memory preference when storage is blocked. */ }
  return preference;
}
export function setSoundEnabled(on: boolean) {
  preference = on;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* The control remains functional without persistence. */ }
}

export function playClick() {
  if (!soundEnabled()) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(1800, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.05);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.08);
  } catch {
    /* audio unavailable */
  }
}

export function installGlobalClickSound() {
  const handler = (e: MouseEvent) => {
    const el = (e.target as HTMLElement | null)?.closest("button, a, [role=button], [role=switch]");
    if (el) playClick();
  };
  document.addEventListener("click", handler, true);
  return () => document.removeEventListener("click", handler, true);
}
