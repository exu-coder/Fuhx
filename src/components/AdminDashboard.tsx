import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Users, Package, Coins, Banknote, Heart, Flame, RefreshCw, Wallet, TrendingUp, Clock, Smartphone, Check, X, Pause, Play, Ban,
} from "lucide-react";
import { dashboardStats, listDevices, decideDevice, listAutoLikes, setAutoLike } from "@/lib/admin.functions";
import { liveStats } from "@/lib/live.functions";
import { Radio, BadgeCheck } from "lucide-react";
import { autoLikeRuns, autoLikeAction } from "@/lib/admin-tools.functions";
import { useState } from "react";
import { Send, History, PlusCircle, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const n = (v: number) => v.toLocaleString("en-US");
const tk = (v: number) => "৳" + n(Math.round(v * 100) / 100);

export function AdminDashboard() {
  const fn = useServerFn(dashboardStats);
  const { data, refetch, isFetching } = useQuery({ queryKey: ["admin-dashboard"], queryFn: () => fn(), refetchInterval: 60_000 });
  const cards = data
    ? [
        { I: Users, v: n(data.users), l: "Users" },
        { I: Package, v: n(data.ordersToday), l: "Orders Today" },
        { I: Coins, v: tk(data.revenueToday), l: "Revenue Today" },
        { I: Banknote, v: tk(data.totalRevenue), l: "Total Revenue" },
        { I: Heart, v: `${n(data.likesToday)} / ${n(data.orderedToday)}`, l: "Delivered / Ordered Today" },
        { I: Coins, v: tk(data.refundsToday), l: "Refunds Today" },
        { I: TrendingUp, v: data.apiSuccess + "%", l: "API Success Rate" },
        { I: Flame, v: n(data.likesAll), l: "Likes Sent (All)" },
        { I: RefreshCw, v: n(data.activeAutoLikes), l: "Active Auto-Likes" },
        { I: Wallet, v: tk(data.pendingFunds), l: "Pending Funds" },
        { I: TrendingUp, v: tk(data.depositsToday), l: "Deposits Today" },
        { I: Clock, v: n(data.pendingOrders), l: "Processing Orders" },
      ]
    : [];
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold">Dashboard</h2>
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh
        </Button>
      </div>
      <LiveNow />
      <div className="grid grid-cols-2 gap-3">
        {cards.map(({ I, v, l }) => (
          <div key={l} className="glass flex items-center gap-3 p-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><I className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="truncate font-display text-xl font-bold">{v}</p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{l}</p>
            </div>
          </div>
        ))}
      </div>
      {data?.week && <RevenueWeek week={data.week} breakdown={data.breakdown} />}
    </section>
  );
}

