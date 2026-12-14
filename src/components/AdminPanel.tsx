import { Link } from "@tanstack/react-router";
import { TcpAdmin } from "@/components/TcpAdmin";
import { TcpOrdersAdmin } from "@/components/TcpOrdersAdmin";
import { SmsAdmin } from "@/components/SmsAdmin";
import { ResellerAdmin } from "@/components/ResellerAdmin";
import { CreditBook } from "@/components/CreditBook";
import { UidLookupAdmin } from "@/components/UidLookupAdmin";
import { AllSettingsAdmin } from "@/components/AllSettingsAdmin";
import { SuccessPreviewAdmin } from "@/components/SuccessPreviewAdmin";
import { BotControls } from "@/components/BotControls";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2, Plus, Check, Pencil, RotateCcw, Search, LayoutDashboard, ScanSearch, ShoppingBag, Boxes, Ticket, Banknote, Crown, BookOpen, Heart, Bot, Sparkles, MessageSquareText, Users, LifeBuoy, ShieldAlert, LineChart, Smartphone, Settings2, LayoutTemplate, PlayCircle, Activity, UserX, Trophy, type LucideIcon } from "lucide-react";
import { adminBadges } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { GatewayAdmin, PendingPayments } from "@/components/GatewayAdmin";
import { CatalogAdmin, ManualOrders } from "@/components/CatalogAdmin";
import { AdminDashboard, AddDevice, AutoLikeStatus } from "@/components/AdminDashboard";
import { BanRedirectEditor } from "@/components/BanAdmin";
import { SupportInbox } from "@/components/SupportInbox";
import { AdminNewMessage } from "@/components/AdminNewMessage";
import { useServerFn } from "@tanstack/react-start";
import { listLikeApis, saveLikeApi, likeApiAction } from "@/lib/admin-tools.functions";
import { getSiteDown, setSiteDown, getGeoSettings, setGeoSetting } from "@/lib/site-status.functions";
import { LikeControls, MaintenanceSwitch } from "@/components/AdminControls";
import { ChatMonitor } from "@/components/ChatMonitor";
import { CouponAdmin } from "@/components/CouponAdmin";
import { RevenueReport } from "@/components/RevenueReport";
import { SectionsAdmin } from "@/components/SectionsAdmin";
import { GloryAdmin } from "@/components/GloryAdmin";
import { UserActivityAdmin } from "@/components/UserActivityAdmin";
import { BannedUsersAdmin, ApiMonitorAdmin, VipLeaderboardAdmin } from "@/components/AdminInsights";
import { UserManager, OrderSearch, ApiHealth, AnnouncementEditor, WelcomePopupEditor, ActivityLog, SecurityAlerts, ServicePause, AuthAnalytics } from "@/components/AdminTools";

const field = "h-10 rounded-lg border border-input bg-background/60 px-3 outline-none focus:border-primary";

