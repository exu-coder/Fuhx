import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

import { renderErrorPage } from "./lib/error-page";
import { geoVerdict, blockPage } from "./lib/geo-guard";
import { countryFromHeaders } from "./lib/edge-headers";

const errorMiddleware = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) return next();
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Bangladesh-only access (country from Vercel/Cloudflare edge headers). VPN/datacenter block needs Cloudflare ASN data and is skipped when absent.
// Bangladesh-only access + VPN/datacenter block, before any page or server function runs.
const geoGuard = createMiddleware().server(async ({ next, request }) => {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/lovable/")) return next();
  const cf = (request as unknown as { cf?: { country?: string; asn?: number; asOrganization?: string } }).cf;
  const { geoFlags } = await import("./lib/geo-settings.server");
  const verdict = geoVerdict({
    path: url.pathname, host: request.headers.get("host") ?? url.host,
    country: countryFromHeaders(request.headers) ?? cf?.country, asn: cf?.asn, org: cf?.asOrganization,
    ua: request.headers.get("user-agent"),
  }, await geoFlags());
  if (verdict !== "allow") {
    return new Response(blockPage(verdict), { status: 403, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }) as never;
  }
  return next();
});

const securityHeaders = createMiddleware().server(async ({ next, request }) => {
  if (new URL(request.url).pathname.startsWith("/lovable/")) return next();
  const result = await next();
  const r = result as unknown as { response?: Response } & Response;
  const res: Response | undefined = (r as object) instanceof Response ? r : r.response;
  if (res?.headers) {
    const h = res.headers;
    const host = (request.headers.get("host") ?? "").toLowerCase();
    const isPublicDomain = /(^|\.)fflikesbd\.shop$/.test(host.split(":")[0] ?? "");
    h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
    // Real domain: no editor origins leaked. Preview hosts still allow the editor frame.
    h.set("Content-Security-Policy", (isPublicDomain ? "frame-ancestors 'self'" : "frame-ancestors 'self' https://lovable.dev https://*.lovable.dev https://*.lovable.app https://*.lovableproject.com") + "; object-src 'none'; base-uri 'self'; upgrade-insecure-requests");
    h.set("X-Content-Type-Options", "nosniff");
    h.set("Referrer-Policy", "strict-origin-when-cross-origin");
    h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    h.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    // Browser caching for repeat visits on slow networks. Hashed build files never change; icons revalidate daily.
    const path = new URL(request.url).pathname;
    if (res.ok && /^\/assets\/.+-[A-Za-z0-9_-]{6,}\.[a-z0-9]+$/.test(path)) h.set("Cache-Control", "public, max-age=31536000, immutable");
    else if (res.ok && /^\/(favicon[^/]*|icon-\d+\.png|[^/]+\.webmanifest)$/.test(path)) h.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
    // Homepage HTML is the same for every visitor (sign-in lives in the browser), so the CDN edge (Vercel/Cloudflare) may keep it 30s.
    // Browsers still re-check every visit; query strings (?ref=, ?sw=off) and every other page always reach the server.
    else if (isPublicDomain && request.method === "GET" && path === "/" && !new URL(request.url).search && res.status === 200
      && (h.get("content-type") ?? "").includes("text/html") && !h.has("set-cookie")) h.set("Cache-Control", "public, max-age=0, s-maxage=30");
  }
  return result;
});

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [errorMiddleware, geoGuard, securityHeaders, csrfMiddleware],
  functionMiddleware: [attachSupabaseAuth],
}));
