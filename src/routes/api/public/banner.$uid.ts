import { createFileRoute } from "@tanstack/react-router";

/** Public player banner image proxy. Only numeric UIDs; upstream host stays server-side. */
export const Route = createFileRoute("/api/public/banner/$uid")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ params }) => {
        const uid = String(params.uid ?? "");
        if (!/^\d{5,15}$/.test(uid)) return new Response("bad uid", { status: 400 });
        const rl = await import("@/lib/rate-limit.server");
        const wait = await rl.burstLimit(`banner:${rl.clientIp()}`, 10, 60_000, 120_000);
        if (wait) return new Response("rate limited", { status: 429, headers: { "retry-after": String(wait), "cache-control": "no-store" } });
        const base = "http://example.com/banner?uid={uid}";
        try {
          const r = await fetch(base.replace("{uid}", uid), { signal: AbortSignal.timeout(60000) });
          const type = (r.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
          const len = Number(r.headers.get("content-length") ?? "0");
          if (!r.ok || !["image/png", "image/jpeg", "image/webp"].includes(type) || len > 5_000_000) return new Response("not found", { status: 404 });
          // Upstream is slow (7-10s, 2.6MB); let the CDN keep a copy so repeat views load instantly.
          return new Response(r.body, { headers: { "content-type": type, "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cache-control": "public, max-age=21600, s-maxage=86400, stale-while-revalidate=604800" } });
        } catch {
          return new Response("unavailable", { status: 502 });
        }
      },
    },
  },
});
