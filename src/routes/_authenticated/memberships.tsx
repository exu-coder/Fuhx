import { PageSkeleton } from "@/components/PageSkeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Crown, Lock, CheckCircle2, ChevronDown, CalendarClock, Zap, Clock } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n";
import logo from "@/assets/arafat-logo.webp";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { renderReceipt } from "@/lib/receipt-canvas";

const subsQuery = queryOptions({
  queryKey: ["my-memberships"],
  queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return [];
    const { data, error } = await supabase.from("auto_like_subscriptions").select("*").eq("user_id", u.user.id).order("created_at", { ascending: false });
    if (error) throw error;
    // Orders merged into a running package on the same UID are shown inside that package.
    return (data ?? []).filter((s) => s.status !== "merged");
  },
});
type Sub = Awaited<ReturnType<NonNullable<typeof subsQuery.queryFn>>>[number];
/** Line position on the UID for my own running packages (likes counts only, never other buyers' details). */
const queueQuery = queryOptions({
  queryKey: ["my-uid-queue"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("my_uid_queue");
    if (error) return {};
    return Object.fromEntries((data ?? []).map((q) => [q.sub_id, q]));
  },
});

export const Route = createFileRoute("/_authenticated/memberships")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Like Memberships — ARAFAT SHOP" },
      { name: "description", content: "Track your Free Fire auto-like memberships and every daily delivery batch." },
      { property: "og:title", content: "Like Memberships — ARAFAT SHOP" },
      { property: "og:description", content: "Daily like delivery logs for your ARAFAT SHOP memberships." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(subsQuery),
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => <PageSkeleton variant="memberships" />,
  errorComponent: () => <p>Memberships could not load. Please refresh.</p>,
  notFoundComponent: () => <p>Not found.</p>,
  component: Memberships,
});

const dt = (v: string) => new Date(v).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });

function Memberships() {
  const { data } = useSuspenseQuery(subsQuery);
  const t = useT();
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-gold">{t("codes.eyebrow")}</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl text-metal">{t("codes.title")}</h1>
      </div>
      {!data.length ? <Locked /> : data.map((s) => <MemberCard key={s.id} s={s} />)}
    </div>
  );
}

function Locked() {
  const t = useT();
  return (
    <section className="mem-locked">
      <div className="mx3-stage mx-auto" aria-hidden>
        <span className="mx3-aura" />
        {[0,1,2,3,4,5].map((i) => <span key={i} className={`mx3-spark s${i}`} />)}
        <div className="ax-phone mx3-phone">
          <span className="ax-notch" />
          <img src={logo} alt="" className="ax-avatar" />
          <span className="ax-line" /><span className="ax-line short" />
          <span className="ax-shield"><Lock className="h-4 w-4" /></span>
          <span className="mx3-glass" />
        </div>
        <span className="mx3-floor" />
      </div>
      <h2 className="mt-6 text-center font-display text-xl font-bold">{t("mem.lockedTitle")}</h2>
      <p className="mx-auto mt-2 max-w-xs text-center text-sm leading-relaxed text-muted-foreground">{t("mem.lockedBody")}</p>
      <Link to="/" className="mem-cta mx3-cta mx-auto mt-5"><Crown className="h-4 w-4" />{t("mem.browse")}</Link>
    </section>
  );
}

function MemberCard({ s }: { s: Sub }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { data: queue } = useQuery(queueQuery);
  const q = queue?.[s.id];
  const sent = s.likes_total - s.likes_left - (s.remainder_likes ?? 0);
  const done = s.status !== "active" && s.status !== "paused";
  const pct = s.likes_total ? Math.min(100, ((s.likes_total - s.likes_left) / s.likes_total) * 100) : 0;
  const waitingInLine = !done && !!q && !q.is_head;
  const state = done ? t("mem.done") : waitingInLine ? t("mem.queued") : s.last_status === "sent" ? t("orders.sent") : s.last_status === "failed" ? t("orders.retrying") : t("orders.waiting");
  return (
    <article className={`mem-card ${done ? "is-done" : ""}`}>
      <span className="mem-sheen" aria-hidden />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate font-display text-base font-bold"><Crown className="h-4 w-4 shrink-0 text-gold" />{s.package_name}</p>
          <p className="mt-0.5 font-mono text-xs tracking-wide text-muted-foreground">UID {s.player_uid}{s.nickname ? ` · ${s.nickname}` : ""}</p>
        </div>
        <span className={`mem-pill ${done ? "is-done" : ""}`}>{done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <span className="ax-dot" />}{state}</span>
      </div>
      <div className="mt-4 flex items-baseline justify-between font-mono">
        <span className="text-2xl font-bold tabular-nums">{sent.toLocaleString()}<span className="text-sm font-medium text-muted-foreground"> / {s.likes_total.toLocaleString()}</span></span>
        <span className="text-xs font-bold tabular-nums text-primary">{pct.toFixed(1)}%</span>
      </div>
      <div className="mem-bar"><div style={{ width: `${Math.max(pct, 2)}%` }} /></div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />{dt(s.created_at)}</span>
        {!done && <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{s.likes_left.toLocaleString()} {t("mem.left")}</span>}
      </div>
      {!done && q && (q.ahead_likes > 0 || q.behind_likes > 0) && (
        <div className="mt-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed">
          {q.ahead_likes > 0 && <p>{t("mem.queueAhead", { n: q.ahead_likes.toLocaleString() })}</p>}
          {q.behind_likes > 0 && <p>{t("mem.queueBehind", { n: q.behind_likes.toLocaleString() })}</p>}
          <p className="mt-1 font-semibold">{t("mem.queueTotal", { n: (q.ahead_likes + s.likes_left + q.behind_likes).toLocaleString() })}</p>
        </div>
      )}
      {done && <Receipt s={s} sent={sent} />}
      <button type="button" onClick={() => setOpen(!open)} className="mem-toggle" aria-expanded={open}>
        {open ? t("mem.hide") : t("mem.details")}<ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <Logs s={s} done={done} />}
    </article>
  );
}

