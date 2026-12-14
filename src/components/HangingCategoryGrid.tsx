import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { categoryImage } from "@/lib/catalog-art";
import { useT } from "@/i18n";

type Category = { id: string; slug: string; name: string; artwork: string | null; image_url: string | null };
type Product = { id: string; name: string; price: number; category_id: string | null };

/** Deterministic per-card offsets (kept for tests/back-compat). */
export function swingTiming(i: number) {
  const delay = ((i * 0.3) % 1.8) + ((i * 7) % 3) * 0.07;
  const duration = 3.2 + ((i * 5) % 7) * 0.12;
  return { delay: Number(delay.toFixed(2)), duration: Number(duration.toFixed(2)) };
}

const guard = { WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" } as React.CSSProperties;

/** Category cards: same plain Link structure as the free-tool cards so a tap always navigates. */
export function HangingCategoryGrid({ categories, products }: { categories: Category[]; products: Product[] }) {
  const tr = useT();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
      {categories.map((c) => {
        const items = products.filter((p) => p.category_id === c.id);
        return (
          <Link key={c.id} to="/category/$slug" params={{ slug: c.slug }} aria-label={c.name} className="block"
            style={guard} onContextMenu={(e) => e.preventDefault()} draggable={false}>
            <div className="hang-card shop-card h-full overflow-hidden">
              <span className="hang-sheen" aria-hidden />
              <div className="relative aspect-[1.18] overflow-hidden bg-secondary">
                <img src={categoryImage(c.artwork ?? "", c.image_url)} alt={c.name} width={508} height={508}
                  loading="eager" decoding="async" draggable={false}
                  className="pointer-events-none h-full w-full select-none object-cover" style={guard} />
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-3 sm:px-4 sm:py-4">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold sm:text-base">{c.name}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{tr("grid.packages", { n: items.length })}</p>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-primary" />
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
