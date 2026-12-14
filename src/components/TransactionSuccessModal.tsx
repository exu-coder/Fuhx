import { Fragment, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight, X, ShieldCheck, Wallet } from "lucide-react";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { renderReceipt } from "@/lib/receipt-canvas";
import { CrystalBlast } from "@/components/CrystalBlast";
import { FxManager } from "@/components/FxManager";
import { onTxSuccess, type TxSuccess, type TxReceipt } from "@/lib/tx-success";
import { playAddMoneyVoice } from "@/lib/success-voice";
import { sfx } from "@/lib/sfx";
import { paidViaLabel } from "@/lib/payment-rules";

const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Big money counter: ৳0 rolls up to the amount, then lands with a tactile pop. Decorative only. */
function AmountCounter({ value, ticks, delay = 1100 }: { value: number; ticks: boolean; delay?: number }) {
  const [shown, setShown] = useState(0);
  const [done, setDone] = useState(false);
  const ref = useRef(0);
  useEffect(() => {
    if (reduced()) { setShown(value); setDone(true); return; }
    let raf = 0, lastTick = 0;
    const D = Math.min(2200, 1100 + Math.log10(Math.max(10, value)) * 300);
    const t = setTimeout(() => {
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / D), e = 1 - Math.pow(2, -10 * p);
        const v = p >= 1 ? value : value * e;
        ref.current = v; setShown(v);
        if (ticks && now - lastTick > 70 && p < 0.92) { lastTick = now; sfx.count(); }
        if (p < 1) raf = requestAnimationFrame(step); else setDone(true);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => { clearTimeout(t); cancelAnimationFrame(raf); };
  }, [value, ticks, delay]);
  const whole = value % 1 === 0;
  const txt = whole ? Math.round(shown).toLocaleString("en-IN") : shown.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <div className={`txc-wrap${done ? " is-done" : ""}`} aria-live="polite">
      <span className="txc-glow" aria-hidden="true" />
      <p className="txc-amount"><span className="txc-cur">৳</span><span className="txc-num">{txt}</span></p>
    </div>
  );
}

const brandClass = (m?: string) => { const k = (m || "").toLowerCase(); return k.startsWith("bkash") ? "is-bkash" : k.startsWith("nagad") ? "is-nagad" : k.startsWith("rocket") ? "is-rocket" : k.startsWith("upay") ? "is-upay" : ""; };

function receiptRows(r: TxReceipt, deposit: boolean, time: string): [string, string][] {
  const g = r.gateway ?? {};
  const rows: [string, string][] = [[deposit ? "Receipt No" : "Order No", r.ref]];
  rows.push(["Paid via", paidViaLabel(g.method, r.method)]);
  if (g.sender) rows.push(["Sender", g.sender]);
  if (r.trx) rows.push(["TrxID", r.trx]);
  if (r.item) rows.push(["Item", r.item]);
  if (r.uid) rows.push(["Player UID", r.uid]);
  rows.push(["Amount", `৳${r.amount.toFixed(2)}`]);
  if (g.fee != null && g.fee > 0) rows.push(["Gateway fee", `৳${g.fee.toFixed(2)}`]);
  rows.push(["Time", time]);
  return rows;
}

function ReceiptCard({ r, deposit, demo }: { r: TxReceipt; deposit: boolean; demo: boolean }) {
  const time = new Date(r.gateway?.time || r.time).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });
  const rows = receiptRows(r, deposit, time);
  const method = paidViaLabel(r.gateway?.method, r.method);
  return (
    <div className="mt-3 space-y-2">
      <div className="txr-card">
        <div className="txr-head">
          <span className={`txr-method ${brandClass(method)}`}><Wallet size={14} />{method}</span>
          <span className="txr-status"><ShieldCheck size={14} />{demo ? "DEMO" : "Verified"}</span>
        </div>
        <div className="txr-perf" aria-hidden="true" />
        <div className="txr-rows">
          {rows.map(([k, v], i) => <Fragment key={k}><span className="txr-k" style={{ animationDelay: `${1.6 + i * 0.08}s` }}>{k}</span><span className="txr-v" style={{ animationDelay: `${1.6 + i * 0.08}s` }}>{v}</span></Fragment>)}
        </div>
      </div>
      <AnimatedDownloadButton className="w-full" label="Download Receipt" filename={`arafat-receipt-${r.ref.replace(/[^\w-]/g, "")}.png`} make={() => renderReceipt({ title: demo ? "Payment Receipt (DEMO)" : "Payment Receipt", ref: r.ref, date: time, status: demo ? "demo" : "paid", total: `Tk ${r.amount.toFixed(2)}`, rows: rows.map(([k, v]) => [k, v.replace(/৳/g, "Tk ")] as [string, string]) })} />
    </div>
  );
}

export function TransactionSuccessModal() {
  const [p, setP] = useState<TxSuccess | null>(null);
  const [run, setRun] = useState(0);
  useEffect(() => onTxSuccess((x) => { setP(x); setRun((n) => n + 1); }), []);
  useEffect(() => {
    if (!p) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setP(null);
    window.addEventListener("keydown", k);
    // Add Money: the soundbox voice (its own chime) plays as the counter starts.
    const v = p.variant === "deposit" ? setTimeout(playAddMoneyVoice, 900) : undefined;
    return () => { window.removeEventListener("keydown", k); if (v) clearTimeout(v); };
  }, [p, run]);
  if (!p) return <FxManager />;
  const deposit = p.variant === "deposit";
  const label = p.title || (deposit ? "New Transaction" : "Checkout");
  const to = p.to || (deposit ? "/account" : "/orders");
  // The Add Money voice is never cut off: closing (often the first tap after returning from payment) is what lets it play.
  const close = () => setP(null);
  return (
    <div className="txs-overlay" role="dialog" aria-modal="true" aria-label={label} onClick={close}>
      <FxManager />
      <CrystalBlast key={run} quiet={deposit} />
      <div key={`s${run}`} className="txs-sheet" onClick={(e) => e.stopPropagation()}>
        <button className="txs-close" aria-label="Close" onClick={close}><X size={18} /></button>
        {p.demo && <span className="txs-demo">DEMO PREVIEW</span>}
        <div key={run} className="txs-box">
          <div className="txs-left">
            <div className="txs-card"><div className="txs-card-line" /><div className="txs-buttons" /></div>
            <div className="txs-post">
              <div className="txs-post-line" />
              <div className="txs-screen"><div className="txs-dollar">৳</div></div>
              <div className="txs-numbers" /><div className="txs-numbers2" />
            </div>
          </div>
          <div className="txs-right"><span className="txs-new">{label}</span>{deposit && <ChevronRight className="txs-arrow" />}</div>
        </div>
        {p.amount != null && <AmountCounter key={`c${run}`} value={p.amount} ticks={!deposit} />}
        {deposit && p.amount != null && <p className="txs-detail">Added to your wallet</p>}
        {p.detail && <p className="txs-detail">{p.detail}</p>}
        {p.receipt && <ReceiptCard r={p.receipt} deposit={deposit} demo={!!p.demo} />}
        <Link to={to} onClick={close} className="txs-cta">{deposit ? "Go to Wallet" : "View Orders"}</Link>
      </div>
    </div>
  );
}
