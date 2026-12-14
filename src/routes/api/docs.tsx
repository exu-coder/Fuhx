import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { getPublicApiDocs } from "@/lib/api-docs.functions";
import { ApiDocsPage } from "@/components/ApiDocsPage";

const docsQuery = queryOptions({ queryKey: ["public-api-docs"], queryFn: () => getPublicApiDocs(), staleTime: 30_000 });
export const Route = createFileRoute("/api/docs")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "ARAFAT Like API — Developer Docs" },
    { name: "description", content: "ARAFAT Like API documentation: authentication, parameters, packages, responses and code examples." },
    { property: "og:title", content: "ARAFAT Like API — Developer Docs" },
    { property: "og:description", content: "Developer documentation for the ARAFAT Like API." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(docsQuery),
  component: PublicDocs,
});
function PublicDocs() {
  const { data } = useSuspenseQuery(docsQuery);
  return <ApiDocsPage d={data} />;
}