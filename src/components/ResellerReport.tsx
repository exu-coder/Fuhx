import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { BarChart3, RefreshCw, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getResellerReport } from "@/lib/reseller.functions";

export function ResellerReport() {
  const load = useServerFn(getResellerReport);
  const q = useQuery({ queryKey: ["reseller-report"], queryFn: () => load(), refetchInterval: 60_000 });
  const [open, setOpen] = useState<string | null>(null);
  const list = q.data?.resellers ?? [];
  const tot = list.reduce((a, r) => ({ o: a.o + r.orders, f: a.f + r.failed, s: a.s + r.spent }), { o: 0, f: 0, s: 0 });
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xl font-bold"><BarChart3 size={18} /> Reseller Report (৩০ দিন)</h3>
        <Button size="sm" variant="outline" disabled={q.isFetching} onClick={() => q.refetch()}><RefreshCw className={q.isFetching ? "animate-spin" : ""} /></Button>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[["অর্ডার", tot.o], ["ফেইল", tot.f], ["খরচ", `৳${tot.s.toFixed(0)}`]].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border border-border bg-secondary/40 p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-bold">{v}</p></div>
        ))}
      </div>
      {q.isLoading && <div className="h-24 animate-pulse rounded-xl bg-secondary/40" />}
      {list.map((r) => (
        <div key={r.user_id} className="rounded-xl border border-border bg-card/60 p-3">
          <button className="w-full text-left" onClick={() => setOpen(open === r.user_id ? null : r.user_id)}>
            <p className="font-bold"><span className="gold-badge mr-2">RESELLER</span>{r.name || "(নাম নেই)"} <span className="text-xs text-muted-foreground">PIN {r.pin}</span></p>
            <p className="mt-1 text-sm text-muted-foreground">ব্যালেন্স ৳{r.balance.toFixed(2)}{r.telegram ? " (Telegram)" : ""} · রেট {r.likeRate == null ? "ডিফল্ট" : `৳${r.likeRate}`}/220</p>
            <p className="text-sm">অর্ডার {r.orders} · সফল {r.completed} · <span className={r.failed ? "text-destructive" : ""}>ফেইল {r.failed}</span> · লাইক {r.likes.toLocaleString()} · খরচ ৳{r.spent.toFixed(2)}</p>
          </button>
          {open === r.user_id && (
            <div className="mt-2 space-y-1 border-t border-border pt-2 text-xs">
              {r.recentFails.length === 0 ? <p className="text-muted-foreground">কোনো ফেইল নেই</p> : r.recentFails.map((f) => (
                <p key={f.id} className="flex gap-1"><AlertTriangle size={12} className="mt-0.5 shrink-0 text-destructive" />#{f.id} {f.item} · UID {f.uid}{f.nick ? ` (${f.nick})` : ""} · {f.status}{f.refunded ? ` · রিফান্ড ৳${f.refunded}` : ""}{f.note ? ` · ${f.note}` : ""} · {new Date(f.at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "short", timeStyle: "short" })}</p>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
