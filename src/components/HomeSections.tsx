import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Heart, Shield, ScrollText, Sparkles, IdCard } from "lucide-react";
import duoImg from "@/assets/duo-info-card.webp";
import guildImg from "@/assets/guild-info-card.webp";
import bioImg from "@/assets/bio-copy-card.webp";
import { homeSectionsQuery, type HomeItem } from "@/lib/home-sections";
import { useT } from "@/i18n";

const ICONS: Record<string, typeof Heart> = { "duo-info": Heart, "guild-info": Shield, "bio-copy": ScrollText, "player-card": IdCard };

// Warm the browser cache at module load so card art paints instantly.
if (typeof window !== "undefined") for (const u of [duoImg, guildImg, bioImg]) { const i = new Image(); i.src = u; }

function ItemCard({ item }: { item: HomeItem }) {
  const Icon = ICONS[item.link_value] ?? Sparkles;
  const img = item.link_value === "duo-info" ? duoImg : item.link_value === "guild-info" ? guildImg : item.link_value === "bio-copy" ? bioImg : item.image_url;
  const body = (
    <div className="hang-card shop-card h-full overflow-hidden">
      <span className="hang-sheen" aria-hidden />
      <div className={`relative flex aspect-[1.18] items-center justify-center text-primary-foreground ${img ? "bg-secondary" : "bg-blood"}`}>
        {img
          ? <img src={img} alt={item.title} loading="eager" fetchPriority="high" width={600} height={558} decoding="async" className="h-full w-full object-cover" />
          : <Icon className="h-14 w-14" strokeWidth={1.8} />}
        {item.badge && <span className="absolute right-2 top-2 rounded-full bg-background px-2 py-0.5 text-[10px] font-bold text-primary">{item.badge}</span>}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-3 sm:px-4 sm:py-4">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-bold sm:text-base">{item.title}</h3>
          {item.subtitle && <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.subtitle}</p>}
        </div>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-primary" />
      </div>
    </div>
  );
  if (item.link_type === "url") return <a href={item.link_value} target="_blank" rel="noopener noreferrer" className="block">{body}</a>;
  if (item.link_type === "category") return <Link to="/category/$slug" params={{ slug: item.link_value }} className="block">{body}</Link>;
  return <Link to="/tools/$slug" params={{ slug: item.link_value }} className="block">{body}</Link>;
}

export function HomeSections() {
  const t = useT();
  const { data } = useSuspenseQuery({ ...homeSectionsQuery(), staleTime: 5 * 60_000, refetchOnWindowFocus: false });
  if (!data?.length) return null;
  return (
    <>
      {data.filter((s) => s.items.length).map((s) => (
        <section key={s.id} className="category-section">
          <h2 className="section-title">{s.title === "Free Items" ? t("free.title") : s.title}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
            {s.items.map((it) => <ItemCard key={it.id} item={it} />)}
          </div>
        </section>
      ))}
    </>
  );
}
