import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
// Owner-supplied category covers (Nov 12) take precedence over stored images.
const COVERS: Record<string, string> = { freefirelike: "/ff-like-cover.webp", "tcp-bot": "/tcp-bot-cover.webp" };
let lastGood: unknown = null;
let lastAt = 0;
export const getCatalog = createServerFn({ method: "GET" }).handler(async () => {
  // Public catalog only (no personal data): short browser cache, background refresh. Prices are re-quoted server-side at checkout.
  try { setResponseHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=300"); } catch { /* SSR call */ }
  // Serve a 30s-fresh copy instantly; owner edits appear within ~30 seconds.
  if (lastGood && Date.now() - lastAt < 30_000) return lastGood as Awaited<ReturnType<typeof loadCatalog>>;
  return loadCatalog();
});

async function loadCatalog() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_ANON_KEY"];
  const url = process.env["SUPABASE_URL"];
  if (!key || !url) throw new Error("Shop temporarily unavailable");
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  // Cold start: retry once with a timeout, then fall back to the last good copy instead of crashing the page.
  for (let attempt = 0; attempt < 2; attempt++) {
  try {
  const sig = () => AbortSignal.timeout(attempt ? 6000 : 4500);
  const [categories, products, banners, rate] = await Promise.all([
    client.from("categories").select("id,name,slug,active,sort,fulfillment,description,artwork,image_url").eq("active", true).order("sort").abortSignal(sig()),
    client
      .from("packages")
      .select("id,name,kind,likes,days,price,active,sort,category_id,description,image_url")
      .eq("active", true)
      .order("sort").abortSignal(sig()),
    client.from("banners").select("*").eq("active", true).order("sort").abortSignal(sig()),
    client.from("settings").select("value").eq("key", "custom_price_per_220").abortSignal(sig()).maybeSingle(),
  ]);
  if (categories.error || products.error || banners.error) throw new Error("Could not load shop");
  const result = {
    categories: (categories.data ?? []).map((c) => (COVERS[c.slug] ? { ...c, image_url: COVERS[c.slug] as string } : c)),
    products: products.data ?? [],
    banners: banners.data ?? [],
    rate: Number(rate.data?.value ?? 9),
  };
  lastGood = result; lastAt = Date.now();
  return result;
  } catch (e) { if (attempt === 1) { if (lastGood) return lastGood as never; throw e; } }
  }
  throw new Error("Could not load shop");
}
