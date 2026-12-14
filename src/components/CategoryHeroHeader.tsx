import { ChevronLeft, ChevronRight } from "lucide-react";
import animation from "@/assets/freefire-loop.webp";

/** Shared by every category, including categories added through the catalog. */
export function CategoryHeroHeader({ name, image }: { name: string; image: string }) {
  return (
    <header className="category-title-card">
      <div
        className="category-title-media"
        aria-hidden="true"
        onContextMenu={(event) => event.preventDefault()}
        onDragStart={(event) => event.preventDefault()}
      >
        <picture>
          <img src={animation} alt="" width={720} height={360} draggable={false} />
        </picture>
        {/* A hit-test layer discourages native image save/drag; this is not DRM. */}
        <span className="category-title-protection" />
      </div>
      <div className="category-title-identity">
        <div className="category-title-avatar">
          <img src={image} alt="" width={80} height={80} draggable={false} />
        </div>
        <div className="category-title-line">
          <ChevronLeft aria-hidden="true" />
          <h1>{name}</h1>
          <ChevronRight aria-hidden="true" />
        </div>
      </div>
    </header>
  );
}