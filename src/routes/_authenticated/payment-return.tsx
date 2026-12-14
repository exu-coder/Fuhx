import { showTxSuccess } from '@/lib/tx-success';
import type { GatewayInfo } from '@/lib/payment-rules';
import { createFileRoute,Link,useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect,useState } from 'react';
import { z } from 'zod';
import { confirmCheckout } from '@/lib/payment.functions';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { KellyLoader } from '@/components/KellyLoader';
import { ShieldCheck,RefreshCw } from 'lucide-react';
export const Route=createFileRoute('/_authenticated/payment-return')({
  staticData: { sitemap: false },
 validateSearch:z.object({transaction_id:z.string().max(120).optional(),transactionId:z.string().max(120).optional(),cancelled:z.coerce.boolean().optional()}),
 head:()=>({meta:[{title:'Payment confirmation — ARAFAT SHOP'},{name:'description',content:'Check your secure ARAFAT SHOP payment.'},{property:'og:title',content:'Payment confirmation — ARAFAT SHOP'},{property:'og:description',content:'Confirming your ARAFAT SHOP deposit or instant order payment.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'},{name:'robots',content:'noindex'}]}),component:PaymentReturn,
});
function PaymentReturn(){
 const search=Route.useSearch();const verify=useServerFn(confirmCheckout);const qc=useQueryClient();const navigate=useNavigate();
 const [status,setStatus]=useState<'checking'|'paid'|'pending'|'error'>(search.cancelled?'pending':'checking');const [attempt,setAttempt]=useState(0);const [message,setMessage]=useState('');
 const transaction=search.transaction_id || search.transactionId;
 useEffect(()=>{if(search.cancelled){setStatus('pending');return;}let active=true;verify({data:{transaction}}).then(r=>{if(!active)return;setStatus(r.status);if(r.status==='pending'&&attempt<6)setTimeout(()=>active&&setAttempt(n=>n+1),5000);if(r.status==='paid'){void supabase.from('payment_intents').select('id,amount,order_id,paid_at,transaction_id,kind,gateway_info').eq('status','paid').order('paid_at',{ascending:false}).limit(1).maybeSingle().then(({data:i})=>{const deposit=i?.kind==='deposit'||!i;showTxSuccess({variant:deposit?'deposit':'checkout',title:'Payment Confirmed',to:deposit?'/account':'/orders',amount:i?Number(i.amount):undefined,receipt:i?{ref:i.order_id?`#${i.order_id}`:`PAY-${i.id.slice(0,8).toUpperCase()}`,method:'Online Payment',amount:Number(i.amount),time:i.paid_at||new Date().toISOString(),trx:i.transaction_id??undefined,gateway:(i.gateway_info??undefined) as GatewayInfo|undefined}:undefined});void navigate({to:deposit?'/account':'/orders',replace:true});});void qc.invalidateQueries();}}).catch((e:unknown)=>{if(active){const m=e instanceof Error?e.message:'';setStatus('error');setMessage(m.includes('৩০ মিনিট')?m:'Could not confirm yet. Please retry or contact support.');}});return()=>{active=false;};},[transaction,search.cancelled,attempt,verify,qc,navigate]);
 // Paid: the receipt popup replaces the old "Payment confirmed" card and we move straight to the wallet/orders page.
 if(status==='paid')return <section className="mx-auto max-w-md py-14 text-center"><KellyLoader label="Opening receipt" /></section>;
 return <section className="mx-auto max-w-md py-14 text-center">{status==='checking' && <KellyLoader label="Verifying payment" />}<ShieldCheck className="mx-auto h-16 w-16 text-primary"/><h1 className="mt-6 text-2xl font-bold sm:text-3xl">{search.cancelled?'Checkout cancelled':status==='checking'?'Checking payment':'Confirmation pending'}</h1><p className="my-4 text-muted-foreground">{message || 'Money is added only after payment is verified.'}</p>{!search.cancelled && <Button disabled={status==='checking'} onClick={()=>{setStatus('checking');setAttempt(n=>n+1);}}><RefreshCw/>Check again</Button>}<div className="mt-6 flex justify-center gap-3"><Button asChild variant="outline"><Link to="/account">My Account</Link></Button><Button asChild><Link to="/orders">My Orders</Link></Button></div></section>;
}
