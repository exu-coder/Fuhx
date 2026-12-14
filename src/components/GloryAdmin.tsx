import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getGloryAdmin, saveGloryAdmin, redeemGloryCoupon } from "@/lib/glory.functions";
const field = "h-11 w-full rounded-md border border-input bg-background px-3";
export function GloryAdmin() {
  const get = useServerFn(getGloryAdmin);
  const { data, error } = useQuery({ queryKey: ["glory-admin"], queryFn: () => get() });
  if (error) return <p role="alert">Load failed</p>;
  if (!data) return <p>Loading...</p>;
  return <GloryForm key={`${data.price}-${data.enabled}-${data.hasKey}`} data={data} />;
}
function GloryForm({ data }: { data: Awaited<ReturnType<typeof getGloryAdmin>> }) {
  const qc = useQueryClient(), save = useServerFn(saveGloryAdmin);
  const [enabled, setEnabled] = useState(data.enabled), [price, setPrice] = useState(data.price), [key, setKey] = useState(""), [busy, setBusy] = useState(false);
  return (
    <div className="space-y-6">
      <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await save({ data: { enabled, price, api_key: key } }); setKey(""); toast.success("Saved"); await qc.invalidateQueries({ queryKey: ["glory-admin"] }); } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); } }}>
        <h3 className="text-xl font-bold">FFGlory Settings</h3>
        <p className="text-sm">API key: {data.hasKey ? "সেট করা আছে" : "নেই"} · Live stock: {data.stock ?? "—"} basic credit</p>
        <label className="block">FFGlory API key (ak_...) — খালি রাখলে আগেরটাই থাকবে<input className={field} type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="ak_..." /></label>
        <label className="block">প্রতি ক্রেডিট দাম (৳)<input className={field} type="number" min={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} /></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> চালু</label>
        <Button type="submit" disabled={busy}>Save</Button>
      </form>
      <RedeemBox />
      <section className="space-y-2 border-t border-border pt-4">
        <h3 className="font-bold">Orders</h3>
        {data.orders.map((o) => <p key={o.id} className="break-all border-b border-border py-2 text-sm">{new Date(o.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })} · {o.delivered_credits}/{o.credits} · ৳{o.price} · refund ৳{o.refunded} · {o.status} · {o.code ?? "-"} {o.note && `· ${o.note}`}</p>)}
      </section>
    </div>
  );
}

function RedeemBox() {
  const qc = useQueryClient(), redeem = useServerFn(redeemGloryCoupon);
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [res, setRes] = useState<string | null>(null);
  return (
    <form className="space-y-3 border-t border-border pt-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setRes(null); try { const r = await redeem({ data: { code } }); setRes(`+${r.basic} basic, +${r.premium} premium · মোট স্টক ${r.stock ?? "—"}`); toast.success("Redeemed"); setCode(""); await qc.invalidateQueries({ queryKey: ["glory-admin"] }); } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); } }}>
      <h3 className="font-bold">Redeem Coupon (আমার FFGlory আইডিতে ক্রেডিট যোগ)</h3>
      <input className={field} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoComplete="off" />
      <Button type="submit" disabled={busy || code.trim().length < 4}>{busy ? "Redeeming..." : "Redeem"}</Button>
      {res && <p className="text-sm font-semibold">{res}</p>}
      <p className="text-xs text-muted-foreground">Limit: প্রতি মিনিটে ৫ বার।</p>
    </form>
  );
}
