import { useState, useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Home, Crown, Plus, Package, User, Wallet, Send, Youtube, Music2 } from "lucide-react";
import { ThemeControl } from "./ThemeControl";
import logo from "@/assets/arafat-logo.webp";
import { useAuth, useProfile } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { Megaphone, Code2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { useT, type TKey } from "@/i18n";
import { useAnimatedNumber } from "@/hooks/useAnimatedNumber";
import { OfflinePill } from "@/components/NetworkStatus";

function Announcement() {
  const { data } = useQuery({ queryKey: ["setting", "announcement"], staleTime: 60_000,
    queryFn: async () => (await supabase.from("settings").select("value").eq("key", "announcement").maybeSingle()).data?.value as { text?: string; active?: boolean } | undefined });
  if (!data?.active || !data.text) return null;
  return <div className="flex items-center justify-center gap-2 border-t border-border bg-primary/10 px-3 py-1.5 text-center text-xs font-semibold text-primary"><Megaphone className="h-3.5 w-3.5 shrink-0" /> {data.text}</div>;
}

export function Header() {
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const { data: ownerInfo } = useQuery({ queryKey: ["am-i-owner", user?.id], enabled: !!user, staleTime: 300_000,
    queryFn: async () => { const { amIOwner } = await import("@/lib/admin.functions"); return amIOwner(); } });
  const isOwner = !!ownerInfo?.owner;
  const t = useT();
  const balance = Number(profile?.balance ?? 0);
  const bonusBal = Number((profile as { bonus_balance?: number } | undefined)?.bonus_balance ?? 0);
  const shown = useAnimatedNumber(balance + bonusBal);
  const { data: resellerInfo } = useQuery({
    queryKey: ["my-reseller", user?.id], enabled: !!user, staleTime: 60_000,
    queryFn: async () => { const { getMyResellerRate } = await import("@/lib/reseller.functions"); return getMyResellerRate(); },
  });
  return (
    <header className="shop-header shop-header-float sticky top-0 z-40">
      <div className="shop-header-capsule mx-auto flex max-w-5xl items-center justify-between px-3 py-1.5 sm:px-5 sm:py-2">
        <Link to="/" className="flex items-center gap-2 sm:gap-3">
          <img src={logo} alt="ARAFAT SHOP" className="h-9 w-9 shrink-0 rounded-lg sm:h-11 sm:w-11 border border-primary/50 object-cover glow" />
          <span className="font-display text-base font-bold whitespace-nowrap sm:text-xl">
            <span className="text-metal">ARAFAT</span> <span className="text-primary text-glow">SHOP</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeControl />
          {isOwner && (
            <Link to="/kkwoaiuayll/$" params={{ _splat: "" }} state={{ adminBtn: true } as never} aria-label="Admin Panel" className="flex items-center gap-1 rounded-full border border-primary/50 bg-card px-2 py-2 font-display text-xs font-bold text-primary"><ShieldCheck className="h-4 w-4" /><span className="hidden sm:inline">Admin</span></Link>
          )}
          {user && resellerInfo?.reseller && <span className="gold-badge text-[10px]">RESELLER</span>}
          <OfflinePill />
          {user ? (
            <Popover>
              <PopoverTrigger className="flex items-center gap-2 rounded-full bg-blood px-2 py-2 font-display text-xs sm:px-4 sm:text-sm font-bold text-primary-foreground glow">
                <Wallet className="h-4 w-4" /> <span key={balance + bonusBal} className="tabular-nums pop-in inline-block">{shown.toFixed(2)}</span> ৳
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 space-y-1 p-2">
                <div className="rounded-md bg-muted/50 px-3 py-2 text-xs"><div className="flex justify-between"><span>{t("header.main")}</span><b className="tabular-nums">৳{balance.toFixed(2)}</b></div><div className="mt-1 flex justify-between text-primary"><span>{t("header.bonus")}</span><b className="tabular-nums">৳{Number((profile as { bonus_balance?: number } | undefined)?.bonus_balance ?? 0).toFixed(2)}</b></div></div>
                <Link to="/add-money" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold hover:bg-muted"><Plus className="h-4 w-4" /> {t("api.addMoney")}</Link>
                <Link to="/api/docs" className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold hover:bg-muted"><Code2 className="h-4 w-4" /> {t("api.docsButton")}</Link>
                {isOwner && <Link to="/kkwoaiuayll/$" params={{ _splat: "" }} state={{ adminBtn: true } as never} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-semibold hover:bg-muted"><ShieldCheck className="h-4 w-4" /> Admin Panel</Link>}
              </PopoverContent>
            </Popover>
          ) : (
            <Link to="/auth" className="rounded-full bg-blood px-5 py-2 font-display text-sm font-bold text-primary-foreground glow">{t("header.login")}</Link>
          )}
        </div>
      </div>
      {user && <Announcement />}
    </header>
  );
}

const nav = [
  { to: "/", label: "nav.home", icon: Home },
  { to: "/orders", label: "nav.orders", icon: Package },
  { to: "/add-money", label: "nav.addMoney", icon: Plus, center: true },
  { to: "/memberships", label: "nav.codes", icon: Crown },
  { to: "/account", label: "nav.account", icon: User },
] as const;

export function BottomNav() {
  const t = useT();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/85 backdrop-blur-xl">
      <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-1">
        {nav.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === "/" }}
            className="clay-tab group flex min-w-0 flex-col items-center gap-1 py-1 text-xs text-muted-foreground data-[status=active]:text-primary"
          >
            {"center" in n ? (
              <span className="clay-fab -mt-6 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-blood text-primary-foreground glow ring-4 ring-background">
                <n.icon className="h-6 w-6" />
              </span>
            ) : (
              <span className="clay-tab-icon flex h-8 w-11 items-center justify-center rounded-xl"><n.icon className="h-5 w-5" /></span>
            )}
            <span className="max-w-full truncate whitespace-nowrap text-[10px] font-semibold sm:text-xs">{t(n.label as TKey)}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

function TikTokLogo() {
  const p = "M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.77.12V9.77a5.7 5.7 0 0 0-.77-.05A5.68 5.68 0 1 0 15.54 15.4V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3a4.28 4.28 0 0 1-3.24-1.48Z";
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
      <rect width="24" height="24" rx="6" fill="#000" />
      <path d={p} fill="#25F4EE" transform="translate(-0.7 -0.6)" />
      <path d={p} fill="#FE2C55" transform="translate(0.7 0.6)" />
      <path d={p} fill="#fff" />
    </svg>
  );
}
function TelegramLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#29A9EB" />
      <path fill="#fff" d="M5.4 11.8 16.9 7.4c.53-.2 1 .13.83.93l-1.96 9.23c-.14.66-.53.82-1.08.51l-3-2.21-1.45 1.39c-.16.16-.3.3-.6.3l.21-3.04 5.54-5c.24-.21-.05-.33-.37-.12l-6.85 4.31-2.95-.92c-.64-.2-.65-.64.14-.95Z" />
    </svg>
  );
}
function WhatsAppLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
      <circle cx="12" cy="12" r="12" fill="#25D366" />
      <path fill="#fff" d="M12 5.2a6.7 6.7 0 0 0-5.8 10.1l-.9 3.4 3.5-.9A6.7 6.7 0 1 0 12 5.2Zm3.9 9.5c-.2.5-1 .9-1.4.9-.4.1-.8.1-1.3-.1-.3-.1-.7-.2-1.2-.5-2.1-.9-3.5-3-3.6-3.2-.1-.1-.9-1.2-.9-2.3s.6-1.6.8-1.8c.2-.2.4-.3.6-.3h.4c.1 0 .3 0 .5.4l.7 1.6c.1.1.1.3 0 .4l-.3.4-.3.3c-.1.1-.2.2-.1.5.2.3.7 1.1 1.4 1.7.9.8 1.7 1.1 2 1.2.2.1.4.1.5-.1l.6-.8c.2-.2.3-.2.5-.1l1.5.7c.2.1.4.2.4.3.1.1.1.6-.1 1.1Z" />
    </svg>
  );
}

