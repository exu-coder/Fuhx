import { PageSkeleton } from "@/components/PageSkeleton";
import { CustomSms } from "@/components/CustomSms";
import gloryCover from "@/assets/ffglory-cover.webp";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowUpRight, Gamepad2 } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useT } from "@/i18n";
import { catalogQuery } from "@/lib/catalog";
import { HangingCategoryGrid } from "@/components/HangingCategoryGrid";
import { RecentOrders } from "@/components/RecentOrders";
import { HomeSections } from "@/components/HomeSections";
import { homeSectionsQuery } from "@/lib/home-sections";
import { Button } from "@/components/ui/button";
import logo from "@/assets/arafat-logo.webp";
import stage from "@/assets/pearl-stage.webp";
import { BrandStage } from "@/components/BrandStage";
import { useAuth } from "@/hooks/useAuth";
import { BannerSlider } from "@/components/BannerSlider";
import freeLikeSlide from "@/assets/arafat-free-like-group.webp";
import likeApiSlide from "@/assets/arafat-like-api-video.webp";
import welcomeUpdate from "@/assets/welcome_update.jpg";

/** Longest the server holds the first HTML for shop data before sending the skeleton instead. */
const HOME_WAIT_MS = 700;

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "ARAFAT SHOP - Free Fire Like, TCP Bot & Other Items" },
      {
        name: "description",
        content:
          "ARAFAT SHOP-এ ২২০ Free Fire লাইক মাত্র ৪৳! UID দিয়ে ইনস্ট্যান্ট ডেলিভারি, ১০০% সেফ ও অ্যান্টি-ব্যান। bKash, Nagad ও Rocket দিয়ে সহজেই FF Like, TCP ও Glory কিনুন বাংলাদেশে।",
      },
      { property: "og:title", content: "ARAFAT SHOP - Free Fire Like, TCP Bot & Other Items" },
      {
        property: "og:description",
        content:
          "ARAFAT SHOP-এ ২২০ Free Fire লাইক মাত্র ৪৳! UID দিয়ে ইনস্ট্যান্ট ডেলিভারি, ১০০% সেফ ও অ্যান্টি-ব্যান। bKash, Nagad ও Rocket দিয়ে সহজেই FF Like, TCP ও Glory কিনুন বাংলাদেশে।",
      },
      { property: "og:url", content: "https://fflikesbd.shop/" },
      { property: "og:site_name", content: "ARAFAT SHOP" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "ARAFAT SHOP - Free Fire Like, TCP Bot & Other Items" },
      { name: "twitter:description", content: "ARAFAT SHOP-এ ২২০ Free Fire লাইক মাত্র ৪৳! UID দিয়ে ইনস্ট্যান্ট ডেলিভারি, ১০০% সেফ ও অ্যান্টি-ব্যান। bKash, Nagad ও Rocket দিয়ে সহজেই FF Like, TCP ও Glory কিনুন বাংলাদেশে।" },
    ],
    links: [{ rel: "canonical", href: "https://fflikesbd.shop/" }],
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebSite",
            "@id": "https://fflikesbd.shop/#website",
            url: "https://fflikesbd.shop/",
            name: "ARAFAT SHOP",
            alternateName: ["ARAFAT", "ARAFAT SHOP", "arafatshop"],
            description: "Buy Free Fire likes in Bangladesh at ARAFAT SHOP — 220 likes for ৳4, with UID verification and wallet or online payment.",
            publisher: { "@id": "https://fflikesbd.shop/#organization" },
          },
          {
            "@type": "Organization",
            "@id": "https://fflikesbd.shop/#organization",
            name: "ARAFAT SHOP",
            alternateName: ["ARAFAT", "ARAFAT SHOP", "arafatshop"],
            url: "https://fflikesbd.shop/",
            logo: { "@type": "ImageObject", url: "https://fflikesbd.shop/favicon.png", width: 192, height: 192 },
            sameAs: [
              "https://www.tiktok.com/@arafat_flex",
              "https://t.me/arafat_contact",
            ],
          },
        ],
      }),
    }],
  }),
  // Load free-tool sections with the page so they never pop in mid-scroll (late insertion caused phone tile tearing).
  // Wait only briefly: when the shop data is slow, the page frame and skeleton go out first and the shop streams in.
  loader: async ({ context }) => {
    const ready = Promise.all([
      context.queryClient.ensureQueryData(catalogQuery),
      context.queryClient.ensureQueryData(homeSectionsQuery()).catch(() => []),
    ]);
    void ready.catch(() => undefined);
    await Promise.race([ready, new Promise((r) => setTimeout(r, HOME_WAIT_MS))]);
  },
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => <PageSkeleton variant="home" />,
  errorComponent: HomeLoadError,
  notFoundComponent: () => <p>Shop not found.</p>,
  component: Storefront,
});
function HomeLoadError() {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  // Slow mobile networks: retry silently a few times before asking the visitor.
  useEffect(() => { if (tries < 3) { const id = setTimeout(() => { setTries((n) => n + 1); router.invalidate(); }, 1200); return () => clearTimeout(id); } return undefined; }, [tries, router]);
  if (tries < 3) return <PageSkeleton variant="home" />;
  return (
    <div className="py-20 text-center">
      <p>The shop could not load.</p>
      <Button className="mt-4" onClick={() => { setTries(0); router.invalidate(); }}>Retry</Button>
    </div>
  );
}
function Storefront() {
  return (
    <Suspense fallback={<PageSkeleton variant="home" />}>
      <StorefrontContent />
    </Suspense>
  );
}
function StorefrontContent() {
  const { data } = useSuspenseQuery(catalogQuery);
  const t = useT();
  const [slide, setSlide] = useState(0);
  const { user } = useAuth();
  const bannerSlides = data.banners.filter((b) => b.image_url);
  // Signed-in users never see the hero: fall back to category slides (or brand art) when no banners are set.
  const slides = bannerSlides.length ? bannerSlides : data.categories.filter((c) => c.image_url).map((c) => ({ id: c.id, title: c.name, image_url: c.image_url, link_url: `/category/${c.slug}` }));
  // Owner-supplied fixed slides come first; admin banners (or category fallback) follow.
  const fixedSlides = [{ id: "glory-update", title: "ARAFAT SHOP Telegram", image_url: welcomeUpdate, link_url: "https://t.me/arafat_contact" }, { id: "free-like-group", title: "ARAFAT Free Like Group", image_url: freeLikeSlide, link_url: "https://t.me/arafat_contact" }, { id: "like-api-video", title: "Own Free Fire Like API", image_url: likeApiSlide, link_url: "https://fflikesbd.shop" }];
  const signedSlides = [...fixedSlides, ...(bannerSlides.length ? bannerSlides : [])];
  const banner = data.banners[slide % Math.max(1, data.banners.length)];
  const bannerCategory = data.categories.find((c) => c.id === banner?.category_id);
  const hasLikes = data.categories.some((c) => c.fulfillment === "likes" && data.products.some((p) => p.category_id === c.id));
  const offeredProducts = data.products.filter((p) => data.categories.some((c) => c.id === p.category_id)).slice(0, 3).map((p) => p.name).join(", ");
  const offerHeading = hasLikes ? t("home.likesOffer") : offeredProducts ? t("home.catalogOffer", { products: offeredProducts }) : t("home.emptyOffer");
  return (
    <div className="storefront space-y-6 sm:space-y-10">
      {user ? <><h1 className="sr-only">ARAFAT SHOP - Free Fire Like, TCP Bot &amp; Other Items</h1><BannerSlider banners={signedSlides} /></> : <><div className="promo-slider session-ph" aria-hidden="true" /><section className="brand-stage relative isolate">
        <img src={banner?.image_url || stage} alt={banner?.title || "Crystal gaming vault"} width={1536} height={1024} fetchPriority="high" className="stage-image" />
        <div className="stage-shade" />
        <BrandStage logo={logo}/>
        <div className="stage-copy" data-nosnippet>
          <p className="stage-eyebrow"><span className="status-light"/> {t("home.eyebrow")}</p>
          <h1 className="stage-title">ARAFAT <span className="text-metal">SHOP</span><span className="sr-only"> - Free Fire Like, TCP Bot &amp; Other Items</span><span className="stage-title-line">{offerHeading}</span></h1>
          <p className="mt-4 max-w-xs text-lg text-muted-foreground">{banner?.subtitle || t("home.subtitle")}</p>
          {banner?.title && <p className="mt-3 font-display text-gold">{banner.title}</p>}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button asChild className="clay-cta h-12 rounded-2xl bg-blood px-6 font-display font-bold"><a href="#categories">{t("home.explore")} <ArrowUpRight/></a></Button>
            <Button asChild variant="outline" className="clay-key h-12 rounded-2xl px-5 font-display font-bold"><Link to="/category/$slug" params={{slug:bannerCategory?.slug || data.categories[0]?.slug || 'ff-id-like'}}>FF LIKE <Gamepad2/></Link></Button>
          </div>
        </div>
        {data.banners.length > 1 && <div className="absolute bottom-6 right-5 flex gap-2">{data.banners.map((b,i)=><Button key={b.id} variant="ghost" size="icon" aria-label={`Banner ${i+1}`} aria-pressed={slide===i} onClick={()=>setSlide(i)}><span className={i===slide?'banner-dot active':'banner-dot'}/></Button>)}</div>}
      </section></>}
      <section id="categories" className="category-section">
        <h2 className="section-title">{t("home.shopByCategory")}</h2>
        <HangingCategoryGrid categories={[...data.categories.filter((c) => c.slug !== "ffglory"), { id: "ffglory", slug: "ffglory", name: "FF GLORY BASIC", artwork: null, image_url: gloryCover }]} products={[...data.products, ...[1, 2, 5, 10, 15, 20].map((n) => ({ id: `glory-${n}`, name: `${n} Credit`, price: 0, category_id: "ffglory" }))]} />
      </section>
      <HomeSections />
      <CustomSms />
      <RecentOrders />
    </div>
  );
}
