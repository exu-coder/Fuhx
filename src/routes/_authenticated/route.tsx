import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { RouteSkeleton } from "@/components/RouteSkeleton";

export const Route = createFileRoute("/_authenticated")({
  staticData: { sitemap: "exclude-subtree" },
  ssr: false,
  // Session check shows the matching page shimmer so the screen is never blank.
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: RouteSkeleton,
  beforeLoad: async () => {
    // Local session read is instant; server functions still verify the token.
    const { data } = await supabase.auth.getSession();
    if (!data.session?.user) throw redirect({ to: "/auth" });
  },
  component: () => <Outlet />,
});
