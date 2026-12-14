import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { DeviceDetails } from "@/components/DeviceDetails";
import { Search, Ban, Undo2, Wallet, FlaskConical, Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  searchUsers, adjustBalance, setBanned, searchOrders, refundOrder, testLikeApi, auditLog, saveAnnouncement, saveWelcomePopup, exportCsv, listSecurityAlerts, dismissSecurityAlert,
  listLikeApis, getLikeQueue, customer360, getServicePause, setServicePause, listAuthEvents,
} from "@/lib/admin-tools.functions";

import { canAdminRefund } from "@/lib/rules";
const field = "h-10 min-w-0 rounded-lg border border-input bg-background/60 px-3 text-sm outline-none focus:border-primary";
const when = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });
const H = ({ children }: { children: React.ReactNode }) => <h2 className="font-display text-lg font-bold uppercase tracking-widest">{children}</h2>;

export function UserManager() {
  const find = useServerFn(searchUsers), adjust = useServerFn(adjustBalance), ban = useServerFn(setBanned);
  const [q, setQ] = useState(""); const [term, setTerm] = useState(""); const [money, setMoney] = useState<string | null>(null);
  const { data = [], refetch } = useQuery({ queryKey: ["admin-users", term], queryFn: () => find({ data: { q: term } }) });
  const m = useMutation({ mutationFn: async (f: () => Promise<unknown>) => f(), onSuccess: () => { toast.success("Saved"); refetch(); }, onError: (e) => toast.error(e.message) });
  return (
    <section className="glass space-y-3 p-5">
      <H>Users</H>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setTerm(q); }}>
        <input className={field + " flex-1"} placeholder="নাম, Email, ফোন, PIN, Player UID, Telegram ID, Chat ID, Ref code" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit"><Search /> Search</Button>
      </form>
      <p className="text-xs text-muted-foreground">{term ? `${data.length} জন পাওয়া গেছে` : "সর্বশেষ যারা আইডি খুলেছে (নতুন উপরে)"}</p>
      {data.map((u) => (
        <div key={u.id} className="space-y-2 rounded-lg border border-border p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {u.avatar_url ? <img src={u.avatar_url} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-muted font-bold">{(u.display_name || "U")[0]}</span>}
              <p className="font-semibold">{u.display_name || "User"} {Date.now() - Date.parse(u.created_at) < 86400_000 && <span className="ml-1 rounded bg-success/20 px-1.5 text-[10px] font-bold text-success">NEW</span>} {u.banned && <span className="text-destructive">(banned)</span>}</p>
            </div>
            <p className="text-xs text-muted-foreground">PIN {u.support_pin}</p>
          </div>
          <p className="break-all text-xs text-muted-foreground">{u.email} · {u.phone || "no phone"} · joined {when(u.created_at)}</p>
          <p className="text-xs">Wallet <b>৳{Number(u.balance).toFixed(2)}</b> · Bonus <b>৳{Number(u.bonus_balance).toFixed(2)}</b> · Spent <b>৳{Number(u.total_spend).toFixed(2)}</b> · Ref earned <b>৳{Number(u.ref_earned).toFixed(2)}</b></p>
          <p className="break-all text-xs text-muted-foreground">Telegram {u.telegram_id || "-"} · Chat ID {u.chat_id || "-"} · Ref {u.ref_code || "-"} · Last login {u.last_sign_in ? when(u.last_sign_in) : "-"}</p>
          <p className="break-all text-[10px] text-muted-foreground">ID {u.id}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={money === u.id ? "default" : "outline"} disabled={m.isPending} onClick={() => setMoney(money === u.id ? null : u.id)}><Wallet /> Add Money</Button>
            <Customer360Button key={`${u.id}:${term}`} userId={u.id} defaultOpen={data.length === 1 && /^\d{5,16}$/.test(term)} />
            <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => window.confirm(u.banned ? "Unban this user?" : "Ban this user from ordering?") && m.mutate(() => ban({ data: { userId: u.id, banned: !u.banned } }))}>
              <Ban /> {u.banned ? "Unban" : "Ban"}
            </Button>
          </div>
          {money === u.id && <BalanceForm busy={m.isPending} onSubmit={(v) => m.mutate(async () => { const r = await adjust({ data: { userId: u.id, ...v } }); toast.success(r.message); setMoney(null); return r; })} />}
        </div>
      ))}
    </section>
  );
}

