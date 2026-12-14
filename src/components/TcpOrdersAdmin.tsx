import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTcpAdmin, refundTcpOrder, decideTcpOrder } from "@/lib/tcp-bot.functions";

const fmt = (s: string) => new Date(s).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" });

export function TcpOrdersAdmin() {
  const get = useServerFn(getTcpAdmin), refund = useServerFn(refundTcpOrder), decide = useServerFn(decideTcpOrder), qc = useQueryClient();
  const { data, isPending } = useQuery({ queryKey: ["tcp-admin"], queryFn: () => get() });
  const [q, setQ] = useState("");
  const m = useMutation({
    mutationFn: (id: string) => refund({ data: { id } }),
    onSuccess: (r) => { toast.success(`Refunded ৳${r.refunded}`); void qc.invalidateQueries({ queryKey: ["tcp-admin"] }); },
    onError: (e) => { toast.error(e.message); void qc.invalidateQueries({ queryKey: ["tcp-admin"] }); },
  });
  const d = useMutation({
    mutationFn: (v: { id: string; approve: boolean }) => decide({ data: v }),
    onSuccess: (_r, v) => { toast.success(v.approve ? "APPROVED — bot is now ACTIVE" : "Declined"); void qc.invalidateQueries({ queryKey: ["tcp-admin"] }); },
    onError: (e) => { toast.error(e.message); void qc.invalidateQueries({ queryKey: ["tcp-admin"] }); },
  });
  const s = q.trim().toLowerCase();
  const orders = (data?.orders ?? []).filter((o) => !s || [o.token, o.name, o.support_pin, o.telegram_id ?? "", o.guildid, ...(o.friend_uids ?? [])].some((v) => String(v).toLowerCase().includes(s)));
  return (
    <section className="glass space-y-3 p-5">
      <h2 className="font-display text-lg font-bold uppercase tracking-widest">TCP Orders ({data?.orders.length ?? 0})</h2>
      <label className="flex items-center gap-2 rounded-lg border border-input bg-background/60 px-3">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input className="h-10 w-full bg-transparent outline-none" placeholder="Token, name, PIN, UID, Telegram ID" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!isPending && orders.length === 0 && <p className="text-sm text-muted-foreground">No TCP orders</p>}
      {orders.map((o) => {
        const done = ["refunded", "charge_failed", "awaiting_charge"].includes(o.status);
        return (
          <div key={o.id} className="space-y-2 rounded-xl border border-border bg-card p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">{o.name} · <span className="font-mono">{o.token}</span></p>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${o.status === "active" ? "bg-success/15 text-success" : o.status === "refunded" ? "bg-destructive/15 text-destructive" : "bg-muted"}`}>{o.status}</span>
            </div>
            <p className="text-muted-foreground">৳{o.price} · {o.days} days · {o.audience} · PIN {o.support_pin}{o.telegram_id ? ` · TG ${o.telegram_id}` : " · Wallet"}</p>
            <p className="text-muted-foreground">Ordered {fmt(o.created_at)} · Expires {fmt(o.expires_at)} · Panel {o.provisioning}</p>
            <p className="break-all">Guild: {o.guild_join ? o.guildid : "No"} · Friends: {(o.friend_uids ?? []).join(", ")}</p>
            {o.panel_msg && <p className="break-words text-muted-foreground">Panel: {o.panel_msg}</p>}
            {o.status === "pending" && o.provisioning === "timeout" && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={d.isPending} onClick={() => window.confirm(`Approve ${o.token} as ACTIVE?`) && d.mutate({ id: o.id, approve: true })}>Approve — ACTIVE</Button>
                <Button size="sm" variant="outline" disabled={d.isPending} onClick={() => window.confirm(`Decline ${o.token}? No auto-refund.`) && d.mutate({ id: o.id, approve: false })}>Decline — বাদ</Button>
              </div>
            )}
            {!done && (
              <Button size="sm" variant="destructive" disabled={m.isPending} onClick={() => window.confirm(`Refund ৳${o.price} for ${o.token}? Bot will be stopped.`) && m.mutate(o.id)}>
                <RotateCcw /> Refund ৳{o.price}
              </Button>
            )}
          </div>
        );
      })}
    </section>
  );
}
