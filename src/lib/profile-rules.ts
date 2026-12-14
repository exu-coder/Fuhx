import { PROFILE_ICONS } from "./profile-icons";
/** Empty name = skip (allowed); otherwise 2-24 chars after trim. Mirrors complete_profile_setup. */
export function profileNameError(name: string): boolean {
  const n = name.trim();
  return n.length > 0 && (n.length < 2 || n.length > 24);
}
export const isProfileIcon = (u: string) => PROFILE_ICONS.includes(u) && /^\/profile-icons\/pi_\d{6,12}\.jpg$/.test(u);
