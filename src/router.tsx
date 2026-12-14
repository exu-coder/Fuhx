import { QueryClient, dehydrate, hydrate } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { RouteSkeleton } from "./components/RouteSkeleton";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultPreloadDelay: 0,
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 0,
    defaultPendingMinMs: 200,
    defaultPendingComponent: RouteSkeleton,
    // Hand the data the server already loaded to the browser, so the first visit never downloads it twice.
    dehydrate: () => ({ queryState: dehydrate(queryClient) as never }),
    hydrate: (d: { queryState: unknown }) => { hydrate(queryClient, d.queryState as never); },
 });

  return router;
};