/** Admin Add Money: owner picks Main balance (withdrawable wallet) or Bonus balance (like orders only). */
function BalanceForm({ busy, onSubmit }: { busy: boolean; onSubmit: (v: { amount: number; reason: string; target: "main" | "bonus" }) => void }) {
  const [target, setTarget] = useState<"main" | "bonus">("main");
  const [amount, setAmount] = useState(""); const [reason, setReason] = useState("");
  const n = Number(amount);
  const ok = Number.isFinite(n) && n !== 0 && Math.abs(n) <= 100000 && reason.trim().length >= 3;
  return (
    <form className="space-y-2 rounded-lg border border-primary/40 bg-muted/30 p-3" onSubmit={(e) => { e.preventDefault(); if (ok) onSubmit({ amount: n, reason: reason.trim(), target }); }}>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Balance type">
        {([["main", "Main balance"], ["bonus", "Bonus balance"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={target === k} onClick={() => setTarget(k)}
            className={`rounded-lg border px-3 py-2 text-sm font-semibold ${target === k ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60"}`}>{l}</button>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">{target === "bonus" ? "Bonus শুধু like order-এ খরচ হয়, withdraw হয় না।" : "Main balance: সব কেনাকাটায় খরচ করা যায় (Telegram user হলে Telegram balance-এ যাবে)।"}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-2">
        <input aria-label="Amount" inputMode="decimal" className={field} placeholder="৳ (minus = কাটা)" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.-]/g, "").slice(0, 9))} />
        <input aria-label="Reason" className={field} placeholder="Reason (required)" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <Button type="submit" size="sm" disabled={!ok || busy}>{n < 0 ? "Deduct" : "Add"} {target === "bonus" ? "Bonus" : "Main"}</Button>
    </form>
  );
}

export function OrderSearch() {
  const find = useServerFn(searchOrders), refund = useServerFn(refundOrder), csv = useServerFn(exportCsv);
  const [f, setF] = useState({ q: "", status: "", from: "", to: "" }); const [applied, setApplied] = useState(f);
  const { data = [], refetch } = useQuery({ queryKey: ["admin-orders", applied], queryFn: () => find({ data: applied }) });
  const m = useMutation({ mutationFn: (id: number) => refund({ data: { id } }), onSuccess: (r) => { toast.success(`Refunded ৳${r.refunded}`); refetch(); }, onError: (e) => toast.error(e.message) });
  async function download(kind: "orders" | "deposits") {
    const text = await csv({ data: { kind } });
    return new Blob([text], { type: "text/csv" });
  }
  const refunded = data.reduce((t, o) => t + Number(o.refunded_amount), 0);
  return (
    <section className="glass space-y-3 p-5">
      <H>Orders and Delivery Report</H>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <input className={field + " col-span-2"} placeholder="UID, order #, package, nickname" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <select className={field} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="">All status</option><option value="completed">Completed</option><option value="processing">Processing</option><option value="refunded">Refunded</option><option value="paid">Paid</option>
        </select>
        <Button onClick={() => setApplied(f)}><Search /> Filter</Button>
        <input type="date" className={field} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        <input type="date" className={field} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        <AnimatedDownloadButton className="w-full" label="Orders CSV" filename="arafat-orders.csv" make={() => download("orders")} />
        <AnimatedDownloadButton className="w-full" label="Deposits CSV" filename="arafat-deposits.csv" make={() => download("deposits")} />
      </div>
      <p className="text-xs text-muted-foreground">{data.length} orders · refunded ৳{refunded.toFixed(2)}</p>
      {data.map((o) => (
        <div key={o.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">#{o.id} · {o.package_name} · <span className="capitalize">{o.status}</span></p>
            <p className="text-xs text-muted-foreground">UID {o.player_uid} {o.nickname ? `· ${o.nickname}` : ""} · {when(o.created_at)}</p>
            <p className="text-xs">Ordered {o.likes} · Delivered {o.delivered_likes ?? "-"} · ৳{Number(o.price).toFixed(2)} · Refunded ৳{Number(o.refunded_amount).toFixed(2)}</p>
            {o.note && <p className="text-xs text-muted-foreground">{o.note}</p>}
          </div>
          {canAdminRefund(o) && (
            <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => window.confirm(`Refund order #${o.id} to the customer's wallet?`) && m.mutate(o.id)}><Undo2 /> Refund</Button>
          )}
        </div>
      ))}
    </section>
  );
}

