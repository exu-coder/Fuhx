import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { INSTANT_MAX_LIKES } from "./rules";

/** Public-only projection. No sessions, wallet reads, or privileged client. */
export const getPublicApiDocs = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_ANON_KEY"];
  const url = process.env["SUPABASE_URL"];
  if (!key || !url) throw new Error("Documentation temporarily unavailable");
  const db = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
  const { data: categories, error: categoryError } = await db.from("categories").select("id").eq("fulfillment", "likes").eq("active", true);
  if (categoryError) throw new Error("Documentation temporarily unavailable");
  const ids = (categories ?? []).map(c => c.id);
  const result = ids.length
    ? await db.from("packages").select("id,name,likes,price,kind,days").eq("active", true).in("category_id", ids).order("price")
    : { data: [], error: null };
  if (result.error) throw new Error("Documentation temporarily unavailable");
  const all = (result.data ?? []).filter(p => p.likes > 0 && (p.kind === "single" || p.kind === "membership"))
    .map(p => {
      const instant = p.kind === "single" && p.likes <= INSTANT_MAX_LIKES;
      return { id: p.id, name: p.name, likes: p.likes, price: Number(p.price), type: instant ? "instant" as const : "auto" as const, totalLikes: p.kind === "membership" ? p.likes * Math.max(1, Number(p.days ?? 1)) : p.likes };
    });
  const packages = [...all.filter(p => p.type === "instant"), ...all.filter(p => p.type === "auto")];
  const { getRequest } = await import("@tanstack/react-start/server");
  const host = new URL(getRequest().url).hostname;
  const origin = host === "www.example.com" || host === "example.com" ? `https://${host}` : "https://fflikesbd.shop";
  const baseUrl = `${origin}/api/public/v1/like`;
  const membershipUrl = `${origin}/api/public/v1/membership`;
  const { docsContent } = await import("./api-docs-content.server");
  return { baseUrl, membershipUrl, packages, content: docsContent(baseUrl, "YOUR_API_KEY", membershipUrl) };
});