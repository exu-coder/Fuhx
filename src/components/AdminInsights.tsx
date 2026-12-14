import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Activity, Ban, ChevronDown, ChevronUp, Crown, KeyRound, Lock, Medal, RefreshCw, Search, ShieldCheck, Trophy, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setBanned } from "@/lib/admin-tools.functions";
import { getApiUserActivity, getTopSpenders, listApiUsers, listBannedUsers } from "@/lib/admin-insights.functions";

const field = "h-10 min-w-0 rounded-lg border border-input bg-background/60 px-3 text-sm outline-none focus:border-primary";
const when = (d: string | null) => (d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : "-");
const tk = (n: number) => `৳${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const H = ({ children, icon: Icon }: { children: React.ReactNode; icon: typeof Ban }) => (
  <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-widest"><Icon className="h-5 w-5 text-primary" />{children}</h2>
);
const Avatar = ({ src, name }: { src: string | null; name: string }) =>
  src ? <img loading="lazy" decoding="async" src={src} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
    : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted font-bold">{(name || "U")[0]}</span>;
const match = (q: string, ...v: (string | null | undefined)[]) => !q || v.some((x) => x?.toLowerCase().includes(q.toLowerCase()));

/* ---------------- Banned users ---------------- */
export function BannedUsersAdmin() {
  const list = useServerFn(listBannedUsers), ban = useServerFn(setBanned);
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const { data, isLoading, refetch, isFetching } = useQuery({ queryKey: ["admin-banned"], queryFn: () => list() });
  const unban = useMutation({
    mutationFn: (userId: string) => ban({ data: { userId, banned: false } }),
    onSuccess: () => { toast.success("User unbanned — account and devices unlocked"); qc.invalidateQueries({ queryKey: ["admin-banned"] }); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e) => toast.error(e.message),
  });
  const users = (data?.users ?? []).filter((u) => match(q, u.name, u.email, u.phone, u.pin, u.telegramId, u.id));
  return (
    <section className="glass space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <H icon={Ban}>Banned Users</H>
        <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}><RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh</Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {isLoading ? "Loading…" : `${data?.users.length ?? 0} জন banned`}{data && data.deviceOnly > 0 ? ` · ${data.deviceOnly}টি device আলাদাভাবে blocked (account ছাড়া)` : ""}
      </p>
      <input className={field + " w-full"} placeholder="নাম, Email, ফোন, PIN, Telegram ID দিয়ে খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
      {!isLoading && users.length === 0 && <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">কোনো banned user নেই</p>}
      {users.map((u) => (
        <div key={u.id} className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Avatar src={u.avatar} name={u.name} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{u.name} <span className="ml-1 rounded bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground">BANNED</span></p>
                <p className="truncate text-xs text-muted-foreground">{u.email ?? u.phone ?? "-"}</p>
              </div>
            </div>
            <Button size="sm" variant="outline" disabled={unban.isPending}
              onClick={() => window.confirm(`Unban ${u.name}? Account আর ${u.devices}টি device আবার খুলে যাবে।`) && unban.mutate(u.id)}>
              <ShieldCheck /> Unban
            </Button>
          </div>
          <p className="text-xs">Reason <b>{u.reason}</b> · Banned {when(u.bannedAt)} · Locked devices <b>{u.devices}</b></p>
          <p className="break-all text-xs text-muted-foreground">PIN {u.pin} · Telegram {u.telegramId || "-"} · Wallet {tk(u.balance)} · Bonus {tk(u.bonus)} · Spent {tk(u.spent)} · Joined {when(u.joined)}</p>
        </div>
      ))}
    </section>
  );
}

/* ---------------- API monitor ---------------- */
const TONE: Record<string, string> = { ok: "border-l-success", bad: "border-l-destructive", warn: "border-l-primary", info: "border-l-border" };
const FILTERS = [["all", "All"], ["order", "Orders"], ["call", "Calls"], ["nobal", "No balance"], ["lock", "Locks"], ["key", "Keys"], ["alert", "Alerts"]] as const;

function ApiActivity({ userId }: { userId: string }) {
  const get = useServerFn(getApiUserActivity);
  const [f, setF] = useState<(typeof FILTERS)[number][0]>("all");
  const { data, isLoading } = useQuery({ queryKey: ["admin-api-activity", userId], queryFn: () => get({ data: { userId } }) });
  if (isLoading || !data) return <p className="p-3 text-xs text-muted-foreground">Loading activity…</p>;
  const events = f === "all" ? data.events : data.events.filter((e) => e.kind === f);
  const count = (k: string) => data.events.filter((e) => e.kind === k).length;
  return (
    <div className="space-y-3 rounded-lg bg-muted/40 p-3 text-xs">
      <p className="break-all">Email <b>{data.email ?? "-"}</b> · PIN <b>{data.pin}</b> · Telegram <b>{data.telegramId ?? "-"}</b> · Balance <b>{tk(data.balance)}</b> · Bonus <b>{tk(data.bonus)}</b> · Joined {when(data.joined)}</p>
      <div className="space-y-1">
        <p className="font-semibold">API keys</p>
        {data.keys.map((k, i) => <p key={i} className="font-mono">{k.label} · created {when(k.created)} · {k.revoked ? <span className="text-destructive">revoked {when(k.revoked)}</span> : <span className="text-success">active</span>}</p>)}
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Activity filter">
        {FILTERS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={f === k} onClick={() => setF(k)}
            className={`rounded-full border px-2.5 py-1 font-semibold ${f === k ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60"}`}>
            {l}{k !== "all" ? ` ${count(k)}` : ` ${data.events.length}`}
          </button>
        ))}
      </div>
      <ol className="max-h-[28rem] space-y-1.5 overflow-y-auto pr-1">
        {events.length === 0 && <li className="text-muted-foreground">কিছু নেই</li>}
        {events.map((e, i) => (
          <li key={i} className={`rounded-md border border-border border-l-4 bg-background/60 px-2.5 py-1.5 ${TONE[e.tone] ?? ""}`}>
            <p className="flex flex-wrap justify-between gap-x-2"><b>{e.title}</b><span className="text-muted-foreground">{when(e.at)}</span></p>
            <p className="break-all text-muted-foreground">{e.detail}</p>
          </li>
        ))}
      </ol>
      <p className="text-[10px] text-muted-foreground">সর্বশেষ 300 call, 200 order ও 200 lock/no-balance event দেখানো হচ্ছে।</p>
    </div>
  );
}

