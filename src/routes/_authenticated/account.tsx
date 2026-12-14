import { PageSkeleton } from "@/components/PageSkeleton";
import { SoundToggle } from "@/components/SoundToggle";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import {
  ShieldCheck,
  Wallet,
  TrendingUp,
  Lock,
  Check,
  Volume2,
  Crown,
  RefreshCw,
  ArrowUpRight,
  Package,
  CalendarDays,
  User,
  Copy,
  Shield,
  Mail,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { RANKS, rankFor, weeklySpend } from "@/lib/rules";
import { soundEnabled, setSoundEnabled } from "@/lib/sound";
import { Tilt, Fly } from "@/components/Fly";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useT } from "@/i18n";
import crown from "@/assets/category-crown.webp";
import { Camera, MessageCircle, LayoutGrid, X } from "lucide-react";
import { ProfileIconStrip } from "@/components/ProfileIconStrip";
import { AvatarConfirm } from "@/components/AvatarConfirm";
import { ReferralCard } from "@/components/ReferralCard";
import { AccountSettings } from "@/components/AccountSettings";
import { LogoutButton } from "@/components/LogoutButton";
import { InstallAppButton } from "@/components/InstallAppButton";
import rk0 from "@/assets/ranks/bronze.webp";
import rk1 from "@/assets/ranks/silver.webp";
import rk2 from "@/assets/ranks/gold.webp";
import rk3 from "@/assets/ranks/platinum.webp";
import rk4 from "@/assets/ranks/diamond.webp";
import rk5 from "@/assets/ranks/heroic.webp";
import rk6 from "@/assets/ranks/master.webp";
import rk7 from "@/assets/ranks/grand_master.webp";
const RANK_BADGES = [rk0,rk1,rk2,rk3,rk4,rk5,rk6,rk7];

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
/** Real-image check via file signature (magic bytes); renamed executables/scripts are rejected. */
async function isRealImage(file: File) {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const at = (o: number, sig: number[]) => sig.every((v, i) => b[o + i] === v);
  return at(0, [0xff, 0xd8, 0xff]) || at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    || (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) || at(0, [0x47, 0x49, 0x46, 0x38]);
}
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = 256, c = document.createElement("canvas"); c.width = s; c.height = s;
      const m = Math.min(img.width, img.height);
      c.getContext("2d")!.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
      URL.revokeObjectURL(img.src); let q = 0.82, u = c.toDataURL("image/jpeg", q); while (u.length > 58000 && q > 0.3) { q -= 0.1; u = c.toDataURL("image/jpeg", q); } resolve(u);
    };
    img.onerror = reject; img.src = URL.createObjectURL(file);
  });
}
const accountQuery = queryOptions({
  queryKey: ["profile", "account"],
  queryFn: async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Sign in required");
    const [profile, orders] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("orders").select("price,status,created_at").eq("user_id", user.id),
    ]);
    if (profile.error || orders.error) throw new Error("Could not load account");
    return {
      profile: profile.data,
      orders: orders.data,
      user: {
        email: user.email,
        created_at: user.created_at,
        email_confirmed_at: user.email_confirmed_at,
        avatar: user.user_metadata?.["avatar_url"] as string | undefined,
      },
    };
  },
});
export const Route = createFileRoute("/_authenticated/account")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "My Account & Rank Journey — ARAFAT SHOP" },
      {
        name: "description",
        content: "Your gaming identity, wallet, spending and eight-tier rank journey.",
      },
      { property: "og:title", content: "My Account & Rank Journey — ARAFAT SHOP" },
      {
        property: "og:description",
        content: "Your player profile, wallet and path to Grand Master.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(accountQuery),
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: AccountSkeleton,
  errorComponent: () => <p>Account could not load. Please refresh.</p>,
  notFoundComponent: () => <p>Account not found.</p>,
  component: Account,
});
function AccountSkeleton() {
  return <PageSkeleton variant="account" />;
}

