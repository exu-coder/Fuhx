import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Admin access — ARAFAT SHOP" },
    { name: "description", content: "Restricted ARAFAT SHOP administration access." },
    { property: "og:title", content: "Admin access — ARAFAT SHOP" },
    { property: "og:description", content: "Restricted ARAFAT SHOP administration access." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/" }); },
});
