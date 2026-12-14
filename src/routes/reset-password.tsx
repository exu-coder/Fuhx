import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/arafat-logo.webp";
import { useServerFn } from "@tanstack/react-start";
import { Turnstile } from "@/components/Turnstile";
import { verifyResetForm } from "@/lib/turnstile.functions";

export const Route = createFileRoute("/reset-password")({
  staticData: { sitemap: false },
  head: () => ({ meta: [
    { title: "Reset password - ARAFAT SHOP" },
    { name: "description", content: "Choose a new password for your ARAFAT SHOP account." },
    { property: "og:title", content: "Reset password - ARAFAT SHOP" },
    { property: "og:description", content: "Choose a new password for your ARAFAT SHOP account." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPage,
});

function ResetPage() {
  const nav = useNavigate();
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState(""); const [busy, setBusy] = useState(false);
  const [ts, setTs] = useState<string | null>(null); const [tsKey, setTsKey] = useState(0);
  const check = useServerFn(verifyResetForm);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 6) { toast.error("Password must be at least 6 characters"); return; }
    if (pw !== pw2) { toast.error("Passwords do not match"); return; }
    if (!ts) { toast.error("আগে Verify you are human চেক করুন"); return; }
    setBusy(true);
    const v = await check({ data: { token: ts } }).catch(() => ({ ok: false as const, error: "Verification failed" }));
    setTs(null); setTsKey((k) => k + 1);
    if (!v.ok) { setBusy(false); toast.error(v.error); return; }
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) toast.error("Link expired or invalid. Request a new one."); else { await supabase.auth.signOut({ scope: "others" }); toast.success("Password updated — you are signed in"); nav({ to: "/account" }); }
  }
  return (
    <div className="mx-auto max-w-md">
      <form onSubmit={submit} className="dx-form space-y-4">
        <img src={logo} alt="" className="mx-auto h-16 w-16 rounded-2xl object-cover glow" />
        <h1 className="text-center text-2xl font-bold">Set a new password</h1>
        <input className="dx-input" type="password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        <input className="dx-input" type="password" placeholder="Confirm new password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
        <Turnstile action="newpass" onToken={setTs} resetKey={tsKey} />
        <button disabled={busy || !ts} className="dx-btn dx-primary">{busy ? "Please wait..." : "Update password"}</button>
      </form>
    </div>
  );
}
