import { isActiveStatus, pollWhileActive } from "@/lib/poll-rules";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Ticket } from "lucide-react";
import { toast } from "sonner";
import { getGloryOrders } from "@/lib/glory.functions";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { renderReceipt } from "@/lib/receipt-canvas";
import { GloryOrdersSkel } from "@/components/PageSkeleton";

const fmt = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });

export function GloryOrders() {
  const fn = useServerFn(getGloryOrders);
  const { data, isLoading } = useQuery({ queryKey: ["glory-orders"], queryFn: () => fn(), refetchInterval: (q) => pollWhileActive(q.state.data, (o) => isActiveStatus(o.status)) });
  if (isLoading) return <GloryOrdersSkel />;
  if (!data?.length) return <p className="glass p-6 text-center text-sm text-muted-foreground">এখনো কোনো Glory Credit অর্ডার নেই।</p>;
  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold">GLORY CREDITS</h2>
      {data.map((o) => {
        const ref = o.id.slice(0, 8).toUpperCase(), paid = o.price - o.refunded;
        return (
          <div key={o.id} className="glass space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 font-display text-lg font-bold"><Ticket className="h-5 w-5 text-primary" /> #{ref}</p>
              <span className="rounded-full bg-accent px-3 py-1 text-sm font-semibold capitalize text-accent-foreground">{o.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-border bg-card/60 p-3 text-sm">
              <span className="text-muted-foreground">Credits</span><span className="text-right font-semibold">{o.delivered} / {o.credits}</span>
              <span className="text-muted-foreground">Price</span><span className="text-right font-mono font-bold text-primary">৳{paid.toFixed(2)}</span>
              {o.refunded > 0 && <><span className="text-muted-foreground">Refunded</span><span className="text-right font-mono text-success">৳{o.refunded.toFixed(2)}</span></>}
              <span className="text-muted-foreground">Coupon</span>
              <span className="text-right">{o.code ? <button type="button" onClick={() => { void navigator.clipboard?.writeText(o.code!); toast.success("Coupon copied"); }} className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2 py-0.5 font-mono text-xs font-bold hover:bg-primary/15">{o.code}<Copy size={12} /></button> : "-"}</span>
              <span className="text-muted-foreground">Date</span><span className="text-right text-xs">{fmt(o.created_at)}</span>
            </div>
            <AnimatedDownloadButton className="w-full" label="Download Receipt" filename={`arafat-glory-${ref}.png`} make={() => renderReceipt({ title: "Glory Credit Receipt", ref: `ORDER #${ref}`, date: fmt(o.created_at), status: o.status, total: `Tk ${paid.toFixed(2)}`, rows: [["Credits", `${o.delivered} / ${o.credits}`], ["Coupon", o.code ?? "-"], ...(o.refunded > 0 ? [["Refunded", `Tk ${o.refunded.toFixed(2)}`] as [string, string]] : [])] })} />
          </div>
        );
      })}
    </div>
  );
}
