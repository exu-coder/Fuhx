import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Zap, Target, RotateCcw, ChevronLeft, ChevronRight, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { forceLike, resetTodayLikes, forceTransferApi, getMaintenance, setMaintenance, getLikeQueue, resolveLikeQueue } from "@/lib/admin-tools.functions";

const H = ({ children }: { children: React.ReactNode }) => <h2 className="font-display text-lg font-bold uppercase tracking-widest">{children}</h2>;

/** Membership / API / System danger controls from the V5 admin spec. */
export function LikeControls() {
  const qc = useQueryClient();
  const force = useServerFn(forceLike), reset = useServerFn(resetTodayLikes), transfer = useServerFn(forceTransferApi);
  const queue = useServerFn(getLikeQueue), resolve = useServerFn(resolveLikeQueue);
  const { data: jobs = [] } = useQuery({ queryKey: ['admin-like-queue'], queryFn: () => queue(), refetchInterval: 10000 });
  const blocked = jobs.filter(j => j.status === 'uncertain' || (j.status === 'calling' && j.started_at && Date.now() - Date.parse(j.started_at) >= 120000));
  const m = useMutation({
    mutationFn: async (f: () => Promise<{ message: string }>) => f(),
    onSuccess: (r) => { toast.success(r.message); qc.invalidateQueries(); },
    onError: (e) => toast.error(e.message),
  });
  async function doReset() {
    const pre = await reset({ data: { confirm: false } });
    if (window.confirm(`${pre.count} packages already got today's likes. Unlock them so today's likes can be sent again?`))
      m.mutate(() => reset({ data: { confirm: true } }));
  }
  return (
    <section className="glass space-y-3 p-5">
      <H>Auto Like Control</H>
      <p className="text-sm text-muted-foreground">Force Like queues active packages (up to 40 per press). No fixed gap.</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={m.isPending} onClick={() => window.confirm("Send likes to all active packages now?") && m.mutate(() => force({ data: { mode: "all" } }))}><Zap /> Force Like</Button>
        <Button variant="secondary" disabled={m.isPending} onClick={() => m.mutate(() => force({ data: { mode: "missed" } }))}><Target /> Missed Only (আজকে যাদের যায় নাই)</Button>
        <Button variant="destructive" disabled={m.isPending} onClick={doReset}><RotateCcw /> Reset Today Likes</Button>
      </div>
      <H>Active API pair</H>
      {blocked.map(j => <div key={j.id} className="space-y-2 border border-destructive p-3 text-sm">
        <p>Delivery needs verification · UID {j.uid} · requested {j.requested}</p>
        <Button variant="outline" disabled={m.isPending} onClick={() => {
          const value = window.prompt(`Verify UID ${j.uid} with the provider first. How many likes were delivered?`);
          if (value === null || !/^\d+$/.test(value)) return;
          const delivered = Number(value);
          if (delivered > j.requested) return;
          if (window.confirm(`Confirm ${delivered} delivered. This settles payment and resumes the queue without sending again.`))
            m.mutate(() => resolve({ data: { id: j.id, delivered } }));
        }}><Target /> Verify delivery</Button>
      </div>)}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={m.isPending} onClick={() => m.mutate(() => transfer({ data: { dir: -1 } }))}><ChevronLeft /> Previous pair</Button>
        <Button variant="outline" disabled={m.isPending} onClick={() => m.mutate(() => transfer({ data: { dir: 1 } }))}>Next pair <ChevronRight /></Button>
      </div>
      {m.isPending && <p className="text-sm text-muted-foreground">Working... this can take a few minutes.</p>}
    </section>
  );
}

export function MaintenanceSwitch() {
  const get = useServerFn(getMaintenance), set = useServerFn(setMaintenance);
  const { data, refetch } = useQuery({ queryKey: ["maintenance"], queryFn: () => get() });
  const [msg, setMsg] = useState("");
  useEffect(() => { if (data) setMsg(data.message); }, [data]);
  const m = useMutation({
    mutationFn: (on: boolean) => set({ data: { on, message: msg } }),
    onSuccess: (_r, on) => { toast.success(on ? "Maintenance ON — new orders blocked" : "Maintenance OFF"); refetch(); },
    onError: (e) => toast.error(e.message),
  });
  const on = data?.on ?? false;
  return (
    <section className="glass space-y-3 p-5">
      <H>Maintenance Mode</H>
      <p className="text-sm text-muted-foreground">{on ? "ON — customers cannot place new orders" : "OFF — orders work normally"}</p>
      <input className="h-10 w-full rounded-lg border border-input bg-background/60 px-3 text-sm outline-none focus:border-primary" placeholder="Message for customers" value={msg} onChange={(e) => setMsg(e.target.value)} />
      <Button disabled={m.isPending} variant={on ? "default" : "destructive"} onClick={() => m.mutate(!on)}><Wrench /> {on ? "Turn OFF" : "Turn ON"}</Button>
    </section>
  );
}
