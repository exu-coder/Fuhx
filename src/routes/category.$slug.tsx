import { showTxSuccess } from "@/lib/tx-success";
import { PageSkeleton } from "@/components/PageSkeleton";
import { TcpShop } from "@/components/TcpShop";
import { GloryShop } from "@/components/GloryShop";
import { CategoryHeroHeader } from "@/components/CategoryHeroHeader";
import gloryCover from "@/assets/ffglory-cover.webp";
import { CategoryProductCard } from "@/components/CategoryProductCard";
import { CategoryAtmosphere } from "@/components/CategoryAtmosphere";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Wallet, ShieldCheck, Lock, Package, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { catalogQuery } from "@/lib/catalog";
import { categoryImage } from "@/lib/catalog-art";
import { useAuth, useWalletBalance, useAccessStatus } from "@/hooks/useAuth";
import { walletShort } from "@/lib/paid-rules";
import { UidChecker, type Player } from "@/components/UidChecker";
import { Button } from "@/components/ui/button";
import { KellyLoader } from "@/components/KellyLoader";
import { resellerLikePrice, snapCustomLikes, customPrice, customLikesError, isRepeatOrder, CUSTOM_MIN } from "@/lib/rules";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { startCheckout } from "@/lib/payment.functions";
import { checkoutMethodAllowed, paymentLinkAllowed } from "@/lib/payment-rules";
import { placeOrder } from "@/lib/shop.functions";
import { requireOnline, useNetwork } from "@/lib/network";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import { GravityPackages, requestTiltPermission } from "@/components/GravityPackages";
import { Snowflake, LockKeyhole } from "lucide-react";
import { PaymentPicker } from "@/components/PaymentPicker";
import { LikesFaq, likesFaq } from "@/components/LikesFaq";
import { OrderReceipt } from "@/components/OrderReceipt";
import { LikeCalculator } from "@/components/LikeCalculator";
import { getMyResellerRate } from "@/lib/reseller.functions";
import { useQuery } from "@tanstack/react-query";
import { likeCompareAt } from "@/lib/discount";

