import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";

export type RecentOrder = { nick: string; package_name: string; price: number; created_at: string };

// Proxied server-side so the browser never talks to the backend host for this list.
let roCache: { at: number; data: RecentOrder[] } | null = null;
export const getRecentOrders = createServerFn({ method: "GET" }).handler(async (): Promise<RecentOrder[]> => {
  try { setResponseHeader("Cache-Control", "public, max-age=15, stale-while-revalidate=60"); } catch { /* SSR call */ }
  if (roCache && Date.now() - roCache.at < 15_000) return roCache.data;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const sb = createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false },
    global: { fetch: (input, init) => {
      const h = new Headers(init?.headers);
      if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
      h.set("apikey", key);
      return fetch(input, { ...init, headers: h });
    } },
  });
  try {
    const { data, error } = await sb.rpc("recent_orders").abortSignal(AbortSignal.timeout(1200));
    if (error) return roCache?.data ?? [];
    const rows = ((data ?? []) as any[]).slice(0, 30).map((o) => ({ nick: String(o.nick ?? ""), package_name: String(o.package_name ?? ""), price: Number(o.price), created_at: String(o.created_at ?? "") }));
    roCache = { at: Date.now(), data: rows };
    return rows;
  } catch { return roCache?.data ?? []; }
});
