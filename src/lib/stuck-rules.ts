/** Owner alert rule: a like order still "processing" after this many minutes is reported once to the owner bot. */
export const STUCK_ORDER_MINUTES = 10;

export type StuckRow = { id: number; created_at: string };

/** Orders older than the threshold that were not reported before. */
export function pickStuckOrders<T extends StuckRow>(rows: T[], reported: Iterable<number>, now: number, minutes = STUCK_ORDER_MINUTES): T[] {
  const seen = new Set(reported);
  const cutoff = now - minutes * 60_000;
  return rows.filter((r) => !seen.has(r.id) && new Date(r.created_at).getTime() <= cutoff);
}

/** Keep only ids that are still stuck, so the remembered list never grows forever. */
export function pruneReported(reported: Iterable<number>, stillProcessing: Iterable<number>): number[] {
  const live = new Set(stillProcessing);
  return [...new Set(reported)].filter((id) => live.has(id));
}

export function minutesStuck(createdAt: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60_000));
}
