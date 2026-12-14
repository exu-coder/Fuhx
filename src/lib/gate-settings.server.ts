import type { GeoFlags } from "./geo-guard";

/**
 * One cached read for the switches every page request needs (site down + geo flags).
 * A cold server used to make two separate database trips before sending any HTML; now it makes one.
 * No promise is shared between requests: the server runtime cancels I/O that outlives its own request.
 */
export type GateSettings = { down: boolean; geo: GeoFlags };
const TTL = 30_000;
let cache: { at: number; value: GateSettings } | null = null;

async function load(): Promise<GateSettings> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("settings").select("key,value")
    .in("key", ["site_down", "geo_bd_only", "geo_vpn_block"]).abortSignal(AbortSignal.timeout(800));
  if (error) throw error;
  const m = new Map((data ?? []).map((r) => [r.key, r.value]));
  // Missing site_down = down (owner asked to keep it down); missing geo switches = off.
  return { down: !m.has("site_down") || m.get("site_down") === true, geo: { bdOnly: m.get("geo_bd_only") === true, vpnBlock: m.get("geo_vpn_block") === true } };
}

export async function gateSettings(): Promise<GateSettings> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  try {
    const value = await load();
    cache = { at: Date.now(), value };
    return value;
  } catch {
    // Fail open with the last known value so a slow database never blocks the site.
    return cache?.value ?? { down: false, geo: { bdOnly: false, vpnBlock: false } };
  }
}

export function clearGateCache() { cache = null; }
