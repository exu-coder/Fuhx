import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Eye, EyeOff, Pencil, Trash2, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminCoupons, saveCoupon, deleteCoupon, setOffersVisible } from "@/lib/coupons.functions";

type Form = { id?: string; code: string; title: string; bonus_type: "percent" | "fixed"; bonus_value: string; max_bonus: string; min_deposit: string; max_uses: string; per_user: string; is_public: boolean; active: boolean; expires_at: string; balance_target: "bonus" | "real" };
const blank: Form = { code: "", title: "", bonus_type: "percent", bonus_value: "", max_bonus: "", min_deposit: "0", max_uses: "", per_user: "1", is_public: true, active: true, expires_at: "", balance_target: "bonus" };
const num = (v: string) => (v.trim() === "" ? null : Number(v));

export function CouponAdmin() {
  const qc = useQueryClient();
  const list = useServerFn(adminCoupons), save = useServerFn(saveCoupon), del = useServerFn(deleteCoupon), vis = useServerFn(setOffersVisible);
  const { data } = useQuery({ queryKey: ["admin-coupons"], queryFn: () => list() });
  const [f, setF] = useState<Form>(blank);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-coupons"] });
  const run = async (p: Promise<unknown>, msg: string) => { try { await p; toast.success(msg); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Failed"); } };
  const payload = (x: Form) => ({ id: x.id, code: x.code, title: x.title, bonus_type: x.bonus_type, bonus_value: Number(x.bonus_value), max_bonus: num(x.max_bonus), min_deposit: Number(x.min_deposit || 0), max_uses: num(x.max_uses), per_user: Number(x.per_user || 1), is_public: x.is_public, balance_target: x.balance_target, active: x.active, expires_at: x.expires_at ? new Date(x.expires_at).toISOString() : null });
  const inp = "h-9 w-full rounded-lg border border-border bg-background px-2 text-sm";

  return (
    <div className="space-y-4">
      <div className="glass flex items-center justify-between gap-3 p-4">
        <div><b>Show Bonus Offers on Add Money</b><p className="text-xs text-muted-foreground">OFF = the whole offers and coupon box is hidden for users.</p></div>
        <Button variant={data?.visible ? "default" : "outline"} onClick={() => run(vis({ data: { visible: !data?.visible } }), "Updated")}>
          {data?.visible ? <><Eye className="h-4 w-4" /> Showing</> : <><EyeOff className="h-4 w-4" /> Hidden</>}
        </Button>
      </div>

      <CouponWarnings coupons={data?.coupons ?? []} />

      <div className="glass space-y-2 p-4">
        <b>{f.id ? "Edit coupon" : "New coupon"}</b>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <label>Code<input className={inp} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="BONUS100" /></label>
          <label>Title<input className={inp} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="100% Deposit Bonus" /></label>
          <label>Type<select className={inp} value={f.bonus_type} onChange={(e) => setF({ ...f, bonus_type: e.target.value as Form["bonus_type"] })}><option value="percent">Percent %</option><option value="fixed">Fixed ৳</option></select></label>
          <label>বোনাস কোথায় যাবে<select className={inp} value={f.balance_target} onChange={(e) => setF({ ...f, balance_target: e.target.value as Form["balance_target"] })}><option value="bonus">বোনাস ব্যালেন্স (শুধু লাইক)</option><option value="real">মেইন ব্যালেন্স</option></select></label>
          <label>Bonus value<input className={inp} inputMode="decimal" value={f.bonus_value} onChange={(e) => setF({ ...f, bonus_value: e.target.value })} /></label>
          <label>Max bonus ৳ (optional)<input className={inp} inputMode="decimal" value={f.max_bonus} onChange={(e) => setF({ ...f, max_bonus: e.target.value })} /></label>
          <label>Min deposit ৳<input className={inp} inputMode="decimal" value={f.min_deposit} onChange={(e) => setF({ ...f, min_deposit: e.target.value })} /></label>
          <label>Total uses (blank = unlimited)<input className={inp} inputMode="numeric" value={f.max_uses} onChange={(e) => setF({ ...f, max_uses: e.target.value })} /></label>
          <label>Per user<input className={inp} inputMode="numeric" value={f.per_user} onChange={(e) => setF({ ...f, per_user: e.target.value })} /></label>
          <label className="col-span-2">Expires (optional)<input type="datetime-local" className={inp} value={f.expires_at} onChange={(e) => setF({ ...f, expires_at: e.target.value })} /></label>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" checked={f.is_public} onChange={(e) => setF({ ...f, is_public: e.target.checked })} /> Public (show card on Add Money)</label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => run(save({ data: payload(f) }), "Saved").then(() => setF(blank))}>{f.id ? "Update" : "Create"}</Button>
          {f.id && <Button variant="outline" onClick={() => setF(blank)}>Cancel</Button>}
        </div>
      </div>

      <div className="space-y-2">
        {(data?.coupons ?? []).map((c: any) => (
          <div key={c.id} className="glass space-y-1 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <b className="font-mono">{c.code}</b>
              <span className="rounded bg-muted px-2 text-xs">{c.balance_target === "real" ? "MAIN" : "BONUS BAL"}</span> <span className="rounded bg-primary/15 px-2 text-xs">{c.bonus_type === "percent" ? `${Number(c.bonus_value)}% BONUS` : `৳${Number(c.bonus_value)} BONUS`}</span>
              <span className="rounded bg-muted px-2 text-xs">{c.is_public ? "PUBLIC" : "PRIVATE"}</span>
              {!c.active && <span className="rounded bg-destructive/15 px-2 text-xs text-destructive">DISABLED</span>}
            </div>
            <p className="text-xs text-muted-foreground">{c.title} · Used {c.used_count}/{c.max_uses ?? "∞"} · Given ৳{Number(c.total_given)} · Min ৳{Number(c.min_deposit)} · Per user {c.per_user}{c.expires_at ? ` · Expires ${new Date(c.expires_at).toLocaleString()}` : ""}</p>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" variant="outline" onClick={() => setF({ id: c.id, code: c.code, title: c.title, bonus_type: c.bonus_type, bonus_value: String(c.bonus_value), max_bonus: c.max_bonus == null ? "" : String(c.max_bonus), min_deposit: String(c.min_deposit), max_uses: c.max_uses == null ? "" : String(c.max_uses), per_user: String(c.per_user), is_public: c.is_public, active: c.active, balance_target: (c.balance_target ?? "bonus") as Form["balance_target"], expires_at: c.expires_at ? c.expires_at.slice(0, 16) : "" })}><Pencil className="h-3 w-3" /> Edit</Button>
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(c.code); toast.success("Copied"); }}><Copy className="h-3 w-3" /> Copy</Button>
              <Button size="sm" variant="outline" onClick={() => run(save({ data: payload({ ...blank, ...c, bonus_value: String(c.bonus_value), max_bonus: c.max_bonus == null ? "" : String(c.max_bonus), min_deposit: String(c.min_deposit), max_uses: c.max_uses == null ? "" : String(c.max_uses), per_user: String(c.per_user), expires_at: c.expires_at ?? "", is_public: !c.is_public }) }), "Updated")}>{c.is_public ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />} {c.is_public ? "Hide" : "Show"}</Button>
              <Button size="sm" variant="outline" onClick={() => run(save({ data: payload({ ...blank, ...c, bonus_value: String(c.bonus_value), max_bonus: c.max_bonus == null ? "" : String(c.max_bonus), min_deposit: String(c.min_deposit), max_uses: c.max_uses == null ? "" : String(c.max_uses), per_user: String(c.per_user), expires_at: c.expires_at ?? "", active: !c.active }) }), "Updated")}><Power className="h-3 w-3" /> {c.active ? "Disable" : "Enable"}</Button>
              <Button size="sm" variant="destructive" onClick={() => confirm("Delete coupon?") && run(del({ data: { id: c.id } }), "Deleted")}><Trash2 className="h-3 w-3" /> Delete</Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Flags coupons that expire within 3 days or have used at least 80% of their total uses. */
function CouponWarnings({ coupons }: { coupons: any[] }) {
  const soon = Date.now() + 3 * 86400000;
  const expiring = coupons.filter((c) => c.active && c.expires_at && new Date(c.expires_at).getTime() > Date.now() && new Date(c.expires_at).getTime() <= soon);
  const nearlyUsed = coupons.filter((c) => c.active && c.max_uses && c.used_count / c.max_uses >= 0.8 && c.used_count < c.max_uses);
  if (!expiring.length && !nearlyUsed.length) return null;
  return (
    <div className="glass space-y-2 border border-primary/40 p-4 text-sm">
      <b>⚠️ সতর্কতা</b>
      {expiring.map((c) => (
        <p key={c.id}><span className="font-mono font-bold">{c.code}</span> ৩ দিনের মধ্যে মেয়াদ শেষ হবে ({new Date(c.expires_at).toLocaleString()})</p>
      ))}
      {nearlyUsed.map((c) => (
        <p key={c.id}><span className="font-mono font-bold">{c.code}</span> প্রায় শেষ — {c.used_count}/{c.max_uses} ব্যবহৃত হয়েছে</p>
      ))}
    </div>
  );
}
