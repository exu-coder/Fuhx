import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Ban, CheckCircle2, ChevronDown, Clock, Crown, RefreshCw, Undo2, User, XCircle } from "lucide-react";
import { useT } from "@/i18n";
import { listAutoLikeToday, getAutoLikeDetail, refundAutoLikeDay, cancelAutoLike, type AutoLikeRow } from "@/lib/autolike-admin.functions";

const dt = (v: string) => new Date(v).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
const tk = (n: number) => `৳${Number(n).toFixed(2)}`;

type Filter = "all" | "delivered" | "missed";

export function AutoLikeAdmin() {
  const t = useT();
  const qc = useQueryClient();
  const listFn = useServerFn(listAutoLikeToday);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-autolike"],
    queryFn: () => listFn(),
    refetchInterval: 60_000,
  });
  const rows = useMemo(() => {
    const all = data?.rows ?? [];
    if (filter === "delivered") return all.filter((r) => r.todayState === "delivered");
    if (filter === "missed") return all.filter((r) => r.todayState === "missed");
    return all;
  }, [data, filter]);
  const counts = useMemo(() => {
    const all = data?.rows ?? [];
    return { all: all.length, delivered: all.filter((r) => r.todayState === "delivered").length, missed: all.filter((r) => r.todayState === "missed").length };
  }, [data]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin-autolike"] }); if (openId) qc.invalidateQueries({ queryKey: ["admin-autolike-detail", openId] }); };
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <Link to="/kkwoaiuayll/$" params={{ _splat: "" }} state={{ adminBtn: true } as never} className="flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-2 text-sm font-bold"><ArrowLeft className="h-4 w-4" />{t("al.back")}</Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold"><span className="text-metal">ARAFAT</span> <span className="text-primary">AUTO LIKE</span></h1>
          <p className="text-xs text-muted-foreground">{t("al.subtitle")}{data?.day ? ` · ${data.day}` : ""}</p>
        </div>
        <button type="button" onClick={() => { void refetch(); }} className="rounded-lg border border-border bg-card p-2" aria-label="Refresh"><RefreshCw className="h-4 w-4" /></button>
      </div>
      <div className="flex flex-wrap gap-2">
        {([["all", t("al.all"), counts.all], ["delivered", t("al.delivered"), counts.delivered], ["missed", t("al.missed"), counts.missed]] as [Filter, string, number][]).map(([f, label, n]) => (
          <button key={f} type="button" onClick={() => setFilter(f)}
            className={`rounded-full border px-4 py-2 text-sm font-bold ${filter === f ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}>
            {label} ({n})
          </button>
        ))}
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {isError && <p className="text-sm text-destructive">{t("al.loadFail")}</p>}
      {!isLoading && !isError && rows.length === 0 && <p className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">{t("al.empty")}</p>}
      <div className="space-y-4">
        {rows.map((r) => <AutoLikeCard key={r.id} row={r} open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)} onDone={refresh} />)}
      </div>
    </div>
  );
}

function AutoLikeCard({ row, open, onToggle, onDone }: { row: AutoLikeRow; open: boolean; onToggle: () => void; onDone: () => void }) {
  const t = useT();
  const sent = row.likes_total - row.likes_left;
  const pct = row.likes_total ? Math.min(100, (sent / row.likes_total) * 100) : 0;
  const done = row.status !== "active" && row.status !== "paused";
  const pill = row.todayState === "delivered"
    ? <span className="mem-pill is-done"><CheckCircle2 className="h-3.5 w-3.5" />{t("al.delivered")}</span>
    : row.todayState === "missed"
      ? <span className="mem-pill" style={{ color: "var(--destructive)", borderColor: "color-mix(in oklch, var(--destructive) 45%, transparent)", background: "color-mix(in oklch, var(--destructive) 12%, transparent)" }}><XCircle className="h-3.5 w-3.5" />{t("al.missed")}</span>
      : <span className="mem-pill"><Clock className="h-3.5 w-3.5" />{t("al.noRun")}</span>;
  return (
    <article className={`mem-card ${done ? "is-done" : ""}`}>
      <span className="mem-sheen" aria-hidden />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate font-display text-base font-bold"><Crown className="h-4 w-4 shrink-0 text-gold" />{row.package_name}</p>
          <p className="mt-0.5 font-mono text-xs tracking-wide text-muted-foreground">UID {row.player_uid}{row.nickname ? ` · ${row.nickname}` : ""}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><User className="h-3.5 w-3.5" />{row.user_name}{row.telegram_id ? ` · TG ${row.telegram_id}` : ""}</p>
        </div>
        {pill}
      </div>
      <div className="mt-4 flex items-baseline justify-between font-mono">
        <span className="text-2xl font-bold tabular-nums">{sent.toLocaleString()}<span className="text-sm font-medium text-muted-foreground"> / {row.likes_total.toLocaleString()}</span></span>
        <span className="text-xs font-bold tabular-nums text-primary">{pct.toFixed(1)}%</span>
      </div>
      <div className="mem-bar"><div style={{ width: `${Math.max(pct, 2)}%` }} /></div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>{row.likes_left.toLocaleString()} {t("al.left")}</span>
        <span>{t("al.status")}: {row.status}</span>
        {row.today
          ? <span className="font-semibold text-foreground">{t("al.today")}: +{row.today.delivered} / {row.today.requested}</span>
          : <span>{t("al.today")}: —</span>}
      </div>
      <button type="button" onClick={onToggle} className="mem-toggle" aria-expanded={open}>
        {open ? t("al.hide") : t("al.details")}<ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <AutoLikeDetail subId={row.id} onDone={onDone} />}
    </article>
  );
}

function AutoLikeDetail({ subId, onDone }: { subId: string; onDone: () => void }) {
  const t = useT();
  const detailFn = useServerFn(getAutoLikeDetail);
  const refundFn = useServerFn(refundAutoLikeDay);
  const cancelFn = useServerFn(cancelAutoLike);
  const [confirm, setConfirm] = useState<"refund" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, isLoading, isError } = useQuery({ queryKey: ["admin-autolike-detail", subId], queryFn: () => detailFn({ data: { id: subId } }) });
  if (isLoading) return <p className="mt-4 text-sm text-muted-foreground">Loading…</p>;
  if (isError || !data) return <p className="mt-4 text-sm text-destructive">{t("al.loadFail")}</p>;
  const d = data;
  const closed = d.sub.status !== "active" && d.sub.status !== "paused";
  const canRefund = d.refund.missed > 0 && d.refund.amount > 0 && !d.refund.alreadyRefunded && !closed;
  const run = async (kind: "refund" | "cancel") => {
    setBusy(true);
    try {
      if (kind === "refund") {
        const r = await refundFn({ data: { id: subId } });
        toast.success(`${t("al.refundDone")} ${tk(r.amount)}`);
      } else {
        await cancelFn({ data: { id: subId } });
        toast.success(t("al.cancelDone"));
      }
      setConfirm(null);
      onDone();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const infoRows: [string, string][] = [
    [t("al.user"), `${d.user.name}${d.user.telegram_id ? ` · TG ${d.user.telegram_id}` : ""}`],
    [t("al.email"), d.user.email ?? "—"],
    [t("al.balance"), tk(d.user.balance)],
    [t("al.totalSpend"), tk(d.user.total_spend)],
    [t("al.pin"), d.user.support_pin != null ? String(d.user.support_pin) : "—"],
    [t("al.since"), dt(d.user.since)],
    [t("al.package"), d.sub.package_name],
    [t("al.order"), d.sub.order_id != null ? `#${d.sub.order_id}` : "—"],
    [t("al.price"), tk(d.sub.order_price)],
    [t("al.status"), d.sub.status],
    [t("al.created"), dt(d.sub.created_at)],
  ];
  return (
    <div className="mt-4 space-y-4">
      <dl className="space-y-1.5 text-sm">
        {infoRows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-dashed border-border pb-1.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-mono font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      <div>
        <p className="font-display text-sm font-bold">{t("al.todayRuns")} · {d.day}</p>
        {d.runs.length === 0 && <p className="mt-1 text-xs text-muted-foreground">{t("al.noRun")}</p>}
        <ol className="mem-timeline">
          {d.runs.map((r) => (
            <li key={r.id}>
              <span className={`mem-node ${r.delivered > 0 ? "ok" : "bad"}`}>{r.delivered > 0 ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}</span>
              <div className="flex-1">
                <b>+{r.delivered} / {r.requested} {t("al.likes")}</b>
                <small>{dt(r.created_at)} · {r.source}</small>
                {r.note && <small className="font-mono text-destructive">{r.note}</small>}
              </div>
            </li>
          ))}
        </ol>
      </div>
      {d.queue.length > 0 && (
        <div>
          <p className="font-display text-sm font-bold">{t("al.apiResponse")}</p>
          <div className="mt-2 space-y-2">
            {d.queue.map((q) => (
              <div key={q.id} className="rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed">
                <p className="font-mono font-bold">{t("al.attempt")} {q.attempt} · {q.status} · +{q.result?.delivered ?? 0} / {q.requested}</p>
                {q.result?.note && <p className="font-mono text-destructive">{q.result.note}</p>}
                {q.result?.body && Object.keys(q.result.body).length > 0 && (
                  <p className="mt-1 font-mono text-muted-foreground">{Object.entries(q.result.body).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {!closed && (
        <div className="flex flex-wrap gap-2">
          {canRefund ? (
            confirm === "refund" ? (
              <span className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
                <span className="font-bold">{t("al.refundConfirm", { amount: tk(d.refund.amount), n: d.refund.missed })}</span>
                <button type="button" disabled={busy} onClick={() => void run("refund")} className="rounded-lg bg-destructive px-3 py-1.5 text-xs font-bold text-primary-foreground">{t("al.confirm")}</button>
                <button type="button" onClick={() => setConfirm(null)} className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold">{t("al.cancel")}</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirm("refund")} className="flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"><Undo2 className="h-4 w-4" />{t("al.refund")} {tk(d.refund.amount)}</button>
            )
          ) : (
            <span className="rounded-lg border border-border px-4 py-2 text-xs text-muted-foreground">{d.refund.alreadyRefunded ? t("al.refunded") : t("al.noMissed")}</span>
          )}
          {confirm === "cancel" ? (
            <span className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
              <span className="font-bold">{t("al.cancelConfirm")}</span>
              <button type="button" disabled={busy} onClick={() => void run("cancel")} className="rounded-lg bg-destructive px-3 py-1.5 text-xs font-bold text-primary-foreground">{t("al.confirm")}</button>
              <button type="button" onClick={() => setConfirm(null)} className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold">{t("al.cancel")}</button>
            </span>
          ) : (
            <button type="button" onClick={() => setConfirm("cancel")} className="flex items-center gap-1 rounded-lg border border-border bg-card px-4 py-2 text-sm font-bold text-destructive"><Ban className="h-4 w-4" />{t("al.cancelNoRefund")}</button>
          )}
        </div>
      )}
    </div>
  );
}
