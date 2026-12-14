import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Activity, Search } from "lucide-react";
import { listUserActivity } from "@/lib/admin-tools.functions";

const LABEL: Record<string, string> = {
  payment_link: "পেমেন্ট লিংক তৈরি", order: "অর্ডার", order_no_balance: "টাকা নাই — ফাও অর্ডার চেষ্টা", order_failed: "অর্ডার ব্যর্থ",
};

export function UserActivityAdmin() {
  const fn = useServerFn(listUserActivity);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const { data = [], isFetching } = useQuery({ queryKey: ["user-activity", term], queryFn: () => fn({ data: { q: term } }), refetchInterval: 30_000 });
  return (
    <div className="glass-card rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2 font-bold"><Activity className="h-5 w-5 text-primary" /> User Activity <span className="text-xs text-muted-foreground font-normal">(শেষ ৩ দিন)</span></div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setTerm(q); }}>
        <input className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" placeholder="নাম, ফোন বা PIN" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="rounded-xl bg-primary px-3 text-primary-foreground"><Search className="h-4 w-4" /></button>
      </form>
      {isFetching && !data.length ? <div className="h-20 animate-pulse rounded-xl bg-muted" /> : null}
      {!isFetching && !data.length ? <p className="text-sm text-muted-foreground">কোনো activity নেই।</p> : null}
      <ul className="space-y-2">
        {data.map((a) => {
          const d = a.detail as { kind?: string; item?: string; uid?: string; price?: number; amount?: number; status?: string };
          return (
            <li key={a.id} className={`rounded-xl border p-3 text-sm ${a.ok ? "border-border" : "border-destructive/50 bg-destructive/5"}`}>
              <div className="flex justify-between gap-2">
                <span className="font-semibold">{a.name || "(নাম নেই)"} <span className="text-xs text-muted-foreground">PIN {a.pin}</span></span>
                <span className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "short", timeStyle: "short" })}</span>
              </div>
              <div className={a.ok ? "text-foreground" : "text-destructive"}>{LABEL[a.kind] ?? a.kind}</div>
              <div className="text-xs text-muted-foreground">
                {[d.kind && `Type: ${d.kind}`, d.item && `Item: ${d.item}`, d.uid && `UID: ${d.uid}`, d.price != null && `৳${d.price}`, d.amount != null && `৳${d.amount}`, d.status && `Status: ${d.status}`].filter(Boolean).join(" · ")}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
