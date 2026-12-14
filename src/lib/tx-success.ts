import type { GatewayInfo } from "@/lib/payment-rules";
export type TxReceipt = { ref: string; method: string; amount: number; time: string; item?: string | undefined; uid?: string | undefined; trx?: string | undefined; gateway?: GatewayInfo | undefined };
export type TxSuccess = { variant: "checkout" | "deposit"; title?: string | undefined; amount?: number | undefined; detail?: string | undefined; to?: undefined | "/orders" | "/account"; receipt?: TxReceipt | undefined; demo?: boolean | undefined };
type L = (p: TxSuccess) => void;
const ls = new Set<L>();
/** Show the shared paid-action success popup. Purely decorative: call only after the server confirmed the charge/deposit (or with demo: true for the owner's preview). */
// The popup's code loads shortly after the page opens; a success that lands before it is held and shown once it is ready.
let held: { p: TxSuccess; at: number } | null = null;
export function showTxSuccess(p: TxSuccess) {
  if (!ls.size) { held = { p, at: Date.now() }; return; }
  ls.forEach((l) => l(p));
}
export function onTxSuccess(l: L) {
  ls.add(l);
  const h = held; held = null;
  if (h && Date.now() - h.at < 30_000) queueMicrotask(() => l(h.p));
  return () => { ls.delete(l); };
}
// Dev-only hook so the popup can be previewed in automated browser checks; never present in the published build.
if (import.meta.env.DEV && typeof window !== "undefined") (window as unknown as { __arafatTx?: typeof showTxSuccess }).__arafatTx = showTxSuccess;
