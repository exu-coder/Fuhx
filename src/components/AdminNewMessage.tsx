import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Search, Send, MessageSquarePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { searchUsers } from "@/lib/admin-tools.functions";
import { adminMessageUser } from "@/lib/support.functions";

const field = "h-10 w-full min-w-0 rounded-lg border border-input bg-background/60 px-3 text-sm outline-none focus:border-primary";

/** Message any user, found by Support PIN, Gmail, name, phone, Player UID, Telegram ID or Chat ID. */
export function AdminNewMessage() {
  const find = useServerFn(searchUsers), sendFn = useServerFn(adminMessageUser);
  const qc = useQueryClient();
  const [q, setQ] = useState(""); const [term, setTerm] = useState("");
  const [pick, setPick] = useState<{ id: string; name: string; pin: string; email: string } | null>(null);
  const [text, setText] = useState("");
  const users = useQuery({ queryKey: ["admin-msg-find", term], enabled: term.length > 0, queryFn: () => find({ data: { q: term } }) });
  const send = useMutation({
    mutationFn: () => sendFn({ data: { userId: pick!.id, body: text } }),
    onSuccess: () => { toast.success("মেসেজ পাঠানো হয়েছে"); setText(""); qc.invalidateQueries({ queryKey: ["admin-support"] }); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <section className="glass space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-widest"><MessageSquarePlus className="h-5 w-5 text-primary" />যেকোনো user-কে মেসেজ</h2>
      {!pick ? <>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setTerm(q.trim()); }}>
          <input aria-label="Find user" className={field} placeholder="Support PIN, Gmail, নাম, ফোন, Player UID, Telegram ID" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button type="submit" disabled={!q.trim()}><Search /> খুঁজুন</Button>
        </form>
        {users.isFetching && <p className="text-xs text-muted-foreground">খোঁজা হচ্ছে…</p>}
        {term && users.data && users.data.length === 0 && <p className="text-xs text-muted-foreground">কাউকে পাওয়া যায়নি</p>}
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {users.data?.map((u) => (
            <button key={u.id} type="button" onClick={() => setPick({ id: u.id, name: u.display_name || "User", pin: u.support_pin, email: u.email })}
              className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-muted">
              <span className="min-w-0"><b className="block truncate">{u.display_name || "User"}</b><span className="block truncate text-xs text-muted-foreground">{u.email} · PIN {u.support_pin}</span></span>
              <span className="shrink-0 text-xs font-semibold text-primary">বেছে নিন</span>
            </button>
          ))}
        </div>
      </> : <>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
          <span className="min-w-0"><b className="block truncate">{pick.name}</b><span className="block truncate text-xs text-muted-foreground">{pick.email} · PIN {pick.pin}</span></span>
          <button type="button" aria-label="Change user" onClick={() => setPick(null)}><X className="h-4 w-4" /></button>
        </div>
        <textarea aria-label="Message" className={field + " h-24 py-2"} maxLength={1000} placeholder="মেসেজ লিখুন — user সাইটে ঢুকলেই উপরে নোটিস দেখবে" value={text} onChange={(e) => setText(e.target.value)} />
        <Button disabled={!text.trim() || send.isPending} onClick={() => send.mutate()}><Send /> পাঠান</Button>
      </>}
    </section>
  );
}
