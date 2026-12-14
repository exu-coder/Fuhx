import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Zap, ShieldCheck, Headset, Wallet, Plus, CheckCircle2, ArrowRight } from "lucide-react";
import { startCheckout } from "@/lib/payment.functions";
import { requireOnline, useNetwork } from "@/lib/network";
import { listOffers, verifyCoupon } from "@/lib/coupons.functions";
import { Gift, TicketPercent } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { KellyLoader } from "@/components/KellyLoader";
import { useT } from "@/i18n";
import { DepositRowsSkel, PageSkeleton } from "@/components/PageSkeleton";
import { PAY_LOGOS } from "@/lib/pay-logos";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { renderReceipt } from "@/lib/receipt-canvas";
import minNotice from "@/assets/min-20-notice.webp";

export const Route = createFileRoute("/_authenticated/add-money")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Add Money - ARAFAT SHOP" },
      { name: "description", content: "Top up your ARAFAT SHOP wallet with bKash, Nagad, Rocket or Upay." },
      { property: "og:title", content: "Add Money - ARAFAT SHOP" },
      { property: "og:description", content: "Add money to your ARAFAT SHOP wallet with bKash, Nagad, Rocket or Upay and claim deposit bonuses." },
    ],
  }),
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => <PageSkeleton variant="add-money" />,
  component: AddMoney,
});


