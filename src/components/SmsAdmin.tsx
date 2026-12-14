import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getSmsAdmin, saveSmsAdmin } from "@/lib/sms.functions";

const field = "h-10 rounded-lg border border-input bg-background/60 px-3 outline-none focus:border-primary";
type Data = Awaited<ReturnType<typeof getSmsAdmin>>;

export function SmsAdmin() {
  const load = useServerFn(getSmsAdmin);
  const save = useServerFn(saveSmsAdmin);
  const [d, setD] = useState<Data | null>(null);
  const [page, setPage] = useState(0);
  const [date, setDate] = useState("");
  const [price, setPrice] = useState("1.30");
  const [fieldName, setFieldName] = useState("success");
  const [url, setUrl] = useState("");
  const [maint, setMaint] = useState(false);

  const refresh = () => load({ data: { page, date: date || undefined } }).then(r => { setD(r); setPrice(String(r.price)); setFieldName(r.success_field); setMaint(r.maintenance); }).catch(e => toast.error(String(e?.message ?? e)));
  useEffect(() => { refresh(); }, [page, date]);

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">Price per SMS (৳)<input className={field + " w-full"} value={price} onChange={e => setPrice(e.target.value)} /></label>
        <label className="text-sm">Success field<input className={field + " w-full"} value={fieldName} onChange={e => setFieldName(e.target.value)} /></label>
        <label className="text-sm sm:col-span-2">API URL (current: {d?.masked})<input className={field + " w-full"} placeholder="Leave blank to keep" value={url} onChange={e => setUrl(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={maint} onChange={e => setMaint(e.target.checked)} /> Maintenance</label>
        <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground" onClick={() => save({ data: { price: Number(price), success_field: fieldName, maintenance: maint, api_url: url } }).then(() => { toast.success("Saved"); setUrl(""); refresh(); }).catch(e => toast.error(String(e?.message ?? e)))}>Save</button>
      </div>
      <div className="flex items-center gap-2">
        <input type="date" className={field} value={date} onChange={e => { setPage(0); setDate(e.target.value); }} />
        <button className="rounded border border-border px-3 py-1" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Prev</button>
        <span className="text-sm">Page {page + 1}</span>
        <button className="rounded border border-border px-3 py-1" disabled={(d?.rows.length ?? 0) < 50} onClick={() => setPage(p => p + 1)}>Next</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead><tr><th>By</th><th>Sent To</th><th>Message</th><th>Status</th><th>Date (BD)</th></tr></thead>
          <tbody>
            {d?.rows.map((r: any) => (
              <tr key={r.id} className="border-t border-border align-top">
                <td className="p-1">{r.by?.display_name ?? "—"}<br /><span className="text-muted-foreground">PIN {r.by?.support_pin ?? "—"}</span></td>
                <td className="p-1">{r.number}</td>
                <td className="p-1 break-words" title={r.message}>{r.message.length > 200 ? r.message.slice(0, 200) + "…" : r.message}</td>
                <td className="p-1">{r.status}</td>
                <td className="p-1">{new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
