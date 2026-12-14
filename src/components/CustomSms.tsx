import { showTxSuccess } from "@/lib/tx-success";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, MessageSquareText, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useT } from "@/i18n";
import { getSmsInfo, sendSms } from "@/lib/sms.functions";
import { isProtectedNumber, normalizeBdNumber } from "@/lib/sms-rules";
import { requireOnline } from "@/lib/network";

const field = "w-full rounded-lg border border-input bg-background/60 px-3 py-2 outline-none focus:border-primary";

/** Homepage "Other Items" section; the form lives on /sms. Card matches category frames. */
export function CustomSms() {
  const t = useT();
  return (
    <section className="category-section">
      <h2 className="section-title"><MessageSquareText className="h-6 w-6 text-primary" /> {t("home.otherItems")}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
        <Link to="/sms" className="hang-card shop-card block overflow-hidden">
          <span className="hang-sheen" aria-hidden />
          <div className="flex aspect-[1.18] items-center justify-center bg-blood text-primary-foreground"><MessageSquareText className="h-14 w-14" /></div>
          <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-3 sm:px-4 sm:py-4">
            <div className="min-w-0"><h3 className="text-sm font-bold sm:text-base">{t("sms.title")}</h3><p className="mt-0.5 truncate text-xs text-muted-foreground">{t("sms.open")}</p></div>
            <ChevronRight className="h-4 w-4 shrink-0 text-primary" />
          </div>
        </Link>
      </div>
    </section>
  );
}

export function SmsForm() {
  const t = useT();
  const { user, loading } = useAuth();
  const info = useServerFn(getSmsInfo);
  const send = useServerFn(sendSms);
  const [price, setPrice] = useState<number | null>(null);
  const [reseller, setReseller] = useState(false);
  const [maint, setMaint] = useState(false);
  const [number, setNumber] = useState("");
  const [message, setMessage] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState("");

  useEffect(() => { if (user) info().then(r => { setPrice(r.price); setReseller(r.reseller); setMaint(r.maintenance); }).catch(() => undefined); }, [user]);

  const clean = normalizeBdNumber(number);
  const blocked = isProtectedNumber(number);
  const numOk = /^01[0-9]{9}$/.test(clean) && !blocked;
  const len = Array.from(message).length;
  const msgOk = message.trim().length > 0 && len <= 1000;

  async function confirm() {
    if (!(await requireOnline())) return;
    setBusy(true);
    try {
      const r = await send({ data: { number: clean, message, request_key: key } });
      if (r.status === "sent") { showTxSuccess({ variant: "checkout", title: "SMS Sent", detail: t("sms.sent") }); setMessage(""); }
      else if (r.status === "refunded") toast.error(t("sms.refunded"));
      else toast.warning(t("sms.uncertain"));
      setReview(false);
    } catch (e) { toast.error(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  if (loading || (user && price === null)) return <div className="space-y-3" aria-busy="true">{["h-8 w-1/2","h-12","h-32","h-12"].map((c,i)=><div key={i} className={"sk rounded-2xl "+c} />)}</div>;

  return (
    <div className="hang-card shop-card overflow-hidden p-4 sm:p-5">
      <span className="hang-sheen" aria-hidden />
      <div className="mb-3 flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-xl font-bold"><MessageSquareText className="h-6 w-6 text-primary" />{t("sms.title")}</h1>
        {reseller && <span className="gold-badge">RESELLER</span>}{price !== null && <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">৳{price.toFixed(2)} / SMS</span>}
      </div>
      <p className="flex gap-2 text-xs text-muted-foreground"><ShieldAlert className="h-4 w-4 shrink-0" />{t("sms.disc")}</p>
      {!user ? (
        <Link to="/auth" className="mt-3 flex h-11 items-center justify-center rounded-lg bg-blood font-display text-sm font-bold text-primary-foreground">{t("sms.login")}</Link>
      ) : maint ? (
        <p className="mt-3 text-sm text-destructive">{t("sms.maint")}</p>
      ) : review ? (
        <div className="mt-3 space-y-2 rounded-xl border border-border p-3 text-sm">
          <p><b>{clean}</b></p>
          <p className="whitespace-pre-wrap break-words">{message}</p>
          <p>{t("sms.cost", { p: (price ?? 0).toFixed(2) })}</p>
          <div className="flex gap-2">
            <button disabled={busy} onClick={confirm} className="pop-btn"><span className="button_top h-11">{t("sms.confirm")}</span></button>
            <button disabled={busy} onClick={() => setReview(false)} className="h-11 rounded-lg border border-border px-4">{t("sms.cancel")}</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <input inputMode="numeric" value={number} onChange={e => setNumber(e.target.value.trim())} placeholder={t("sms.number")} className={field} />
          {blocked ? <p className="text-xs text-destructive">{t("sms.protected")}</p> : number && !numOk && <p className="text-xs text-destructive">{t("sms.badNumber")}</p>}
          <textarea value={message} onChange={e => setMessage(e.target.value)} rows={5} placeholder={t("sms.message")} className={field} />
          <p className={`text-xs ${len > 1000 ? "text-destructive" : "text-muted-foreground"}`}>{len}/1000</p>
          <button disabled={!numOk || !msgOk} onClick={() => { setKey(crypto.randomUUID()); setReview(true); }} className="pop-btn w-full"><span className="button_top h-11">{t("sms.review")}</span></button>
        </div>
      )}
    </div>
  );
}
