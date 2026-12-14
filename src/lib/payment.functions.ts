import { requestProof } from "./proof";
import {trap} from './trap';
import { createServerFn } from '@tanstack/react-start';
import { getRequestUrl } from '@tanstack/react-start/server';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { gatewayKey,gatewayRequest,confirmGatewayPayment } from './gateway.server';
import { quoteOrder } from './orders.server';
import { trustedPaymentUrl,transactionCandidates,MIN_PAYMENT_AMOUNT,requirePaymentMinimum } from './payment-rules';
import { tcpDetails,tcpBotPrice } from './tcp-rules';
export const startCheckout=createServerFn({method:'POST'}).middleware([requireSupabaseAuth, requestProof]).inputValidator(d => trap(()=>z.discriminatedUnion('kind',[
 z.object({kind:z.literal('deposit'),amount:z.number().min(MIN_PAYMENT_AMOUNT,'সর্বনিম্ন ২০ টাকা যোগ করতে পারবেন').max(50000).multipleOf(0.01),coupon:z.string().trim().min(2).max(40).optional()}),
 z.object({kind:z.literal('instant'),uid:z.string().regex(/^\d{5,16}$/),packageId:z.string().uuid().optional(),customLikes:z.number().int().min(1).max(1000000).optional()}),
 z.object({kind:z.literal('tcp'),days:z.number().int(),details:tcpDetails,bot_type:z.enum(['normal','voice']).default('normal')}),
 z.object({kind:z.literal('glory'),credits:z.number().int().min(1).max(100)}),
]).parse(d))).handler(async({data,context})=>{

 gatewayKey();
 {const {spamWatch,servicePaused}=await import('./spam.server');await spamWatch(context.userId,data.kind==='deposit'?'deposit':'checkout');if(data.kind==='tcp'&&await servicePaused('tcp'))throw new Error('TCP Bot সাময়িক বন্ধ আছে, একটু পরে চেষ্টা করুন।');}
 {const {isBanned,logAlert}=await import('./alerts.server');if(await isBanned(context.userId)){await logAlert(context.userId,'banned_checkout_attempt',{kind:data.kind});throw new Error('Your account is suspended. Contact support.');}}
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 let snapshot:any=data.kind==='instant'?await quoteOrder(data,context.userId):null;
 if(data.kind==='tcp'){
  const {tcpConfig}=await import('./tcp-bot.server');const c=await tcpConfig();
  if(!c.panel_url)throw new Error('TCP bot is unavailable right now.');
  if(!c.durations.includes(data.days)||(c.reset_limits as Record<string,number>)[String(data.days)]===undefined)throw new Error('Choose a valid duration');
  const {data:mt}=await supabaseAdmin.from('settings').select('value').eq('key','maintenance').maybeSingle();if((mt?.value as {on?:boolean}|null)?.on)throw new Error('Maintenance চলছে, একটু পরে আবার চেষ্টা করুন।');
  const {data:r}=await supabaseAdmin.from('tcp_resellers').select('user_id').eq('user_id',context.userId).maybeSingle();
  const d=data.details;snapshot={days:data.days,name:d.name,guild_join:d.guild_join,guildid:d.guild_join?d.guildid:'',friend_uids:d.friend_uids,audience:r?'reseller':'normal',bot_type:data.bot_type,price:tcpBotPrice(data.bot_type,r?c.reseller_base:c.normal_base,data.days)};
  if(snapshot.price<1)throw new Error('TCP price is not configured');
 }
 if(data.kind==='glory'){
  // Resellers buy Glory via instant pay unless the owner allowed their wallet (enforced in buyGlory).
  const g=await import('./glory.server');const c=await g.gloryConfig();
  if(!c.enabled||!c.api_key)throw new Error('FFGlory সাময়িক বন্ধ আছে।');
  const stock=await g.gloryStock(c.api_key,true).catch(()=>-1);
  if(stock<0)throw new Error('স্টক চেক করা যাচ্ছে না, একটু পরে চেষ্টা করুন।');
  if(stock<data.credits)throw new Error(stock?`আপাতত মাত্র ${stock}টি ক্রেডিট আছে।`:'আপাতত স্টক নেই।');
  const {gloryPrice}=await import('./glory-rules');snapshot={credits:data.credits,price:gloryPrice(data.credits,c.price)};
 }
 if(data.kind==='deposit'&&data.coupon){const {findUsableCoupon}=await import('./coupons.server');const c=await findUsableCoupon(supabaseAdmin,context.userId,data.coupon,data.amount);snapshot={coupon_id:c.id,coupon_code:c.code};}
 const amount=data.kind==='deposit'?data.amount:snapshot.price;
 requirePaymentMinimum(amount);
 const {data:profile}=await context.supabase.from('profiles').select('display_name').eq('id',context.userId).single();
 const email=z.string().email().safeParse(context.claims['email']);if(!email.success)throw new Error('A verified account email is required.');
 const {data:intent,error}=await supabaseAdmin.from('payment_intents').insert({user_id:context.userId,kind:data.kind,amount,snapshot}).select('id').single();
 if(error||!intent)throw new Error('Could not prepare checkout.');
 const origin=getRequestUrl().origin;
 const response=z.object({status:z.union([z.literal(true),z.literal(1),z.literal('1'),z.literal('true')]),payment_url:z.string().url()}).safeParse(await gatewayRequest('create',{
 cus_name:profile?.display_name||'Player',cus_email:email.data,amount:String(amount),success_url:`${origin}/payment-return`,cancel_url:`${origin}/payment-return?cancelled=true`,webhook_url:`${origin}/api/public/nagorikpay`,metadata:{order_id:intent.id,user_id:context.userId,type:data.kind},
 }));
 if(!response.success||!trustedPaymentUrl(response.data.payment_url))throw new Error('Checkout could not be opened. Please try again.');
 const {error:saveError}=await supabaseAdmin.from('payment_intents').update({payment_url:response.data.payment_url}).eq('id',intent.id);if(saveError)throw new Error('Could not save checkout.');
 await (await import('./activity.server')).logActivity(context.userId,'payment_link',true,{kind:data.kind,amount:Number(snapshot?.price??(data as {amount?:number}).amount??0)||undefined});
 // Owner heads-up: every generated payment link (never blocks checkout).
 {const {tgLog}=await import('./tg-log.server');const snap=(snapshot??{}) as Record<string,unknown>;
  const item=data.kind==='deposit'?'Add Money':data.kind==='instant'?`${String(snap['name']??'Likes')} · ${String(snap['likes']??'')} likes`:data.kind==='tcp'?`TCP Bot ${data.days} days (${data.bot_type})`:`FFGlory ${data.credits} credits`;
  await tgLog('Payment link created',{Type:data.kind==='deposit'?'Add Money':'Direct Pay',Item:item,Amount:`৳${amount}`,UID:data.kind==='instant'?data.uid:'',Coupon:data.kind==='deposit'?(data.coupon??''):'',Status:'Waiting for payment'},context.userId).catch(()=>undefined);}
 return {paymentUrl:response.data.payment_url};
});
export const confirmCheckout=createServerFn({method:'POST'}).middleware([requireSupabaseAuth, requestProof]).inputValidator(d => trap(()=>z.object({transaction:z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/).optional()}).parse(d))).handler(async({data,context})=>{
 if(data.transaction){try{const r=await confirmGatewayPayment(data.transaction,context.userId);if(r.status==='paid')return r;}catch(e){console.error('confirmCheckout: direct confirm failed',e);}}
 // Fallback like the Telegram bot: re-verify this user's recent pending checkouts from their payment links.
 const {data:pending}=await context.supabase.from('payment_intents').select('payment_url').eq('user_id',context.userId).eq('status','pending').not('payment_url','is',null).gte('created_at',new Date(Date.now()-45*60000).toISOString()).order('created_at',{ascending:false}).limit(5);
 for(const row of pending??[])for(const c of transactionCandidates(row.payment_url!)){try{const r=await confirmGatewayPayment(c,context.userId);if(r.status==='paid')return r;}catch(e){console.error('confirmCheckout: candidate confirm failed',e);}}
 // Webhook may already have settled the payment before the customer returned.
 const {data:paid}=await context.supabase.from('payment_intents').select('kind').eq('user_id',context.userId).eq('status','paid').gte('paid_at',new Date(Date.now()-45*60000).toISOString()).order('paid_at',{ascending:false}).limit(1).maybeSingle();
 if(paid)return {status:'paid' as const,kind:paid.kind};
 return {status:'pending' as const};
});
export const gatewayStatus=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data:admin}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});if(!admin)throw new Error('Admins only');
 return {configured:Boolean(process.env['NAGORIKPAY_API_KEY']),webhookSecretConfigured:Boolean(process.env['NAGORIKPAY_WEBHOOK_SECRET'])};
});
export const testGateway=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const {data:admin}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});if(!admin)throw new Error('Admins only');
 gatewayKey();
 const response=await fetch('https://fflikesbd.shop/api/payment/verify',{method:'POST',headers:{'API-KEY':gatewayKey(),'Content-Type':'application/json'},body:JSON.stringify({transaction_id:'ARAFAT_CONNECTION_CHECK'}),signal:AbortSignal.timeout(15000)});
 return {reachable:response.ok,authenticated:false};
});