export function ApiHealth() {
  const test = useServerFn(testLikeApi);
  const list = useServerFn(listLikeApis);
  const queue = useServerFn(getLikeQueue);
  const { data = [] } = useQuery({ queryKey: ["apis"], queryFn: () => list() });
  const [uid, setUid] = useState(""); const [out, setOut] = useState<string>("");
  const [jobId, setJobId] = useState<string | null>(null);
  const { data: jobs = [] } = useQuery({ queryKey: ['api-test-queue'], queryFn: () => queue(), enabled: !!jobId, refetchInterval: 5000 });
  const job = jobs.find(j => j.id === jobId);
  const m = useMutation({ mutationFn: (id: string) => test({ data: { id, uid } }), onSuccess: (r) => { setJobId(r.job); setOut(r.body); }, onError: (e) => toast.error(e.message) });
  return (
    <section className="glass space-y-3 p-5">
      <H>API Health</H>
      <input className={field + " w-full"} placeholder="Test Player UID" value={uid} onChange={(e) => setUid(e.target.value.replace(/\D/g, ""))} />
      {data.map((a) => {
        const total = a.success_count + a.fail_count;
        return (
          <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{a.name} {a.active ? "" : "(off)"}</p>
              <p className="text-xs">{(() => { const cool = a.cooldown_until && new Date(a.cooldown_until) > new Date(); const full = a.daily_limit != null && a.used_today >= a.daily_limit; return <span className={!a.active || cool ? "text-destructive" : full ? "text-amber-600" : "text-primary"}>{!a.active ? "OFF" : cool ? `Cooling down till ${when(a.cooldown_until!)}` : full ? "Quota used up" : "Healthy"}</span>; })()} · Quota {a.used_today}/{a.daily_limit ?? "∞"} · Fails in a row {a.consecutive_fails}</p>
              <p className="text-xs text-muted-foreground">Success {total ? Math.round((a.success_count / total) * 100) : 0}% ({a.success_count}/{total}) · Calls today {a.used_today} · Likes today {a.delivered_today}</p>
              {a.last_error && <p className="text-xs text-destructive">Last error: {a.last_error}</p>}
            </div>
            <Button size="sm" variant="outline" disabled={m.isPending || uid.length < 6} onClick={() => m.mutate(a.id)}><FlaskConical /> Test</Button>
          </div>
        );
      })}
      {out && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-muted/50 p-2 text-xs">{job ? `${job.status}\n${JSON.stringify(job.result, null, 2)}` : out}</pre>}
      <p className="text-xs text-muted-foreground">A test sends real likes to the UID.</p>
    </section>
  );
}

function Customer360Button({ userId, defaultOpen }: { userId: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  const fn = useServerFn(customer360);
  const { data, isLoading } = useQuery({ queryKey: ["c360", userId], queryFn: () => fn({ data: { userId } }), enabled: open });
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(!open)}><Search /> {open ? "Hide" : "360° view"}</Button>
      {open && (
        <div className="w-full space-y-2 rounded-lg bg-muted/40 p-3 text-xs">
          {isLoading || !data ? <p>Loading…</p> : <>
            <p>Deposited <b>৳{data.deposited}</b> · Completed orders <b>{data.completedOrders}</b> · TCP orders <b>{data.tcpOrders}</b>{data.reseller && <> · Reseller rate <b>{data.reseller.likeRate ?? "default"}</b></>}</p>
            <p>Email {data.emailVerified ? "verified" : "NOT verified"} · Role {data.roles.join(", ") || "user"} · Baki {data.credit === null ? "none" : data.credit ? "enabled" : "off"} · Referred by {data.referredBy ?? "-"}</p>
            <p className="font-semibold">Like memberships</p>
            {data.subs.length === 0 && <p className="text-muted-foreground">None</p>}
            {data.subs.map((s) => <p key={s.id}>{s.package_name} · UID {s.player_uid} {s.nickname ?? ""} · <b>{s.status}</b> · {s.days_left}/{s.days_total} days · {s.likes_left} likes left</p>)}
            <p className="font-semibold">Payments (Add Money / Instant)</p>
            {data.payments.length === 0 && <p className="text-muted-foreground">None</p>}
            {data.payments.map((p, i) => <p key={i}>{p.kind} · ৳{p.amount} · Trx {p.transaction_id ?? "-"} · {when(p.created_at)}</p>)}
            <p className="font-semibold">Glory orders</p>
            {data.glory.length === 0 && <p className="text-muted-foreground">None</p>}
            {data.glory.map((g) => <p key={g.id}>{g.credits} credit · ৳{g.price} · {g.status} · {when(g.created_at)}</p>)}
            <p className="font-semibold">Recent activity</p>
            {data.activity.length === 0 && <p className="text-muted-foreground">None</p>}
            {data.activity.map((a, i) => <p key={i}>{a.kind} · {a.ok ? "ok" : "failed"} · {when(a.created_at)}</p>)}
            <p className="font-semibold">Recent orders</p>
            {data.recent.length === 0 && <p className="text-muted-foreground">None</p>}
            {data.recent.map((o) => <p key={o.id}>#{o.id} {o.package_name} · UID {o.player_uid} · ৳{o.price} · {o.status} · {when(o.created_at)}</p>)}
            <p className="font-semibold">Devices</p>
            {data.devices.length === 0 && <p className="text-muted-foreground">None</p>}
            {data.devices.map((d) => (
              <div key={d.device_id} className="space-y-2">
                {d.details
                  ? <DeviceDetails device={d.details} phone={data.email ?? "-"} ip={d.ip ?? ""} last={when(d.last_seen)} />
                  : <p><b>{d.model || "Unknown"}</b> · {d.platform || "-"} · {d.browser || "-"} · IP {d.ip || "-"} {d.country || ""} · {when(d.last_seen)}</p>}
              </div>
            ))}
          </>}
        </div>
      )}
    </>
  );
}

export function ServicePause() {
  const get = useServerFn(getServicePause), set = useServerFn(setServicePause);
  const { data, refetch } = useQuery({ queryKey: ["service-pause"], queryFn: () => get() });
  const m = useMutation({ mutationFn: (v: { service: "likes" | "tcp" | "sms"; paused: boolean }) => set({ data: v }), onSuccess: () => { toast.success("Saved"); refetch(); }, onError: (e) => toast.error(e.message) });
  const rows: { k: "likes" | "tcp" | "sms"; l: string }[] = [{ k: "likes", l: "Like / Shop orders" }, { k: "tcp", l: "TCP Bot" }, { k: "sms", l: "Custom SMS" }];
  return (
    <section className="glass space-y-3 p-5">
      <H>Service Pause</H>
      <p className="text-xs text-muted-foreground">Pause one service without taking the whole website down. Customers see a short "temporarily off" message.</p>
      {rows.map(({ k, l }) => {
        const paused = !!data?.[k];
        return (
          <div key={k} className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
            <span><b>{l}</b> — <span className={paused ? "text-destructive" : "text-primary"}>{paused ? "PAUSED" : "LIVE"}</span></span>
            <Button size="sm" variant={paused ? "default" : "outline"} disabled={!data || m.isPending} onClick={() => m.mutate({ service: k, paused: !paused })}>{paused ? "Resume" : "Pause"}</Button>
          </div>
        );
      })}
    </section>
  );
}

export function AnnouncementEditor() {
  const qc = useQueryClient(); const save = useServerFn(saveAnnouncement);
  const { data } = useQuery({ queryKey: ["setting", "announcement"], queryFn: async () => (await supabase.from("settings").select("value").eq("key", "announcement").maybeSingle()).data?.value as { text?: string; active?: boolean } | undefined });
  const [text, setText] = useState<string | null>(null); const [active, setActive] = useState<boolean | null>(null);
  const t = text ?? data?.text ?? "", a = active ?? !!data?.active;
  return (
    <section className="glass space-y-3 p-5">
      <H>Announcement</H>
      <textarea className={field + " h-20 w-full py-2"} maxLength={300} value={t} onChange={(e) => setText(e.target.value)} placeholder="Message shown to signed-in users" />
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={a} onChange={(e) => setActive(e.target.checked)} /> Show banner</label>
        <Button onClick={async () => { try { await save({ data: { text: t, active: a } }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["setting", "announcement"] }); } catch (e) { toast.error((e as Error).message); } }}><Megaphone /> Save</Button>
      </div>
    </section>
  );
}

async function compressPopupImage(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const r = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  for (const q of [0.8, 0.65, 0.5]) { const u = c.toDataURL("image/webp", q); if (u.length < 380000) return u; }
  return c.toDataURL("image/jpeg", 0.5);
}

export function WelcomePopupEditor() {
  const qc = useQueryClient(); const save = useServerFn(saveWelcomePopup);
  const blank = { active: false, image_url: "", title: "", text: "", btn_text: "", btn_url: "", version: 1 };
  const { data } = useQuery({ queryKey: ["admin-welcome-popup"], queryFn: async () => ((await supabase.from("settings").select("value").eq("key", "welcome_popup").maybeSingle()).data?.value as typeof blank | undefined) ?? blank });
  const [f, setF] = useState<typeof blank | null>(null);
  const v = f ?? data ?? blank;
  const set = (k: keyof typeof blank, val: string | boolean | number) => setF({ ...v, [k]: val });
  const submit = async (bump: boolean) => {
    try { await save({ data: { ...v, version: bump ? v.version + 1 : v.version } }); toast.success(bump ? "Saved, shown again to everyone" : "Saved"); setF(null); qc.invalidateQueries({ queryKey: ["admin-welcome-popup"] }); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <section className="glass space-y-3 p-5">
      <H>Welcome Popup</H>
      <p className="text-xs text-muted-foreground">Every visitor sees it once per version.</p>
      <input className={field + " w-full"} placeholder="Image URL (https)" value={v.image_url.startsWith("data:") ? "(uploaded photo)" : v.image_url} onChange={(e) => set("image_url", e.target.value)} />
      <label className="block text-sm">Upload photo (auto-compressed)
        <input type="file" accept="image/*" className="mt-1 block w-full text-xs" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { set("image_url", await compressPopupImage(file)); toast.success("Photo compressed"); } catch { toast.error("Could not read photo"); } }} />
      </label>
      {v.image_url && v.image_url !== "none" && <div className="flex items-center gap-2"><img src={v.image_url} alt="" className="max-h-32 rounded-lg border border-border object-contain" /><Button variant="ghost" onClick={() => set("image_url", "")}>Remove</Button></div>}
      <input className={field + " w-full"} placeholder="Title" maxLength={120} value={v.title} onChange={(e) => set("title", e.target.value)} />
      <textarea className={field + " h-20 w-full py-2"} placeholder="Text" maxLength={600} value={v.text} onChange={(e) => set("text", e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <input className={field} placeholder="Button text" maxLength={40} value={v.btn_text} onChange={(e) => set("btn_text", e.target.value)} />
        <input className={field} placeholder="Button link (https or /path)" value={v.btn_url} onChange={(e) => set("btn_url", e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.active} onChange={(e) => set("active", e.target.checked)} /> Show popup (v{v.version})</label>
        <div className="flex gap-2"><Button variant="outline" onClick={() => submit(true)}>Save & show again</Button><Button onClick={() => submit(false)}><Megaphone /> Save</Button></div>
      </div>
    </section>
  );
}

export function ActivityLog() {
  const fn = useServerFn(auditLog);
  const { data = [] } = useQuery({ queryKey: ["admin-audit"], queryFn: () => fn() });
  return (
    <section className="glass space-y-2 p-5">
      <H>Activity Log</H>
      {!data.length && <p className="text-sm text-muted-foreground">No admin actions yet.</p>}
      <div className="max-h-80 space-y-1 overflow-auto">
        {data.map((l) => (
          <p key={l.id} className="break-all border-b border-border py-1 text-xs">
            <b>{l.action}</b> · {when(l.created_at)} · IP {l.ip ?? "-"} · {l.target} {Object.keys((l.details ?? {}) as object).length ? JSON.stringify(l.details) : ""}
          </p>
        ))}
      </div>
    </section>
  );
}

export function SecurityAlerts() {
  const qc = useQueryClient();
  const list = useServerFn(listSecurityAlerts), dismiss = useServerFn(dismissSecurityAlert), ban = useServerFn(setBanned);
  const { data = [], isLoading } = useQuery({ queryKey: ["security-alerts"], queryFn: () => list(), refetchInterval: 30000 });
  const act = useMutation({ mutationFn: (f: () => Promise<unknown>) => f(), onSuccess: () => { qc.invalidateQueries({ queryKey: ["security-alerts"] }); toast.success("Done"); }, onError: (e) => toast.error(e instanceof Error ? e.message : "Failed") });
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <H>Security Alerts</H>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : !data.length ? <p className="text-sm text-muted-foreground">No open alerts.</p> : data.map((a) => (
        <div key={a.id} className="flex flex-col gap-3 rounded-xl border border-destructive/40 p-3 sm:flex-row sm:items-start">
          {a.profile?.avatar_url ? <img loading="lazy" decoding="async" src={a.profile.avatar_url} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="h-12 w-12 rounded-full bg-muted" />}
          <div className="min-w-0 flex-1 space-y-1 text-sm">
            <p className="font-semibold text-destructive">{a.kind.replace(/_/g, " ")}</p>
            <p>{a.profile?.display_name || "User"} {a.profile?.banned && <span className="text-destructive">(banned)</span>} · {a.email ?? "no email"} · {a.profile?.phone ?? "no phone"}</p>
            <p className="text-muted-foreground">Balance ৳{a.profile?.balance ?? "-"} · {when(a.created_at)} · IP {a.ip ?? "-"}</p>
            <p className="break-all text-xs text-muted-foreground">{a.user_agent ?? "-"}</p>
            <pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify(a.details)}</pre>
          </div>
          <div className="flex gap-2">
            {a.user_id && !a.profile?.banned && <Button size="sm" variant="destructive" disabled={act.isPending} onClick={() => window.confirm("Ban this user?") && act.mutate(() => ban({ data: { userId: a.user_id!, banned: true } }))}><Ban /> Ban</Button>}
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate(() => dismiss({ data: { id: a.id } }))}>Dismiss</Button>
          </div>
        </div>
      ))}
    </section>
  );
}

