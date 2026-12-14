import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, Search, Link2, MessagesSquare } from "lucide-react";
import { adminAllChats, adminChatMessages } from "@/lib/chat.functions";

const when = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });
const tone: Record<string, string> = { accepted: "bg-success/15 text-success", pending: "bg-primary/15 text-primary", revoked: "bg-destructive/15 text-destructive", declined: "bg-muted text-muted-foreground" };
type P = { id: string; name: string; avatar: string | null; chat_id: string | null };
const Av = ({ p }: { p: P }) => p.avatar ? <img loading="lazy" decoding="async" src={p.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
  : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{p.name.charAt(0).toUpperCase()}</span>;

export function ChatMonitor() {
  const list = useServerFn(adminAllChats), read = useServerFn(adminChatMessages);
  const [q, setQ] = useState(""); const [sel, setSel] = useState<string | null>(null);
  const chats = useQuery({ queryKey: ["admin-dm"], queryFn: () => list(), refetchInterval: 15000 });
  const msgs = useQuery({ queryKey: ["admin-dm-msgs", sel], enabled: !!sel, queryFn: () => read({ data: { id: sel! } }), refetchInterval: 8000 });
  const rows = (chats.data ?? []).filter((c) => !q || [c.a.name, c.b.name, c.a.chat_id, c.b.chat_id].some((s) => s?.toLowerCase().includes(q.toLowerCase())));
  const c = chats.data?.find((x) => x.id === sel);
  const stats = { total: chats.data?.length ?? 0, live: chats.data?.filter((x) => x.status === "accepted").length ?? 0, msgs: chats.data?.reduce((s, x) => s + x.count, 0) ?? 0 };
  return (
    <section className="glass space-y-3 p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-widest"><Eye className="h-5 w-5 text-primary" /> Chat Monitor</h2>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[["Connections", stats.total], ["Active", stats.live], ["Messages", stats.msgs]].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-border bg-background/50 p-2"><p className="text-xl font-extrabold">{v}</p><p className="text-[10px] uppercase text-muted-foreground">{l}</p></div>
        ))}
      </div>
      <label className="flex h-10 items-center gap-2 rounded-lg border border-input bg-background/60 px-3"><Search className="h-4 w-4 text-muted-foreground" />
        <input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Search name or Chat ID" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {!rows.length && <p className="text-sm text-muted-foreground">No user chats yet.</p>}
      <div className="max-h-72 space-y-1 overflow-y-auto">
        {rows.map((x) => (
          <button key={x.id} onClick={() => setSel(x.id)} className={`flex w-full items-center gap-2 rounded-lg border p-2 text-left text-sm ${sel === x.id ? "border-primary bg-primary/5" : "border-border"}`}>
            <Av p={x.a} /><Link2 className="h-3.5 w-3.5 text-muted-foreground" /><Av p={x.b} />
            <span className="min-w-0 flex-1 truncate"><b>{x.a.name}</b> ↔ <b>{x.b.name}</b></span>
            <span className="text-[10px] text-muted-foreground">{x.count}</span>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${tone[x.status] ?? ""}`}>{x.status}</span>
          </button>
        ))}
      </div>
      {c && (
        <div className="space-y-2 rounded-xl border border-border p-3">
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            {[c.a, c.b].map((p, i) => (
              <div key={p.id} className="flex items-center gap-2 rounded-lg bg-muted/50 p-2"><Av p={p} />
                <div className="min-w-0"><p className="truncate font-bold">{p.name} {i === 0 && <span className="font-normal text-muted-foreground">(requester)</span>}</p>
                  <p className="truncate font-mono text-muted-foreground">{p.chat_id}</p></div></div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">Since {when(c.created_at)} · last activity {when(c.last_at)}</p>
          <div className="max-h-96 space-y-2 overflow-y-auto">
            {!msgs.data?.length && <p className="flex items-center gap-1 text-xs text-muted-foreground"><MessagesSquare className="h-3.5 w-3.5" /> No messages.</p>}
            {msgs.data?.map((m) => {
              const left = m.sender === c.a.id; const p = left ? c.a : c.b;
              return (
                <div key={m.id} className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${left ? "bg-muted" : "ml-auto bg-primary/15"}`}>
                  <p className="text-[10px] font-bold text-primary">{p.name}</p>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p><p className="text-[9px] opacity-70">{when(m.created_at)}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
