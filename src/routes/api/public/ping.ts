import { createFileRoute } from "@tanstack/react-router";

// Tiny reachability probe for the offline detector: no data, no DB, never cached.
const ok = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
export const Route = createFileRoute("/api/public/ping")({
  staticData: { sitemap: false },
  server: { handlers: { GET: async () => ok(), HEAD: async () => ok() } },
});
