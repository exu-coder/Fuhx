import { z } from 'zod';
export const MIN_PAYMENT_AMOUNT = 20;
export function paymentLinkAllowed(amount: number) {
 return Number.isFinite(amount) && amount >= MIN_PAYMENT_AMOUNT;
}
export function checkoutMethodAllowed(payment: string, amount: number) {
 return payment === 'wallet' || (payment === 'instant' && paymentLinkAllowed(amount));
}
export function requirePaymentMinimum(amount: number) {
 if (!paymentLinkAllowed(amount)) throw new Error('Direct Pay করতে অর্ডারের দাম কমপক্ষে ২০ টাকা হতে হবে।');
}
const metadataSchema = z.object({order_id:z.string().uuid(),user_id:z.string().uuid(),type:z.enum(['deposit','instant','tcp','glory'])});
export const verifiedPaymentSchema = z.object({
 status: z.string().refine(s=>s.trim().toUpperCase()==='COMPLETED'), transaction_id: z.string().min(1).max(120),
 amount: z.union([z.string(),z.number()]).transform(Number).refine(n=>Number.isFinite(n)&&n>0),
 metadata: z.preprocess(v=>{if(typeof v==='string'){try{return JSON.parse(v);}catch{return v;}}return v;},metadataSchema),
});
export function paymentMatches(verified: z.infer<typeof verifiedPaymentSchema>, intent: {id:string;user_id:string;kind:string;amount:number}, transaction: string) {
 return verified.transaction_id===transaction && verified.metadata.order_id===intent.id && verified.metadata.user_id===intent.user_id && verified.metadata.type===intent.kind && Math.round(verified.amount*100)===Math.round(intent.amount*100);
}
export function trustedPaymentUrl(value:string){
 try {const url=new URL(value);return url.protocol==='https:' && (url.hostname==='example.com'||url.hostname.endsWith('.example.com')) && !url.username && !url.password;} catch{return false;}
}
const SKIP=new Set(['payment','pay','checkout','invoice','api','secure-pay','gateway','create','execute']);
/** Possible NagorikPay transaction ids hidden in a payment link (same idea as the Telegram bot). */
export function transactionCandidates(paymentUrl:string){
 try{const u=new URL(paymentUrl);const out:string[]=[];
  for(const c of [...u.pathname.split('/').filter(Boolean).reverse(),...u.searchParams.values()]){if(!SKIP.has(c.toLowerCase())&&/^[A-Za-z0-9_-]{6,64}$/.test(c)&&!out.includes(c))out.push(c);}
  return out.slice(0,3);}catch{return [];}
}
export type GatewayInfo = { method?: string; sender?: string; fee?: number; charged?: number; time?: string };
const METHODS: Record<string,string> = { bkash:'bKash', nagad:'Nagad', rocket:'Rocket', upay:'Upay', tap:'Tap', cellfin:'CellFin', okwallet:'OK Wallet', ipay:'iPay', bank:'Bank' };
/** Normalises a provider method name (bkash / BKASH / bKash Personal) to a display label. */
export function methodLabel(v:unknown){
 if(typeof v!=='string'||!v.trim())return undefined;
 const k=v.toLowerCase().replace(/[^a-z]/g,'');
 for(const [key,label] of Object.entries(METHODS))if(k.startsWith(key))return label;
 return v.trim().slice(0,24);
}
/** Masks a wallet number so only the operator prefix and last 2 digits remain (01712345678 -> 017******78). */
export function maskSender(v:unknown){
 if(typeof v!=='string'&&typeof v!=='number')return undefined;
 let d=String(v).replace(/\D/g,'');if(d.length===13&&d.startsWith('880'))d=d.slice(2);
 if(d.length<6)return undefined;
 return d.slice(0,3)+'*'.repeat(d.length-5)+d.slice(-2);
}
/** Display-only receipt details picked from a verified NagorikPay response. Never used for settlement. */
export function gatewayDisplayInfo(raw:unknown):GatewayInfo{
 if(!raw||typeof raw!=='object')return {};
 const r=raw as Record<string,unknown>;const num=(x:unknown)=>{const n=Number(x);return Number.isFinite(n)&&n>=0?Math.round(n*100)/100:undefined;};
 const out:GatewayInfo={};
 const method=methodLabel(r['payment_method']??r['method']);if(method)out.method=method;
 const sender=maskSender(r['sender_number']??r['sender']);if(sender)out.sender=sender;
 const fee=num(r['fee']);if(fee!=null)out.fee=fee;
 const charged=num(r['charged_amount']);if(charged!=null)out.charged=charged;
 const t=r['date']??r['created_at'];if(typeof t==='string'&&!Number.isNaN(Date.parse(t)))out.time=new Date(t).toISOString();
 return out;
}
/** Customer-facing "Paid via" label: the real wallet (bKash, Nagad...) only; the gateway brand is never shown. */
export function paidViaLabel(gatewayMethod:string|undefined,fallback:string){
 if(gatewayMethod&&!/nagorik/i.test(gatewayMethod))return gatewayMethod;
 return /nagorik|instant pay/i.test(fallback)?'Online Payment':fallback;
}