function Logs({ s, done }: { s: Sub; done: boolean }) {
  const t = useT();
  const { data = [], isLoading } = useQuery({
    queryKey: ["membership-runs", s.id],
    queryFn: async () => (await supabase.from("auto_like_runs").select("id,run_date,requested,delivered,source,created_at").eq("subscription_id", s.id).order("created_at", { ascending: true })).data ?? [],
  });
  const label = (src: string) => src === "merge" ? t("mem.merged") : src === "first" ? t("mem.first") : src === "retry" ? t("mem.retry") : src === "manual" ? t("mem.manual") : t("mem.daily");
  return (
    <ol className="mem-timeline">
      <li><span className="mem-node"><Crown className="h-3 w-3" /></span><div><b>{t("mem.ordered")}</b><small>{dt(s.created_at)}</small></div></li>
      {isLoading && [0, 1].map((i) => <li key={i} aria-busy="true"><span className="mem-node" /><div className="w-full space-y-1.5"><div className="sk h-3.5 w-2/5 rounded-full" /><div className="sk h-3 w-3/5 rounded-full" /></div></li>)}
      {!isLoading && !data.length && <li><span className="mem-node" /><div><small>{t("mem.noRuns")}</small></div></li>}
      {data.map((r, i) => (
        <li key={r.id}>
          <span className={`mem-node ${r.source === "merge" || r.delivered > 0 ? "ok" : "bad"}`}>{r.source === "merge" ? <Crown className="h-3 w-3" /> : <Zap className="h-3 w-3" />}</span>
          <div className="flex-1">
            <b>#{i + 1} · {label(r.source)}</b><small>{dt(r.created_at)}</small>
          </div>
          {r.source === "merge"
            ? <span className="font-mono text-sm font-bold tabular-nums text-primary">+{r.requested} {t("mem.likes")}</span>
            : <span className={`font-mono text-sm font-bold tabular-nums ${r.delivered > 0 ? "text-success" : "text-destructive"}`}>+{r.delivered} {t("mem.likes")}</span>}
        </li>
      ))}
      {!done && <li><span className="mem-node" /><div><small>{t("mem.next")}</small></div></li>}
    </ol>
  );
}

function Receipt({ s, sent }: { s: Sub; sent: number }) {
  const t = useT();
  const finished = s.remainder_at ?? s.last_sent_at ?? s.created_at;
  const rows: [string, string][] = [
    [t("mem.total"), s.likes_total.toLocaleString()],
    [t("mem.sent"), sent.toLocaleString()],
    [t("mem.paid"), `৳${Number(s.order_price).toFixed(2)}`],
    ...(Number(s.remainder_refund) > 0 ? [[t("mem.refund"), `৳${Number(s.remainder_refund).toFixed(2)}`] as [string, string]] : []),
    [t("mem.finished"), dt(finished)],
  ];
  return (
    <div className="mem-receipt">
      <p className="flex items-center justify-between font-display text-sm font-bold"><span>{t("mem.receipt")}</span><span className="mem-stamp">{t("mem.done")}</span></p>
      <p className="mt-1 text-xs text-muted-foreground">{t("mem.expired")}</p>
      <dl className="mt-3 space-y-1.5 text-sm">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-dashed border-border pb-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="font-mono font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      <AnimatedDownloadButton className="mt-3 w-full" label={t("mem.download")} filename={`arafat-membership-${s.order_id ?? s.id}.png`}
        make={() => renderReceipt({ title: "Like Membership Receipt", ref: `ORDER #${s.order_id ?? "-"}`, date: dt(finished), status: "completed", total: `Tk ${Number(s.order_price).toFixed(2)}`,
          rows: [["Package", s.package_name], ["Player UID", s.player_uid], ["Total likes", String(s.likes_total)], ["Likes sent", String(sent)], ...(Number(s.remainder_refund) > 0 ? [["Refunded", `Tk ${Number(s.remainder_refund).toFixed(2)}`] as [string, string]] : [])] })} />
    </div>
  );
}
