import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, ImagePlus, Info, MessageCircle, Search, X } from "lucide-react";
import { SendFxButton } from "@/components/SendFxButton";
import { supabase } from "@/integrations/supabase/client";
import { ChatUserCard } from "@/components/BanAdmin";
import { DeviceDetails } from "@/components/DeviceDetails";
import { adminReplySupport, adminReadSupport } from "@/lib/support.functions";

const tz = { timeZone: "Asia/Dhaka" } as const;
const time = (d: string) => new Date(d).toLocaleTimeString("en-GB", { ...tz, hour: "2-digit", minute: "2-digit" });
const ago = (d: string) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "now"; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return new Date(d).toLocaleDateString("en-GB", { ...tz, day: "2-digit", month: "short" });
};
const initials = (n: string) => (n || "?").trim().slice(0, 1).toUpperCase();

async function compressImage(f: File): Promise<string> {
  const bmp = await createImageBitmap(f);
  const s = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.8, 0.65, 0.5, 0.35]) { const u = c.toDataURL("image/webp", q); if (u.length < 390_000) return u; }
  throw new Error("too large");
}

function ping() {
  try { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.08, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.25); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.25); } catch { /* ignore */ }
}

export function SupportInbox({ standalone = false }: { standalone?: boolean } = {}) {
  const reply = useServerFn(adminReplySupport), read = useServerFn(adminReadSupport);
  const [sel, setSel] = useState<string | null>(null); const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [q, setQ] = useState(""); const [info, setInfo] = useState(false); const [tab, setTab] = useState<"all" | "unread">("all"); const [img, setImg] = useState<string | null>(null); const [zoom, setZoom] = useState<string | null>(null); const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null); const selRef = useRef(sel); selRef.current = sel;
  const threads = useQuery({ queryKey: ["admin-support"], queryFn: async () => (await supabase.from("support_threads").select("*").order("last_at", { ascending: false }).limit(100)).data ?? [] });
  const last = useQuery({ queryKey: ["admin-support-last", threads.data?.length, threads.dataUpdatedAt], enabled: !!threads.data?.length, queryFn: async () => {
    const rows = (await supabase.from("support_messages").select("thread_id,body,from_admin").order("id", { ascending: false }).limit(600)).data ?? [];
    const m: Record<string, { body: string; from_admin: boolean }> = {}; for (const r of rows) if (!m[r.thread_id]) m[r.thread_id] = r; return m;
  } });
  const msgs = useQuery({ queryKey: ["admin-support-msgs", sel], enabled: !!sel, queryFn: async () => (await supabase.from("support_messages").select("*").eq("thread_id", sel!).order("id").limit(300)).data ?? [] });
  useEffect(() => {
    const ch = supabase.channel(`admin-support-${Math.random().toString(36).slice(2)}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages" }, (p) => {
      const m = p.new as { from_admin?: boolean; thread_id?: string };
      if (!m.from_admin) { ping(); if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) new Notification("ARAFAT Support", { body: "New message" }); }
      threads.refetch(); if (m.thread_id === selRef.current) { msgs.refetch(); read({ data: { threadId: m.thread_id! } }).catch(() => undefined); }
    }).subscribe();
    if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => undefined);
    return () => { supabase.removeChannel(ch); };
  }, []);
  useEffect(() => {
    if (!standalone) return;
    const l = document.querySelector('link[rel="manifest"]'); const prev = l?.getAttribute("href");
    l?.setAttribute("href", "/admin-messenger.webmanifest"); document.title = "ARAFAT Messenger";
    return () => { if (prev) l?.setAttribute("href", prev); };
  }, [standalone]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs.data?.length, sel]);
  const t = threads.data?.find((x) => x.id === sel);
  const list = [...(threads.data ?? [])].sort((a, b) => +new Date(b.last_at) - +new Date(a.last_at)).filter((x) => (tab === "all" || x.admin_unread > 0) && (!q || `${x.name} ${x.phone}`.toLowerCase().includes(q.toLowerCase())));
  const unreadCount = (threads.data ?? []).filter((x) => x.admin_unread > 0).length;
  const open = (id: string, unread: number) => { setSel(id); setInfo(false); if (unread) read({ data: { threadId: id } }).then(() => threads.refetch()); };

  return (
    <section className={`glass overflow-hidden p-0 ${standalone ? "fixed inset-0 z-40 rounded-none" : sel ? "fixed inset-0 z-50 rounded-none md:static md:rounded-2xl" : ""}`}>
      <div className={`grid md:grid-cols-[300px_1fr] ${standalone || sel ? "h-[100dvh] md:h-[78vh]" : "h-[78vh] min-h-[480px]"} ${standalone ? "md:h-[100dvh]" : ""}`}>
        <aside className={`flex min-h-0 flex-col border-r border-border ${sel ? "hidden md:flex" : "flex"}`}>
          <div className="space-y-2 border-b border-border p-3">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-widest"><MessageCircle className="h-5 w-5 text-primary" />Messenger</h2>
            <label className="flex w-full min-w-0 items-center gap-2 overflow-hidden rounded-full border border-input bg-background/60 px-3 focus-within:border-primary"><Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input className="h-9 w-full min-w-0 flex-1 border-0 bg-transparent text-sm shadow-none outline-none ring-0 focus:outline-none focus:ring-0" style={{ outline: "none", boxShadow: "none" }} placeholder="Search name / phone" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button type="button" aria-label="Clear" onClick={() => setQ("")} className="shrink-0"><X className="h-4 w-4 text-muted-foreground" /></button>}</label>
            <div className="flex gap-2 text-xs">
              {(["all", "unread"] as const).map((k) => <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-full px-3 py-1 font-semibold ${tab === k ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{k === "all" ? `All ${threads.data?.length ?? 0}` : `Unread ${unreadCount}`}</button>)}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {!list.length && <p className="p-4 text-sm text-muted-foreground">No chats yet.</p>}
            {list.map((x) => (
              <button key={x.id} onClick={() => open(x.id, x.admin_unread)} className={`flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-muted/60 ${sel === x.id ? "bg-muted" : ""}`}>
                <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/15 font-bold text-primary">{initials(x.name)}
                  {x.admin_unread > 0 && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-primary" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2"><b className={`truncate text-sm ${x.admin_unread ? "" : "font-medium"}`}>{x.name}</b><span className="shrink-0 text-[10px] text-muted-foreground">{ago(x.last_at)}</span></span>
                  <span className="flex items-center justify-between gap-2"><span className={`truncate text-xs ${x.admin_unread ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{last.data?.[x.id] ? `${last.data[x.id]!.from_admin ? "You: " : ""}${last.data[x.id]!.body}` : "..."}</span>
                    {x.admin_unread > 0 && <span className="shrink-0 rounded-full bg-destructive px-2 text-[11px] font-bold text-destructive-foreground">{x.admin_unread}</span>}</span>
                </span>
              </button>
            ))}
          </div>
        </aside>
        <div className={`relative min-h-0 min-w-0 flex-col ${sel ? "flex" : "hidden md:flex"}`}>
          {!t ? <div className="grid flex-1 place-items-center text-sm text-muted-foreground">Select a chat</div> : <>
            <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border p-3">
              <button className="md:hidden" aria-label="Back" onClick={() => setSel(null)}><ArrowLeft className="h-5 w-5" /></button>
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/15 font-bold text-primary">{initials(t.name)}</span>
                <p className="truncate font-bold">{t.name}</p>
              </div>
              <button aria-label="User info" onClick={() => setInfo((v) => !v)} className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border ${info ? "bg-primary text-primary-foreground" : "bg-background/60 text-primary"}`}><Info className="h-5 w-5" /></button>
            </header>
            {info && (
              <div className="absolute inset-x-0 bottom-0 top-[65px] z-10 space-y-3 overflow-y-auto bg-background p-3 text-xs">
                <div className="flex items-center justify-between"><b className="text-sm">User info</b><button aria-label="Close" onClick={() => setInfo(false)}><X className="h-5 w-5" /></button></div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">Account</p>
                <ChatUserCard userId={t.user_id} />
                <DeviceDetails device={t.device} phone={t.phone} ip={t.ip} last={ago(t.last_at)} />
              </div>
            )}
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
              {msgs.data?.map((m) => (
                <div key={m.id} className={`flex ${m.from_admin ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[78%] rounded-2xl px-3 py-2 text-sm shadow-sm ${m.from_admin ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-muted"}`}>
                    {m.image_url && <button type="button" onClick={() => setZoom(m.image_url)} className="mb-1 block"><img loading="lazy" decoding="async" src={m.image_url} alt="Photo" className="max-h-60 rounded-xl object-cover" /></button>}
                    {!(m.image_url && m.body === "[Photo]") && <p className="whitespace-pre-wrap break-words">{m.body}</p>}<p className="mt-0.5 text-right text-[9px] opacity-70">{time(m.created_at)}</p>
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>
            <form className="flex min-w-0 items-center gap-2 border-t border-border p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]" onSubmit={async (e) => {
              e.preventDefault(); if ((!text.trim() && !img) || busy) return; setBusy(true);
              try { await reply({ data: { threadId: t.id, body: text, imageUrl: img ?? undefined } }); setText(""); setImg(null); msgs.refetch(); threads.refetch(); } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
            }}>
              {img && <span className="absolute bottom-16 left-3 z-10 rounded-xl border border-border bg-background p-1 shadow-lg"><img loading="lazy" decoding="async" src={img} alt="Preview" className="h-20 rounded-lg" /><button type="button" aria-label="Remove photo" onClick={() => setImg(null)} className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-destructive text-destructive-foreground"><X className="h-3.5 w-3.5" /></button></span>}
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { setImg(await compressImage(f)); } catch { toast.error("Could not read photo"); } }} />
              <button type="button" aria-label="Send photo" onClick={() => fileRef.current?.click()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border text-primary"><ImagePlus className="h-5 w-5" /></button>
              <input className="h-11 min-w-0 flex-1 rounded-full border border-input bg-background/60 px-4 text-sm outline-none" placeholder="Aa" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
              <SendFxButton busy={busy} />
            </form>
            {zoom && <button type="button" aria-label="Close photo" onClick={() => setZoom(null)} className="fixed inset-0 z-[60] grid place-items-center bg-background/90 p-4"><img loading="lazy" decoding="async" src={zoom} alt="Photo" className="max-h-full max-w-full rounded-xl" /></button>}
          </>}
        </div>
      </div>
    </section>
  );
}