export function ApiMonitorAdmin() {
  const list = useServerFn(listApiUsers);
  const [q, setQ] = useState(""); const [open, setOpen] = useState<string | null>(null);
  const [only, setOnly] = useState<"all" | "active" | "locked">("all");
  const { data = [], isLoading, refetch, isFetching } = useQuery({ queryKey: ["admin-api-users"], queryFn: () => list(), refetchInterval: 60_000 });
  const rows = useMemo(() => data.filter((u) =>
    match(q, u.name, u.pin, u.telegramId, u.key, u.userId) &&
    (only === "all" || (only === "active" ? u.calls24 > 0 || u.orders24 > 0 : u.keyLockSec > 0 || u.noBalanceLockSec > 0))), [data, q, only]);
  const locked = data.filter((u) => u.keyLockSec > 0 || u.noBalanceLockSec > 0).length;
  const active24 = data.filter((u) => u.calls24 > 0 || u.orders24 > 0).length;
  return (
    <section className="glass space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <H icon={Activity}>API Monitor</H>
        <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}><RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh</Button>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg border border-border p-2"><p className="text-lg font-bold">{data.length}</p><p className="text-muted-foreground">API users</p></div>
        <div className="rounded-lg border border-border p-2"><p className="text-lg font-bold">{active24}</p><p className="text-muted-foreground">Active 24h</p></div>
        <div className="rounded-lg border border-destructive/40 p-2"><p className="text-lg font-bold text-destructive">{locked}</p><p className="text-muted-foreground">Locked now</p></div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div className="relative min-w-0"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <input className={field + " w-full pl-9"} placeholder="নাম, PIN, Telegram ID, key" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Show" className={field} value={only} onChange={(e) => setOnly(e.target.value as typeof only)}>
          <option value="all">All</option><option value="active">Active 24h</option><option value="locked">Locked</option>
        </select>
      </div>
      {isLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
      {!isLoading && rows.length === 0 && <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">কেউ নেই</p>}
      {rows.map((u) => {
        const isOpen = open === u.userId;
        return (
          <div key={u.userId} className="space-y-2 rounded-lg border border-border p-3 text-sm">
            <button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : u.userId)}>
              <span className="flex min-w-0 items-center gap-2">
                <Avatar src={u.avatar} name={u.name} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{u.name}{u.banned && <span className="ml-1 text-destructive">(banned)</span>}</span>
                  <span className="block truncate font-mono text-xs text-muted-foreground"><KeyRound className="mr-1 inline h-3 w-3" />{u.key ?? "no active key"} · PIN {u.pin}</span>
                </span>
              </span>
              {isOpen ? <ChevronUp className="h-5 w-5 shrink-0" /> : <ChevronDown className="h-5 w-5 shrink-0" />}
            </button>
            {(u.keyLockSec > 0 || u.noBalanceLockSec > 0) && (
              <p className="flex items-center gap-1 rounded bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive"><Lock className="h-3.5 w-3.5" />
                {u.noBalanceLockSec > 0 && `No-balance lock ${Math.ceil(u.noBalanceLockSec / 60)} min বাকি`}{u.keyLockSec > 0 && u.noBalanceLockSec > 0 && " · "}{u.keyLockSec > 0 && `Burst lock ${u.keyLockSec}s`}
              </p>
            )}
            <p className="text-xs">24h: <b>{u.calls24}</b> calls · <b>{u.orders24}</b> orders · <b>{tk(u.spent24)}</b> · no-balance <b className={u.noBalance24 ? "text-destructive" : ""}>{u.noBalance24}</b></p>
            <p className="text-xs text-muted-foreground">Total API orders {u.orders} · spent {tk(u.spent)} · keys made {u.keysMade} · last active {when(u.lastActive)}</p>
            {isOpen && <ApiActivity userId={u.userId} />}
          </div>
        );
      })}
    </section>
  );
}

