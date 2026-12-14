/** Fake-offline trap: tampered request bodies get a generic "server offline" error so attackers learn nothing about the schema. Owner-written (non-ASCII) messages still reach real users. */
export const TRAP_MSG = "Connection timed out. Server offline.";
export function trap<T>(parse: () => T): T {
  try { return parse(); } catch (e) {
    const issues = (e as { issues?: { message?: string }[] }).issues;
    const m = issues?.[0]?.message;
    throw new Error(m && /[^\x00-\x7F]/.test(m) ? m : TRAP_MSG);
  }
}
