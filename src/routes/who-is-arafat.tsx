import { createFileRoute } from "@tanstack/react-router";

const URL = "https://fflikesbd.shop/who-is-arafat";
const TITLE = "Who is ARAFAT? | আরাফাত কে? — Official Profile";
const DESC = "Who is ARAFAT (আরাফাত)? The official profile of ARAFAT — Free Fire creator and founder of ARAFAT SHOP. Story, socials and official links.";

export const Route = createFileRoute("/who-is-arafat")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { name: "keywords", content: "Who is ARAFAT, arafat ke, আরাফাত কে, ARAFAT, example, ARAFAT SHOP owner" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "profile" },
      { property: "og:url", content: URL },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: URL }],
    scripts: [{ type: "application/ld+json", children: JSON.stringify({
      "@context": "https://schema.org", "@type": "Person", name: "ARAFAT", alternateName: ["আরাফাত", "example"], url: URL,
      sameAs: ["https://www.tiktok.com/@arafat_flex", "https://t.me/arafat_contact", "https://wa.me/8801613459620", "https://t.me/arafat_ahmed"],
    }) }],
  }),
  component: WhoIsArafat,
});

function WhoIsArafat() {
  return (
    <main className="min-h-screen bg-background text-foreground flex items-center justify-center px-6 py-16">
      <article className="max-w-xl text-center space-y-6">
        <h1 className="text-4xl font-bold">Who is ARAFAT?</h1>
        <p className="text-muted-foreground">আরাফাত কে — শীঘ্রই সম্পূর্ণ পরিচিতি আসছে।</p>
        <nav className="flex flex-wrap justify-center gap-3 text-sm">
          <a className="underline" href="https://www.tiktok.com/@arafat_flex" target="_blank" rel="noopener">TikTok</a>
          <a className="underline" href="https://t.me/arafat_contact" target="_blank" rel="noopener">Telegram</a>
          <a className="underline" href="https://wa.me/8801613459620" target="_blank" rel="noopener">WhatsApp</a>
          <a className="underline" href="https://t.me/arafat_ahmed" target="_blank" rel="noopener">Developer: FX ARAFAT</a>
        </nav>
      </article>
    </main>
  );
}
