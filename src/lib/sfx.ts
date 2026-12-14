// Zero-download synthesized UI sounds (Web Audio). Browser-only; call from handlers/effects.
const KEY = "arafat.sfx";
let ctx: AudioContext | null = null;
export const sfxEnabled = () => typeof localStorage !== "undefined" && localStorage.getItem(KEY) !== "off";
export const setSfx = (on: boolean) => localStorage.setItem(KEY, on ? "on" : "off");
function ac() {
  if (!sfxEnabled()) return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch { return null; }
}
function tone(f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to?: number) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
const buzz = (_ms: number | number[]) => { /* vibration disabled by owner */ };
export const sfx = {
  click() { tone(1800, 0, 0.04, 0.04, "triangle", 900); buzz(8); },
  tick() { tone(2400, 0, 0.025, 0.025, "square"); },
  lock() { tone(880, 0, 0.08, 0.06, "square", 1760); tone(1760, 0.09, 0.18, 0.05, "sine"); buzz([15, 30, 25]); },
  /** Premium purchase chime: warm pad, bell arpeggio with soft overtones, then a coin "cha-ching" sparkle. */
  success() {
    tone(392, 0, 0.9, 0.035, "sine"); tone(523.25, 0, 0.9, 0.03, "sine");
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { const at = 0.06 + i * 0.075; tone(f, at, 0.7, 0.05, "triangle"); tone(f * 2, at, 0.35, 0.012, "sine"); tone(f * 3.01, at, 0.2, 0.006, "sine"); });
    tone(2637, 0.42, 0.09, 0.03, "square", 3520); tone(3520, 0.5, 0.6, 0.028, "triangle"); tone(4186, 0.56, 0.7, 0.016, "sine");
    buzz([20, 40, 60]);
  },
  /** Soft counter tick for the animated amount. */
  count() { tone(3200, 0, 0.02, 0.012, "triangle", 2400); },
  blast() { tone(140, 0, 0.35, 0.09, "sawtooth", 40); tone(2600, 0.02, 0.4, 0.03, "sine", 600); },
};
