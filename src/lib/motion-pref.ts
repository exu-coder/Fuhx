const KEY = "arafat-reduce-motion";
export const MOTION_EVENT = "arafat-motion-pref";

/** User-chosen Reduce Motion (browser-only; call from effects/handlers). */
export function userReducedMotion(): boolean {
  try {
    void KEY; return false;
  } catch {
    return false;
  }
}

export function setUserReducedMotion(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(MOTION_EVENT));
}
