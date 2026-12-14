import { useQuery } from "@tanstack/react-query";
import { Activity, CheckCircle2, Hourglass, ShoppingBag } from "lucide-react";
import { getRecentOrders } from "@/lib/recent-orders.functions";
import { useT } from "@/i18n";

type Row = { name: string; pkg: string; price: number; img?: string; pending?: boolean; at: string };

const TONES = ["acx-tone-a", "acx-tone-b", "acx-tone-c", "acx-tone-d"];

/** Round-robin by package so the feed shows different packages instead of the same one 9 times. */
function diversify(list: Row[], n = 10): Row[] {
  const groups = new Map<string, Row[]>();
  for (const r of list) {
    const k = `${r.pkg}|${r.price}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  const out: Row[] = [];
  const queues = [...groups.values()];
  while (out.length < n) {
    let progressed = false;
    for (const q of queues) {
      if (out.length >= n) break;
      const r = q.shift();
      if (r) { out.push(r); progressed = true; }
    }
    if (!progressed) break;
  }
  return out;
}

function relTime(t: ReturnType<typeof useT>, at: string): string {
  const ms = Date.now() - new Date(at).getTime();
  if (!Number.isFinite(ms) || ms < 0) return t("recent.justNow");
  const min = Math.floor(ms / 60_000);
  if (min < 1) return t("recent.justNow");
  if (min < 60) return t("recent.minAgo", { n: min });
  return t("recent.hourAgo", { n: Math.floor(min / 60) });
}

export function RecentOrders() {
  const t = useT();
  const { data, isPending } = useQuery({
    queryKey: ["recent-orders"],
    // Sleeps by default; refreshes only when an order is placed (invalidated by checkout).
    refetchInterval: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    queryFn: () => getRecentOrders(),
  });
  const rows: Row[] = diversify((data ?? []).map((o: any) => ({ name: o.nick, pkg: o.package_name, price: Number(o.price), at: String(o.created_at ?? "") })));

  return (
    <section className="ro-panel">
      <header className="ro-head">
        <span className="ro-bag"><ShoppingBag className="h-6 w-6" /></span>
        <div className="flex-1">
          <h2 className="font-display text-xl font-bold">{t("recent.title")}</h2>
          <p className="flex items-center gap-2 text-sm font-semibold text-success">
            <span className="pulse-dot h-2.5 w-2.5 rounded-full bg-success" /> Live <Activity className="h-4 w-4" />
          </p>
        </div>
      </header>
      <ul aria-busy={isPending}>
        {isPending && Array.from({ length: 5 }, (_, i) => (
          <li key={i} className="ro-row" style={{ animationDelay: `${i * 90}ms` }}>
            <span className="ro-ava ro-skel" />
            <div className="min-w-0 flex-1 space-y-2">
              <span className="ro-skel block h-3.5 w-2/5 rounded-full" />
              <span className="ro-skel block h-3 w-3/5 rounded-full" />
            </div>
            <span className="ro-skel block h-7 w-16 rounded-full" />
          </li>
        ))}
        {!isPending && rows.length === 0 && (
          <li className="ro-row justify-center text-sm text-muted-foreground">—</li>
        )}
        {rows.map((o, i) => (
          <li key={`${o.name}-${o.pkg}-${o.price}-${i}`} className="ro-row ro-in" style={{ animationDelay: `${i * 60}ms` }}>
            {o.img ? (
              <img src={o.img} alt="" loading="eager" className="ro-ava" />
            ) : (
              <span className={`ro-ava ro-init ${TONES[i % 4]}`}>{o.name.trim().charAt(0).toUpperCase()}</span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{o.name}</p>
              <p className="truncate text-sm text-muted-foreground">{o.pkg} - ৳{o.price}{o.at ? ` · ${relTime(t, o.at)}` : ""}</p>
            </div>
            {o.pending ? (
              <span className="ro-badge ro-pending"><Hourglass className="h-4 w-4" /> Pending</span>
            ) : (
              <span className="ro-badge ro-done"><CheckCircle2 className="h-4 w-4" /> Done</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
