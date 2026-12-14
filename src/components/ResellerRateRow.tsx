import { useState } from "react";
import { Save, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

type Row = { user_id: string; name: string; pin: string; telegram: boolean; likeRate: number | null; gloryWallet: boolean };

export function ResellerRateRow({ r, defaultRate, busy, onSave, onRemove, onGlory }: { r: Row; defaultRate: number; busy: boolean; onSave: (rate: number | null) => void; onRemove: () => void; onGlory: (allowed: boolean) => void }) {
  const [rate, setRate] = useState(r.likeRate == null ? "" : String(r.likeRate));
  const n = Number(rate);
  const valid = rate.trim() === "" || (Number.isFinite(n) && n > 0 && n <= 1000);
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0"><p className="truncate font-semibold">{r.name || "(নাম নেই)"}</p><p className="text-xs text-muted-foreground">PIN {r.pin}{r.telegram ? " · Telegram" : ""} · এখন ৳{r.likeRate ?? defaultRate}/220 লাইক{r.likeRate == null ? " (ডিফল্ট)" : ""}</p></div>
        <Button variant="ghost" size="sm" disabled={busy || !r.pin} onClick={onRemove}><UserMinus />সরান</Button>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) onSave(rate.trim() === "" ? null : n); }}>
        <input className="h-10 w-full rounded-lg border border-input bg-background/60 px-3 outline-none focus:border-primary" type="number" step="0.01" min="0.01" placeholder={`ডিফল্ট ৳${defaultRate}`} aria-label="এই reseller-এর দাম প্রতি 220 লাইক" value={rate} onChange={(e) => setRate(e.target.value)} />
        <Button type="submit" size="sm" disabled={busy || !valid || !r.pin}><Save />সেভ</Button>
      </form>
      <label className="flex items-center justify-between gap-2 text-sm">
        <span>Glory wallet থেকে কেনা: <b className={r.gloryWallet ? "text-success" : "text-muted-foreground"}>{r.gloryWallet ? "Allow" : "Disallow"}</b>{r.telegram ? <span className="block text-xs text-muted-foreground">Telegram একাউন্টে সবসময় শুধু Instant Pay</span> : null}</span>
        <Switch checked={r.gloryWallet} disabled={busy || !r.pin} onCheckedChange={onGlory} aria-label="Glory wallet থেকে কেনা allow" />
      </label>
    </div>
  );
}
