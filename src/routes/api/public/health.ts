import { createFileRoute } from "@tanstack/react-router";

/**
 * Uptime-monitor endpoint (UptimeRobot / BetterStack): checks the database with a 5s limit.
 * Returns 200 when healthy, 503 when the database is slow or unreachable. No user data is returned.
 */
export const Route = createFileRoute("/api/public/health")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        const started = Date.now();
        let db: "ok" | "error" = "ok";
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error("db timeout")), 5000);
          });
          const query = supabaseAdmin.from("settings").select("key").limit(1).maybeSingle();
          const { error } = (await Promise.race([query, timeout])) as { error: unknown };
          if (error) db = "error";
        } catch {
          db = "error";
        } finally {
          if (timer) clearTimeout(timer);
        }
        const healthy = db === "ok";
        return Response.json(
          { status: healthy ? "up" : "degraded", db, ms: Date.now() - started, time: new Date().toISOString() },
          { status: healthy ? 200 : 503, headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