export const Route = createFileRoute("/category/$slug")({
  staticData: { sitemap: true },
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery),
  head: ({ loaderData, params }) => {
    const c = loaderData?.categories.find((c) => c.slug === params.slug);
    const isLikes = c?.fulfillment === "likes";
    const title = `${c?.name || (params.slug === "ffglory" ? "FF GLORY BASIC" : "Gaming products")} — ARAFAT SHOP`;
    const description = c?.description || "Choose your package and pay securely at ARAFAT SHOP.";
    const url = `https://fflikesbd.shop/category/${encodeURIComponent(params.slug)}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(c?.image_url?.startsWith('https://') ? [
          { property: "og:image", content: c.image_url },
          { name: "twitter:image", content: c.image_url },
        ] : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: isLikes ? [{ type: "application/ld+json", children: JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: likesFaq(loaderData?.rate ?? 4).map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }) }] : [],
    };
  },
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => <PageSkeleton variant="category" />,
  errorComponent: () => <p className="py-12">Products could not load. Please refresh.</p>,
  notFoundComponent: () => <p>Category not found.</p>,
  component: CategoryPage,
});
function CategoryPage() {
  const { slug } = Route.useParams();
  return <CategoryCheckout key={slug} slug={slug} />;
}
function GloryPage() {
  const { loading } = useAuth();
  const t = useT();
  if (loading) return <PageSkeleton variant="category" />;
  return (
    <div className="category-collection">
      <CategoryAtmosphere />
      <nav aria-label="Breadcrumb" className="collection-breadcrumb"><Link to="/" className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/60 px-3 py-1.5 font-semibold"><ArrowLeft size={14}/> {t("cat.back")}</Link><span>/</span><span aria-current="page">FF GLORY BASIC</span></nav>
      <CategoryHeroHeader name="FF GLORY BASIC" image={gloryCover} />
      <GloryShop />
    </div>
  );
}
function CategoryCheckout({ slug }: { slug: string }) {
  const { data } = useSuspenseQuery(catalogQuery);
  const c = data.categories.find((c) => c.slug === slug);
  const products = useMemo(() => c ? data.products.filter(p => p.category_id === c.id) : [], [data.products, c]);
  const { user } = useAuth();
  const wallet = useWalletBalance(user?.id);
  const access = useAccessStatus(user?.id);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const t = useT();
  const [gravity, setGravity] = useState(false);
  const submit = useServerFn(placeOrder);
  const net = useNetwork();
  const checkout = useServerFn(startCheckout);
  const myRate = useServerFn(getMyResellerRate);
  const rq = useQuery({ queryKey: ["my-reseller", user?.id], queryFn: () => myRate(), enabled: !!user, staleTime: 60_000 });
  const instant = useMutation({ mutationFn: () => checkout({data: selected === "custom" ? {kind:"instant",uid:player?.uid || "",customLikes:Math.round(Number(custom)) || 0} : {kind:"instant",uid:player?.uid || "",packageId:selected}}), onSuccess:r=>window.location.assign(r.paymentUrl), onError:e=>toast.error(e.message || t("cat.checkoutFail")) });
  const [selected, setSelected] = useState<string>("");
  const [custom, setCustom] = useState(String(CUSTOM_MIN));
  const [verified, setPlayer] = useState<Player | null>(null);
  const [rawUid, setRawUid] = useState("");
  const player: Player | null = verified ?? (/^\d{5,16}$/.test(rawUid) ? { nickname: "-", uid: rawUid, openId: "" } : null);
  const [payment, setPayment] = useState("wallet");
  const [repeatAsk, setRepeatAsk] = useState(false);
  const orderKey = () => `${slug}|${selected}|${selected === "custom" ? snapCustomLikes(Number(custom)) : ""}|${player?.uid ?? ""}`;
  const readLast = () => { try { return JSON.parse(localStorage.getItem("fx-last-order") || "null") as { key: string; at: number } | null; } catch { return null; } };
  const markOrdered = () => { try { localStorage.setItem("fx-last-order", JSON.stringify({ key: orderKey(), at: Date.now() })); } catch { /* storage blocked */ } };
  const go = () => { if (!checkoutMethodAllowed(payment, payable)) return; markOrdered(); if (payment === "wallet") mutation.mutate(); else instant.mutate(); };
  const mutation = useMutation({
    mutationFn: () =>
      submit({
        data:
          selected === "custom"
            ? { uid: player?.uid || "", customLikes: Math.round(Number(custom)) || 0 }
            : { uid: player?.uid || "", packageId: selected },
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["recent-orders"] });
      if (r.ok) {
        showTxSuccess({ variant: "checkout", title: "Order Placed", amount: Number(payable) || undefined, detail: player?.uid ? `UID ${player.uid}` : undefined, receipt: { ref: `#${r.orderId}`, method: "Wallet Balance", amount: Number(payable) || 0, time: new Date().toISOString(), item: selected === "custom" ? `${snapCustomLikes(Number(custom))} Likes` : product?.name, uid: player?.uid } });
      } else toast.error(r.error);
    },
    onError: () => toast.error(t("cat.orderFail")),
  });
  if (slug === "ffglory") return <GloryPage />;
  if (!c)
    return (
      <div className="py-16 text-center">
        <h1 className="text-2xl">{t("cat.unavailable")}</h1>
        <Link to="/" className="text-primary">
          {t("cat.backShop")}
        </Link>
      </div>
    );
  const product = products.find((p) => p.id === selected);
  const likes = c.fulfillment === "likes";
  const customError = selected === "custom" ? customLikesError(Number(custom)) : null;
  const price =
    selected === "custom"
      ? customPrice(snapCustomLikes(Number(custom)), data.rate)
      : Number(product?.price || 0);
  const totalLikes = selected === "custom" ? snapCustomLikes(Number(custom)) : product ? (product.kind === "membership" ? product.likes * Math.max(1, product.days) : product.likes) : 0;
  const payable = likes && rq.data?.reseller ? resellerLikePrice(price, totalLikes, rq.data.likeRate) : price;
  const short = walletShort({ payment, balance: wallet.balance, bonus: wallet.bonus, bonusUsable: likes, price: Number(payable) || 0, credit: !!access.data?.credit, ready: !!user && !wallet.refreshing && access.isSuccess });
  if (c.slug === "tcp-bot")
    return (
      <div className="category-collection">
        <CategoryAtmosphere />
        <nav aria-label="Breadcrumb" className="collection-breadcrumb"><Link to="/" className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/60 px-3 py-1.5 font-semibold"><ArrowLeft size={14}/> {t("cat.back")}</Link><span>/</span><span aria-current="page">{c.name}</span></nav>
        <CategoryHeroHeader name={c.name} image={categoryImage(c.artwork, c.image_url)} />
        {user ? <TcpShop /> : (
          <div className="mx-auto max-w-md p-6 text-center">
            <Link to="/auth" className="pop-btn w-full font-display text-xl"><span className="button_top h-14">{t("cat.signIn")}</span></Link>
          </div>
        )}
      </div>
    );
  return (
    <div className="category-collection">
      <CategoryAtmosphere />
      {(mutation.isPending || instant.isPending) && <KellyLoader label={t("cat.processing")} />}
      <nav aria-label="Breadcrumb" className="collection-breadcrumb"><Link to="/" className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/60 px-3 py-1.5 font-semibold"><ArrowLeft size={14}/> {t("cat.back")}</Link><span>/</span><span aria-current="page">{c.name}</span></nav>
      <CategoryHeroHeader name={c.name} image={categoryImage(c.artwork, c.image_url)} />
      <div className="collection-layout">
        <section>
          <div className="collection-section-heading"><div><p className="collection-eyebrow">{t("cat.step1")}</p><h2>{t("cat.choose")}</h2></div><span className="collection-count">{products.length.toString().padStart(2,'0')}</span></div>
          {products.length > 1 && <div className="gravity-bar"><button type="button" className="gravity-toggle" aria-pressed={gravity} onClick={async () => { if (!gravity) await requestTiltPermission(); setGravity(!gravity); }}><Snowflake size={14}/> {t("gravity.on")}</button>{gravity && <span className="gravity-hint">{t("gravity.hint")}</span>}</div>}
          {!products.length && (
            <div className="collection-empty"><Package size={28}/><h3>{t("cat.soon")}</h3>
            </div>
          )}
          <GravityPackages active={gravity} className={cn("collection-product-grid", likes && "is-likes", gravity && "is-gravity")}>
            {products.map((p, i) => {
              const total = p.kind === "membership" ? p.likes * Math.max(1, p.days) : p.likes;
              const name = likes ? t("cat.likes", { n: total }) : p.name;
              const desc = likes ? (p.kind === "membership" ? t("cat.days", { n: p.days }) : "Instant") : (p.description || t("cat.manual"));
              const shownPrice = likes && rq.data?.reseller ? resellerLikePrice(Number(p.price), total, rq.data.likeRate) : p.price;
              const pick = (id: string) => { setSelected(id); if (likes && total >= CUSTOM_MIN) setCustom(String(total)); };
              return <div key={p.id} className="gravity-item"><CategoryProductCard id={p.id} name={name} description={desc} price={shownPrice} image={p.image_url} membership={p.kind==='membership'} selected={selected===p.id} index={i} onSelect={pick} selectLabel={t('cat.select',{name:p.name})} compareAt={likes ? likeCompareAt(Number(p.price)) : undefined}/></div>;
            })}
          </GravityPackages>
          {gravity && <button type="button" className="gravity-fix" onClick={() => setGravity(false)}><LockKeyhole size={15}/> {t("gravity.fix")}</button>}
          {likes && (
            <LikeCalculator title={t("cat.custom")} value={custom} rate={rq.data?.reseller ? Math.min(rq.data.likeRate, data.rate) : data.rate} active={selected === "custom"} onChange={setCustom} onActivate={() => setSelected("custom")} />
          )}
        </section>
        <section className="collection-checkout space-y-6" hidden={gravity}>
          <div className="checkout-hero-card"><span aria-hidden className="tilt-glare" /><span className="checkout-hero-step">02</span><div className="min-w-0 flex-1"><p className="checkout-hero-eyebrow">{t("cat.step2")}</p><h2 className="checkout-hero-title">{t("cat.player")}</h2></div><span className="checkout-hero-shield"><ShieldCheck size={20}/></span></div>
          <div>
            <UidChecker onVerified={setPlayer} onUid={setRawUid} />
          </div>
          <div className="border-t border-border pt-5">
            {player && selected && !customError && (
              <>{payable < price && <p className="mb-2 text-center text-sm"><span className="gold-badge mr-2">RESELLER</span><s className="text-muted-foreground">৳{price.toFixed(2)}</s> <strong className="text-lg">৳{payable.toFixed(2)}</strong></p>}
              <OrderReceipt compareAt={likes ? likeCompareAt(Number(payable)) : undefined} player={player} likes={likes} totalLikes={totalLikes} payment={payment} price={Number(payable) || 0}
                item={selected === "custom" ? t("cat.likes", { n: snapCustomLikes(Number(custom)) }) : product?.name || ""} /></>
            )}
            <PaymentPicker
              payment={payment}
              setPayment={setPayment}
              locked={!player}
              balance={wallet.balance}
              bonus={wallet.bonus}
              bonusUsable={likes}
              price={Number(payable) || 0}
              refreshing={wallet.refreshing}
              onRefresh={() => { qc.invalidateQueries({ queryKey: ["profile", user?.id] });  }}
            />
            {payment === "instant" && (
              <p className="mt-3 text-sm text-muted-foreground">
                {t("cat.instantInfo")}
              </p>
            )}
            <div className="mt-4" />
            {user ? (
              <button
                className="pop-btn w-full font-display text-xl"
                disabled={!net.online || !selected || !player || !!customError || short || !checkoutMethodAllowed(payment, payable) || mutation.isPending || instant.isPending}
                onClick={async () => { if (!(await requireOnline())) return; if (isRepeatOrder(readLast(), orderKey(), Date.now())) { setRepeatAsk(true); return; } go(); }}
              >
                <span className="button_top h-14">{!net.online ? t("net.locked") : short ? t("pay.short") : t("pay.buy")}</span>
              </button>
            ) : (
              <Link to="/auth" className="pop-btn w-full font-display text-xl">
                <span className="button_top h-14">{t("cat.signIn")}</span>
              </Link>
            )}
            {short && <p className="mt-3 text-center text-sm"><Link to="/add-money" className="font-semibold text-primary underline">{t(paymentLinkAllowed(payable) ? "pay.shortLink" : "pay.shortWallet")}</Link></p>}
            <p className="mt-3 flex items-center justify-center gap-1 text-xs text-muted-foreground">
              <ShieldCheck className="h-3 w-3" />{" "}
              {likes
                ? t("cat.refund")
                : t("cat.manualTrack")}
            </p>
          </div>
        </section>
      </div>
      {likes && <LikesFaq rate={data.rate} />}
      <AlertDialog open={repeatAsk} onOpenChange={setRepeatAsk}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("repeat.title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("repeat.body")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("repeat.no")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setRepeatAsk(false); go(); }}>{t("repeat.yes")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
