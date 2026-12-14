import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, UserPlus, Minus, Plus, Search, Download, Users, Wallet, HandCoins, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCreditBook, setCreditByPin, getCreditStatement, recordCreditEntry } from "@/lib/credit.functions";

const tk = (n: number | null) => (n == null ? "—" : `${n < 0 ? "-" : ""}৳${Math.abs(n).toFixed(2)}`);
const day = (s: string) => new Date(s).toLocaleDateString("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "short", year: "2-digit" });
const time = (s: string) => new Date(s).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit" });

type Run = (fn: () => Promise<unknown>, ok: string) => Promise<void>;

function Cover({ sub }: { sub: string }) {
  return (
    <div className="ledger-cover">
      <span className="ledger-spine" aria-hidden="true" />
      <div className="ledger-cover-plate">
        <p className="ledger-cover-eyebrow">ARAFAT SHOP</p>
        <h2 className="ledger-cover-title">বাকির খাতা</h2>
        <p className="ledger-cover-sub">{sub}</p>
      </div>
    </div>
  );
}

export function CreditBook() {
  const qc = useQueryClient();
  const load = useServerFn(getCreditBook), setPin = useServerFn(setCreditByPin);
  const q = useQuery({ queryKey: ["credit-book"], queryFn: () => load() });
  const [pin, setPinV] = useState(""), [busy, setBusy] = useState(false), [open, setOpen] = useState<string | null>(null);
  const [find, setFind] = useState(""), [sort, setSort] = useState<"due" | "new">("due");
  const run: Run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); toast.success(ok); await qc.invalidateQueries({ queryKey: ["credit-book"] }); await qc.invalidateQueries({ queryKey: ["credit-statement"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(false); }
  };
  const accounts = useMemo(() => {
    const s = find.trim().toLowerCase();
    const list = (q.data?.accounts ?? []).filter((a) => !s || a.name.toLowerCase().includes(s) || a.pin.includes(s));
    return [...list].sort((a, b) => sort === "due" ? (a.balance ?? 0) - (b.balance ?? 0) : b.since.localeCompare(a.since));
  }, [q.data, find, sort]);
  if (open) return <Statement userId={open} onBack={() => setOpen(null)} run={run} busy={busy} />;
  const owing = (q.data?.accounts ?? []).filter((a) => a.balance != null && a.balance < 0).length;
  return (
    <section className="ledger-book">
      <Cover sub="হাতে লেখা হিসাবের মতো, সব বাকি এক জায়গায়" />
      <div className="ledger-page ledger-flip">
        <div className="grid grid-cols-3 gap-2">
          <div className="ledger-stat"><Wallet className="h-4 w-4" /><span>মোট বাকি</span><b className="ledger-ink-red">৳{(q.data?.totalDue ?? 0).toFixed(2)}</b></div>
          <div className="ledger-stat"><Users className="h-4 w-4" /><span>বাকি আছে</span><b>{owing} জন</b></div>
          <div className="ledger-stat"><HandCoins className="h-4 w-4" /><span>খাতায় আছে</span><b className="ledger-ink-blue">{q.data?.accounts.length ?? 0} জন</b></div>
        </div>
        <div className="ledger-row-input">
          <input className="ledger-input" inputMode="numeric" placeholder="নতুন লোক: Support PIN" value={pin} onChange={(e) => setPinV(e.target.value)} />
          <Button disabled={busy || !pin.trim()} onClick={() => run(async () => { await setPin({ data: { pin: pin.trim(), enabled: true } }); setPinV(""); }, "বাকির খাতায় যোগ হয়েছে")}><UserPlus className="h-4 w-4" />যোগ</Button>
        </div>
        <div className="ledger-row-input">
          <label className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60" /><input className="ledger-input pl-9" placeholder="নাম বা PIN খুঁজুন" value={find} onChange={(e) => setFind(e.target.value)} /></label>
          <select className="ledger-input w-auto" value={sort} onChange={(e) => setSort(e.target.value as "due" | "new")} aria-label="সাজানো">
            <option value="due">বেশি বাকি আগে</option><option value="new">নতুন আগে</option>
          </select>
        </div>
        <div className="ledger-head"><span>নাম / PIN</span><span>অবস্থা</span><span className="text-right">হিসাব</span></div>
        {q.isLoading && <p className="ledger-line text-sm opacity-70">লোড হচ্ছে…</p>}
        {!q.isLoading && accounts.length === 0 && <p className="ledger-line text-sm opacity-70">খাতায় কেউ নেই</p>}
        {accounts.map((a) => (
          <div key={a.user_id} className="ledger-line ledger-person">
            <button className="min-w-0 text-left" onClick={() => setOpen(a.user_id)}>
              <p className="ledger-hand truncate">{a.name || "(নাম নেই)"}</p>
              <p className="text-[11px] opacity-70">PIN {a.pin} · {a.telegram ? "Telegram" : "Wallet"}</p>
            </button>
            <button className={`ledger-seal ${a.enabled ? "is-on" : "is-off"}`} disabled={busy} title={a.enabled ? "বাকি বন্ধ করো" : "বাকি চালু করো"}
              onClick={() => run(() => setPin({ data: { pin: a.pin, enabled: !a.enabled } }), a.enabled ? "বাকি বন্ধ" : "বাকি চালু")}>{a.enabled ? "চালু" : "বন্ধ"}</button>
            <button className="text-right" onClick={() => setOpen(a.user_id)}>
              <b className={`ledger-hand ${a.balance != null && a.balance < 0 ? "ledger-ink-red" : "ledger-ink-blue"}`}>{tk(a.balance)}</b>
              <p className="text-[11px] opacity-70">পাতা খুলুন</p>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function Statement({ userId, onBack, run, busy }: { userId: string; onBack: () => void; run: Run; busy: boolean }) {
  const load = useServerFn(getCreditStatement), rec = useServerFn(recordCreditEntry);
  const q = useQuery({ queryKey: ["credit-statement", userId], queryFn: () => load({ data: { userId } }) });
  const [amt, setAmt] = useState(""), [note, setNote] = useState(""), [stamp, setStamp] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const submit = (kind: "payment" | "charge") => {
    const n = Number(amt);
    if (!(n > 0)) { toast.error("সঠিক টাকা লিখো"); return; }
    void run(async () => { await rec({ data: { userId, kind, amount: n, note } }); setAmt(""); setNote(""); if (kind === "payment") { setStamp(true); setTimeout(() => setStamp(false), 1600); } }, kind === "payment" ? "হিসাব কমানো হয়েছে" : "বাকি যোগ হয়েছে");
  };
  const d = q.data;
  // Display-only running total: walk oldest → newest from the current balance backwards.
  const rows = useMemo(() => {
    if (!d) return [];
    const money = d.rows.filter((r) => r.type !== "info");
    let after = d.balance ?? 0;
    const withRun = money.map((r) => { const row = { ...r, after }; after -= r.amount; return row; });
    return withRun;
  }, [d]);
  const download = async () => {
    if (!pageRef.current) return;
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(pageRef.current, { pixelRatio: 2, cacheBust: true, filter: (n) => !(n instanceof HTMLElement && n.dataset["noexport"] === "1") });
      const a = document.createElement("a"); a.href = url; a.download = `baki-${d?.pin ?? "khata"}.png`; a.click();
    } catch { toast.error("ছবি বানানো যায়নি"); }
  };
  return (
    <section className="ledger-book">
      <div className="flex items-center justify-between gap-2">
        <button className="flex items-center gap-1 text-sm font-semibold text-primary" onClick={onBack}><ArrowLeft className="h-4 w-4" />খাতায় ফিরে যান</button>
        {d && <Button size="sm" variant="outline" onClick={() => void download()}><Download className="h-4 w-4" />ছবি নামাও</Button>}
      </div>
      {q.isLoading && <p className="text-sm text-muted-foreground">লোড হচ্ছে…</p>}
      {d && <div ref={pageRef} className="ledger-page ledger-flip relative">
        {stamp && <span className="ledger-stamp" aria-hidden="true"><Check className="inline h-5 w-5" /> পরিশোধ</span>}
        <div className="ledger-line flex items-end justify-between">
          <div><p className="ledger-hand text-xl">{d.name || "(নাম নেই)"}</p><p className="text-[11px] opacity-70">PIN {d.pin}</p></div>
          <div className="text-right"><p className="text-[11px] opacity-70">এখনকার হিসাব</p><b className={`ledger-hand text-xl ${d.balance != null && d.balance < 0 ? "ledger-ink-red" : "ledger-ink-blue"}`}>{tk(d.balance)}</b></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="ledger-stat"><span>মোট কিনেছে</span><b className="ledger-ink-red">৳{d.bought.toFixed(2)}</b></div>
          <div className="ledger-stat"><span>মোট দিয়েছে</span><b className="ledger-ink-blue">৳{d.paid.toFixed(2)}</b></div>
        </div>
        <div className="ledger-entry" data-noexport="1">
          <input className="ledger-input" inputMode="decimal" placeholder="টাকা" value={amt} onChange={(e) => setAmt(e.target.value)} />
          <input className="ledger-input" placeholder="নোট (যেমন: বিকাশে পেয়েছি)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex gap-2">
            <Button className="flex-1" disabled={busy} onClick={() => submit("payment")}><Plus className="h-4 w-4" />টাকা পেয়েছি</Button>
            <Button className="flex-1" variant="outline" disabled={busy} onClick={() => submit("charge")}><Minus className="h-4 w-4" />বাকি যোগ</Button>
          </div>
        </div>
        <div className="ledger-table">
          <div className="ledger-head ledger-cols"><span>তারিখ</span><span>বিবরণ</span><span className="text-right">বাকি</span><span className="text-right">জমা</span><span className="text-right">মোট</span></div>
          {rows.length === 0 && <p className="ledger-line text-sm opacity-70">এখনো কোনো হিসাব নেই</p>}
          {rows.map((r) => (
            <div key={r.key} className="ledger-line ledger-cols">
              <span className="text-[11px] leading-tight opacity-80">{day(r.at)}<br />{time(r.at)}</span>
              <span className="min-w-0"><span className="ledger-hand block truncate">{r.title}</span>{r.detail && <span className="block truncate text-[10px] opacity-60">{r.detail}</span>}</span>
              <span className="ledger-hand ledger-ink-red text-right">{r.amount < 0 ? Math.abs(r.amount).toFixed(0) : ""}</span>
              <span className="ledger-hand ledger-ink-blue text-right">{r.amount > 0 ? r.amount.toFixed(0) : ""}{r.type === "payment" && <Check className="ledger-tick inline h-3 w-3" />}</span>
              <span className={`ledger-hand text-right ${r.after < 0 ? "ledger-ink-red" : "ledger-ink-blue"}`}>{r.after.toFixed(0)}</span>
            </div>
          ))}
        </div>
      </div>}
    </section>
  );
}
