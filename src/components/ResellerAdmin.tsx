import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Search, UserPlus, UserMinus, Save, Crown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getResellerAdmin, findUserByPin, setResellerByPin, saveResellerPrices, setResellerLikeRate, setResellerGloryWallet } from "@/lib/reseller.functions";
import { ResellerRateRow } from "@/components/ResellerRateRow";
import { ResellerReport } from "@/components/ResellerReport";

const field = "h-10 w-full rounded-lg border border-input bg-background/60 px-3 outline-none focus:border-primary";
type Found = Awaited<ReturnType<typeof findUserByPin>>;

export function ResellerAdmin() {
  const qc = useQueryClient();
  const load = useServerFn(getResellerAdmin), find = useServerFn(findUserByPin), set = useServerFn(setResellerByPin), save = useServerFn(saveResellerPrices), setRate1 = useServerFn(setResellerLikeRate), setGlory = useServerFn(setResellerGloryWallet);
  const q = useQuery({ queryKey: ["reseller-admin"], queryFn: () => load() });
  const [pin, setPin] = useState(""), [found, setFound] = useState<Found | null>(null), [busy, setBusy] = useState(false);
  const [rate, setRate] = useState(4), [tcp, setTcp] = useState(200);
  useEffect(() => { if (q.data) { setRate(q.data.likeRate); setTcp(q.data.tcpReseller); } }, [q.data]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); await qc.invalidateQueries({ queryKey: ["reseller-admin"] }); await qc.invalidateQueries({ queryKey: ["reseller-report"] }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(false); }
  };
  const search = () => run(async () => { const r = await find({ data: { pin: pin.trim() } }); setFound(r); if (!r.found) throw new Error("এই Support PIN-এ কোনো user নেই"); }, "User পাওয়া গেছে");
  const toggle = (p: string, enabled: boolean) => run(async () => { await set({ data: { pin: p, enabled } }); if (found?.found && found.user.pin === p) setFound({ ...found, user: { ...found.user, reseller: enabled } }); }, enabled ? "Reseller বানানো হয়েছে" : "Reseller সরানো হয়েছে");

  return (
    <div className="space-y-6">
      <ResellerReport />
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-xl font-bold"><Crown size={18} /> Support PIN দিয়ে Reseller দিন</h3>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}>
          <input className={field} inputMode="numeric" placeholder="Support PIN" aria-label="Support PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          <Button type="submit" disabled={busy || pin.length < 4}><Search />খুঁজুন</Button>
        </form>
        {found?.found && (
          <div className="space-y-2 rounded-xl border border-border bg-secondary/40 p-4">
            <p className="font-bold">{found.user.name || "(নাম নেই)"} {found.user.reseller && <span className="gold-badge ml-2">RESELLER</span>}</p>
            <p className="text-sm text-muted-foreground">PIN {found.user.pin} · ব্যালেন্স ৳{found.user.balance.toFixed(2)}{found.user.telegram ? " · Telegram" : ""}{found.user.banned ? " · Banned" : ""}</p>
            {found.user.reseller
              ? <Button variant="outline" disabled={busy} onClick={() => toggle(found.user.pin, false)}><UserMinus />Reseller সরান</Button>
              : <Button disabled={busy} onClick={() => toggle(found.user.pin, true)}><UserPlus />Reseller বানান</Button>}
          </div>
        )}
      </section>

      <form className="space-y-3 border-t border-border pt-4" onSubmit={(e) => { e.preventDefault(); void run(() => save({ data: { likeRate: rate, tcpReseller: tcp } }), "দাম সেভ হয়েছে"); }}>
        <h3 className="text-xl font-bold">Reseller দাম</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">প্রতি 220 লাইক (৳) — সাধারণ ৳4
            <input className={field} type="number" step="0.01" min="0.01" value={rate} onChange={(e) => setRate(Number(e.target.value))} /></label>
          <label className="text-sm">TCP 30 দিন (৳) — সাধারণ ৳{q.data?.tcpNormal ?? 400}
            <input className={field} type="number" min="1" value={tcp} onChange={(e) => setTcp(Number(e.target.value))} /></label>
        </div>
        <p className="text-xs text-muted-foreground">লাইক প্যাকেজ ও মেম্বারশিপে মোট লাইক অনুযায়ী এই রেট বসে, কখনো সাধারণ দামের বেশি হয় না। শুধু reseller-রা এই দাম দেখে।</p>
        <Button type="submit" disabled={busy}><Save />সেভ</Button>
      </form>

      <section className="space-y-2 border-t border-border pt-4">
        <h3 className="text-xl font-bold">সব Reseller ({q.data?.resellers.length ?? 0})</h3>
        <p className="text-xs text-muted-foreground">প্রত্যেক reseller-এর আলাদা দাম (প্রতি 220 লাইক) দিন। খালি রাখলে উপরের ডিফল্ট দাম বসবে।</p>
        {q.data?.resellers.map((r) => (
          <ResellerRateRow key={`${r.user_id}-${r.likeRate}-${r.gloryWallet}`} r={r} defaultRate={q.data.likeRate} busy={busy}
            onRemove={() => toggle(r.pin, false)}
            onSave={(likeRate) => run(() => setRate1({ data: { pin: r.pin, likeRate } }), "Reseller-এর দাম সেভ হয়েছে")}
            onGlory={(allowed) => run(() => setGlory({ data: { pin: r.pin, allowed } }), allowed ? "Glory wallet Allow হয়েছে" : "Glory wallet Disallow হয়েছে")} />
        ))}
      </section>
    </div>
  );
}
