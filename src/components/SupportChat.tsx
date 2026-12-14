import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Headset, X, Send, Clock, ArrowLeft, UserPlus, Check, Unlink, MessagesSquare, BadgeCheck } from "lucide-react";
import { SendFxButton } from "@/components/SendFxButton";
import { toast } from "sonner";
import { banCheck } from "@/lib/device";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { isSupportOpen } from "@/lib/rules";
import { liveDevice } from "@/lib/live-device";
import { startSupport, sendSupport, markSupportRead } from "@/lib/support.functions";
import { addChat, respondChat, revokeChat, sendDirect, myChats } from "@/lib/chat.functions";
import adminLogo from "@/assets/arafat-admin.webp";
import { useT } from "@/i18n";

type Msg = { id: number; mine: boolean; body: string; created_at: string; image?: string | null };
type View = "menu" | "support" | "chats" | { conn: string; name: string; avatar: string | null };
const field = "h-10 w-full min-w-0 rounded-xl border border-input bg-background/70 px-3 text-sm outline-none focus:border-primary";
const time = (d: string) => new Date(d).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit" });
const TELEGRAM = "https://t.me/arafat_contact";

function AdminBadge({ size = 36 }: { size?: number }) {
  return <img loading="lazy" decoding="async" src={adminLogo} alt="ARAFAT" width={size} height={size} className="shrink-0 rounded-full object-cover ring-2 ring-primary/60" style={{ width: size, height: size }} />;
}
function Avatar({ src, name, size = 36 }: { src: string | null; name: string; size?: number }) {
  return src ? <img loading="lazy" decoding="async" src={src} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
    : <span className="flex shrink-0 items-center justify-center rounded-full bg-primary/15 font-bold text-primary" style={{ width: size, height: size }}>{name.charAt(0).toUpperCase()}</span>;
}

