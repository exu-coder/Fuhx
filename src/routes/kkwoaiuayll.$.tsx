import { createFileRoute, useNavigate, useRouterState, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Lock, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { adminStatus, enterAdmin, leaveAdmin, ownerEnter } from "@/lib/admin.functions";
import { AdminPanel } from "@/components/AdminPanel";
import { AutoLikeAdmin } from "@/components/AutoLikeAdmin";
import { SupportInbox } from "@/components/SupportInbox";
import { MessengerInstall } from "@/components/MessengerInstall";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/kkwoaiuayll/$")({
  ssr: false,
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Owner Portal — ARAFAT SHOP" },
      { name: "description", content: "Restricted ARAFAT SHOP owner controls." },
      { property: "og:title", content: "Owner Portal — ARAFAT SHOP" },
      { property: "og:description", content: "Restricted ARAFAT SHOP owner page." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Gate,
});

function deviceKey() {
  let k = localStorage.getItem("arafat-device");
  if (!k) {
    const b = crypto.getRandomValues(new Uint8Array(32));
    k = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    localStorage.setItem("arafat-device", k);
  }
  return k;
}
function deviceInfo() {
  const n = navigator as Navigator & { userAgentData?: { platform?: string; mobile?: boolean }; deviceMemory?: number };
  return {
    platform: n.userAgentData?.platform ?? n.platform ?? "",
    mobile: n.userAgentData?.mobile ?? /Mobi/i.test(n.userAgent),
    userAgent: n.userAgent.slice(0, 300),
    screen: `${screen.width}x${screen.height}@${devicePixelRatio}`,
    language: n.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    cores: n.hardwareConcurrency ?? null,
    memory: n.deviceMemory ?? null,
  };
}

function Gate() {
  const nav = useNavigate();
  const status = useServerFn(adminStatus);
  const enter = useServerFn(enterAdmin);
  const leave = useServerFn(leaveAdmin);
  const owner = useServerFn(ownerEnter);
  const messenger = useRouterState({ select: (s) => s.location.pathname.endsWith("/messenger") });
  const autolike = useRouterState({ select: (s) => s.location.pathname.endsWith("/autolike") });
  const fromBtn = true;
  const [state, setState] = useState<"loading" | "password" | "open" | "404">(fromBtn ? "loading" : "404");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const home = () => { if (autolike) nav({ to: "/", replace: true }); else setState("404"); };

  useEffect(() => {
    if (!fromBtn) return;
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return home();
      const r = await owner({ data: { deviceKey: deviceKey(), info: deviceInfo() } }).catch(() => ({ ok: false }));
      if (r.ok) return setState("open");
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id).eq("role", "admin");
      if (!roles?.length) return home();
      const s = await status().catch(() => ({ unlocked: false }));
      setState(s.unlocked ? "open" : "password");
    })();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await enter({ data: { password: pw, deviceKey: deviceKey(), info: deviceInfo() } }).catch(() => ({ ok: false }));
    if (r.ok) setState("open"); else home();
  }

  if (state === "loading") return null;
  if (state === "404")
    return (
      <div className="flex min-h-[70vh] items-center justify-center px-4">
        <div className="glass max-w-md p-8 text-center">
          <h1 className="text-7xl font-bold text-primary text-glow">404</h1>
          <p className="mt-3 text-muted-foreground">Page not found</p>
          <Link to="/" className="mt-6 inline-block rounded-lg bg-blood px-5 py-2 font-display font-bold text-primary-foreground">Go home</Link>
        </div>
      </div>
    );
  if (state === "password")
    return (
      <form onSubmit={submit} className="glass mx-auto mt-24 max-w-sm space-y-4 p-6">
        <Lock className="h-8 w-8 text-primary" />
        <input type="password" autoFocus required aria-label="Password" value={pw} onChange={(e) => setPw(e.target.value)}
          className="h-11 w-full rounded-lg border border-input bg-background/60 px-3 outline-none focus:border-primary" />
        <Button type="submit" className="w-full" disabled={busy}>Enter</Button>
      </form>
    );
  if (messenger) return <SupportInbox standalone />;
  if (autolike) return <AutoLikeAdmin />;
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4">
      <MessengerInstall />
      <div className="flex items-center justify-between border-b border-border pb-3">
        <h1 className="text-2xl font-bold"><span className="text-metal">ARAFAT</span> <span className="text-primary">Admin</span></h1>
        <Button variant="ghost" size="sm" onClick={async () => { await leave(); nav({ to: "/", replace: true }); }}><LogOut /> Lock</Button>
      </div>
      <AdminPanel />
    </div>
  );
        }
