import { useEffect, useState } from "react";
import { Download, MessageCircle } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

type Prompt = Event & { prompt: () => Promise<void> };

/** Owner-only card: opens the messenger-only screen and installs it as a separate phone app. */
export function MessengerInstall() {
  const [evt, setEvt] = useState<Prompt | null>(null); const [help, setHelp] = useState(false);
  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setEvt(e as Prompt); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  return (
    <div className="glass flex flex-wrap items-center gap-3 p-3">
      <MessageCircle className="h-6 w-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1"><p className="font-bold">ARAFAT Messenger App</p><p className="text-xs text-muted-foreground">Shudhu support message — alada app hisebe phone e rakhun.</p></div>
      <Button asChild variant="outline" size="sm"><Link to="/kkwoaiuayll/$" params={{ _splat: "messenger" }}>Open</Link></Button>
      <Button size="sm" onClick={async () => {
        if (evt) { await evt.prompt(); setEvt(null); return; }
        setHelp((v) => !v);
      }}><Download /> Download</Button>
      {help && <ol className="w-full list-decimal space-y-1 rounded-lg border border-border bg-muted/40 p-3 pl-7 text-xs">
        <li>Ei page ta <b>Google Chrome</b> e kholun (Via/Opera te app install hoy na).</li>
        <li>Upore <b>Open</b> chepe Messenger screen e jan.</li>
        <li>Chrome er menu (⋮) &gt; <b>Add to Home screen / Install app</b> chapun.</li>
        <li>Home screen e "ARAFAT Chat" icon asbe — app er moto khulbe.</li>
      </ol>}
    </div>
  );
}
