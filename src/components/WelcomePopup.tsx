import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { X } from "lucide-react";
import { getWelcomePopup } from "@/lib/admin-tools.functions";

/** Admin-set entry popup, shown on every new visit (per browser session). */
export function WelcomePopup() {
  const fn = useServerFn(getWelcomePopup);
  const { data } = useQuery({ queryKey: ["welcome-popup"], queryFn: () => fn(), staleTime: Infinity, retry: false });
  const [open, setOpen] = useState(false);
  const key = data ? `arafat_popup_seen_v${data.version}` : "";
  useEffect(() => { if (key && !sessionStorage.getItem(key)) setOpen(true); }, [key]);
  if (!open || !data) return null;
  const close = () => { sessionStorage.setItem(key, "1"); setOpen(false); };
  return (
    <>
    <div data-fx-pop className="fixed inset-0 z-[90] flex items-center justify-center bg-background/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true" onClick={close}>
      <div className="glass relative w-full max-w-sm overflow-hidden rounded-2xl border border-primary/40 shadow-2xl animate-in zoom-in-95 fade-in duration-300" onClick={(e) => e.stopPropagation()}>
        <button aria-label="Close" onClick={close} className="absolute right-2 top-2 z-10 rounded-full bg-background/80 p-1.5 text-foreground"><X className="h-4 w-4" /></button>
        <div className="space-y-3 p-5 text-center">
          {data.title && <h2 className="font-display text-xl font-bold text-primary">{data.title}</h2>}
          {data.image_url && data.image_url !== "none" && <img loading="lazy" decoding="async" src={data.image_url} alt={data.title || "Notice"} draggable={false} className="mx-auto max-h-56 w-auto rounded-xl border border-primary/30 object-contain shadow-lg select-none" />}
          {data.text && <p className="whitespace-pre-line text-sm text-muted-foreground">{data.text}</p>}
          {data.btn_text && (data.btn_url
            ? <a href={data.btn_url} onClick={close} target={data.btn_url.startsWith("/") ? undefined : "_blank"} rel="noopener noreferrer" className="block rounded-full bg-blood px-4 py-2.5 font-display text-sm font-bold text-primary-foreground glow">{data.btn_text}</a>
            : <button onClick={close} className="w-full rounded-full bg-blood px-4 py-2.5 font-display text-sm font-bold text-primary-foreground glow">{data.btn_text}</button>)}
        </div>
      </div>
    </div>
    </>
  );
}
