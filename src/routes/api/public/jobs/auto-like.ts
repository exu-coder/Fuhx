import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Minute cron: enqueues the 04:30 batch once, and re-wakes the serial dispatcher while work is pending. Never calls a provider itself. */
async function run(request: Request) {
    const authFailure = await authenticateCronRequest(request);
    if (authFailure) return authFailure;
    const { queueRpc, wakeLikeQueue } = await import("@/lib/like-queue.server");
    await (await import("@/lib/money.server")).settleAutoLikeRemainders().catch(() => 0);
    const count = Number(await queueRpc("enqueue_daily_like_jobs")) || 0;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count: pending } = await supabaseAdmin.from("like_delivery_queue")
      .select("id", { count: "exact", head: true }).in("status", ["pending", "ready", "failed_attempt", "settling"]);
    // Dispatcher has global concurrency 1, so repeated wakes never cause parallel provider calls.
    if (count > 0 || (pending ?? 0) > 0) await wakeLikeQueue().catch(() => undefined);
    return Response.json({ enqueued: count, pending: pending ?? 0 });
}

// POST: Supabase pg_cron / external schedulers. GET: Vercel Cron (sends Authorization: Bearer $CRON_SECRET;
// set CRON_SECRET to the same value as LOVABLE_CRON_SECRET so one secret covers both).
export const Route = createFileRoute("/api/public/jobs/auto-like")({
  staticData: { sitemap: false },
  server: { handlers: { POST: ({ request }) => run(request), GET: ({ request }) => run(request) } },
});
