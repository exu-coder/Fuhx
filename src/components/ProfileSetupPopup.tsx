import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/i18n";
import { profileNameError } from "@/lib/profile-rules";
import { ProfileIconStrip } from "./ProfileIconStrip";
import { shrinkAvatar, isRealImage } from "@/lib/avatar-image";
import { AvatarConfirm } from "./AvatarConfirm";

export default function ProfileSetupPopup({ initialName, onDone }: { initialName: string; onDone: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [name, setName] = useState(initialName);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const bad = profileNameError(name);

  async function finish(skip: boolean) {
    setBusy(true);
    const { error } = await supabase.rpc("complete_profile_setup", { _name: skip ? "" : name, _avatar: skip ? null : avatar } as never);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    if (!skip) toast.success(t("ps.saved"));
    void qc.invalidateQueries({ queryKey: ["profile"] });
    if (!skip && avatar) { setConfirm(true); return; }
    onDone();
  }

  if (confirm && avatar) return <AvatarConfirm url={avatar} onClose={onDone} onSaved={() => { void qc.invalidateQueries({ queryKey: ["profile"] }); onDone(); }} />;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-background/75 p-3 backdrop-blur-sm sm:items-center">
      <div className="dx-form dx-swap w-full max-w-md space-y-4 text-center">
        <h2 className="text-xl font-extrabold">{t("ps.title")}</h2>
        <p className="text-sm text-muted-foreground">{t("ps.sub")}</p>
        <label className="acx-avatar relative mx-auto block cursor-pointer" title={t("ps.upload")}>
          {avatar ? <img src={avatar} alt="" className="h-full w-full rounded-full object-cover" />
            : <span className="flex h-full w-full items-center justify-center"><UserRound className="h-10 w-10" /></span>}
          <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow ring-2 ring-background"><Camera className="h-4 w-4" /></span>
          <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            if (f.size > 5 * 1024 * 1024 || !(await isRealImage(f))) { toast.error("JPG / PNG / WebP, max 5MB"); return; }
            try { setAvatar(await shrinkAvatar(f)); } catch { toast.error("Could not read photo"); }
          }} />
        </label>
        <div className="text-left">
          <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{t("ps.icons")}</p>
          <ProfileIconStrip value={avatar} onPick={setAvatar} />
        </div>
        <label className="block space-y-1.5 text-left"><span className="text-xs font-semibold uppercase text-muted-foreground">{t("ps.name")}</span>
          <input className="dx-input" value={name} maxLength={24} placeholder={t("ps.namePh")} onChange={(e) => setName(e.target.value)} />
          {bad && <span className="text-xs text-destructive">{t("ps.bad")}</span>}
        </label>
        <button disabled={busy || bad} onClick={() => finish(false)} className="dx-btn dx-primary">{t("ps.save")}</button>
        <button disabled={busy} onClick={() => finish(true)} className="w-full text-xs text-muted-foreground underline-offset-4 hover:underline">{t("ps.skip")}</button>
      </div>
    </div>
  );
}
