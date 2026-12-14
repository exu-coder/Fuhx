import { isValidName } from "@/lib/name-rules";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Settings, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { updateMyName, sendResetLink } from "@/lib/turnstile.functions";

export function AccountSettings({ name, email, onSaved }: { name: string; email?: string | undefined; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(name);
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const saveName = useServerFn(updateMyName);
  const reset = useServerFn(sendResetLink);

  async function onName() {
    setBusy(true);
    const r = await saveName({ data: { name: n } });
    setBusy(false);
    if (r.ok) { toast.success("Name updated"); onSaved(); } else toast.error(r.error);
  }
  async function onPass() {
    if (!email) return;
    if (pw.length < 6) { toast.error("New password must be at least 6 characters"); return; }
    setBusy(true);
    const { error: e1 } = await supabase.auth.signInWithPassword({ email, password: cur });
    if (e1) { setBusy(false); toast.error("Current password is wrong"); return; }
    const { error } = await supabase.auth.updateUser({ password: pw, current_password: cur } as never);
    setBusy(false);
    if (error) toast.error(error.message); else { toast.success("Password changed"); setCur(""); setPw(""); }
  }
  async function onForgot() {
    if (!email) return;
    const r = await reset({ data: { email, origin: window.location.origin } });
    if (r.ok) toast.success("Reset link sent to your email"); else toast.error(r.error);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="glass acx-settings flex w-full items-center gap-3 p-4 text-left font-bold">
        <Settings className="h-5 w-5 text-primary" /> Settings
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/70 p-3 backdrop-blur-sm sm:items-center" onClick={() => setOpen(false)}>
          <div className="dx-form dx-swap w-full max-w-md space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center"><h2 className="text-lg font-bold">Account Settings</h2>
              <button aria-label="Close" onClick={() => setOpen(false)} className="ml-auto rounded-full p-1"><X className="h-5 w-5" /></button></div>
            <label className="block space-y-1.5"><span className="text-xs font-semibold uppercase text-muted-foreground">Display name</span>
              <input className="dx-input" value={n} maxLength={15} onChange={(e) => setN(e.target.value)} /></label>
            <button disabled={busy || !isValidName(n)} onClick={onName} className="dx-btn dx-primary">Save name</button>
            {email && <>
              <div className="dx-sep"><div /><span>PASSWORD</span><div /></div>
              <input className="dx-input" type="password" placeholder="Current password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" />
              <input className="dx-input" type="password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
              <button disabled={busy || !cur || !pw} onClick={onPass} className="dx-btn dx-primary">Change password</button>
              <button type="button" onClick={onForgot} className="w-full text-center text-xs italic text-primary underline-offset-4 hover:underline">Forgot current password? Email me a reset link</button>
            </>}
          </div>
        </div>
      )}
    </>
  );
}