function AddMoney() {
  const { user, loading } = useAuth();
  const submit = useServerFn(startCheckout);
  const t = useT();
  const [amount, setAmount] = useState("100");
  const [busy, setBusy] = useState(false);
  const net = useNetwork();
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<{ code: string; bonus: number; target?: "real" | "bonus" } | null>(null);
  const offersFn = useServerFn(listOffers);
  const verifyFn = useServerFn(verifyCoupon);
  const { data: offers } = useQuery({ queryKey: ["deposit-offers"], queryFn: () => offersFn() });
  async function apply(c: string, minDeposit = 0) {
    let amt = Number(amount) || 0;
    if (minDeposit > 0 && amt < minDeposit) { amt = minDeposit; setAmount(String(minDeposit)); }
    try { const r = await verifyFn({ data: { code: c, amount: Math.max(20, amt) } }); setApplied({ code: r.code, bonus: r.bonus, target: r.target }); setCode(r.code); toast.success(`Bonus ৳${r.bonus} applied`); }
    catch (e) { setApplied(null); toast.error(e instanceof Error ? e.message : "Invalid coupon"); }
  }
  const { data: deps = [], isLoading: depsLoading } = useQuery({
    queryKey: ["deposits", user?.id],
    enabled: !!user,
    queryFn: async () => user ? (await supabase.from("deposits").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10)).data ?? [] : [],
  });

  // Direct (instant) payments skip the wallet, so they live in payment_intents, not deposits.
  const { data: direct = [] } = useQuery({
    queryKey: ["direct-payments", user?.id],
    enabled: !!user,
    queryFn: async () => user ? (await supabase.from("payment_intents").select("id,kind,amount,paid_at,created_at,transaction_id").eq("user_id", user.id).eq("status", "paid").neq("kind", "deposit").order("paid_at", { ascending: false }).limit(10)).data ?? [] : [],
  });
  const history = [
    ...deps.map((d) => ({ key: `d${d.id}`, at: d.created_at, dep: d, pay: null })),
    ...direct.map((p) => ({ key: `p${p.id}`, at: p.paid_at ?? p.created_at, dep: null, pay: p })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 15);
  const kindLabel = (k: string) => k === "instant" ? t("money.kind.instant") : k === "glory" ? t("money.kind.glory") : k === "tcp" ? t("money.kind.tcp") : k;

  async function go() {
    if(busy) return;
    if(!(await requireOnline())) return;
    setBusy(true);
    try { const result = await submit({ data: { kind: "deposit", amount: Number(amount), ...(applied ? { coupon: applied.code } : {}) } }); window.location.assign(result.paymentUrl); }
    catch(e) { toast.error(e instanceof Error ? e.message : t("cat.checkoutFail")); setBusy(false); }
  }

  const ok = Number(amount) >= 20 && Number(amount) <= 50000;
  if (loading) return <PageSkeleton variant="add-money" />;
  return (
    <div className="space-y-5">
      {busy && <KellyLoader label={t("money.openingSecure")} />}
      <section className="am-hero">
        <div className="relative z-10 min-w-0">
          <span className="am-badge"><Zap className="h-3.5 w-3.5" /> {t("money.badge")}</span>
          <h1>{t("money.heroA")} <span>ARAFAT SHOP</span></h1>
          <p>{t("money.heroSub")}</p>
        </div>
        <div className="am-wallet" aria-hidden><Wallet className="h-12 w-12" /><span><Plus className="h-4 w-4" /></span></div>
      </section>
      <section className="am-form">
        <div className="flex items-center gap-3"><span className="am-ico"><Wallet className="h-5 w-5" /></span><h2>{t("money.enter")}</h2></div>
        <label className="am-input">
          <span>৳</span>
          <input aria-label={t("money.amount")} inputMode="numeric" value={amount} onChange={(e) => { setApplied(null); setAmount(e.target.value.replace(/\D/g, "").slice(0, 5)); }} placeholder={t("money.amount")} />
          {ok && <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />}
        </label>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">{[20, 50, 100, 500, 1000].map((v) => <button key={v} type="button" onClick={() => { setApplied(null); setAmount(String(v)); }} className={"am-chip tactile min-w-0 truncate px-1" + (amount === String(v) ? " is-on" : "")}>৳{v}</button>)}</div>
        {offers?.visible && (
          <div className="space-y-2">
            {offers.offers.length > 0 && <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">// Bonus Offers</p>}
            {offers.offers.map((o: any) => (
              <div key={o.id} className={"am-offer" + (applied?.code === o.code ? " is-on" : "")}>
                <span className="am-offer-ico"><Gift className="h-5 w-5" /></span>
                <div className="relative z-10 min-w-0 flex-1 text-sm">
                  <span className="am-offer-pct">{o.bonus_type === "percent" ? `${Number(o.bonus_value)}% BONUS` : `৳${Number(o.bonus_value)} BONUS`}</span>
                  <b className="block break-words leading-snug">{o.title || o.code}</b>
                  <span className="text-xs text-muted-foreground">{o.bonus_type === "percent" ? `${Number(o.bonus_value)}% bonus` : `৳${Number(o.bonus_value)} bonus`}{Number(o.min_deposit) > 0 ? ` · Min ৳${Number(o.min_deposit)}` : ""}{o.max_bonus ? ` · Max ৳${Number(o.max_bonus)}` : ""}{o.balance_target !== "real" ? " · Bonus balance (Like only)" : ""}</span>
                </div>
                <Button size="sm" className="relative z-10" variant={applied?.code === o.code ? "secondary" : "default"} onClick={() => apply(o.code, Number(o.min_deposit) || 0)}>{applied?.code === o.code ? "Applied" : "Apply"}</Button>
              </div>
            ))}
            <div className="flex gap-2">
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background/60 px-3">
                <TicketPercent className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input aria-label="Coupon code" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().slice(0, 30)); setApplied(null); }} placeholder="Have a coupon code?" className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
              </label>
              <Button variant="outline" disabled={code.length < 2} onClick={() => apply(code)}>Verify</Button>
            </div>
            {applied && ok && (applied.target === "bonus"
              ? <p className="text-sm font-semibold text-success">৳{Number(amount)} main balance + ৳{applied.bonus} bonus balance (শুধু like order-এ)</p>
              : <p className="text-sm font-semibold text-success">৳{Number(amount)} + ৳{applied.bonus} bonus = ৳{Number(amount) + applied.bonus}</p>)}
          </div>
        )}
        <button onClick={go} disabled={busy || !ok || !net.online} className="am-cta tactile">{!net.online ? t("net.locked") : busy ? t("money.opening") : t("money.secure")} <ArrowRight className="h-5 w-5" /></button>
        <div className="am-paybar" aria-label="Available payment methods">
          {PAY_LOGOS.map((b) => <span key={b.name} className="uv-btn" tabIndex={0} role="img" aria-label={b.name} title={b.name}><span className="uv-glass"><img loading="lazy" decoding="async" src={b.src} alt="" width={48} height={24} /></span><span className="uv-bg" /></span>)}
        </div>
        {amount !== "" && Number(amount) < 20 && <p className="text-sm font-semibold text-destructive">সর্বনিম্ন ২০ টাকা যোগ করতে পারবেন</p>}
        <p className="text-xs text-muted-foreground">{t("money.info")}</p>
      </section>
      <section aria-label="Notice" className="overflow-hidden rounded-3xl border border-border bg-card/70 p-2 shadow-lg backdrop-blur">
        <p className="px-2 pb-2 pt-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">Notice</p>
        <img src={minNotice} alt="সর্বনিম্ন ২০ টাকা Add Money করতে হবে" width={900} height={506} loading="lazy" className="w-full rounded-2xl" />
      </section>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {[[Zap, "money.fInstant", "money.fInstantSub"], [ShieldCheck, "money.fSecure", "money.fSecureSub"], [Headset, "money.fSupport", "money.fSupportSub"]].map(([I, a, b]) => { const Icon = I as typeof Zap; return (
          <div key={a as string} className="am-feat"><Icon className="h-5 w-5" /><b>{t(a as "money.fInstant")}</b><span>{t(b as "money.fInstant")}</span></div>
        ); })}
      </div>
      <div className="am-trust"><ShieldCheck className="h-8 w-8 shrink-0" /><div><b>{t("money.safe")}</b><p>{t("money.safeSub")}</p></div></div>
      <div className="glass p-4 sm:p-5">
        <h2 className="mb-3 font-display font-bold uppercase tracking-widest">{t("money.recent")}</h2>
        {depsLoading ? <DepositRowsSkel /> : history.length === 0 ? <p className="text-muted-foreground">{t("common.noneYet")}</p> : history.map(({ key, dep: d, pay: p }) => p ? (
          <div key={key} className="flex justify-between border-b border-border py-2 text-sm">
            <span>{t("money.direct")} · {kindLabel(p.kind)} - ৳{Number(p.amount)}</span>
            <span className="flex items-center gap-2"><span className="text-success">paid</span>
              <AnimatedDownloadButton className="!w-[110px] scale-90" label="Slip" filename={`arafat-directpay-${String(p.id).slice(0, 8)}.png`} make={() => renderReceipt({ title: "Official Payment Slip", ref: `DIRECT ${String(p.id).slice(0, 8)}`, date: new Date(p.paid_at ?? p.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }), status: "paid", total: `Tk ${Number(p.amount).toFixed(2)}`, rows: [["Type", `Direct Pay (${kindLabel(p.kind)})`], ["Amount", `Tk ${Number(p.amount).toFixed(2)}`], ["Transaction", String(p.transaction_id ?? "-")]] })} /></span>
          </div>
        ) : d && (
          <div key={key} className="flex justify-between border-b border-border py-2 text-sm">
            <span className="capitalize">{d.method} - ৳{Number(d.amount)}</span>
            <span className="flex items-center gap-2"><span className={d.status === "approved" ? "text-success" : "text-muted-foreground"}>{d.status}</span>
              {d.status === "approved" && <AnimatedDownloadButton className="!w-[110px] scale-90" label="Slip" filename={`arafat-deposit-${d.id}.png`} make={() => renderReceipt({ title: "Official Deposit Slip", ref: `DEPOSIT ${String(d.id).slice(0, 8)}`, date: new Date(d.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }), status: d.status, total: `Tk ${Number(d.amount).toFixed(2)}`, rows: [["Method", String(d.method)], ["Amount", `Tk ${Number(d.amount).toFixed(2)}`]] })} />}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