function RevenueWeek({ week, breakdown }: { week: { day: string; total: number }[]; breakdown: { name: string; total: number }[] }) {
  const max = Math.max(1, ...week.map((d) => d.total));
  const sum = week.reduce((t, d) => t + d.total, 0);
  const bsum = Math.max(1, breakdown.reduce((t, b) => t + b.total, 0));
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="glass space-y-3 p-4">
        <div className="flex items-baseline justify-between"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Last 7 days (net sales)</p><p className="font-display text-lg font-bold">{tk(sum)}</p></div>
        <div className="flex h-32 items-end gap-2">
          {week.map((d) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px] text-muted-foreground">{d.total ? Math.round(d.total) : ""}</span>
              <div className="w-full rounded-t-md bg-primary/80" style={{ height: `${Math.max(3, (d.total / max) * 100)}%` }} />
              <span className="text-[10px] text-muted-foreground">{d.day.slice(8)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="glass space-y-2 p-4">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Sales by service (7 days)</p>
        {breakdown.length === 0 && <p className="text-sm text-muted-foreground">No sales yet</p>}
        {breakdown.map((b) => (
          <div key={b.name} className="space-y-1 text-sm">
            <div className="flex justify-between"><span className="truncate">{b.name}</span><b>{tk(b.total)} · {Math.round((b.total / bsum) * 100)}%</b></div>
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(b.total / bsum) * 100}%` }} /></div>
          </div>
        ))}
        <p className="text-[11px] text-muted-foreground">Net = paid minus refunds. Provider costs are not tracked, so this is sales, not profit.</p>
      </div>
    </div>
  );
}

export function AddDevice() {
  const qc = useQueryClient();
  const list = useServerFn(listDevices);
  const decide = useServerFn(decideDevice);
  const { data = [] } = useQuery({ queryKey: ["admin-devices"], queryFn: () => list() });
  const m = useMutation({
    mutationFn: (v: { id: string; action: "approve" | "decline" | "remove" }) => decide({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-devices"] }),
    onError: (e) => toast.error(e.message),
  });
  const pending = data.filter((d) => d.status === "pending");
  const approved = data.filter((d) => d.status === "approved");
  const Row = ({ d, actions }: { d: (typeof data)[number]; actions: React.ReactNode }) => {
    const info = (d.info ?? {}) as Record<string, unknown>;
    return (
      <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
        <div className="flex items-center gap-2 font-semibold"><Smartphone className="h-4 w-4 text-primary" /> {String(info["platform"] || "Device")} {info["mobile"] ? "(phone)" : ""}</div>
        <p className="text-xs text-muted-foreground break-all">IP {d.ip} · {String(info["screen"] ?? "")} · {String(info["language"] ?? "")} · {String(info["timezone"] ?? "")}</p>
        <p className="text-xs text-muted-foreground break-all">{d.user_agent}</p>
        <p className="text-xs text-muted-foreground">First seen {new Date(d.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</p>
        <div className="flex gap-2">{actions}</div>
      </div>
    );
  };
  return (
    <section className="glass space-y-3 p-5">
      <h2 className="font-display text-lg font-bold uppercase tracking-widest">Add Device</h2>
      <p className="text-sm text-muted-foreground">Approved {approved.length}/3</p>
      {!pending.length && <p className="text-sm text-muted-foreground">No devices waiting.</p>}
      {pending.map((d) => (
        <Row key={d.id} d={d} actions={<>
          <Button size="sm" disabled={m.isPending} onClick={() => m.mutate({ id: d.id, action: "approve" })}><Check /> Approve</Button>
          <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: d.id, action: "decline" })}><X /> Decline</Button>
        </>} />
      ))}
      {approved.length > 0 && <h3 className="pt-2 text-sm font-bold">Approved devices</h3>}
      {approved.map((d) => (
        <Row key={d.id} d={d} actions={
          <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => window.confirm("Remove this device?") && m.mutate({ id: d.id, action: "remove" })}><X /> Remove</Button>
        } />
      ))}
    </section>
  );
}

export function AutoLikeStatus() {
  const qc = useQueryClient();
  const list = useServerFn(listAutoLikes);
  const set = useServerFn(setAutoLike);
  const { data = [] } = useQuery({ queryKey: ["admin-autolikes"], queryFn: () => list() });
  const m = useMutation({
    mutationFn: (v: { id: string; status: "active" | "paused" | "cancelled" }) => set({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-autolikes"] }),
  });
  return (
    <section className="glass space-y-3 p-5">
      <h2 className="font-display text-lg font-bold uppercase tracking-widest">Auto-Like Status</h2>
      <p className="text-sm text-muted-foreground">15+ day packages queue the first batch after purchase, then up to 220 likes daily at 04:30 AM Bangladesh time. Only likes that really arrive are counted.</p>
      {!data.length && <p className="text-sm text-muted-foreground">No auto-like packages yet.</p>}
      {data.map((s) => (
        <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{s.nickname || "Player"} · {s.player_uid}</p>
            <p className="text-xs text-muted-foreground">{s.package_name} · {n(s.likes_total - s.likes_left)}/{n(s.likes_total)} delivered · {n(s.likes_left)} left · {s.status} · last: {s.last_status}{s.last_sent_at ? " " + new Date(s.last_sent_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : ""}</p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${s.likes_total ? ((s.likes_total - s.likes_left) / s.likes_total) * 100 : 0}%` }} /></div>
          </div>
          <SubTools id={s.id} open={(s.status === "active" || s.status === "paused")} refund={s.likes_total ? Math.round(Number(s.order_price ?? 0) * s.likes_left / s.likes_total * 100) / 100 : 0} sent={s.likes_total - s.likes_left} total={s.likes_total} />
          {s.status === "active" && <Button size="icon" variant="ghost" aria-label="Pause" onClick={() => m.mutate({ id: s.id, status: "paused" })}><Pause /></Button>}
          {s.status === "paused" && <Button size="icon" variant="ghost" aria-label="Resume" onClick={() => m.mutate({ id: s.id, status: "active" })}><Play /></Button>}
          
        </div>
      ))}
    </section>
  );
}