export function SupportChat() {
  const { user } = useAuth();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("menu");
  const [online, setOnline] = useState(true);
  useEffect(() => { const f = () => setOnline(isSupportOpen()); f(); const i = setInterval(f, 60000); return () => clearInterval(i); }, []);
  const qc = useQueryClient();
  const thread = useQuery({
    queryKey: ["support-thread", user?.id], enabled: !!user,
    queryFn: async () => (await supabase.from("support_threads").select("id,user_unread").eq("user_id", user!.id).maybeSingle()).data,
  });
  const listFn = useServerFn(myChats);
  const chats = useQuery({ queryKey: ["my-chats", user?.id], enabled: !!user, queryFn: () => listFn() });
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`support-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "support_messages", filter: `user_id=eq.${user.id}` }, () => {
        qc.invalidateQueries({ queryKey: ["support-msgs"] }); qc.invalidateQueries({ queryKey: ["support-thread"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_connections" }, () => qc.invalidateQueries({ queryKey: ["my-chats"] }))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, () => qc.invalidateQueries({ queryKey: ["dm"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, qc]);
  if (!user) return null;
  const unread = thread.data?.user_unread ?? 0;
  const requests = (chats.data ?? []).filter((c) => c.status === "pending" && c.incoming).length;
  const badge = unread + requests;
  return (
    <>
      {unread > 0 && !(open && view === "support") && (
        <button type="button" onClick={() => { setOpen(true); setView("support"); }}
          className="fixed inset-x-3 z-50 mx-auto grid max-w-md grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-primary/40 bg-card/95 px-3 py-2.5 text-left shadow-xl backdrop-blur top-[calc(0.5rem+env(safe-area-inset-top))]">
          <AdminBadge size={34} />
          <span className="min-w-0"><b className="block truncate text-sm">{t("msg.banner")}</b><span className="block truncate text-xs text-muted-foreground">ARAFAT SHOP · {unread}</span></span>
          <span className="shrink-0 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">{t("msg.open")}</span>
        </button>
      )}
      <button aria-label="Customer care" onClick={() => { setOpen((o) => !o); setView("menu"); }}
        className="fixed right-3 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-blood text-primary-foreground glow shadow-lg transition-transform active:scale-90 bottom-[calc(5.25rem+env(safe-area-inset-bottom))]">
        {open ? <X className="h-5 w-5" /> : <Headset className="h-5 w-5" />}
        <span className={`absolute right-0.5 top-0.5 h-3 w-3 rounded-full ring-2 ring-background ${online ? "bg-success" : "bg-muted-foreground"}`} />
        {badge > 0 && !open && <span className="absolute -left-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-[10px] font-bold leading-5 text-destructive-foreground">{badge}</span>}
      </button>
      {open && (
        <div className="glass care-pop fixed right-3 z-40 flex max-h-[min(72vh,540px)] w-[min(92vw,360px)] flex-col overflow-hidden bottom-[calc(8.75rem+env(safe-area-inset-bottom))]">
          {view === "menu" && <Menu online={online} unread={unread} requests={requests} go={setView} />}
          {view === "support" && <SupportView online={online} tid={thread.data?.id} unread={unread} onBack={() => setView("menu")} refetch={() => thread.refetch()} />}
          {view === "chats" && <ChatList chats={chats.data ?? []} refetch={() => chats.refetch()} onBack={() => setView("menu")} open={(c) => setView(c)} />}
          {typeof view === "object" && <DirectChat me={user.id} conn={view} onBack={() => { setView("chats"); chats.refetch(); }} />}
        </div>
      )}
    </>
  );
}

function Header({ title, sub, onBack, icon }: { title: string; sub?: string; onBack?: () => void; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-border p-3">
      {onBack && <button aria-label="Back" onClick={onBack} className="rounded-full p-1 hover:bg-muted"><ArrowLeft className="h-4 w-4" /></button>}
      {icon}
      <div className="min-w-0 flex-1"><p className="flex items-center gap-1 truncate text-sm font-bold">{title}</p>
        {sub && <p className="truncate text-[11px] text-muted-foreground">{sub}</p>}</div>
    </div>
  );
}

function Menu({ online, unread, requests, go }: { online: boolean; unread: number; requests: number; go: (v: View) => void }) {
  const card = "flex w-full items-center gap-3 rounded-2xl border border-border bg-background/60 p-3 text-left transition active:scale-[.98] hover:border-primary";
  return (
    <>
      <Header title="Customer Care" sub="How can we help you?" icon={<AdminBadge />} />
      <div className="space-y-2 p-3">
        <button className={card} onClick={() => go("support")}>
          <AdminBadge size={40} />
          <span className="min-w-0 flex-1"><b className="flex items-center gap-1 text-sm">Direct Contact <BadgeCheck className="h-3.5 w-3.5 text-primary" /></b>
            <span className="block text-[11px] text-muted-foreground">{online ? "Chat live with ARAFAT · Online" : "Offline · 8:00 AM – 12:00 AM"}</span></span>
          {unread > 0 && <span className="rounded-full bg-destructive px-2 text-xs text-destructive-foreground">{unread}</span>}
        </button>
        <a className={card} href={TELEGRAM} target="_blank" rel="noreferrer">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[oklch(0.62_0.15_235)] text-primary-foreground"><Send className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="text-sm">Telegram Support</b><span className="block text-[11px] text-muted-foreground">@arafat_contact · anytime</span></span>
        </a>
        <button className={card} onClick={() => go("chats")}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary"><MessagesSquare className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1"><b className="text-sm">My Chats</b><span className="block text-[11px] text-muted-foreground">Talk with friends by Chat ID</span></span>
          {requests > 0 && <span className="rounded-full bg-destructive px-2 text-xs text-destructive-foreground">{requests}</span>}
        </button>
      </div>
    </>
  );
}

function SupportView({ online, tid, unread, onBack, refetch }: { online: boolean; tid: string | undefined; unread: number; onBack: () => void; refetch: () => void }) {
  const start = useServerFn(startSupport), markRead = useServerFn(markSupportRead), send = useServerFn(sendSupport);
  const started = useRef(false);
  useEffect(() => {
    if (online && !tid && !started.current) { started.current = true; liveDevice().then((device) => start({ data: { device } })).then(refetch).catch(() => toast.error("Could not start chat")); }
  }, [online, tid]);
  useEffect(() => { if (unread) markRead().then(refetch); }, [unread]);
  const msgs = useQuery({
    queryKey: ["support-msgs", tid], enabled: !!tid,
    queryFn: async () => ((await supabase.from("support_messages").select("id,from_admin,body,created_at,image_url").eq("thread_id", tid!).order("id").limit(200)).data ?? [])
      .map((m) => ({ id: m.id, mine: !m.from_admin, body: m.body, created_at: m.created_at, image: m.image_url })) as Msg[],
  });
  return (
    <>
      <Header onBack={onBack} title="ARAFAT" sub={online ? "Admin · Online now" : "Offline now"} icon={<AdminBadge />} />
      {!online ? (
        <div className="space-y-3 p-4 text-center text-sm">
          <Clock className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="font-semibold">Support is offline</p>
          <p className="text-muted-foreground">Live chat runs 8:00 AM – 12:00 AM (Bangladesh time). Message us on Telegram anytime.</p>
          <a href={TELEGRAM} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center rounded-full bg-blood px-5 font-semibold text-primary-foreground">Telegram @arafat_flex</a>
          {(msgs.data ?? []).length > 0 && (
            <div className="max-h-56 space-y-1.5 overflow-y-auto border-t border-border pt-3 text-left">
              {(msgs.data ?? []).slice(-20).map((m) => (
                <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                    {m.image && <img loading="lazy" decoding="async" src={m.image} alt="Photo" className="mb-1 max-h-48 rounded-xl object-cover" />}
                    {!(m.image && m.body === "[Photo]") && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                    <p className="mt-0.5 text-right text-[9px] opacity-70">{time(m.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <Thread msgs={msgs.data ?? []} peer={{ admin: true, name: "ARAFAT", avatar: null }} empty="Say hi — ARAFAT will reply soon."
          onSend={async (b) => { try { await send({ data: { body: b, device: await liveDevice().catch(() => undefined) } }); } catch (e) { banCheck(e); throw e; } msgs.refetch(); }} />
      )}
    </>
  );
}

type ChatRow = Awaited<ReturnType<typeof myChats>>[number];
function ChatList({ chats, refetch, onBack, open }: { chats: ChatRow[]; refetch: () => void; onBack: () => void; open: (v: View) => void }) {
  const add = useServerFn(addChat), respond = useServerFn(respondChat);
  const [adding, setAdding] = useState(false); const [code, setCode] = useState(""); const [busy, setBusy] = useState(false);
  const act = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); toast.success(ok); refetch(); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); } };
  return (
    <>
      <Header onBack={onBack} title="My Chats" sub="Private chats by Chat ID" icon={<MessagesSquare className="h-5 w-5 text-primary" />} />
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {adding ? (
          <form className="space-y-2 rounded-2xl border border-border p-3" onSubmit={(e) => { e.preventDefault(); void act(() => add({ data: { chatId: code } }), "Request sent").then(() => { setCode(""); setAdding(false); }); }}>
            <p className="text-xs text-muted-foreground">Enter your friend's 20-character Chat ID (found in My Account).</p>
            <input className={field + " font-mono uppercase tracking-wider"} placeholder="XXXXXXXXXXXXXXXXXXXX" maxLength={20} value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
            <div className="flex gap-2">
              <button type="button" onClick={() => setAdding(false)} className="h-9 flex-1 rounded-full border border-border text-sm">Cancel</button>
              <button disabled={busy || code.length !== 20} className="h-9 flex-1 rounded-full bg-blood text-sm font-semibold text-primary-foreground disabled:opacity-50">Send request</button>
            </div>
          </form>
        ) : (
          <button onClick={() => setAdding(true)} className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-blood text-sm font-semibold text-primary-foreground"><UserPlus className="h-4 w-4" /> Add Chat</button>
        )}
        {chats.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">No chats yet. Share your Chat ID with a friend.</p>}
        {chats.map((c) => (
          <div key={c.id} className="flex items-center gap-2 rounded-2xl border border-border bg-background/60 p-2">
            <Avatar src={c.peerAvatar} name={c.peerName} />
            <button disabled={c.status !== "accepted"} onClick={() => open({ conn: c.id, name: c.peerName, avatar: c.peerAvatar })} className="min-w-0 flex-1 text-left">
              <b className="block truncate text-sm">{c.peerName}</b>
              <span className="text-[11px] text-muted-foreground">{c.status === "accepted" ? "Connected · tap to chat" : c.incoming ? "Wants to chat with you" : "Request sent · waiting"}</span>
            </button>
            {c.status === "pending" && c.incoming && (<>
              <button aria-label="Accept" disabled={busy} onClick={() => act(() => respond({ data: { id: c.id, accept: true } }), "Connected")} className="rounded-full bg-success p-2 text-primary-foreground"><Check className="h-4 w-4" /></button>
              <button aria-label="Decline" disabled={busy} onClick={() => act(() => respond({ data: { id: c.id, accept: false } }), "Declined")} className="rounded-full border border-border p-2"><X className="h-4 w-4" /></button>
            </>)}
          </div>
        ))}
      </div>
    </>
  );
}

function DirectChat({ me, conn, onBack }: { me: string; conn: { conn: string; name: string; avatar: string | null }; onBack: () => void }) {
  const send = useServerFn(sendDirect), revoke = useServerFn(revokeChat);
  const msgs = useQuery({
    queryKey: ["dm", conn.conn],
    queryFn: async () => ((await supabase.from("direct_messages").select("id,sender,body,created_at").eq("connection_id", conn.conn).order("id").limit(300)).data ?? [])
      .map((m) => ({ id: m.id, mine: m.sender === me, body: m.body, created_at: m.created_at })) as Msg[],
  });
  return (
    <>
      <div className="flex items-center gap-2 border-b border-border p-3">
        <button aria-label="Back" onClick={onBack} className="rounded-full p-1 hover:bg-muted"><ArrowLeft className="h-4 w-4" /></button>
        <Avatar src={conn.avatar} name={conn.name} />
        <p className="min-w-0 flex-1 truncate text-sm font-bold">{conn.name}</p>
        <button aria-label="Revoke connection" title="Revoke connection" className="rounded-full p-2 text-destructive hover:bg-destructive/10"
          onClick={async () => { if (!window.confirm(`Disconnect from ${conn.name}? You will both need a new request to chat again.`)) return; try { await revoke({ data: { id: conn.conn } }); toast.success("Disconnected"); onBack(); } catch (e) { toast.error((e as Error).message); } }}>
          <Unlink className="h-4 w-4" />
        </button>
      </div>
      <Thread msgs={msgs.data ?? []} peer={{ admin: false, name: conn.name, avatar: conn.avatar }} empty="Say hi to your friend."
        onSend={async (b) => { try { await send({ data: { id: conn.conn, body: b } }); } catch (e) { banCheck(e); throw e; } msgs.refetch(); }} />
    </>
  );
}

function Thread({ msgs, peer, empty, onSend }: { msgs: Msg[]; peer: { admin: boolean; name: string; avatar: string | null }; empty: string; onSend: (b: string) => Promise<void> }) {
  const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [zoom, setZoom] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);
  return (
    <>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {msgs.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">{empty}</p>}
        {msgs.map((m) => m.mine ? (
          <div key={m.id} className="ml-auto max-w-[80%] rounded-2xl rounded-br-md bg-primary px-3 py-2 text-sm text-primary-foreground">
            <p className="whitespace-pre-wrap break-words">{m.body}</p><p className="mt-0.5 text-right text-[9px] opacity-70">{time(m.created_at)}</p>
          </div>
        ) : (
          <div key={m.id} className="flex max-w-[85%] items-end gap-1.5">
            {peer.admin ? <AdminBadge size={26} /> : <Avatar src={peer.avatar} name={peer.name} size={26} />}
            <div className={`rounded-2xl rounded-bl-md px-3 py-2 text-sm ${peer.admin ? "border border-primary/30 bg-gradient-to-br from-primary/15 to-muted" : "bg-muted"}`}>
              <p className="flex items-center gap-1 text-[10px] font-bold text-primary">{peer.name}{peer.admin && <BadgeCheck className="h-3 w-3" />}</p>
              {m.image && <button type="button" onClick={() => setZoom(m.image!)} className="mt-1 block"><img loading="lazy" decoding="async" src={m.image} alt="Photo" className="max-h-56 rounded-xl object-cover" /></button>}
              {!(m.image && m.body === "[Photo]") && <p className="whitespace-pre-wrap break-words">{m.body}</p>}<p className="mt-0.5 text-right text-[9px] opacity-70">{time(m.created_at)}</p>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {zoom && <button type="button" aria-label="Close photo" onClick={() => setZoom(null)} className="fixed inset-0 z-[80] grid place-items-center bg-background/90 p-4"><img loading="lazy" decoding="async" src={zoom} alt="Photo" className="max-h-full max-w-full rounded-xl" /></button>}
      <form className="flex gap-2 border-t border-border p-2" onSubmit={async (e) => {
        e.preventDefault(); const b = text.trim(); if (!b) return;
        setBusy(true);
        try { await onSend(b); setText(""); }
        catch (err) { toast.error((err as Error).message === "OFFLINE" ? "Support is offline" : "Message not sent"); }
        finally { setBusy(false); }
      }}>
        <input className={field} placeholder="Type a message" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        <SendFxButton busy={busy} />
      </form>
    </>
  );
}