const AUTH_LABEL: Record<string, string> = { signup: "Sign-up (code sent)", otp_resend: "Code resend", login: "Email login" };
export function AuthAnalytics() {
  const list = useServerFn(listAuthEvents);
  const { data, isLoading } = useQuery({ queryKey: ["auth-events"], queryFn: () => list(), refetchInterval: 30000 });
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <H>Sign-up & Login Analytics (last 24h)</H>
      {isLoading || !data ? <p className="text-sm text-muted-foreground">Loading…</p> : <>
        <div className="grid gap-2 sm:grid-cols-3">
          {Object.keys(AUTH_LABEL).map((k) => { const s = data.stats[k] ?? { ok: 0, fail: 0 }; return (
            <div key={k} className="rounded-xl border border-border p-3">
              <p className="text-xs text-muted-foreground">{AUTH_LABEL[k]}</p>
              <p className="mt-1 text-lg font-bold"><span className="text-primary">{s.ok}</span> ok · <span className="text-destructive">{s.fail}</span> failed</p>
            </div>); })}
        </div>
        {!data.recent.length ? <p className="text-sm text-muted-foreground">No events yet.</p> : (
          <div className="max-h-96 overflow-auto text-sm">
            {data.recent.map((r) => (
              <div key={r.id} className="flex flex-wrap gap-x-3 border-b border-border py-1.5">
                <span className={r.ok ? "text-primary" : "text-destructive"}>{r.ok ? "OK" : "FAIL"}</span>
                <span className="font-medium">{AUTH_LABEL[r.kind] ?? r.kind}</span>
                <span className="break-all">{r.email ?? "-"}</span>
                <span className="text-muted-foreground">{when(r.created_at)}</span>
                {r.detail && <span className="w-full break-all text-xs text-muted-foreground">{r.detail}</span>}
              </div>
            ))}
          </div>
        )}
      </>}
    </section>
  );
}
