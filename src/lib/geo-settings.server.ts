import type { GeoFlags } from "./geo-guard";
import { gateSettings, clearGateCache } from "./gate-settings.server";

/** Reads the owner's geo switches (missing = OFF), shared with the site-down check in one cached read. */
export async function geoFlags(): Promise<GeoFlags> {
  return (await gateSettings()).geo;
}
export function clearGeoCache() { clearGateCache(); }
