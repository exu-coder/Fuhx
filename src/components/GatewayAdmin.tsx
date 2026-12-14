import { useServerFn } from '@tanstack/react-start';
import { useQuery,useMutation } from '@tanstack/react-query';
import { gatewayStatus,testGateway } from '@/lib/payment.functions';
import { Button } from './ui/button';
import { KeyRound,ShieldCheck,Activity,RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { pendingPayments,reverifyPayment } from '@/lib/admin-tools.functions';
import { toast } from 'sonner';
export function GatewayAdmin(){
 const status=useServerFn(gatewayStatus);const test=useServerFn(testGateway);
 const state=useQuery({queryKey:['gateway-status'],queryFn:()=>status()});
 const check=useMutation({mutationFn:()=>test(),onSuccess:r=>toast[r.reachable?'success':'error'](r.reachable?'NagorikPay responded. Confirm credentials with a real checkout.':'NagorikPay could not be reached.'),onError:e=>toast.error(e.message)});
 return <section className="space-y-4 border-y border-border py-6"><h2 className="flex items-center gap-2 font-display text-lg font-bold"><KeyRound className="text-primary"/>NagorikPay</h2><div className="flex items-center gap-2 text-sm"><ShieldCheck className="text-primary"/>{state.data?.configured?'API key securely configured':'API key not configured'}</div><p className="text-sm text-muted-foreground">Manage NAGORIKPAY_API_KEY in Project Settings → Secrets. Keys never appear here. If your brand uses a separate signing secret, add NAGORIKPAY_WEBHOOK_SECRET there too.</p><Button variant="outline" disabled={!state.data?.configured||check.isPending} onClick={()=>check.mutate()}><Activity/>{check.isPending?'Testing':'Test connection'}</Button></section>;
}

export function PendingPayments(){
 const list=useServerFn(pendingPayments);const verify=useServerFn(reverifyPayment);
 const {data=[],refetch,isFetching}=useQuery({queryKey:['pending-payments'],queryFn:()=>list()});
 const m=useMutation({mutationFn:(v:{id:string;transaction?:string})=>verify({data:v}),onSuccess:r=>{toast[r.status==='paid'?'success':'info'](r.status==='paid'?'Payment confirmed and credited':'Provider still shows it unpaid');refetch();},onError:e=>toast.error(e.message)});
 return <section className="glass space-y-3 p-5"><div className="flex items-center justify-between"><h2 className="font-display text-lg font-bold uppercase tracking-widest">Pending Payments</h2><Button size="sm" variant="outline" disabled={isFetching} onClick={()=>refetch()}><RefreshCw className={isFetching?'animate-spin':''}/>Refresh</Button></div>
 <p className="text-xs text-muted-foreground">Checkouts from the last 3 days that did not finish. Re-verify asks NagorikPay directly; balance is added only if the provider confirms payment. Paste the customer's TrxID if you have it.</p>
 {data.length===0&&<p className="text-sm text-muted-foreground">Nothing pending</p>}
 {data.map(p=><PendingRow key={p.id} p={p} busy={m.isPending} onVerify={t=>m.mutate(t?{id:p.id,transaction:t}:{id:p.id})}/>)}
 </section>;
}
function PendingRow({p,busy,onVerify}:{p:{id:string;kind:string;amount:number;created_at:string;name:string;pin:string};busy:boolean;onVerify:(t:string)=>void}){
 const [trx,setTrx]=useState('');
 return <div className="space-y-2 rounded-lg border border-border p-3 text-sm"><p><b>৳{p.amount}</b> · {p.kind} · {p.name} (PIN {p.pin}) · {new Date(p.created_at).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'})}</p><div className="flex gap-2"><input className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background/60 px-3 text-sm outline-none focus:border-primary" placeholder="TrxID (optional)" value={trx} onChange={e=>setTrx(e.target.value.replace(/[^a-zA-Z0-9_-]/g,''))}/><Button size="sm" disabled={busy} onClick={()=>onVerify(trx)}><ShieldCheck/>Re-verify</Button></div></div>;
}
