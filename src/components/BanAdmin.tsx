import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Ban, ShieldCheck, UserRound, Wallet, Plus, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminChatUser, getBanRedirect, saveBanRedirect } from "@/lib/ban.functions";
import { setBanned, adjustBalance } from "@/lib/admin-tools.functions";

const when = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" });

/** Live chat customer card with one-click ban and balance edit. */
export function ChatUserCard({ userId }: { userId: string }) {
  const get = useServerFn(adminChatUser), ban = useServerFn(setBanned), adjust = useServerFn(adjustBalance);
  const q = useQuery({ queryKey: ["admin-chat-user", userId], queryFn: () => get({ data: { userId } }) });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [amt, setAmt] = useState("");
  const [target, setTarget] = useState<"main" | "bonus">("main");
  const u = q.data;
  if (!u) return <p className="text-xs text-muted-foreground">{q.isLoading ? "Loading user..." : "User not found"}</p>;
  async function toggle() {
    if (!u) return;
    if (!u.banned && !window.confirm(`Ban ${u.display_name || "this user"} permanently? All their browsers get locked.`)) return;
    setBusy(true);
    try { await ban({ data: { userId: u.id, banned: !u.banned } }); toast.success(u.banned ? "User unbanned" : "User banned"); await q.refetch(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function change(sign: 1 | -1, value = Number(amt)) {
    if (!u || !(value > 0)) { toast.error("Amount likhun"); return; }
    setBusy(true);
    try {
      const r = await adjust({ data: { userId: u.id, amount: sign * value, reason: "Support chat adjustment", target } });
      toast.success(`${sign > 0 ? "Added" : "Removed"} ৳${value} ${target === "bonus" ? "Bonus" : "Main"} · New ৳${r.balance.toFixed(2)}`); setAmt(""); await q.refetch();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-3">
      <div className="flex flex-wrap items-center gap-3">
        {u.avatar_url ? <img loading="lazy" decoding="async" src={u.avatar_url} alt="" className="h-14 w-14 rounded-full object-cover" /> : <span className="flex h-14 w-14 items-center justify-center rounded-full bg-muted"><UserRound /></span>}
        <div className="min-w-0 flex-1 text-xs">
          <p className="text-sm font-bold">{u.display_name || "Player"} {u.banned && <span className="ml-1 rounded bg-destructive px-1.5 text-destructive-foreground">BANNED</span>}</p>
          <p className="break-all text-muted-foreground">{u.email ?? u.phone ?? "-"}{u.telegram_id ? ` · Telegram ${u.telegram_id}` : ""}</p>
          <p>PIN <b className="font-mono">{u.support_pin}</b> · Balance <b>৳{u.balance.toFixed(2)}</b> · Orders <b>{u.orders}</b></p>
          <p className="text-muted-foreground">Joined {when(u.created_at)}</p>
        </div>
        <div className="flex flex-col gap-2">
          <Button size="sm" disabled={busy} variant={u.banned ? "outline" : "destructive"} onClick={toggle}>
            {u.banned ? <><ShieldCheck /> Unban</> : <><Ban /> Ban</>}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setOpen((v) => !v)}><Wallet /> Edit Balance</Button>
        </div>
      </div>
      {open && (
        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Balance type">
            {([["main", "Main balance"], ["bonus", "Bonus balance"]] as const).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={target === k} onClick={() => setTarget(k)}
                className={`rounded-lg border px-2 py-1.5 text-xs font-semibold ${target === k ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60"}`}>{l}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[10, 50, 100, 500].map((v) => <Button key={`p${v}`} size="sm" variant="outline" disabled={busy} onClick={() => change(1, v)}><Plus /> ৳{v}</Button>)}
            {[10, 50, 100].map((v) => <Button key={`m${v}`} size="sm" variant="outline" disabled={busy} onClick={() => change(-1, v)}><Minus /> ৳{v}</Button>)}
          </div>
          <div className="flex gap-2">
            <input inputMode="decimal" className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background/60 px-3 text-sm outline-none" placeholder="Custom amount ৳" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ""))} />
            <Button disabled={busy} onClick={() => change(1)}><Plus /> Add</Button>
            <Button disabled={busy} variant="destructive" onClick={() => change(-1)}><Minus /> Remove</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Where banned visitors are sent after the warning screen. */
export function BanRedirectEditor() {
  const get = useServerFn(getBanRedirect), save = useServerFn(saveBanRedirect);
  const q = useQuery({ queryKey: ["ban-redirect"], queryFn: () => get() });
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) setUrl(q.data.url); }, [q.data]);
  return (
    <section className="glass space-y-3 p-5">
      <h2 className="font-display text-lg font-bold uppercase tracking-widest">Banned User Redirect</h2>
      <p className="text-sm text-muted-foreground">Banned users see the warning, hear the sound, then move to this link 7 seconds after they tap.</p>
      <form className="flex flex-wrap gap-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try { await save({ data: { url } }); toast.success("Redirect link saved"); q.refetch(); } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
      }}>
        <input className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-background/60 px-3 text-sm outline-none" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." maxLength={300} />
        <Button type="submit" disabled={busy}>Save</Button>
      </form>
    </section>
  );
}
