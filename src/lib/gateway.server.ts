import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { verifiedPaymentSchema, paymentMatches, gatewayDisplayInfo } from './payment-rules';
import { INSTANT_MAX_LIKES } from './rules';
export function gatewayKey(){const key=process.env['NAGORIKPAY_API_KEY'];if(!key)throw new Error('NagorikPay is not configured yet. Contact the shop owner.');return key;}
export async function gatewayRequest(action:'create'|'verify',payload:unknown){
 const response=await fetch(`https://fflikesbd.shop/api/payment/${action}`,{method:'POST',headers:{'API-KEY':gatewayKey(),'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw new Error('NagorikPay is temporarily unavailable. Please try again.');
 try{return await response.json() as unknown;}catch{throw new Error('NagorikPay returned an unreadable response.');}
}
export function validWebhook(timestamp:string,signature:string,body:string,secret:string,now=Date.now()){
 if(!/^\d+$/.test(timestamp)||Math.abs(now/1000-Number(timestamp))>300||!/^sha256=[a-f0-9]{64}$/.test(signature))return false;
 const expected='sha256='+createHmac('sha256',secret).update(timestamp+'.'+body).digest('hex');
 return timingSafeEqual(Buffer.from(signature),Buffer.from(expected));
}
export async function confirmGatewayPayment(transaction:string,ownerId?:string){
 const raw=await gatewayRequest('verify',{transaction_id:transaction});
 const verified=verifiedPaymentSchema.safeParse(raw);
 if(!verified.success) return {status:'pending' as const};
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data:intent,error}=await supabaseAdmin.from('payment_intents').select('*').eq('id',verified.data.metadata.order_id).single();
 if(error||!intent||(ownerId&&intent.user_id!==ownerId)||!paymentMatches(verified.data,intent,transaction))throw new Error('Payment could not be matched to this checkout.');
 const {data:settled,error:settleError}=await supabaseAdmin.rpc('settle_gateway_payment',{_intent:intent.id,_transaction:transaction,_amount:verified.data.amount});
 if(settleError){if(String(settleError.message).includes('PAYMENT_EXPIRED')){const {logAlert}=await import('./alerts.server');await logAlert(intent.user_id,'expired_payment_link_paid',{Amount:`৳${verified.data.amount}`,Transaction:transaction,Note:'Paid after 30 min - manual review'});throw new Error('পেমেন্ট লিংকের ৩০ মিনিট মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে আবার নতুন করে অর্ডার করুন।');}throw new Error('Payment confirmation needs review. Please contact support.');}
 if(intent.kind==='deposit')await (await import('./referral-credit.server')).flushDepositReferrals(intent.user_id);
 // Display-only receipt details (method, masked sender, fee); never read for settlement.
 await supabaseAdmin.from('payment_intents').update({gateway_info:gatewayDisplayInfo(raw)}).eq('id',intent.id).is('gateway_info',null).then(()=>undefined,()=>undefined);
 const st=(settled??{}) as {duplicate?:boolean;bonus?:number;bonus_target?:string;coupon_code?:string|null;old_balance?:number;new_balance?:number;external_credit?:number};
 // Telegram-linked accounts: the deposit (plus coupon bonus) goes to their Firebase balance.
 const ext=Number(st.external_credit??0);
 if(ext>0){
  const {data:prof}=await supabaseAdmin.from('profiles').select('telegram_id').eq('id',intent.user_id).single();
  if(prof?.telegram_id){const fb=await import('./firebase.server');const before=st.duplicate?null:await fb.fbGetBalance(prof.telegram_id).catch(()=>null);await fb.fbCreditBalance(prof.telegram_id,ext,`dep-${intent.id}`);if(before!=null){st.old_balance=before;st.new_balance=Math.round((before+ext)*100)/100;}}
 }
 if(settled&&!st.duplicate){const {tgLog}=await import('./tg-log.server');const bonus=Number(st.bonus??0);const amt=Number(verified.data.amount);
  if(intent.kind==='deposit')await tgLog('Balance Added (NagorikPay)',{'Deposit Amount':`৳${amt.toFixed(2)}`,'Previous Balance':st.old_balance!=null?`৳${Number(st.old_balance).toFixed(2)}`:'','New Balance':st.new_balance!=null?`৳${Number(st.new_balance).toFixed(2)}`:'','Coupon Used':st.coupon_code?`YES (${st.coupon_code})`:'NO','Coupon Bonus':`৳${bonus.toFixed(2)}${bonus>0&&st.bonus_target==='bonus'?' (Bonus balance)':''}`,'Total Credited':`৳${(amt+bonus).toFixed(2)}`,Wallet:ext>0?'Telegram balance':'Website wallet',Transaction:transaction},intent.user_id).catch(()=>undefined);
  else await tgLog('Instant payment successful (NagorikPay)',{Kind:intent.kind,Amount:`৳${amt}`,Transaction:transaction},intent.user_id).catch(()=>undefined);}
 if(intent.kind==='glory'){if(!st.duplicate){const {data:go}=await supabaseAdmin.from('glory_orders').select('id').eq('request_key',`pay-${intent.id}`).maybeSingle();if(go){const {fulfillGlory}=await import('./glory.server');await fulfillGlory(String((go as {id:string}).id)).catch(()=>undefined);}}return {status:'paid' as const,kind:intent.kind};}
 if(intent.kind==='tcp'){const {wakeTcp}=await import('./tcp-bot.server');await wakeTcp().catch(()=>undefined);return {status:'paid' as const,kind:intent.kind};}
 const {data:paid}=await supabaseAdmin.from('payment_intents').select('order_id,snapshot').eq('id',intent.id).single();
 if(paid?.order_id){
  const {data:claimed,error:claimError}=await supabaseAdmin.rpc('claim_paid_order',{_id:paid.order_id});
  if(claimError)throw new Error('Payment received; order is waiting for processing.');
  if(claimed){
   const snapshot=z.object({fulfillment:z.string(),likes:z.number(),uid:z.string(),kind:z.string().optional(),days:z.number().optional(),name:z.string().optional(),nickname:z.string().nullish()}).parse(paid.snapshot);
   if(snapshot.fulfillment==='likes'&&(snapshot.kind==='membership'||snapshot.likes>INSTANT_MAX_LIKES)){
    const {startAutoLike}=await import('./orders.server');
    await startAutoLike(paid.order_id,{uid:snapshot.uid,nickname:snapshot.nickname??null,likes:snapshot.likes,days:snapshot.days??1,name:snapshot.name??'Auto-Like',kind:snapshot.kind??'single'});
   }else if(snapshot.fulfillment==='likes'){
    const {deliverLikes}=await import('./orders.server');
    await deliverLikes(paid.order_id,snapshot.uid,snapshot.likes);
   }
  }
 }
 return {status:'paid' as const,kind:intent.kind};
}
