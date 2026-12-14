import likes from "@/assets/category-likes.webp";
import diamonds from "@/assets/category-diamonds.webp";
import pass from "@/assets/category-pass.webp";
import ticket from "@/assets/category-ticket.webp";
import crown from "@/assets/category-crown.webp";
import globe from "@/assets/category-globe.webp";
export const catalogArt: Record<string, string> = { likes, diamonds, pass, ticket, crown, globe };
export function categoryImage(artwork: string, image?: string | null) {
  return image || catalogArt[artwork] || likes;
}
