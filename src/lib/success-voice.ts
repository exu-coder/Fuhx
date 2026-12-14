import voice from "@/assets/addmoney_success_voice.mp3";

// Add Money success announcement ("আরাফাত শপে টাকা অ্যাড সম্পূর্ণ হয়েছে"). Owner wants it always on, so it ignores the click-sound toggle.
let el: HTMLAudioElement | null = null;
let waiting = false;
function audio() {
  if (typeof Audio === "undefined") return null;
  el ??= Object.assign(new Audio(voice), { preload: "auto" });
  return el;
}
// Events browsers accept as a user gesture for audio (pointerdown alone is not one on touch screens).
const GESTURES = ["pointerup", "touchend", "click", "keydown", "mousedown"] as const;
/** Plays the voice. When the phone blocks autoplay (e.g. right after returning from the payment page),
 *  it plays on the user's very next tap anywhere, including the tap that closes the popup. */
export function playAddMoneyVoice() {
  const a = audio(); if (!a) return;
  a.currentTime = 0; a.volume = 1;
  a.play().catch(() => {
    if (waiting) return;
    waiting = true;
    const off = () => { waiting = false; GESTURES.forEach((e) => window.removeEventListener(e, onGesture, true)); };
    const onGesture = () => { if (!a.paused) return; a.currentTime = 0; a.play().then(off, () => { /* keep waiting for a real gesture */ }); };
    GESTURES.forEach((e) => window.addEventListener(e, onGesture, { capture: true, passive: true }));
  });
}
export function stopAddMoneyVoice() { if (el) { el.pause(); el.currentTime = 0; } }
