import { isActiveStatus, pollWhileActive } from "@/lib/poll-rules";
import { PageSkeleton, OrderCardSkel } from "@/components/PageSkeleton";
import { TcpOrders } from "@/components/TcpOrders";
import { GloryOrders } from "@/components/GloryOrders";
import { EmptyOrderNow } from "@/components/EmptyOrderNow";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Package, CheckCircle2, RotateCcw, Loader2, Heart, Bot, Ticket } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Fly } from "@/components/Fly";
import { useT, type TKey } from "@/i18n";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { renderReceipt } from "@/lib/receipt-canvas";

export const Route = createFileRoute("/_authenticated/orders")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "My Orders - ARAFAT SHOP" },
      { name: "description", content: "Your ARAFAT SHOP order history." },
      { property: "og:title", content: "My Orders - ARAFAT SHOP" },
      { property: "og:description", content: "Track the status and delivery of your ARAFAT SHOP Free Fire like orders." },
    ],
  }),
  pendingComponent: () => <PageSkeleton variant="orders" />,
  component: Orders,
});

const badge = {
  completed: { t: "orders.completed", c: "bg-success/15 text-success", I: CheckCircle2 },
  refunded: { t: "orders.refunded", c: "bg-destructive/15 text-destructive", I: RotateCcw },
  processing: { t: "orders.processing", c: "bg-accent text-accent-foreground", I: Loader2 },
} as const;

