import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSpreadsheet, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AnimatedDownloadButton } from "@/components/AnimatedDownloadButton";
import { revenueReport } from "@/lib/reports.functions";

const field = "h-10 rounded-lg border border-input bg-background/60 px-3 text-sm outline-none focus:border-primary";
const tk = (v: number) => `৳${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** Dhaka-date string for N days ago, used for the default range. */
const ymd = (daysAgo: number) => new Date(Date.now() + 6 * 3600000 - daysAgo * 86400000).toISOString().slice(0, 10);

type Report = Awaited<ReturnType<typeof revenueReport>>;

function toCsv(r: Report) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines: string[] = [];
  lines.push(["Section", "Name", "Source", "Count", "Amount (BDT)"].map(esc).join(","));
  lines.push(["Summary", "Total sales", "", r.totals.orders, r.totals.sales].map(esc).join(","));
  lines.push(["Summary", "Deposits approved", "", "", r.totals.deposits].map(esc).join(","));
  for (const s of r.sources) lines.push(["Source", s.name, s.name, s.count, s.amount].map(esc).join(","));
  for (const p of r.products) lines.push(["Product", p.name, p.source, p.count, p.amount].map(esc).join(","));
  lines.push("");
  lines.push(["Day", "Sales (BDT)"].map(esc).join(","));
  for (const d of r.days) lines.push([d.day, d.amount].map(esc).join(","));
  return new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
}

export function RevenueReport() {
  const run = useServerFn(revenueReport);
  const [from, setFrom] = useState(ymd(29));
  const [to, setTo] = useState(ymd(0));
  const [report, setReport] = useState<Report | null>(null);
  const m = useMutation({
    mutationFn: () => run({ data: { from, to } }),
    onSuccess: (r) => setReport(r),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Report failed"),
  });

  return (
    <section className="glass space-y-4 p-5">
      <div className="flex items-center gap-2">
        <FileSpreadsheet className="h-5 w-5 text-primary" />
        <h2 className="font-display text-lg font-bold uppercase tracking-widest">Revenue Report</h2>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs">From<input type="date" className={field} value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-xs">To<input type="date" className={field} value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <Button onClick={() => m.mutate()} disabled={m.isPending || !from || !to || from > to}><Play /> {m.isPending ? "Loading…" : "Generate"}</Button>
        {report && (
          <AnimatedDownloadButton
            label="CSV"
            filename={`arafat-revenue-${report.from}-to-${report.to}.csv`}
            make={async () => toCsv(report)}
          />
        )}
      </div>

      {report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div className="rounded-2xl bg-secondary p-4 text-center"><b className="block text-2xl text-primary">{tk(report.totals.sales)}</b><span className="text-xs uppercase tracking-wider">Total sales</span></div>
            <div className="rounded-2xl bg-secondary p-4 text-center"><b className="block text-2xl">{report.totals.orders}</b><span className="text-xs uppercase tracking-wider">Transactions</span></div>
            <div className="rounded-2xl bg-secondary p-4 text-center"><b className="block text-2xl">{tk(report.totals.deposits)}</b><span className="text-xs uppercase tracking-wider">Deposits approved</span></div>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Products</p>
            {report.products.length === 0 && <p className="text-sm text-muted-foreground">এই সময়ে কোনো বিক্রি নেই</p>}
            {report.products.map((p) => (
              <div key={p.source + p.name} className="flex items-center justify-between gap-2 border-b border-border py-2 text-sm">
                <span className="min-w-0 truncate">{p.name} <span className="text-xs text-muted-foreground">· {p.source} · {p.count}টি</span></span>
                <b className="shrink-0">{tk(p.amount)}</b>
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Daily sales</p>
            <div className="flex h-28 items-end gap-1">
              {(() => {
                const max = Math.max(1, ...report.days.map((d) => d.amount));
                return report.days.map((d) => (
                  <div key={d.day} title={`${d.day}: ${tk(d.amount)}`} className="flex flex-1 flex-col items-center gap-1">
                    <div className="w-full rounded-t-md bg-primary/80" style={{ height: `${Math.max(3, (d.amount / max) * 100)}%` }} />
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
