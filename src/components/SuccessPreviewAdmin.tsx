import { useState } from "react";
import { Button } from "@/components/ui/button";
import { showTxSuccess } from "@/lib/tx-success";
import { PlayCircle } from "lucide-react";

const METHODS = ["bKash", "Nagad", "Rocket", "Upay"] as const;

/** Owner-only preview of the success popup (voice, counter, receipt). Demo only: no money moves and receipts say DEMO. */
export function SuccessPreviewAdmin() {
  const [amount, setAmount] = useState("100");
  const [method, setMethod] = useState<(typeof METHODS)[number]>("bKash");
  const amt = Math.max(1, Math.min(100000, Number(amount) || 100));
  const now = () => new Date().toISOString();
  const deposit = () => showTxSuccess({ demo: true, variant: "deposit", title: "Payment Confirmed", amount: amt, receipt: { ref: "PAY-DEMO1234", method: "Online Payment", amount: amt, time: now(), trx: "DEMO8XK2QF7", gateway: { method, sender: "017******78", fee: 0 } } });
  const purchase = () => showTxSuccess({ demo: true, variant: "checkout", title: "Order Placed", amount: 4, detail: "UID 1234567890", receipt: { ref: "#DEMO", method: "Wallet Balance", amount: 4, time: now(), item: "220 Likes", uid: "1234567890" } });
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <h3 className="text-lg font-bold">Success popup preview</h3>
        <p className="text-sm text-muted-foreground">Add Money voice, taka counting and receipt card test. Shudhu dekhar jonno — kono taka add/kata hoy na, receipt-e DEMO lekha thake.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Amount (৳)
          <input className="mt-1 block w-32 rounded-md border border-input bg-background px-3 py-2" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="text-sm">Method
          <select className="mt-1 block rounded-md border border-input bg-background px-3 py-2" value={method} onChange={(e) => setMethod(e.target.value as (typeof METHODS)[number])}>
            {METHODS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={deposit}><PlayCircle /> Test Add Money success</Button>
        <Button variant="outline" onClick={purchase}><PlayCircle /> Test purchase success</Button>
      </div>
    </div>
  );
}