function Orders() {
  const t = useT();
  // One self-contained query (same pattern as /account, which loads fine):
  // the user is read inside the query, so a stuck auth hook can never leave
  // this page on its skeleton forever. Errors surface with a retry button.
  const { data: page, isLoading, isError, refetch } = useQuery({
    queryKey: ["orders-page"],
    refetchInterval: (q) => pollWhileActive(q.state.data?.orders, (o) => isActiveStatus(o.status)),
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in required");
      const [orders, subs] = await Promise.all([
        supabase.from("orders").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
        supabase.from("auto_like_subscriptions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      ]);
      if (orders.error) throw orders.error;
      if (subs.error) throw subs.error;
      return { orders: orders.data ?? [], subs: subs.data ?? [] };
    },
  });
  const allOrders = page?.orders ?? [];
  const subs = page?.subs ?? [];
  const memberIds = new Set(subs.map((x) => x.order_id));
  const data = allOrders.filter((o) => !memberIds.has(o.id));
  const [tab, setTab] = useState<"likes" | "tcp" | "glory">("likes");
  const [notice, setNotice] = useState<(typeof subs)[number] | null>(null);
  useEffect(() => {
    if (notice) return;
    const n = subs.find((s) => s.remainder_likes > 0 && !localStorage.getItem(`arafat_rem_${s.id}`));
    if (n) setNotice(n);
  }, [subs, notice]);
  const closeNotice = () => { if (notice) localStorage.setItem(`arafat_rem_${notice.id}`, "1"); setNotice(null); };
  const tabs = [
    { k: "likes" as const, label: t("orders.tabLikes"), I: Heart },
    { k: "tcp" as const, label: t("orders.tabTcp"), I: Bot },
    { k: "glory" as const, label: "Glory", I: Ticket },
  ];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold sm:text-3xl text-metal">{t("orders.title")}</h1>
      <div role="tablist" className="glass grid grid-cols-3 gap-1 p-1">
        {tabs.map(({ k, label, I }) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-bold transition-colors ${tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            <I className="h-4 w-4" />{label}{k === "likes" && data.length > 0 && <span className="text-xs opacity-80">({data.length})</span>}
          </button>
        ))}
      </div>
      {tab === "tcp" && <TcpOrders />}
      {tab === "glory" && <GloryOrders />}
      {isError && (
        <div className="glass space-y-3 p-6 text-center" role="alert">
          <p className="font-semibold">{t("orders.loadFail")}</p>
          <Button onClick={() => void refetch()}>{t("common.tryAgain")}</Button>
        </div>
      )}
      <Dialog open={!!notice} onOpenChange={(o) => { if (!o) closeNotice(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("orders.remTitle")}</DialogTitle>
            <DialogDescription>{notice ? t("orders.remBody", { p: notice.package_name, n: notice.remainder_likes, a: Number(notice.remainder_refund).toFixed(2) }) : ""}</DialogDescription>
          </DialogHeader>
          <DialogFooter><Button onClick={closeNotice}>OK</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      {tab === "likes" && <>
      {isLoading && <div className="space-y-4" aria-busy="true">{[0, 1, 2].map((i) => <OrderCardSkel key={i} />)}</div>}
      {!isLoading && data.length === 0 && <EmptyOrderNow text={t("empty.orders")} />}
      {data.length > 0 && <h2 className="font-display font-bold">{t("orders.paid")}</h2>}
      {data.map((o, i) => {
        const running = subs.some((x) => x.order_id === o.id && x.status === "active");
        const b = running ? badge.processing : badge[o.status as keyof typeof badge] ?? badge.processing;
        return (
          <Fly key={o.id} i={i}>
            <div className="glass space-y-3 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 font-display text-lg font-bold"><Package className="h-5 w-5 text-primary" /> {t("orders.order",{n:o.id})}{(o as { source?: string }).source === "api" && <span className="rounded-full border border-primary/50 px-2 py-0.5 text-[10px] font-bold text-primary">{t("api.ordersBadge")}</span>}</p>
                <span className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${b.c}`}><b.I className="h-4 w-4" /> {t(b.t as TKey)}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-border bg-card/60 p-3 text-sm">
                <span className="text-muted-foreground">{t("orders.package")}</span><span className="text-right font-semibold">{o.package_name}</span>
                <span className="text-muted-foreground">{t("orders.price")}</span><span className="text-right font-mono text-base font-bold tabular-nums text-primary">৳{Number(o.price).toFixed(2)}</span>
                {(() => { const s = subs.find((x) => x.order_id === o.id); return s
                  ? <><span className="text-muted-foreground">{t("orders.deliveredLabel")}</span><span className="text-right font-mono font-semibold tabular-nums">{t("orders.likesOf",{a:s.likes_total - s.likes_left,b:s.likes_total})}</span></>
                  : o.delivered_likes != null && <><span className="text-muted-foreground">{t("orders.deliveredLabel")}</span><span className="text-right font-mono font-semibold tabular-nums">{t("orders.likesOf",{a:o.delivered_likes,b:o.likes})}</span></>; })()}
                {Number(o.refunded_amount) > 0 && <><span className="text-muted-foreground">{t("orders.refunded")}</span><span className="text-right font-mono font-semibold text-success">৳{Number(o.refunded_amount).toFixed(2)}</span></>}
                <span className="text-muted-foreground">{t("orders.playerId")}</span>
                <span className="text-right"><button type="button" onClick={() => navigator.clipboard?.writeText(o.player_uid)} className="rounded-md border border-primary/30 bg-primary/5 px-2 py-0.5 font-mono text-xs font-semibold tracking-wide transition-colors hover:bg-primary/15">{o.player_uid}</button></span>
                <span className="text-muted-foreground">{t("orders.date")}</span><span className="text-right text-xs">{new Date(o.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</span>
              </div>
              <AnimatedDownloadButton className="w-full" label="Download Receipt" filename={`arafat-order-${o.id}.png`} make={() => renderReceipt({ title: "Official Order Receipt", ref: `ORDER #${o.id}`, date: new Date(o.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }), status: running ? "processing" : o.status, total: `Tk ${Number(o.price).toFixed(2)}`, rows: [["Package", o.package_name], ["Player UID", o.player_uid], ["Likes", String(o.likes ?? "-")], ["Delivered", o.delivered_likes != null ? String(o.delivered_likes) : "-"], ...(Number(o.refunded_amount) > 0 ? [["Refunded", `Tk ${Number(o.refunded_amount).toFixed(2)}`] as [string, string]] : [])] })} />
            </div>
          </Fly>
        );
      })}
      </>}
    </div>
  );
}
