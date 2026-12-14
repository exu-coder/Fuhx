import { Heart } from "lucide-react";
import { useT } from "@/i18n";
import { discountPct } from "@/lib/discount";
import type { Player } from "@/components/UidChecker";

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex items-start justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2.5"><span className="text-sm text-muted-foreground">{k}</span><b className="break-all text-right">{v}</b></div>;
}

export function OrderReceipt({ player, item, price, payment, likes, totalLikes = 0, compareAt }: { compareAt?: number | undefined; player: Player; item: string; price: number; payment: string; likes: boolean; totalLikes?: number }) {
  const t = useT();
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }).format(new Date());
  return (
    <div className="paper-receipt mb-5 space-y-3 p-4 sm:p-5" aria-label={t("rc.title")}>
      <div className="flex items-center justify-between border-b border-dashed border-border pb-3">
        <div><b className="font-display">ARAFAT SHOP · {t("rc.title")}</b><p className="text-xs text-muted-foreground">{date}</p></div>
        <Heart size={20} className="text-primary" />
      </div>
      <Row k={t("rc.player")} v={player.nickname} />
      <Row k={t("rc.uid")} v={player.uid} />
      <Row k={t("rc.item")} v={item} />
      <Row k={t("rc.delivery")} v={likes ? t("rc.auto") : t("rc.manual")} />
      {likes && totalLikes > 220 && <p className="rounded-xl border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm font-semibold">{t("rc.daily", { n: totalLikes })}</p>}
      <Row k={t("rc.payment")} v={payment === "wallet" ? t("rc.wallet") : t("rc.instant")} />
      {(() => { const off = compareAt ? discountPct(price, compareAt) : 0; return <div className="border-t border-dashed border-border pt-3 space-y-1.5">
        {off > 0 && compareAt && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Market price</span><s className="deal-was">৳{compareAt.toFixed(2)}</s></div>}
        <div className="flex items-center justify-between"><span className="font-bold">{t("rc.total")}</span><b className="font-display text-3xl">৳{price.toFixed(2)}</b></div>
        {off > 0 && compareAt && <p className="receipt-save">{t("deal.saved", { n: (compareAt - price).toFixed(2) })} · -{off}%</p>}
      </div>; })()}
    </div>
  );
}