function SubTools({ id, open, refund, sent, total }: { id: string; open: boolean; refund: number; sent: number; total: number }) {
  const qc = useQueryClient();
  const runsFn = useServerFn(autoLikeRuns);
  const act = useServerFn(autoLikeAction);
  const [show, setShow] = useState(false);
  const runs = useQuery({ queryKey: ["admin-runs", id], queryFn: () => runsFn({ data: { id } }), enabled: show });
  const m = useMutation({
    mutationFn: (v: { action: "send" | "add" | "refund"; likes?: number }) => act({ data: { id, action: v.action, likes: v.likes ?? 0 } }),
    onSuccess: (r) => { toast.success(r.message); qc.invalidateQueries({ queryKey: ["admin-autolikes"] }); qc.invalidateQueries({ queryKey: ["admin-runs", id] }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <Button size="icon" variant="ghost" aria-label="History" onClick={() => setShow((v) => !v)}><History /></Button>
      {open && <Button size="icon" variant="ghost" aria-label="Send now" disabled={m.isPending} onClick={() => m.mutate({ action: "send" })}><Send /></Button>}
      <Button size="icon" variant="ghost" aria-label="Add or remove likes" disabled={m.isPending} onClick={() => { const v = Number(window.prompt("Likes to add (use minus to remove)", "220")); if (v) m.mutate({ action: "add", likes: v }); }}><PlusCircle /></Button>
      {open && <Button size="sm" variant="outline" className="border-destructive/50 text-destructive" disabled={m.isPending} onClick={() => window.confirm(`Cancel this membership?\n\nDelivered: ${n(sent)} / ${n(total)} likes\nRefund to wallet: ৳${refund.toFixed(2)}\n\nThe remaining likes stop and the money goes back to the user.`) && m.mutate({ action: "refund" })}><Undo2 /> Cancel & Refund ৳{refund.toFixed(2)}</Button>}
      {show && (
        <div className="w-full space-y-1 rounded-md bg-muted/40 p-2 text-xs">
          {!runs.data?.length && <p className="text-muted-foreground">No sends yet.</p>}
          {runs.data?.map((r) => (
            <p key={r.id}>{new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} · {r.source} · {r.delivered}/{r.requested} · {r.note}</p>
          ))}
        </div>
      )}
    </>
  );
}

function LiveNow() {
  const fn = useServerFn(liveStats);
  const [open, setOpen] = useState(false);
  const { data, isError } = useQuery({ queryKey: ["admin-live"], queryFn: () => fn(), refetchInterval: 30_000 });
  const ago = (d: string) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(d)) / 1000)); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m`; };
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="glass flex items-center gap-3 p-4 text-left" aria-expanded={open}>
          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/15 text-success">
            <Radio className="h-5 w-5" />
            {(data?.live ?? 0) > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 animate-pulse rounded-full bg-success" />}
          </span>
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-bold">{isError ? "-" : data ? n(data.live) : "…"}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Live now{data ? ` · ${n(data.signedIn)} logged in` : ""}</p>
          </div>
        </button>
        <div className="glass flex items-center gap-3 p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><BadgeCheck className="h-5 w-5" /></span>
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-bold">{isError ? "-" : data ? n(data.paid) : "…"}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Paid users</p>
          </div>
        </div>
      </div>
      {open && data && (
        <div className="glass space-y-1 p-3 text-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">এখন সাইটে আছে (শেষ ২ মিনিট)</p>
          {data.people.length === 0 && <p className="text-muted-foreground">এই মুহূর্তে কেউ নেই</p>}
          {data.people.map((p, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border py-1.5 last:border-0">
              <span className="min-w-0 truncate">{p.user_id ? <b>{p.name || "User"}</b> : <span className="text-muted-foreground">Guest</span>}{p.pin ? <span className="text-xs text-muted-foreground"> · PIN {p.pin}</span> : null} <span className="text-xs text-muted-foreground">· {p.path}</span></span>
              <span className="shrink-0 text-xs text-muted-foreground">{ago(p.last_seen)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
