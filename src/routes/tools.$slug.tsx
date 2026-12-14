import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { TelegramJoinButton } from "@/components/TelegramJoinButton";
import { CategoryHeroHeader } from "@/components/CategoryHeroHeader";
import duoArt from "@/assets/duo-info-card.webp";
import guildArt from "@/assets/guild-info-card.webp";
import bioArt from "@/assets/bio-copy-card.webp";
import logoArt from "@/assets/arafat-logo.webp";
import { ToolCard, TOOL_SLUGS, toolById } from "@/components/FreeTools";

const NAMES: Record<string, string> = { "duo-info": "Free Fire Duo Partner Info Checker", "guild-info": "Free Fire Guild Info & Member Checker", "bio-copy": "Free Fire Bio Copy & Account Info Tool", "player-card": "Free Fire Player Card Generator" };

const HERO: Record<string, { name: string; image: string }> = {
  "duo-info": { name: "DUO INFO", image: duoArt },
  "guild-info": { name: "GUILD INFO CHECK", image: guildArt },
  "bio-copy": { name: "BIO COPY", image: bioArt },
  "player-card": { name: "PLAYER CARD", image: logoArt },
};

export const Route = createFileRoute("/tools/$slug")({
  staticData: { sitemap: false },
  loader: ({ params }) => { if (!TOOL_SLUGS[params.slug]) throw notFound(); return null; },
  errorComponent: () => <div className="p-10 text-center">Something went wrong.</div>,
  head: ({ params }) => {
    const n = NAMES[params.slug] ?? "Free Tool";
    const title = `${n} | ARAFAT SHOP`;
    const description = `ARAFAT SHOP-এর ফ্রি ${n} টুল — Free Fire UID দিয়ে তথ্য দেখুন, একদম ফ্রি।`;
    return { meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title }, { property: "og:description", content: description },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ] };
  },
  component: ToolPage,
  notFoundComponent: () => <div className="p-10 text-center">Tool not found. <Link to="/" className="text-primary underline">Home</Link></div>,
});

function ToolPage() {
  const { slug } = Route.useParams();
  const tool = toolById(TOOL_SLUGS[slug] ?? "duo");
  return (
    <div className="mx-auto max-w-xl px-4 py-6">
      <Link to="/" className="mb-5 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Home</Link>
      <CategoryHeroHeader name={HERO[slug]?.name ?? "FREE TOOL"} image={HERO[slug]?.image ?? logoArt} />
      <div className="mb-5" />
      <ToolCard key={slug} tool={tool} />
      <TelegramJoinButton />
    </div>
  );
}