function Account() {
  const { data, isFetching, refetch } = useSuspenseQuery(accountQuery);
  const qc = useQueryClient();
  const [sound, setSound] = useState(true);
  const [iconsOpen, setIconsOpen] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [confirmUrl, setConfirmUrl] = useState<string | null>(null);
  const t = useT();
  useEffect(() => {
    setSound(soundEnabled());
  }, []);
  const p = data.profile;
  const walletBalance = Number(p.balance);
  const r = rankFor(Number(p.total_spend));
  const weekly = weeklySpend(data.orders, Date.now());
  return (
    <div className="acx mx-auto max-w-3xl space-y-4 sm:space-y-6">
      <Fly>
        <section className="acx-glass acx-profile p-5 text-center">
          <label className="acx-avatar relative mx-auto cursor-pointer" title="Change photo">
            {p.avatar_url || data.user.avatar ? (
              <img loading="lazy" decoding="async" src={p.avatar_url || data.user.avatar} alt="Your avatar" referrerPolicy="no-referrer" className="h-full w-full rounded-full object-cover" />
            ) : (
              <span>{(p.display_name || "P").charAt(0).toUpperCase()}</span>
            )}
            <i className="acx-live" aria-hidden />
            <span className="absolute -bottom-1 -left-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow ring-2 ring-background"><Camera className="h-3.5 w-3.5" /></span>
            <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              if (f.size > MAX_AVATAR_BYTES) { toast.error("ছবি সর্বোচ্চ 5MB হতে পারবে।"); return; }
              if (!(await isRealImage(f))) { toast.error("শুধুমাত্র আসল ছবি (JPG, PNG, WebP, GIF) দেওয়া যাবে।"); return; }
              try {
                setConfirmUrl(await shrinkImage(f));
              } catch { toast.error("Could not read photo"); }
            }} />
          </label>
          {confirmUrl && <AvatarConfirm url={confirmUrl} onClose={() => setConfirmUrl(null)} onSaved={() => { setConfirmUrl(null); void refetch(); }} />}
          <button type="button" onClick={() => setIconsOpen(true)} aria-label={t("ps.change")} className="mx-auto mt-2 flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-3 py-1 text-xs font-semibold"><LayoutGrid className="h-3.5 w-3.5 text-primary" />{t("ps.change")}</button>
          {iconsOpen && createPortal(
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/70 p-3 backdrop-blur-sm sm:items-center" onClick={() => setIconsOpen(false)}>
              <div className="dx-form dx-swap w-full max-w-md space-y-3" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center"><h2 className="text-lg font-bold">{t("ps.icons")}</h2>
                  <button aria-label="Close" onClick={() => setIconsOpen(false)} className="ml-auto rounded-full p-1"><X className="h-5 w-5" /></button></div>
                <ProfileIconStrip grid value={pick ?? p.avatar_url} onPick={setPick} />
                <button disabled={!pick} className="dx-btn dx-primary" onClick={() => { setIconsOpen(false); setConfirmUrl(pick); setPick(null); }}>{t("ps.save")}</button>
              </div>
            </div>, document.body
          )}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <h2 className="break-words text-2xl font-extrabold">{p.display_name || "Player"}</h2>
            {data.user.email_confirmed_at && (
              <span className="acx-verified"><ShieldCheck className="h-3 w-3" />{t("acc.verified")}</span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <button type="button" className="flex items-center gap-1" onClick={() => { void navigator.clipboard.writeText(p.support_pin); toast.success(t("acc.pinCopied")); }}>
              <Shield className="h-3.5 w-3.5" />{t("acc.pin")} <b className="text-foreground">{p.support_pin}</b><Copy className="h-3 w-3" />
            </button>
            {p.chat_id && (
              <button type="button" className="flex items-center gap-1" onClick={() => { void navigator.clipboard.writeText(p.chat_id!); toast.success("Chat ID copied"); }}>
                <MessageCircle className="h-3.5 w-3.5" />Chat ID <b className="font-mono text-foreground">{p.chat_id}</b><Copy className="h-3 w-3" />
              </button>
            )}
            {!data.user.email_confirmed_at && <span>{t("acc.pending")}</span>}
          </div>
          <div className="acx-chip mx-auto mt-4" data-rank={r.index}>
            <span className="acx-crest-sm"><Crown className="h-4 w-4" /></span>
            <div className="text-left">
              <p className="text-sm font-bold">{t("acc.member",{rank:r.rank.name,n:r.index + 1})}</p>
            </div>
          </div>
          <div className="acx-glass acx-wallet mt-4 p-4 text-left">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground"><Wallet className="h-4 w-4" />{t("acc.wallet")}</p>
              <Button aria-label={t("acc.refresh")} title={t("acc.refresh")} variant="ghost" size="icon" className="h-8 w-8 rounded-full" disabled={isFetching}
                onClick={() => { void refetch(); qc.invalidateQueries({ queryKey: ["profile"] }); }}>
                <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
              </Button>
            </div>
             <p className="mt-1 font-display text-4xl font-extrabold">৳{(walletBalance + Number((p as { bonus_balance?: number }).bonus_balance ?? 0)).toFixed(2)}</p>
            <Link to="/add-money" className="acx-cta mt-3">
              {t("nav.addMoney")} <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </Fly>
      <Tilt>
        <section className="acx-metal relative overflow-hidden p-6 text-center" data-rank={r.index}>
          <span className="acx-sheen" aria-hidden />
          <div className="relative mx-auto flex w-fit items-center gap-3">
            <img loading="lazy" decoding="async" src={RANK_BADGES[r.index] ?? crown} alt={`${r.rank.name} rank crest`} className="acx-crest rank-float" />
            <span className="text-xs opacity-80">{t("acc.current",{n:r.index + 1})}</span>
          </div>
          <h2 className="relative mt-3 text-3xl font-extrabold">{r.rank.name}</h2>
          <p className="relative mt-1 text-sm opacity-85">{r.next ? t("acc.nextNear") : t("acc.top")}</p>
          <div className="relative mt-5 flex justify-between text-xs font-semibold">
            <span>{r.rank.name}</span><span>{Math.round(r.pct)}%</span>
          </div>
          <div className="acx-track relative mt-2" role="progressbar" aria-valuenow={Math.round(r.pct)} aria-valuemin={0} aria-valuemax={100}>
            <div className="acx-fill" style={{ width: `${Math.max(2, r.pct)}%` }} />
          </div>
          <p className="relative mt-3 text-sm opacity-90">
            {r.next ? t("acc.need",{n:r.need.toLocaleString(),rank:r.next.name}) : t("acc.gm")}
          </p>
          <div className="acx-perk relative mt-5 flex gap-3 p-4 text-left">
            <span className="acx-perk-ico"><Crown className="h-4 w-4" /></span>
            <p className="text-sm font-semibold">{r.next ? r.next.name : r.rank.name} · {t("acc.journeySub")}</p>
          </div>
        </section>
      </Tilt>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: t("acc.orders"), value: data.orders.length, icon: Package, tone: "acx-t-blue" },
          { label: t("acc.spend"), value: `৳${Number(p.total_spend).toLocaleString()}`, icon: TrendingUp, tone: "acx-t-amber" },
          { label: t("acc.weekly"), value: `৳${weekly.toLocaleString()}`, icon: CalendarDays, tone: "acx-t-coral" },
          { label: t("acc.rank"), value: r.rank.name, icon: Crown, tone: "acx-t-mint" },
        ].map((s) => (
          <div className="acx-glass acx-stat flex items-center gap-3 p-3.5" key={s.label}>
            <span className={cn("acx-ico", s.tone)}><s.icon className="h-4 w-4" /></span>
            <div className="min-w-0">
              <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{s.label}</p>
              <p className="truncate font-display text-base font-bold">{s.value}</p>
            </div>
          </div>
        ))}
      </section>
      <section className="acx-glass p-4 sm:p-5">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="acx-eyebrow">{t("acc.journey")}</p>
            <h2 className="text-lg font-bold">{t("acc.journeySub")}</h2>
          </div>
          <span className="acx-eyebrow text-base">{r.index + 1}/8</span>
        </div>
        <ol className="acx-path">
          {RANKS.map((k, i) => (
            <li key={k.name} className={cn("acx-step", i < r.index && "is-done", i === r.index && "is-now")} data-rank={i}>
              <span className="acx-node">
                <img src={RANK_BADGES[i]} alt={`${k.name} badge`} loading="lazy" decoding="async" className="h-9 w-9 object-contain" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold">{k.name}</h3>
                <p className="text-xs text-muted-foreground">৳{k.min.toLocaleString()}{k.max === Infinity ? "+" : ` – ${k.max.toLocaleString()}`}</p>
              </div>
              <span className="acx-pill">
                {i <= r.index ? <Check className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                {i < r.index ? t("acc.unlocked") : i === r.index ? t("acc.currentShort") : t("acc.locked")}
              </span>
            </li>
          ))}
        </ol>
      </section>
      <AccountSettings name={p.display_name || ""} email={data.user.email} onSaved={() => void refetch()} />
      <InstallAppButton />
      <ReferralCard />
      <section className="acx-glass p-4 sm:p-5">
        <h2 className="mb-3 text-lg font-bold">{t("acc.info")}</h2>
        <dl className="space-y-2.5 text-sm">
          {[
            [t("auth.name"), p.display_name || "Player", User],
            [t("auth.email"), data.user.email || "—", Mail],
            [t("acc.since"), new Date(data.user.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka" }), CalendarDays],
            [t("acc.pin"), p.support_pin, Shield],
          ].map(([label, value, Icon]) => {
            const I = Icon as typeof User;
            return (
              <div key={label as string} className="acx-row">
                <span className="acx-ico acx-t-blue"><I className="h-4 w-4" /></span>
                <div className="min-w-0">
                  <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label as string}</dt>
                  <dd className="break-all font-semibold">{value as string}</dd>
                </div>
              </div>
            );
          })}
        </dl>
      </section>
      <SoundToggle />
      <section className="acx-glass space-y-3 p-4">
        <label className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm"><Volume2 className="h-4 w-4 text-muted-foreground" />{t("acc.sound")}</span>
          <Switch checked={sound} onCheckedChange={(v) => { setSound(v); setSoundEnabled(v); }} />
        </label>
      </section>
      <LogoutButton />
    </div>
  );
}
