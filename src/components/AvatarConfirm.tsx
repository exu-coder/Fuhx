import { useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Turnstile } from "@/components/Turnstile";
import { saveAvatar } from "@/lib/avatar.functions";

/** Bot-checked photo save. Server verifies Turnstile and enforces one change per 3 days. */
export function AvatarConfirm({ url, onClose, onSaved }: { url: string; onClose: () => void; onSaved: () => void }) {
  const [token, setToken] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!token) return;
    setBusy(true);
    try {
      const r = await saveAvatar({ data: { token, url } });
      if (!r.ok) { toast.error(r.error); setToken(null); setReset((n) => n + 1); return; }
      toast.success("Profile photo updated");
      onSaved();
    } catch { toast.error("Could not update photo"); setToken(null); setReset((n) => n + 1); }
    finally { setBusy(false); }
  }
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-background/75 p-3 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div className="dx-form dx-swap w-full max-w-sm space-y-4 text-center" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center"><h2 className="text-lg font-bold">ছবি সেভ করুন</h2>
          <button aria-label="Close" onClick={onClose} className="ml-auto rounded-full p-1"><X className="h-5 w-5" /></button></div>
        <img src={url} alt="" className="mx-auto h-24 w-24 rounded-full object-cover" />
        <p className="text-xs text-muted-foreground">৩ দিনে একবার ছবি বদলানো যায়।</p>
        <Turnstile action="avatar" onToken={setToken} resetKey={reset} />
        <button disabled={!token || busy} onClick={save} className="dx-btn dx-primary">Save</button>
      </div>
    </div>, document.body);
}
