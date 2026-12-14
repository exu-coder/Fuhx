import { createFileRoute, redirect } from "@tanstack/react-router";

// Old /codes URL kept working for existing users and bookmarks.
export const Route = createFileRoute("/_authenticated/codes")({
  staticData: { sitemap: false },
  beforeLoad: () => {
    throw redirect({ to: "/memberships", replace: true });
  },
});
