import { CopyGuard } from "@/components/CopyGuard";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet, Link, createRootRouteWithContext, useRouter, HeadContent, Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { InstallAppPrompt } from "@/components/InstallAppPrompt";
import { ExperienceManager } from "@/components/ExperienceManager";
import { Header, BottomNav, Footer } from "@/components/Shell";
import { NetworkStatus } from "@/components/NetworkStatus";
import { ProfileSetupGate } from "@/components/ProfileSetupGate";
import { LiveHeartbeat } from "@/components/LiveHeartbeat";
import { DeferredExtras } from "@/components/DeferredExtras";
import { VerifyGate } from "@/components/VerifyGate";
import { BanGate } from "@/components/BanGate";
import { installGlobalClickSound } from "@/lib/sound";
import { applyGraphics } from "@/lib/graphics";
import { supabase } from "@/integrations/supabase/client";
import { cleanRefCode, storeRef, readRef, clearRef } from "@/lib/referral";
import { I18nProvider, useT } from "@/i18n";
import { DeadDomain } from "@/components/DeadDomain";
import { getSiteDown } from "@/lib/site-status.functions";
import { useRouterState } from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { reportAppError } from "../lib/error-reporting";
import { setupServiceWorker } from "../lib/pwa-register";

// Decorative only: if the module fails to load (stale deploy/network), render nothing instead of blanking the page.

function NotFoundComponent() {
  const t = useT();
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="glass max-w-md p-8 text-center">
        <h1 className="text-7xl font-bold text-primary text-glow">404</h1>
        <p className="mt-3 text-muted-foreground">{t("common.notFound")}</p>
        <Link to="/" className="mt-6 inline-block rounded-lg bg-blood px-5 py-2 font-display font-bold text-primary-foreground">{t("common.goHome")}</Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const t = useT();
  useEffect(() => { reportAppError(error, { boundary: "tanstack_root_error_component" }); }, [error]);
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="glass max-w-md p-8 text-center">
        <h1 className="text-xl font-semibold">{t("common.pageError")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("common.pageErrorBody")}</p>
        <button onClick={() => { router.invalidate(); reset(); }} className="mt-6 rounded-lg bg-blood px-5 py-2 font-display font-bold text-primary-foreground">{t("common.tryAgain")}</button>
      </div>
    </div>
  );
}


