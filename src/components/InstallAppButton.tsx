import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { initInstallCapture, isStandalone, promptInstall } from "@/lib/pwa-install";
import { installHelp } from "@/components/InstallAppPrompt";

export function InstallAppButton() {
  const [installed, setInstalled] = useState(false);
  useEffect(() => { initInstallCapture(); setInstalled(isStandalone()); }, []);
  return (
    <section className="acx-glass flex items-center gap-3 p-4 sm:p-5">
      <img loading="lazy" decoding="async" src="/icon-192.png" alt="ARAFAT SHOP" width={44} height={44} className="h-11 w-11 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="font-bold">ARAFAT SHOP অ্যাপ</p>
        <p className="text-xs text-muted-foreground">{installed ? "অ্যাপ ইনস্টল করা আছে" : "ফোনে অ্যাপ হিসেবে ইনস্টল করুন"}</p>
      </div>
      {installed ? <CheckCircle2 className="h-6 w-6 text-primary" /> : (
        <AnimatedDownloadButton className="!w-[130px]" label="Download" doneLabel="Done" action={async () => installHelp(await promptInstall())} />
      )}
    </section>
  );
}
