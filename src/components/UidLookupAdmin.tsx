import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, Undo2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uidLookup, refundUidPackage } from "@/lib/admin-tools.functions";

const tk = (v: number) => "৳" + (Math.round(v * 100) / 100).toLocaleString("en-US");
const dt = (s: string) => new Date(s).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });

/** Admin: type a Free Fire UID, see delivered/left likes and taka value left, refund with one click. */
export function UidLookupAdmin() {
  const [input, setInput] = useState("");
  const [uid, setUid] = useState("");
  const look = useServerFn(uidLookup), refund = useServerFn(refundUidPackage);
  const q = useQuery({ queryKey: ["admin-uid", uid], queryFn: () => look({ data: { uid } }), enabled: !!uid });
  const m = useMutation({
    mutationFn: (id: string) => refund({ data: { id } }),
    onSuccess: (r) => { (r.ok ? toast.success : toast.error)(r.message); q.refetch(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const d = q.data;
  return (
    <section className="glass space-y-4 p-4">
      <h3 className="font-display text-lg font-bold">UID info & refund</h3>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = input.replace(/\D/g, ""); if (v.length < 6) { toast.error("Enter a valid UID"); return; } setUid(v); }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} inputMode="numeric" placeholder="Free Fire UID"
          className="h-10 flex-1 rounded-lg border border-input bg-background/60 px-3 outline-none focus:border-primary" />
        <Button type="submit" disabled={q.isFetching}><Search className="size-4" /> Search</Button>
        {uid && <Button type="button" variant="outline" onClick={() => q.refetch()} aria-label="Refresh"><RefreshCw className="size-4" /></Button>}
      </form>
      {q.isFetching && !d && <p className="text-sm text-muted-foreground">Loading…</p>}
      {q.error && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[["Likes bought (open)", d.totals.likes_bought], ["Delivered", d.totals.likes_delivered], ["Likes left", d.totals.likes_left], ["Value left", tk(d.totals.taka_left)], ["Instant delivered", d.totals.instant_delivered]].map(([l, v]) => (
              <div key={String(l)} className="rounded-xl border border-border bg-background/50 p-3">
                <p className="text-[0.7rem] uppercase tracking-wider text-muted-foreground">{l}</p>
                <p className="text-lg font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          <p className="text-sm">UID <b>{d.uid}</b> {d.nickname && <>· {d.nickname}</>}</p>
          {d.owners.map((o) => (
            <p key={o.id} className="text-sm text-muted-foreground">
              Buyer: <b className="text-foreground">{o.name || "(no name)"}</b> · PIN {o.pin} · {o.telegram ? "Telegram balance" : "Wallet"} {o.balance === null ? "unavailable" : tk(o.balance)}
              {o.reseller && <span className="gold-badge ml-2">RESELLER</span>}
            </p>
          ))}
          <div className="space-y-2">
            <h4 className="font-semibold">Auto-like packages</h4>
            {!d.packages.length && <p className="text-sm text-muted-foreground">None</p>}
            {d.packages.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm">
                <div>
                  <p className="font-semibold">#{p.order_id} · {p.package_name} · <span className="uppercase">{p.status}</span></p>
                  <p className="text-muted-foreground">Delivered {p.delivered}/{p.likes_total} · Left {p.likes_left} · Paid {tk(p.order_price)} · Value left {tk(p.value_left)}</p>
                </div>
                {p.refundable && p.value_left > 0 && (
                  <Button size="sm" variant="destructive" disabled={m.isPending}
                    onClick={() => { if (confirm(`Refund ${tk(p.value_left)} for ${p.likes_left} undelivered likes?`)) m.mutate(p.id); }}>
                    <Undo2 className="size-4" /> Refund {tk(p.value_left)}
                  </Button>
                )}
              </div>
            ))}
          </div>
          <div className="space-y-1">
            <h4 className="font-semibold">Orders</h4>
            {!d.orders.length && <p className="text-sm text-muted-foreground">None</p>}
            {d.orders.map((o) => (
              <p key={o.id} className="text-sm text-muted-foreground">#{o.id} · {o.package_name} · {o.delivered_likes ?? "-"}/{o.likes} · {tk(o.price)}{o.refunded_amount > 0 && ` (refunded ${tk(o.refunded_amount)})`} · {o.status} · {dt(o.created_at)}</p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