export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "ARAFAT SHOP - Free Fire Likes in Bangladesh" },
      { name: "description", content: "Buy Free Fire likes in Bangladesh at ARAFAT SHOP: 220 likes for ৳4, UID check, wallet or online payment." },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "ARAFAT SHOP" },
      { name: "application-name", content: "ARAFAT SHOP" },
      { name: "theme-color", content: "#3D7EAE" },
      { name: "color-scheme", content: "light dark" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "ARAFAT SHOP" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico?v=2", sizes: "any" },
      { rel: "icon", type: "image/png", sizes: "48x48", href: "/favicon-48.png?v=2" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/favicon.png?v=2" },
      { rel: "apple-touch-icon", sizes: "192x192", href: "/favicon.png?v=2" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  // A dropped network request (e.g. dev-server reload, flaky mobile data) must never blank the app.
  loader: async () => {
    try { return await getSiteDown(); } catch { return { down: false }; }
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" className="light" data-graphics="high" suppressHydrationWarning>
      <head><HeadContent /><script dangerouslySetInnerHTML={{__html:"try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^sb-.*-auth-token$/.test(k)){document.documentElement.classList.add('has-session');break}}}catch(e){}(function(){var h=document.documentElement,b=0;function u(){var c=h.classList.contains('dark')?'#3A2C24':'#3D7EAE',l=document.querySelectorAll('meta[name=theme-color]');if(!l.length){var m=document.createElement('meta');m.name='theme-color';document.head.appendChild(m);l=[m]}for(var i=0;i<l.length;i++)if(l[i].content!==c)l[i].content=c}function q(){if(b)return;b=1;requestAnimationFrame(function(){b=0;u()})}u();new MutationObserver(u).observe(h,{attributes:true,attributeFilter:['class']});new MutationObserver(q).observe(document.head,{childList:true,subtree:true,attributes:true,attributeFilter:['content']});['pushState','replaceState'].forEach(function(k){var o=history[k];history[k]=function(){var r=o.apply(this,arguments);u();setTimeout(u,60);return r}});addEventListener('popstate',function(){u();setTimeout(u,60)});addEventListener('pageshow',u)})();"}} /></head>
      <body>{children}<Scripts /></body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  useEffect(() => { void setupServiceWorker(); }, []);
  useEffect(() => {
    const off = installGlobalClickSound();
    // Image guard: block save menus and hand out a decoy file instead of the real photo.
    let lastDecoy = 0;
    const decoy = () => {
      if (Date.now() - lastDecoy < 3000) return;
      lastDecoy = Date.now();
      const junk = new Uint8Array(2048);
      crypto.getRandomValues(junk);
      const url = URL.createObjectURL(new Blob([junk], { type: "application/octet-stream" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `arafat-protected-${Date.now().toString(36)}.png` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const isImg = (t: EventTarget | null) => t instanceof HTMLImageElement;
    const noCtx = (e: Event) => { e.preventDefault(); if (isImg(e.target)) decoy(); };
    const noDrag = (e: DragEvent) => { if (isImg(e.target)) { e.preventDefault(); decoy(); } };
    document.addEventListener("contextmenu", noCtx);
    document.addEventListener("dragstart", noDrag);
    // Referral: remember ?ref from any page and send the visitor straight to sign-in.
    const refParam = cleanRefCode(new URLSearchParams(window.location.search).get("ref"));
    if (refParam) {
      storeRef(refParam);
      if (window.location.pathname !== "/auth") router.navigate({ to: "/auth", replace: true });
    }
    const claim = (session: unknown) => {
      const code = readRef();
      if (!session || !code) return;
      supabase.rpc("claim_referral", { _code: code }).then(({ error }) => { if (!error) clearRef(); });
    };
    supabase.auth.getSession().then(({ data: s }) => claim(s.session));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN") claim(session);
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      else queryClient.clear();
    });
    const offGfx = applyGraphics();
    // No background preloading: the homepage gets the full connection; other pages load on tap.
    return () => { off(); offGfx(); document.removeEventListener("contextmenu", noCtx); document.removeEventListener("dragstart", noDrag); data.subscription.unsubscribe(); };
  }, [router, queryClient]);

  const { down } = Route.useLoaderData();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const isAdmin = path.startsWith("/kkwoaiuayll");
  if (down && !isAdmin) return <DeadDomain />;
  if (path === "/api/docs" || path === "/api-docs") return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <BanGate>
          <Outlet />
          <CopyGuard />
      <Toaster theme="light" position="top-center" />
        </BanGate>
      </I18nProvider>
    </QueryClientProvider>
  );
  if (path === "/who-is-arafat") return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <Outlet />
      </I18nProvider>
    </QueryClientProvider>
  );
  if (isAdmin) return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <main className="admin-app min-h-screen bg-background">
          <Outlet />
        </main>
        <Toaster theme="light" position="top-center" />
      </I18nProvider>
    </QueryClientProvider>
  );
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
      <BanGate>
      <ExperienceManager />
      <CopyGuard />
      <Header />
      <main className="store-main mx-auto max-w-5xl px-4 pb-8 pt-6">
        <VerifyGate><Outlet /></VerifyGate>
      </main>
      <Footer />
      <BottomNav />
      <ProfileSetupGate />
      <LiveHeartbeat />
      <InstallAppPrompt />
      <DeferredExtras />
      <NetworkStatus />
      <Toaster theme="light" position="top-center" />
      </BanGate>
      </I18nProvider>
    </QueryClientProvider>
  );
}
