import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { isRepeatOrder } from "@/lib/rules";
import { useEffect, useRef, useState } from "react";
import { requireOnline } from "@/lib/network";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { Calculator, ChevronDown, RefreshCw, Copy, Send, Ticket, Bot, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useAuth, useWalletBalance } from "@/hooks/useAuth";
import { buyGlory, getGloryPrice, getGloryShop, getGloryOrders, recheckGloryStock } from "@/lib/glory.functions";
import { startCheckout } from "@/lib/payment.functions";
import { checkoutMethodAllowed } from "@/lib/payment-rules";
import { GLORY_MAX_CREDITS, GLORY_PACKAGES, gloryAvailable, gloryPrice } from "@/lib/glory-rules";
import { PaymentPicker } from "@/components/PaymentPicker";
import { showTxSuccess } from "@/lib/tx-success";
import { KellyLoader } from "@/components/KellyLoader";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import ytThumb from "@/assets/glory-bot-tutorial.webp";

const WA_URL = "https://api.whatsapp.com/send?phone=8801613459620&text=" + encodeURIComponent("Hi , I'm YouR Customer From ARAFAT ShOP, I Need FF Glory Credit .");
const TgIcon = () => (<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden><path d="M9.8 15.6l-.4 4.1c.6 0 .8-.2 1.1-.5l2.6-2.5 5.4 4c1 .6 1.7.3 2-.9l3.6-17c.3-1.5-.5-2.1-1.5-1.7L1.4 9.2C0 9.8 0 10.6 1.2 11l5.4 1.7L19 4.9c.6-.4 1.1-.2.7.2z"/></svg>);
const WaIcon = () => (<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5-4.5-.2-.2-1.2-1.6-1.2-3s.8-2.2 1-2.5c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.6.3.1.2.1.8-.1 1.5z"/></svg>);

const FAQ = [
  { q: "Glory Credit কী?", a: "FFGlory বটের Basic Credit। ১ ক্রেডিটে ৪টি বট চালানো যায়।" },
  { q: "১টি BASIC দিয়ে কত গ্লোরি যায়?", a: "১টি BASIC দিয়ে ১ লাখ থেকে ৬ লাখ পর্যন্ত গ্লোরি যায়..! মূলত এই গ্লোরির সম্পূর্ণ দায় ffglory.pro এর owner-দের। তাই গ্লোরি কম গেলে এইটা তাদের প্রবলেম! আমি একজন RESELLER তাদের..." },
  { q: "কোড কীভাবে ব্যবহার করব?", a: "অর্ডারের পর পাওয়া কোডটি কপি করে ffglory.pro তে লগইন করে Redeem Coupon এ বসান।" },
  { q: "কত দ্রুত কোড পাব?", a: "পেমেন্ট সফল হওয়ার সাথে সাথেই কোড তৈরি হয়। কোডগুলো এই পেজের নিচে 'আমার কুপন কোড' এ সবসময় থাকে।" },
  { q: "স্টক কম থাকলে কী হবে?", a: "যতটুকু স্টক থাকে ততটুকু কোড পাবেন, বাকি টাকা স্বয়ংক্রিয়ভাবে আপনার ব্যালেন্সে ফেরত যাবে।" },
];

const readLast=()=>{try{return JSON.parse(localStorage.getItem("fx-last-order")||"null") as {key:string;at:number}|null;}catch{return null;}};
const markOrdered=(key:string)=>{try{localStorage.setItem("fx-last-order",JSON.stringify({key,at:Date.now()}));}catch{/* storage blocked */}};
type Result = Awaited<ReturnType<typeof buyGlory>>;

export function GloryShop() {
  const { user } = useAuth();
  const wallet = useWalletBalance(user?.id);
  const qc = useQueryClient();
  const shopFn = useServerFn(getGloryShop), buy = useServerFn(buyGlory);
  // Stock is a shared saved snapshot (refreshed hourly); a live recheck runs on entry and via the Check button.
  const { data, isLoading } = useQuery({ queryKey: ["glory-shop"], queryFn: () => shopFn(), enabled: !!user });
  const priceFn = useServerFn(getGloryPrice);
  const guestPrice = useQuery({ queryKey: ["glory-price"], queryFn: () => priceFn(), enabled: !user, staleTime: 300_000 });
  const recheckFn = useServerFn(recheckGloryStock);
  const [checked, setChecked] = useState(false), [checking, setChecking] = useState(false), [wait, setWait] = useState(0);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  async function recheck(silent = false) {
    if (!user || checking || wait > 0) return;
    setChecking(true);
    try {
      const r = await recheckFn();
      if (!r.ok) { if (r.wait) { setWait(r.wait); if (!silent) toast.error(`৫ বারের বেশি রিচেক হয়েছে, ${r.wait} সেকেন্ড অপেক্ষা করুন।`); } return; }
      qc.setQueryData(["glory-shop"], (old: typeof data) => old ? { ...old, stock: r.stock, at: r.at } : old);
      if (!silent) setChecked(true);
      if (!silent) toast.success(`স্টক আপডেট: ${r.stock}টি ক্রেডিট`);
    } catch (e) { if (!silent) toast.error((e as Error).message); }
    finally { setChecking(false); }
  }
  const autoChecked = useRef(false);
  useEffect(() => { if (user && data?.open && !autoChecked.current) { autoChecked.current = true; void recheck(true); } }, [user, data?.open]);
  const [credits, setCredits] = useState(1), [payment, setPayment] = useState<"wallet" | "instant">("instant"), [busy, setBusy] = useState(false), [result, setResult] = useState<Result | null>(null);
  const navigate = useNavigate();
  const tr = useT(); const [repeatAsk, setRepeatAsk] = useState(false);
  const key = useRef<string | null>(null);
  const stock = user ? (data?.stock ?? 0) : 999, rate = data?.price ?? guestPrice.data?.price ?? 85;
  const checkout = useServerFn(startCheckout), ordersFn = useServerFn(getGloryOrders);
  const mine = useQuery({ queryKey: ["glory-orders", user?.id], queryFn: () => ordersFn(), enabled: !!user });
  const max = Math.max(1, Math.min(GLORY_MAX_CREDITS, stock));
  const total = gloryPrice(credits, rate);
  const instantOnly = !!(data?.reseller || data?.telegram);
  useEffect(() => { if (instantOnly) setPayment("instant"); }, [instantOnly]);
  const fits = gloryAvailable(credits, stock);
  const main = Number(wallet.balance ?? 0);

  async function order(force = false) {
    if (!user) { void navigate({ to: "/auth" }); return; }
    if (!fits || busy || !checked || !checkoutMethodAllowed(payment, total) || (instantOnly && payment !== "instant")) return;
    if (!(await requireOnline())) return;
    const rk = `glory|${credits}`;
    if (!force && isRepeatOrder(readLast(), rk, Date.now())) { setRepeatAsk(true); return; }
    markOrdered(rk);
    setBusy(true);
    if (payment === "instant") {
      try { const r = await checkout({ data: { kind: "glory", credits } }); window.location.assign(r.paymentUrl); }
      catch (e) { toast.error((e as Error).message || "Checkout failed"); setBusy(false); }
      return;
    }
    key.current ??= crypto.randomUUID();
    try {
      const r = await buy({ data: { request_key: key.current, credits } });
      key.current = null; setResult(r);
      if (r.code) showTxSuccess({ variant: "checkout", title: "Order Placed", detail: `${r.delivered} Glory Credit`, amount: r.price - r.refunded, receipt: { ref: r.id.slice(0, 8).toUpperCase(), method: "Wallet", amount: r.price - r.refunded, time: new Date().toISOString(), item: `${r.delivered} FFGlory Basic Credit` } });
      else toast.error("ক্রেডিট দেওয়া যায়নি — পুরো টাকা রিফান্ড হয়েছে।");
    } catch (e) { key.current = null; toast.error((e as Error).message || "Order failed"); }
    finally { setBusy(false); setChecked(false); void qc.invalidateQueries(); }
  }

  return (
    <section className="mx-auto mt-6 max-w-3xl space-y-5 px-1">
      <AlertDialog open={repeatAsk} onOpenChange={setRepeatAsk}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{tr("repeat.title")}</AlertDialogTitle><AlertDialogDescription>{tr("repeat.body")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{tr("repeat.no")}</AlertDialogCancel><AlertDialogAction onClick={()=>{setRepeatAsk(false);void order(true);}}>{tr("repeat.yes")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
      {busy && <KellyLoader label="ক্রেডিট তৈরি হচ্ছে..." />}
      {user && isLoading ? <p role="status" className="text-center text-muted-foreground">Loading...</p>
      : user && !data?.open ? <p className="rounded-2xl border border-border bg-card p-5 text-center">FFGlory সাময়িক বন্ধ আছে।</p>
      : result ? (
        <div role="status" className="space-y-4 rounded-2xl border border-border bg-card p-6 text-center">
          {result.code ? <>
            <Ticket className="mx-auto h-12 w-12 text-primary" />
            <h3 className="font-display text-2xl font-bold">{result.delivered} টি ক্রেডিট পেয়েছেন</h3>
            <button type="button" onClick={() => { void navigator.clipboard.writeText(result.code!); toast.success("Copied"); }} className="mx-auto flex items-center gap-3 rounded-xl border-2 border-primary bg-background px-5 py-3 font-mono text-xl font-bold tracking-widest">
              {result.code}<Copy size={18} />
            </button>
            <p className="text-sm text-muted-foreground">এই কোডটি ffglory.pro তে Redeem করুন।</p>
          </> : <h3 className="font-display text-2xl font-bold">অর্ডার সম্পন্ন হয়নি</h3>}
          {result.refunded > 0 && <p className="font-semibold text-success">{result.delivered < result.credits && result.delivered > 0 ? `আপাতত ${result.delivered}টি ছিল, ` : ""}৳{result.refunded} রিফান্ড করা হয়েছে।</p>}
          <button type="button" className="text-sm font-semibold text-primary underline" onClick={() => setResult(null)}>আবার অর্ডার করুন</button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="like-calc is-active">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold uppercase tracking-wider">Glory Credit</h3>
              <Calculator size={20} className="text-primary" />
            </div>
            <p className="mt-3 text-sm font-bold">Credits: {credits}</p>
            <input type="range" aria-label="Glory credits" min={1} max={max} step={1} value={Math.min(credits, max)} disabled={!!user && stock < 1}
              onChange={(e) => setCredits(Number(e.target.value))}
              className="like-calc-range mt-3 w-full" style={{ ["--p" as string]: `${max > 1 ? ((Math.min(credits, max) - 1) / (max - 1)) * 100 : 100}%` }} />
            <div className="mt-4 flex flex-wrap gap-2">
              {GLORY_PACKAGES.map((n) => (
                <button key={n} type="button" disabled={!gloryAvailable(n, stock)} className={cn("like-calc-pill disabled:opacity-40", credits === n && "is-on")} onClick={() => setCredits(n)}>{n}</button>
              ))}
            </div>
            <div className="mt-5 flex items-end justify-between border-t border-dashed border-border pt-4">
              <div>
                <span className="font-display text-4xl font-bold tabular-nums">{credits}</span>
                <span className="ml-2 text-sm text-muted-foreground">Credits</span>
                <p className="text-xs text-muted-foreground">৳{rate} / credit · 1 credit = 4 bot</p>
              </div>
              <div className="text-right">
                <span className="font-display text-4xl font-bold text-gold tabular-nums">৳{total.toLocaleString()}</span>
                <p className="text-xs text-muted-foreground">Total</p>
              </div>
            </div>
          </div>
          {user && stock < 20 && (
            <div className="space-y-3 rounded-2xl border border-gold/40 bg-card/80 p-3 text-sm backdrop-blur">
              <p className="flex items-center gap-2 font-semibold"><span className={cn("h-2.5 w-2.5 animate-pulse rounded-full", stock ? "bg-gold" : "bg-destructive")} />{stock ? `আপাতত ${stock}টি ক্রেডিট আছে — এর মধ্যে অর্ডার দিন।` : "আপাতত স্টক নেই।"}</p>
              <p className="text-xs text-muted-foreground">বেশি জরুরি হলে এডমিনকে মেসেজ দিন</p>
              <div className="glory-contact">
                <a className="glory-tg" href="https://t.me/arafat_contact" target="_blank" rel="noreferrer"><TgIcon />Telegram</a>
                <a className="glory-wa" href={WA_URL} target="_blank" rel="noreferrer"><WaIcon />WhatsApp</a>
              </div>
            </div>
          )}
          <a className="glory-site" href="https://www.ffglory.pro/" target="_blank" rel="noreferrer">
            <Bot size={26} />
            <span className="flex-1"><span className="block font-display text-xl font-black tracking-wide">FF GLORY PRO</span><span className="text-xs opacity-85">অফিশিয়াল ওয়েবসাইট ভিজিট করুন · ffglory.pro</span></span>
            <ExternalLink size={18} />
          </a>
          {data?.telegram && !data?.reseller && <p role="alert" className="rounded-2xl border border-gold/50 bg-card p-4 text-center font-semibold">টেলিগ্রাম লগইন একাউন্ট থেকে শুধু Instant Pay দিয়ে গ্লোরি ক্রেডিট কেনা যাবে।</p>}
          {data?.reseller && <p role="alert" className="rounded-2xl border border-gold/50 bg-card p-4 text-center font-semibold">রিসেলার একাউন্ট থেকে শুধু Instant Pay দিয়ে গ্লোরি ক্রেডিট কেনা যাবে।</p>}
          {user && <PaymentPicker payment={payment} setPayment={(p) => setPayment(instantOnly ? "instant" : p)} locked={false} balance={main} price={total} refreshing={wallet.refreshing}
            onRefresh={() => { qc.invalidateQueries({ queryKey: ["profile", user?.id] }); }} />}
          {user && (
            <div className="space-y-2 rounded-xl border border-border bg-card p-3">
              <p className="text-sm font-semibold">{checked ? `স্টক চেক হয়েছে: ${stock}টি ক্রেডিট আছে।` : "BUY করার আগে CHECK এ ক্লিক করুন।"}</p>
              {data?.at ? <p className="text-xs text-muted-foreground">শেষ চেক: {new Date(data.at).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit" })}</p> : null}
              <button type="button" onClick={() => void recheck()} disabled={checking || wait > 0} className="tactile flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-primary font-display font-bold text-primary disabled:opacity-50">
                <RefreshCw size={16} className={cn(checking && "animate-spin")} />
                {wait > 0 ? `অপেক্ষা করুন ${wait}s` : checking ? "চেক হচ্ছে..." : "CHECK"}
              </button>
            </div>
          )}
          {user ? <button type="button" disabled={!!user && (!fits || busy || !checked || !checkoutMethodAllowed(payment, total) || (instantOnly && payment !== "instant") || (payment === "wallet" && main < total))} onClick={() => void order()} className="pop-btn w-full font-display text-xl disabled:opacity-50"><span className="button_top h-14">Buy Now · ৳{total.toLocaleString()}</span></button> : (
            <>
              <p className="rounded-xl border border-border bg-card p-3 text-center text-sm font-semibold">দাম দেখতে পারবেন। কেনার জন্য লগইন করুন।</p>
              <Link to="/auth" className="pop-btn w-full font-display text-xl"><span className="button_top h-14">লগইন করুন</span></Link>
            </>
          )}
        </div>
      )}
      <section className="overflow-hidden rounded-lg border border-border bg-card/60">
        <a href="https://fflikesbd.shop" target="_blank" rel="noopener noreferrer" className="group relative block" aria-label="YouTube ভিডিও দেখুন">
          <img src={ytThumb} alt="Guild Glory Bot কিভাবে নেবেন — ভিডিও" loading="lazy" width={854} height={477} className="aspect-video w-full object-cover" />
          <span className="absolute inset-0 grid place-items-center"><span className="grid h-14 w-20 place-items-center rounded-2xl bg-[#FF0000] shadow-lg transition group-active:scale-95"><svg viewBox="0 0 24 24" className="h-7 w-7 fill-white"><path d="M8 5v14l11-7z"/></svg></span></span>
        </a>
        <a href="https://fflikesbd.shop" target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 bg-[#FF0000] py-3 font-display font-bold text-white active:scale-[0.99]">
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-white"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6z"/></svg>
          YouTube এ ভিডিও দেখুন
        </a>
      </section>
      <section lang="bn" className="rounded-lg border border-border bg-card/60 p-4 sm:p-6">
        <h2 className="font-display text-xl font-bold">সচরাচর জিজ্ঞাসা</h2>
        <div className="mt-4 divide-y divide-border">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">{f.q}<ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180" /></summary>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </section>
  );
}
