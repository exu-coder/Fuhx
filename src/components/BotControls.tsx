import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Bot, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getBotControls, setBotEnabled, resetInstantLimit } from "@/lib/admin-tools.functions";

const STAGES = [["preview", "Preview"], ["confirm", "Confirmation"], ["success", "Success"], ["failure", "Failure"]] as const;

/** One-click Telegram bot switch, instant-like limit reset and 7-day refund funnel. */
export function BotControls() {
  const qc = useQueryClient();
  const get = useServerFn(getBotControls), setOn = useServerFn(setBotEnabled), reset = useServerFn(resetInstantLimit);
  const { data, isLoading } = useQuery({ queryKey: ["bot-controls"], queryFn: () => get() });
  const run = async (p: Promise<unknown>, ok: string) => {
    try { await p; toast.success(ok); qc.invalidateQueries({ queryKey: ["bot-controls"] }); } catch (e) { toast.error((e as Error).message); }
  };
  if (isLoading || !data) return <section className="glass p-5 text-sm text-muted-foreground">Loading…</section>;
  return (
    <section className="glass space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Bot className="h-5 w-5 text-primary" /><h3 className="font-display text-lg font-bold">Telegram Bot</h3>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${data.botEnabled ? "bg-primary/15 text-primary" : "bg-destructive/15 text-destructive"}`}>{data.botEnabled ? "ON" : "OFF"}</span></div>
        <Button variant={data.botEnabled ? "outline" : "default"} onClick={() => run(setOn({ data: { on: !data.botEnabled } }), data.botEnabled ? "Bot turned off" : "Bot turned on")}>{data.botEnabled ? "Turn OFF" : "Turn ON"}</Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <p className="text-sm">Instant like limit: <b>{data.limitDay ? `closed (${data.limitDay})` : "open"}</b></p>
        <Button variant="outline" disabled={!data.limitDay} onClick={() => run(reset(), "Instant likes reopened")}><RotateCcw /> Reset limit</Button>
      </div>
      <div className="border-t border-border pt-3">
        <p className="mb-2 text-sm font-semibold">Refund analytics (last 7 days) · refunded ৳{data.refunded}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STAGES.map(([k, l]) => <div key={k} className="rounded-xl border border-border p-3 text-center"><p className="text-xs text-muted-foreground">{l}</p><p className="font-display text-xl font-bold">{data.counts[k] ?? 0}</p></div>)}
        </div>
        <div className="mt-3 max-h-56 space-y-1 overflow-auto text-xs">
          {data.recent.map((e) => <p key={e.id} className="text-muted-foreground"><b className="text-foreground">{e.stage}</b> · {e.source}{e.uid ? ` · UID ${e.uid}` : ""} · ৳{Number(e.amount)} · {new Date(e.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}{e.detail ? ` · ${e.detail}` : ""}</p>)}
          {!data.recent.length && <p className="text-muted-foreground">No refund activity yet.</p>}
        </div>
      </div>
    </section>
  );
}