/* ---------------- VIP leaderboard ---------------- */
const PERIODS = [["all", "All time"], ["30d", "30 days"], ["7d", "7 days"], ["today", "Today"]] as const;
const MEDAL = ["text-gold", "text-muted-foreground", "text-primary"];

export function VipLeaderboardAdmin() {
  const get = useServerFn(getTopSpenders);
  const [period, setPeriod] = useState<(typeof PERIODS)[number][0]>("all");
  const { data, isLoading, isFetching, refetch } = useQuery({ queryKey: ["admin-vip", period], queryFn: () => get({ data: { period, limit: 50 } }) });
  return (
    <section className="glass space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <H icon={Trophy}>VIP Leaderboard</H>
        <Button size="sm" variant="outline" disabled={isFetching} onClick={() => refetch()}><RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh</Button>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Period">
        {PERIODS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={period === k} onClick={() => setPeriod(k)}
            className={`rounded-lg border px-2 py-2 text-xs font-semibold ${period === k ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60"}`}>{l}</button>
        ))}
      </div>
      {data && <p className="text-xs text-muted-foreground">মোট বিক্রি <b className="text-foreground">{tk(data.total)}</b> · {data.buyers} জন ক্রেতা · Like, Membership, Glory, TCP ও SMS মিলিয়ে (refund বাদে)</p>}
      {isLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
      {data && data.list.length === 0 && <p className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">এই সময়ে কোনো কেনাকাটা নেই</p>}
      <ol className="space-y-2">
        {data?.list.map((u) => (
          <li key={u.userId} className={`grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border p-3 text-sm ${u.rank <= 3 ? "border-primary/50 bg-primary/5" : "border-border"}`}>
            <span className="grid place-items-center">
              {u.rank <= 3 ? <Medal className={`h-7 w-7 ${MEDAL[u.rank - 1]}`} aria-label={`Rank ${u.rank}`} /> : <span className="font-display text-lg font-bold text-muted-foreground">#{u.rank}</span>}
            </span>
            <span className="flex min-w-0 items-center gap-2">
              <Avatar src={u.avatar} name={u.name} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">
                  {u.name}
                  {u.reseller && <Crown className="ml-1 inline h-3.5 w-3.5 text-primary" aria-label="Reseller" />}
                  {u.banned && <span className="ml-1 text-xs text-destructive">(banned)</span>}
                </span>
                <span className="block truncate text-xs text-muted-foreground">PIN {u.pin} · {u.telegramId ? `TG ${u.telegramId}` : u.email ?? "-"}</span>
              </span>
            </span>
            <span className="text-right">
              <span className="block font-display text-base font-bold">{tk(u.spent)}</span>
              <span className="block text-[11px] text-muted-foreground">{u.orders} orders</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="flex items-center gap-1 text-[10px] text-muted-foreground"><UserRound className="h-3 w-3" /> শুধু admin দেখে; কারো balance বদলায় না।</p>
    </section>
  );
}