const GROUPS = [
  { label: "Overview", items: [
    { id: "dashboard", label: "Dashboard", el: () => <><AdminDashboard /><RevenueReport /></> },
  ] },
  { label: "Orders & Shop", items: [
    { id: "uid", label: "UID Info & Refund", el: () => <UidLookupAdmin /> },
    { id: "orders", label: "Orders & Memberships", el: () => <><OrderSearch /><TcpOrdersAdmin /><AutoLikeStatus /><ManualOrders /></> },
    { id: "catalog", label: "Catalog & Packages", el: () => <><CatalogAdmin /><Packages /></> },
    { id: "coupons", label: "Deposit Coupons", el: () => <CouponAdmin /> },
  ] },
  { label: "Money", items: [
    { id: "money", label: "Payments & Deposits", el: () => <><PendingPayments /><GatewayAdmin /><Deposits /></> },
    { id: "resellers", label: "Resellers", el: () => <ResellerAdmin /> },
    { id: "baki", label: "বাকির খাতা", el: () => <CreditBook /> },
  ] },
  { label: "Services", items: [
    { id: "likes", label: "Auto Like & API", el: () => <><AutoLikePageCard /><AutoLikePause /><LikeControls /><ApiPool /><ApiHealth /></> },
    { id: "apimon", label: "API Monitor", el: () => <ApiMonitorAdmin /> },
    { id: "tcp", label: "TCP Bot", el: () => <><TcpOrdersAdmin /><TcpAdmin /></> },
    { id: "glory", label: "FFGlory Credit", el: () => <GloryAdmin /> },
    { id: "sms", label: "Custom SMS", el: () => <SmsAdmin /> },
  ] },
  { label: "People", items: [
    { id: "users", label: "Users", el: () => <><UserActivityAdmin /><UserManager /></> },
    { id: "banned", label: "Banned Users", el: () => <BannedUsersAdmin /> },
    { id: "vip", label: "VIP Leaderboard", el: () => <VipLeaderboardAdmin /> },
    { id: "support", label: "Support & Chat", el: () => <><AdminNewMessage /><SupportInbox /><ChatMonitor /></> },
  ] },
  { label: "System", items: [
    { id: "alerts", label: "Security Alerts", el: () => <SecurityAlerts /> },
    { id: "auth", label: "Sign-up & Login Analytics", el: () => <AuthAnalytics /> },
    { id: "devices", label: "Devices & Activity", el: () => <><AddDevice /><ActivityLog /></> },
    { id: "site", label: "Site Settings", el: () => <><BotControls /><SiteSwitch /><ServicePause /><GeoSwitch /><MaintenanceSwitch /><AnnouncementEditor /><WelcomePopupEditor /><BanRedirectEditor /></> },
    { id: "allset", label: "All Settings", el: () => <AllSettingsAdmin /> },
    { id: "fxtest", label: "Success Popup Test", el: () => <SuccessPreviewAdmin /> },
    { id: "sections", label: "Home Sections & Pages", el: () => <SectionsAdmin /> },
  ] },
] as const;
const SECTIONS = GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, uid: ScanSearch, orders: ShoppingBag, catalog: Boxes, coupons: Ticket,
  money: Banknote, resellers: Crown, baki: BookOpen, likes: Heart, tcp: Bot, glory: Sparkles, sms: MessageSquareText,
  users: Users, banned: UserX, vip: Trophy, apimon: Activity, support: LifeBuoy, alerts: ShieldAlert, auth: LineChart, devices: Smartphone, site: Settings2, allset: Settings2, fxtest: PlayCircle, sections: LayoutTemplate,
};
const BLURB: Record<string, string> = {
  dashboard: "আজকের বিক্রি, অর্ডার আর সার্ভিসের এক নজরে হিসাব", baki: "কার কত বাকি, কে কত দিয়েছে — খাতার মতো",
  money: "Deposit অনুমোদন আর payment হিসাব", orders: "সব অর্ডার আর membership", support: "User-দের মেসেজ ও চ্যাট", banned: "Banned account দেখুন ও এক ক্লিকে unban করুন", apimon: "কে API ব্যবহার করছে, কখন কী করেছে, কে lock খেয়েছে", vip: "সবচেয়ে বেশি কেনা ক্রেতাদের তালিকা",
};
const BADGE_FOR: Record<string, "deposits" | "orders" | "support"> = { money: "deposits", orders: "orders", support: "support" };

