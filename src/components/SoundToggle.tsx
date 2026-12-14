import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { setSfx, sfx, sfxEnabled } from "@/lib/sfx";

export function SoundToggle() {
  const [on, setOn] = useState(true);
  useEffect(() => setOn(sfxEnabled()), []);
  const flip = () => { const n = !on; setSfx(n); setOn(n); if (n) sfx.success(); };
  return (
    <section className="acx-glass flex items-center justify-between p-4">
      <div className="flex items-center gap-3">{on ? <Volume2 size={20} /> : <VolumeX size={20} />}<div><p className="font-bold">Sound</p><p className="text-xs text-muted-foreground">Sci-fi click, lock and success effects</p></div></div>
      <button type="button" role="switch" aria-checked={on} onClick={flip} className={`relative h-7 w-12 rounded-full transition-colors ${on ? "bg-primary" : "bg-muted"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-card shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"} left-0`} /></button>
    </section>
  );
}
