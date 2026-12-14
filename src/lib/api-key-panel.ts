/** A disabled personal query may retain cached data: never expose it while signed out/loading. */
export function apiKeyPanelState(signedIn: boolean, loading: boolean, data?: { locked: boolean }) {
  if (loading) return "loading";
  if (!signedIn) return "sign-in";
  if (!data) return "loading";
  return data.locked ? "locked" : "eligible";
}