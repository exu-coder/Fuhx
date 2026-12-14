/** Entry popup timing: a timed popup shows until ends_at, then the queued `after` popup returns. */
export type PopupBase = { active: boolean; image_url: string; title: string; text: string; btn_text: string; btn_url: string; version: number };
export type TimedPopup = PopupBase & { ends_at?: string | undefined; after?: PopupBase | undefined };

export function pickPopup<T extends TimedPopup>(v: T | null | undefined, now: number = Date.now()): PopupBase | null {
  if (!v) return null;
  const ended = !!v.ends_at && Number.isFinite(Date.parse(v.ends_at)) && now >= Date.parse(v.ends_at);
  if (!ended) return v.active ? v : null;
  return v.after?.active ? v.after : null;
}
