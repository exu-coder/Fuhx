import { useRouterState } from "@tanstack/react-router";
import { PageSkeleton, type SkeletonVariant } from "@/components/PageSkeleton";

/** Picks the shimmer that matches the page being opened, so no page ever shows a blank screen while loading. */
export function skeletonFor(path: string): SkeletonVariant | null {
  if (path === "/") return "home";
  if (path.startsWith("/category/")) return "category";
  if (path.startsWith("/add-money")) return "add-money";
  if (path.startsWith("/orders")) return "orders";
  if (path.startsWith("/memberships")) return "memberships";
  if (path.startsWith("/account")) return "account";
  if (/^\/(auth|reset-password|email-verified|kkwoaiuayll|api)/.test(path)) return null;
  return "list";
}

export function RouteSkeleton() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const v = skeletonFor(path);
  return (
    <>
      <div className="route-progress" aria-busy="true" />
      {v && <PageSkeleton variant={v} />}
    </>
  );
}
