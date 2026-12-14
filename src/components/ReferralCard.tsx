import { useQuery } from "@tanstack/react-query";
import { Gift, Copy, Share2, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { REFERRAL_RATE, referralLink } from "@/lib/referral";
import { useT } from "@/i18n";

type Stats = { code: string; earned: number; count: number };

export function ReferralCard() {
  const t = useT();
  const { data } = useQuery({
    queryKey: ["referral-stats"],
    queryFn: async () => ((await supabase.rpc("my_referral_stats")).data as Stats | null) ?? null,
  });
  if (!data?.code) return null;
  const link = referralLink(window.location.origin, data.code);
  const copy = async (v: string) => { try { await navigator.clipboard.writeText(v); toast.success("কপি হয়েছে"); } catch { toast.error("কপি করা যায়নি"); } };
  const share = async () => {
    const text = `ARAFAT SHOP-এ সেরা দামে Free Fire লাইক ও গেমিং সার্ভিস! আমার লিংক দিয়ে একাউন্ট খুলুন:`;
    if (navigator.share) { try { await navigator.share({ title: "ARAFAT SHOP", text, url: link }); } catch { /* cancelled */ } }
    else copy(`${text} ${link}`);
  };
  return (
    <section className="acx-glass p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Gift className="h-5 w-5 text-primary" /> রেফার করে বোনাস নিন</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("referral.depositBefore")} <b className="text-primary">{REFERRAL_RATE * 100}%</b> {t("referral.depositAfter")}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-secondary p-4 text-center"><b className="block text-2xl text-primary">{data.count}</b><span className="text-sm">মোট রেফার</span></div>
        <div className="rounded-2xl bg-secondary p-4 text-center"><b className="block text-2xl text-primary">৳{Number(data.earned).toFixed(2)}</b><span className="text-sm">মোট বোনাস</span></div>
      </div>
      <p className="mt-4 text-sm font-semibold">আপনার রেফারেল কোড</p>
      <div className="mt-1 flex gap-2"><div className="min-w-0 flex-1 truncate rounded-xl border border-border bg-card px-3 py-2.5 font-bold tracking-wider">{data.code}</div><button type="button" aria-label="Copy code" onClick={() => copy(data.code)} className="rounded-xl border border-border bg-card px-3"><Copy className="h-4 w-4" /></button></div>
      <p className="mt-3 text-sm font-semibold">আপনার রেফারেল লিংক</p>
      <div className="mt-1 flex gap-2"><div className="min-w-0 flex-1 truncate rounded-xl border-2 border-primary bg-card px-3 py-2.5 text-sm">{link}</div><button type="button" aria-label="Copy link" onClick={() => copy(link)} className="rounded-xl border border-border bg-card px-3"><Copy className="h-4 w-4" /></button></div>
      <button type="button" onClick={share} className="bg-blood mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3 font-bold text-primary-foreground"><Share2 className="h-5 w-5" /> বন্ধুদের সাথে শেয়ার করুন</button>
      <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground"><Users className="h-4 w-4 shrink-0" /> {t("referral.repeat")}</p>
    </section>
  );
}