export function Footer() {
  const t = useT();
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => { if (!armed) return; const id = setTimeout(() => setArmed(null), 3000); return () => clearTimeout(id); }, [armed]);
  const links = [
    { href: "https://www.tiktok.com/@arafat_flex", label: "TikTok", Icon: TikTokLogo, cls: "card1" },
    { href: "https://t.me/arafat_ahmed", label: "Developer", Icon: TelegramLogo, cls: "card2" },
    { href: "https://t.me/arafat_contact", label: "Telegram", Icon: TelegramLogo, cls: "card3" },
    { href: "https://wa.me/8801613459620", label: "WhatsApp", Icon: WhatsAppLogo, cls: "card4" },
  ];
  return (
    <footer className="mx-auto mb-24 mt-6 sm:mt-8 max-w-5xl px-4 text-center">
      <div className="social-quad">
        {links.map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noreferrer" aria-label={l.label} data-armed={armed === l.label ? "true" : undefined} onClick={(e) => { if (armed !== l.label) { e.preventDefault(); setArmed(l.label); } else setArmed(null); }} className={`social-card uv-btn ${l.cls}`}>
            <l.Icon />
            <span className="uv-bg" aria-hidden />
          </a>
        ))}
      </div>
      <nav className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-semibold text-muted-foreground" aria-label="Footer">
        <Link to="/terms">{t("footer.terms")}</Link>
        <Link to="/privacy">{t("footer.privacy")}</Link>
        <Link to="/who-is-arafat">{t("footer.about")}</Link>
        <a href="https://t.me/arafat_contact" target="_blank" rel="noreferrer">{t("footer.contact")}</a>
      </nav>
      <p className="mt-4 font-display text-sm text-muted-foreground">{t("footer.tagline")}</p>
      <p className="mt-2 text-xs text-muted-foreground">Developed by <a href="https://t.me/arafat_ahmed" target="_blank" rel="noreferrer" className="font-bold text-primary underline">FX ARAFAT</a></p>
    </footer>
  );
}
