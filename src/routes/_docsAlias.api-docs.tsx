import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_docsAlias/api-docs")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "ARAFAT Like API — Documentation Link" },
    { name: "description", content: "Open the ARAFAT Like API developer documentation." },
    { property: "og:title", content: "ARAFAT Like API — Documentation Link" },
    { property: "og:description", content: "Open the ARAFAT Like API developer documentation." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/api/docs", statusCode: 308 }); },
});