import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";

// Public homepage sections, cached in server memory so most visits skip the database.
let cache: { at: number; data: { s: unknown[]; i: unknown[] } } | null = null;
export const getHomeSections = createServerFn({ method: "GET" }).handler(async () => {
  try { setResponseHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300"); } catch { /* SSR call */ }
  if (cache && Date.now() - cache.at < 60_000) return cache.data as never;
  return (await loadSections()) as never;
});

async function loadSections(): Promise<{ s: unknown[]; i: unknown[] }> {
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
    const sig = AbortSignal.timeout(3000);
    const [s, i] = await Promise.all([
      sb.from("home_sections").select("*").order("sort").abortSignal(sig),
      sb.from("home_items").select("*").order("sort").abortSignal(sig),
    ]);
    if (s.error || i.error) throw new Error("load");
    const data = { s: (s.data ?? []) as never[], i: (i.data ?? []) as never[] };
    cache = { at: Date.now(), data };
    return data;
  } catch {
    return cache?.data ?? { s: [], i: [] };
  }
}