export function AdminPanel() {
  const [tab, setTab] = useState<string>("dashboard");
  const [find, setFind] = useState("");
  const badgesFn = useServerFn(adminBadges);
  const { data: badges } = useQuery({ queryKey: ["admin-badges"], queryFn: () => badgesFn(), refetchInterval: 60_000 });
  const cur = SECTIONS.find((s) => s.id === tab) ?? SECTIONS[0]!;
  const count = (id: string) => { const k = BADGE_FOR[id]; return k && badges ? badges[k] : 0; };
  const hits = find.trim() ? SECTIONS.filter((s) => `${s.label} ${s.group} ${s.id}`.toLowerCase().includes(find.trim().toLowerCase())) : [];
  const go = (id: string) => { setTab(id); setFind(""); };
  const CurIcon = ICONS[cur.id] ?? LayoutDashboard;
  return (
    <div className="md:flex md:gap-6">
      <div className="mb-4 space-y-3 md:hidden">
        {GROUPS.map((g) => (
          <div key={g.label}>
            <p className="mb-1 px-1 text-[0.6rem] font-bold uppercase tracking-[0.2em] text-muted-foreground">{g.label}</p>
            <div className="adm-chips">
              {g.items.map((s) => { const I = ICONS[s.id] ?? LayoutDashboard; const c = count(s.id); return (
                <button key={s.id} className="adm-chip" aria-current={tab === s.id} onClick={() => go(s.id)}>
                  <I className="h-5 w-5" />{s.label}{c > 0 && <span className="adm-badge">{c > 99 ? "99+" : c}</span>}
                </button>
              ); })}
            </div>
          </div>
        ))}
      </div>
      <nav className="glass hidden w-60 shrink-0 space-y-4 self-start p-3 md:sticky md:top-4 md:block">
        {GROUPS.map((g) => (
          <div key={g.label} className="space-y-1">
            <p className="px-2 text-[0.65rem] font-bold uppercase tracking-[0.2em] text-muted-foreground">{g.label}</p>
            {g.items.map((s) => { const I = ICONS[s.id] ?? LayoutDashboard; const c = count(s.id); return (
              <button key={s.id} onClick={() => go(s.id)}
                className={`flex w-full items-center gap-2 adm-nav-btn rounded-xl px-3 py-2 text-left text-sm font-medium ${tab === s.id ? "is-on" : ""}`}>
                <I className="h-4 w-4 shrink-0" /><span className="flex-1 truncate">{s.label}</span>
                {c > 0 && <span className="rounded-full bg-destructive px-1.5 text-[10px] font-bold text-primary-foreground">{c}</span>}
              </button>
            ); })}
          </div>
        ))}
      </nav>
      <section className="min-w-0 flex-1 space-y-5">
        <div className="adm-hero space-y-3">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg"><CurIcon className="h-6 w-6" /></span>
            <div className="min-w-0">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.2em] text-muted-foreground">{cur.group}</p>
              <h2 className="font-display text-2xl font-bold leading-tight">{cur.label}</h2>
              {BLURB[cur.id] && <p className="text-xs text-muted-foreground">{BLURB[cur.id]}</p>}
            </div>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input className={field + " w-full pl-9"} placeholder="সেকশন খুঁজুন (যেমন: বাকি, deposit, glory)" value={find}
              onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) go(hits[0].id); }} />
            {hits.length > 0 && (
              <div className="glass absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-auto p-1">
                {hits.map((h) => { const I = ICONS[h.id] ?? LayoutDashboard; return (
                  <button key={h.id} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => go(h.id)}>
                    <I className="h-4 w-4" />{h.label}<span className="ml-auto text-[10px] text-muted-foreground">{h.group}</span>
                  </button>
                ); })}
              </div>
            )}
          </div>
          {badges && (
            <div className="flex flex-wrap gap-2">
              {badges.services.map((s) => <span key={s.name} className={`adm-light ${s.ok ? "" : "is-bad"}`}><i />{s.name} {s.ok ? "চালু" : "বন্ধ"}</span>)}
            </div>
          )}
          {badges && badges.deposits + badges.orders + badges.support > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {([["money", "Deposit অপেক্ষায়", badges.deposits], ["orders", "চলমান অর্ডার", badges.orders], ["support", "নতুন মেসেজ", badges.support]] as const).map(([id, l, v]) => (
                <button key={id} onClick={() => go(id)} className="rounded-xl border border-border bg-background/50 p-2 text-center transition-transform active:scale-95">
                  <b className={`block font-display text-lg ${v > 0 ? "text-destructive" : ""}`}>{v}</b><span className="text-[10px] font-semibold text-muted-foreground">{l}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {cur.el()}
      </section>
    </div>
  );
}

/** Opens the AUTO LIKE page (separate admin page, like Messenger). */
function AutoLikePageCard() {
  return (
    <section className="glass flex flex-wrap items-center gap-3 p-5">
      <Heart className="h-6 w-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-lg font-bold uppercase tracking-widest">Auto Like</h2>
        <p className="text-sm text-muted-foreground">সব মেম্বারশিপ একসাথে — আজকে কার লাইক গেছে, কার যায়নি, refund আর cancel।</p>
      </div>
      <Link to="/kkwoaiuayll/$" params={{ _splat: "autolike" }} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Open</Link>
    </section>
  );
}

function AutoLikePause() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["setting", "auto_like_paused"], queryFn: async () => (await supabase.from("settings").select("value").eq("key", "auto_like_paused").maybeSingle()).data?.value as { on?: boolean } | null });
  const on = !!data?.on;
  async function toggle(next: boolean): Promise<void> {
    const { error } = await supabase.from("settings").upsert({ key: "auto_like_paused", value: { on: next } });
    if (error) toast.error(error.message); else { toast.success(next ? "Auto-like paused" : "Auto-like resumed"); qc.invalidateQueries({ queryKey: ["setting", "auto_like_paused"] }); }
  }
  return (
    <section className="glass flex items-center justify-between gap-3 p-5">
      <div>
        <h2 className="font-display text-lg font-bold uppercase tracking-widest">Auto-Like System</h2>
        <p className="text-sm text-muted-foreground">Pause stops all scheduled daily batches. Manual force-send still works.</p>
      </div>
      <button onClick={() => toggle(!on)} aria-pressed={on}
        className={`rounded-lg px-4 py-2 text-sm font-bold ${on ? "bg-destructive/20 text-destructive" : "bg-success/20 text-success"}`}>
        {on ? "PAUSED — Resume" : "RUNNING — Pause"}
      </button>
    </section>
  );
}

