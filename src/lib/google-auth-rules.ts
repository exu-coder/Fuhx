/** Keep the editor's managed popup; external hosting uses the configured provider directly. */
export function usesManagedGoogleAuth(origin: string, development: boolean): boolean {
  return development || new URL(origin).hostname.endsWith(".lovable.app");
}

export function googleReturnUrl(origin: string): string {
  // This is the public app return URL, NOT the provider's /auth/v1/callback.
  return new URL("/auth", origin).href;
}