/** Smart polling: refetch only while something is still in progress, otherwise no background polling (saves backend usage). */
const ACTIVE = new Set(["pending", "processing", "queued", "calling", "uncertain", "sending", "charging", "running"]);

export const POLL_MS = 10_000;

export function isActiveStatus(status: string | null | undefined): boolean {
  return !!status && ACTIVE.has(status.toLowerCase());
}

/** Returns the poll interval while any row is active, else false (polling off). */
export function pollWhileActive<T>(rows: readonly T[] | undefined, isActive: (row: T) => boolean, ms = POLL_MS): number | false {
  return rows?.some(isActive) ? ms : false;
}