type LikeApi = Awaited<ReturnType<typeof listLikeApis>>[number];

function ApiPool() {
  const qc = useQueryClient();
  const list = useServerFn(listLikeApis), save = useServerFn(saveLikeApi), act = useServerFn(likeApiAction);
  const { data = [] } = useQuery({ queryKey: ["apis"], queryFn: () => list() });
  const [name, setName] = useState(""); const [url, setUrl] = useState(""); const [limit, setLimit] = useState("30");
  const [editId, setEditId] = useState<string | null>(null);
  const [eName, setEName] = useState(""); const [eUrl, setEUrl] = useState(""); const [eLimit, setELimit] = useState(""); const [eMode, setEMode] = useState<"daily" | "fixed">("daily");
  const refresh = () => qc.invalidateQueries({ queryKey: ["apis"] });
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); if (ok) toast.success(ok); refresh(); } catch (e) { toast.error((e as Error).message); } };
  async function add(): Promise<void> {
    if (!name || !/^https?:\/\//.test(url)) { toast.error("Name and a valid URL are required"); return; }
    await run(() => save({ data: { name, url, daily_limit: limit === "" ? null : Number(limit), quota_mode: "daily" } }), "API added");
    setName(""); setUrl("");
  }
  function startEdit(a: LikeApi): void {
    setEditId(a.id); setEName(a.name); setEUrl(""); setELimit(a.daily_limit == null ? "" : String(a.daily_limit)); setEMode(a.quota_mode === "fixed" ? "fixed" : "daily");
  }
  async function saveEdit(id: string): Promise<void> {
    if (!eName || (eUrl && !/^https?:\/\//.test(eUrl))) { toast.error("Name required; URL must start with http"); return; }
    await run(() => save({ data: { id, name: eName, url: eUrl, daily_limit: eLimit === "" ? null : Number(eLimit), quota_mode: eMode } }), "API updated");
    setEditId(null);
  }
  return (
    <section className="glass space-y-4 p-5">
      <h2 className="font-display text-lg font-bold uppercase tracking-widest">Like API Pool</h2>
      <p className="text-sm text-muted-foreground">Use {"{uid}"} and {"{likes}"} in the URL. Strict round-robin; quota counts only when likes arrive. Daily mode resets at 4:00 AM Bangladesh time. 5 failures in a row pause an API for 30 minutes. URLs are stored server-side and shown masked.</p>
      <div className="grid gap-2 sm:grid-cols-[1fr_2fr_100px_auto]">
        <input className={field} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={field} placeholder="https://api.example.com/like?uid={uid}" value={url} onChange={(e) => setUrl(e.target.value)} autoComplete="off" />
        <input className={field} placeholder="Limit" value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ""))} />
        <button onClick={add} className="flex h-10 items-center justify-center gap-1 rounded-lg bg-blood px-4 font-bold text-primary-foreground"><Plus className="h-4 w-4" /> Add</button>
      </div>
      {data.map((a) => (
        <div key={a.id} className="space-y-2 rounded-lg border border-border p-3 text-sm">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{a.name}</p>
              <p className="truncate text-muted-foreground">{a.masked}</p>
              {a.cooldown_until && <p className="text-xs text-destructive">Cooling down until {new Date(a.cooldown_until).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka" })}</p>}
            </div>
            {a.current && <span className="rounded bg-primary/20 px-2 text-xs font-bold text-primary">IN ROTATION</span>}
            <span className="shrink-0 text-xs font-semibold">
              {a.quota_mode === "fixed" ? `${a.used_total}/${a.daily_limit ?? "∞"} total` : `${a.used_today}/${a.daily_limit ?? "∞"} today`}
            </span>
            <input type="checkbox" checked={a.active} aria-label="Active"
              onChange={(e) => run(() => act({ data: { id: a.id, action: e.target.checked ? "enable" : "disable" } }))} />
            <button aria-label="Edit" onClick={() => (editId === a.id ? setEditId(null) : startEdit(a))}><Pencil className="h-4 w-4 text-primary" /></button>
            <button aria-label="Reset usage" onClick={() => run(() => act({ data: { id: a.id, action: "reset" } }), `Usage reset for ${a.name}`)}><RotateCcw className="h-4 w-4 text-muted-foreground" /></button>
            <button aria-label="Delete" onClick={() => window.confirm(`Delete ${a.name}?`) && run(() => act({ data: { id: a.id, action: "delete" } }))}><Trash2 className="h-4 w-4 text-destructive" /></button>
          </div>
          {editId === a.id && (
            <div className="grid gap-2 border-t border-border pt-2 sm:grid-cols-[1fr_2fr_100px_120px_auto]">
              <input className={field} value={eName} onChange={(e) => setEName(e.target.value)} aria-label="Name" />
              <input className={field} value={eUrl} onChange={(e) => setEUrl(e.target.value)} aria-label="New URL" placeholder="New URL (blank = keep current)" autoComplete="off" />
              <input className={field} value={eLimit} onChange={(e) => setELimit(e.target.value.replace(/\D/g, ""))} aria-label="Limit" placeholder="Limit" />
              <select className={field} value={eMode} onChange={(e) => setEMode(e.target.value as "daily" | "fixed")} aria-label="Quota mode">
                <option value="daily">Daily reset</option>
                <option value="fixed">Fixed total</option>
              </select>
              <button onClick={() => saveEdit(a.id)} className="flex h-10 items-center justify-center gap-1 rounded-lg bg-primary px-4 font-bold text-primary-foreground"><Check className="h-4 w-4" /> Save</button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function Deposits() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["admin-deposits"], queryFn: async () => (await supabase.from("deposits").select("*").eq("status", "pending").order("created_at")).data ?? [] });
  return (
    <section className="glass space-y-3 p-5">
      <h2 className="font-display text-lg font-bold uppercase tracking-widest">Pending Deposits</h2>
      {data.length === 0 && <p className="text-muted-foreground">Nothing pending.</p>}
      {data.map((d) => (
        <div key={d.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
          <span className="capitalize">{d.method} - ৳{Number(d.amount)} - TrxID {d.trx_id}</span>
          <div className="flex gap-2">
            <button onClick={async () => { try { const { approveDeposit } = await import("@/lib/telegram.functions"); await approveDeposit({ data: { id: d.id } }); toast.success("Approved"); } catch (e) { toast.error(e instanceof Error ? e.message : "Approve failed"); } qc.invalidateQueries(); }}
              className="flex items-center gap-1 rounded-lg bg-success/20 px-3 py-1 text-success"><Check className="h-4 w-4" /> Approve</button>
            <button onClick={async () => { await supabase.from("deposits").update({ status: "rejected" }).eq("id", d.id); qc.invalidateQueries(); }}
              className="rounded-lg bg-destructive/20 px-3 py-1 text-destructive">Reject</button>
          </div>
        </div>
      ))}
    </section>
  );
}

function Packages() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["admin-packages"], queryFn: async () => (await supabase.from("packages").select("*").order("sort")).data ?? [] });
  const { data: per220 } = useQuery({ queryKey: ["setting", "custom_price_per_220"], queryFn: async () => (await supabase.from("settings").select("value").eq("key", "custom_price_per_220").single()).data?.value });
  return (
    <section className="glass space-y-3 p-5">
      <h2 className="font-display text-lg font-bold uppercase tracking-widest">Packages and Prices</h2>
      <label className="flex items-center gap-3 text-sm">Custom price per 220 likes (৳)
        <input className={field + " w-24"} defaultValue={String(per220 ?? 9)} key={String(per220)}
          onBlur={async (e) => { await supabase.from("settings").update({ value: Number(e.target.value) }).eq("key", "custom_price_per_220"); qc.invalidateQueries({ queryKey: ["setting"] }); toast.success("Saved"); }} />
      </label>
      {data.map((p) => (
        <div key={p.id} className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm">
          <span className="flex-1 font-bold">{p.name}</span>
          <input className={field + " w-24"} defaultValue={String(p.price)}
            onBlur={async (e) => { await supabase.from("packages").update({ price: Number(e.target.value) }).eq("id", p.id); qc.invalidateQueries(); toast.success("Saved"); }} />
          <input type="checkbox" checked={p.active} aria-label="Active"
            onChange={async (e) => { await supabase.from("packages").update({ active: e.target.checked }).eq("id", p.id); qc.invalidateQueries(); }} />
        </div>
      ))}
    </section>
  );
}

function GeoSwitch() {
  const qc = useQueryClient();
  const get = useServerFn(getGeoSettings); const set = useServerFn(setGeoSetting);
  const { data } = useQuery({ queryKey: ["geo-settings"], queryFn: () => get() });
  const [busy, setBusy] = useState(false);
  async function toggle(which: "bdOnly" | "vpnBlock") {
    setBusy(true);
    try { const on = !data?.[which]; await set({ data: { which, on } }); await qc.invalidateQueries({ queryKey: ["geo-settings"] }); toast.success(`${which === "bdOnly" ? "Only Bangladesh" : "VPN Block"} ${on ? "ON" : "OFF"}`); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  const row = (which: "bdOnly" | "vpnBlock", title: string, desc: string) => {
    const on = !!data?.[which];
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="font-bold">{title}: {on ? "ON" : "OFF"}</div><p className="text-sm text-muted-foreground">{desc}</p></div>
        <button disabled={busy || !data} onClick={() => toggle(which)} className={`h-11 rounded-lg px-5 font-bold text-primary-foreground ${on ? "bg-blood" : "bg-primary"}`}>{on ? "Turn OFF" : "Turn ON"}</button>
      </div>
    );
  };
  return (
    <section className="glass space-y-4 p-5">
      <h2 className="font-display text-lg font-bold uppercase tracking-widest">Country & VPN Protection</h2>
      {row("bdOnly", "Only Bangladesh", "ON হলে বাংলাদেশ ছাড়া অন্য দেশ থেকে website খুলবে না")}
      {row("vpnBlock", "VPN Block", "ON হলে VPN / Proxy চালু থাকলে website খুলবে না")}
    </section>
  );
}

function SiteSwitch() {
  const qc = useQueryClient();
  const get = useServerFn(getSiteDown); const set = useServerFn(setSiteDown);
  const { data } = useQuery({ queryKey: ["site-down"], queryFn: () => get() });
  const down = data?.down ?? true;
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    try { await set({ data: { down: !down } }); await qc.invalidateQueries({ queryKey: ["site-down"] }); toast.success(!down ? "Website is now DOWN" : "Website is now LIVE"); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <section className="glass flex flex-wrap items-center justify-between gap-4 p-5">
      <div>
        <h2 className="font-display text-lg font-bold uppercase tracking-widest">Website Status</h2>
        <p className="text-sm text-muted-foreground">{down ? "DOWN — visitors see \"This site can't be reached\"" : "LIVE — everyone can use the shop"}</p>
      </div>
      <button disabled={busy} onClick={toggle} className={`h-11 rounded-lg px-5 font-bold text-primary-foreground ${down ? "bg-primary" : "bg-blood"}`}>
        {busy ? "..." : down ? "Turn website ON" : "Take website DOWN"}
      </button>
    </section>
  );
}
