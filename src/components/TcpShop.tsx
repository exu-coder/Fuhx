import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { isRepeatOrder } from "@/lib/rules";
import { showTxSuccess } from '@/lib/tx-success';
import {useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {Link} from '@tanstack/react-router';
import {Bot,CheckCircle2,ArrowLeft,Clock,Shield,Check,Mic,Crown,PlayCircle} from 'lucide-react';
import {toast} from 'sonner';
import {Button} from '@/components/ui/button';
import {useAuth,useWalletBalance} from '@/hooks/useAuth';
import {useT} from '@/i18n';
import {requireOnline} from '@/lib/network';
import {buyTcp,getTcpOffers,getTcpOrders} from '@/lib/tcp-bot.functions';
import {startCheckout} from '@/lib/payment.functions';
import {tcpDetails,TCP_DEFAULT_FRIEND} from '@/lib/tcp-rules';
import vsBanner from '@/assets/tcp-voice-vs-normal.webp';
import guildApproval from '@/assets/tcp-guild-approval.jpg';
import {PaymentPicker} from '@/components/PaymentPicker';
import {KellyLoader} from '@/components/KellyLoader';
import {cn} from '@/lib/utils';
import {tcpCompareAt,discountPct} from '@/lib/discount';

const field='h-12 w-full rounded-xl border border-input bg-background px-4 text-base';
const card='tcp-card rounded-2xl border border-border bg-card p-4 sm:p-5';

const readLast=()=>{try{return JSON.parse(localStorage.getItem("fx-last-order")||"null") as {key:string;at:number}|null;}catch{return null;}};
const markOrdered=(key:string)=>{try{localStorage.setItem("fx-last-order",JSON.stringify({key,at:Date.now()}));}catch{/* storage blocked */}};
export function TcpShop(){
 const {user}=useAuth();const t=useT();const qc=useQueryClient();
 const wallet=useWalletBalance(user?.id);
 const offersFn=useServerFn(getTcpOffers),buy=useServerFn(buyTcp),ordersFn=useServerFn(getTcpOrders),checkout=useServerFn(startCheckout);
 const {data,error}=useQuery({queryKey:['tcp-offers',user?.id],enabled:!!user,queryFn:()=>offersFn()});
 const [step,setStep]=useState(0),[days,setDays]=useState(15),[name,setName]=useState(''),[join]=useState(true),[guild,setGuild]=useState(''),[friends]=useState<string[]>([TCP_DEFAULT_FRIEND]),[busy,setBusy]=useState(false),[success,setSuccess]=useState(false),[notice,setNotice]=useState(''),[photo,setPhoto]=useState(''),[seconds,setSeconds]=useState(300),[result,setResult]=useState<'active'|'failed'|'pending'|null>(null),[ack,setAck]=useState(false),[payment,setPayment]=useState<'wallet'|'instant'>('wallet');
 const [bot,setBot]=useState<'normal'|'voice'|null>(null);
 const key=useRef<string|null>(null);const tr=t;const [repeatAsk,setRepeatAsk]=useState(false);const timer=useRef<ReturnType<typeof setInterval>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearInterval(timer.current);},[]);
 const offers=bot==='voice'&&data?[data.voice]:data?.offers??[];
 const price=offers.find(o=>o.days===days)?.price??0;
  async function submit(force=false){
  const parsed=tcpDetails.safeParse({name,guild_join:join,guildid:guild,friend_uids:friends});
  if(!parsed.success){toast.error(t('tcp.invalid'));return;}if(!ack)return;if(!(await requireOnline()))return;const rk=`tcp|${bot}|${days}|${guild}`;if(!force&&isRepeatOrder(readLast(),rk,Date.now())){setRepeatAsk(true);return;}markOrdered(rk);setBusy(true);
  if(payment==='instant'){
   try{const r=await checkout({data:{kind:'tcp',days,details:parsed.data,bot_type:bot??'normal'}});window.location.assign(r.paymentUrl);}
   catch(e){setBusy(false);toast.error((e as Error).message||t('tcp.purchaseFail'));}
   return;
  }
  key.current??=crypto.randomUUID();
  try{const r=await buy({data:{request_key:key.current,days,details:parsed.data,bot_type:bot??'normal'}});setNotice(r.notice);setPhoto(r.photo);setStep(5);showTxSuccess({variant:'checkout',title:'Order Placed',detail:'TCP Bot'});const start=Date.now();let polling=false;timer.current=setInterval(()=>{const el=Date.now()-start;setSeconds(Math.max(0,Math.ceil((330000-el)/1000)));if(polling||el%5000>250&&el<330000)return;polling=true;void ordersFn().then(list=>{const o=list.find(x=>x.id===r.id);if(!o)return;const done=o.status==='active'||o.status==='failed'||(o.status==='pending'&&o.provisioning==='timeout');if(done||el>=330000){if(timer.current)clearInterval(timer.current);setResult(o.status==='active'?'active':o.status==='failed'?'failed':'pending');setSuccess(true);setBusy(false);void qc.invalidateQueries();}}).catch(()=>undefined).finally(()=>{polling=false;});},250);}
  catch{setBusy(false);toast.error(t('tcp.purchaseFail'));}
 }
 const canNext=!(busy||(step===1&&!name.trim())||(step===2&&!/^\d{5,15}$/.test(guild))||(step===4&&!ack));
 const shown=step===4?4:step+1;
 return <section className="mt-8 space-y-4 border-t border-border pt-6">
  <AlertDialog open={repeatAsk} onOpenChange={setRepeatAsk}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{tr("repeat.title")}</AlertDialogTitle><AlertDialogDescription>{tr("repeat.body")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{tr("repeat.no")}</AlertDialogCancel><AlertDialogAction onClick={()=>{setRepeatAsk(false);void submit(true);}}>{tr("repeat.yes")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  {busy&&payment==='instant'&&<KellyLoader label={t('cat.processing')}/>}
  <h2 className="flex items-center gap-2 font-display text-2xl font-bold"><Bot className="text-primary"/>{t('tcp.title')}</h2>
  {!user?<Button asChild><Link to="/auth">{t('cat.signIn')}</Link></Button>
  :error?<p role="alert">{t('tcp.loadFail')}</p>
  :!data?<p role="status">{t('auth.wait')}</p>
  :!data.configured?<p>{t('tcp.unavailable')}</p>
  :!bot?<div className="max-w-xl space-y-4">
   <div className="grid gap-3 sm:grid-cols-2">
    <button type="button" onClick={()=>{setBot('normal');setDays(15);setStep(0);}} className="tcp-card group relative overflow-hidden rounded-2xl border-2 border-primary/40 bg-card p-5 text-left shadow-lg transition-transform active:scale-[0.97] hover:-translate-y-0.5"><Bot className="mb-2 h-8 w-8 text-primary"/><b className="block font-display text-xl">Normal TCP Bot</b><span className="text-sm text-muted-foreground">15 / 30 {t('cat.days',{n:''}).trim()}</span><span className="deal-price mt-2"><s className="deal-was">৳{tcpCompareAt('normal',15,200)}</s><b className="text-lg">{t('cat.from')} ৳{data.offers[0]?.price}</b></span><span className="deal-ribbon">-{discountPct(200,tcpCompareAt('normal',15,200))}%<small>OFF</small></span></button>
    <button type="button" onClick={()=>{setBot('voice');setDays(data.voice.days);setStep(0);}} className="gold-badge tcp-card group relative overflow-hidden rounded-2xl border-2 border-accent p-5 text-left shadow-xl transition-transform active:scale-[0.97] hover:-translate-y-0.5"><span className="flex gap-2"><Crown className="mb-2 h-8 w-8"/><Mic className="mb-2 h-8 w-8"/></span><b className="block font-display text-xl">Premium Voice TCP Bot</b><span className="text-sm opacity-80">{t('cat.days',{n:data.voice.days})}</span><span className="deal-price mt-2"><s className="deal-was">৳{tcpCompareAt('voice',data.voice.days,data.voice.price)}</s><b className="text-xl">৳{data.voice.price}</b></span><span className="deal-ribbon is-hot">-{discountPct(data.voice.price,tcpCompareAt('voice',data.voice.days,data.voice.price))}%<small>HOT</small></span></button>
   </div>
   <a href="https://fflikesbd.shop" target="_blank" rel="noopener noreferrer" className={cn(card,'block space-y-3')}>
    <span className="relative block"><img src={vsBanner} alt="Premium Voice TCP Bot vs Normal TCP Bot" loading="lazy" decoding="async" className="w-full rounded-xl border border-border"/><PlayCircle className="absolute inset-0 m-auto h-14 w-14 text-primary-foreground drop-shadow-lg"/></span>
    <span className="flex items-center justify-center gap-2 text-center text-sm font-semibold"><PlayCircle size={18} className="text-destructive"/>যদি কনফিউজ থাকেন ভিডিওটি দেখুন, তাহলে তফাৎ বুঝতে পারবেন</span>
   </a>
  </div>
  :step===5?<div role="status" className={cn(card,'space-y-3 py-6 text-center')}>{success?result==='active'?<><CheckCircle2 className="mx-auto h-12 w-12 text-success"/><h3 className="text-3xl font-bold text-success">TCP BOT STARTED</h3><p className="text-sm text-muted-foreground">প্রথমবার সেটআপ হতে সর্বোচ্চ ১০ মিনিট লাগতে পারে।</p>{photo&&<img loading="lazy" decoding="async" src={photo} alt={t('tcp.photo')} className="mx-auto max-h-80 max-w-full rounded-md"/>}{notice&&<p className="whitespace-pre-wrap break-words">{notice}</p>}<Button asChild><Link to="/orders">{t('nav.orders')}</Link></Button></>:<><Clock className="mx-auto h-12 w-12 text-primary"/><h3 className="text-2xl font-bold">{result==='failed'?'FAILED':'PENDING'}</h3><p className="text-sm">{result==='failed'?'প্যানেল অর্ডারটি গ্রহণ করেনি, বট চালু হয়নি। টাকা অটো রিফান্ড হয়নি — অর্ডারটি এডমিন চেকের জন্য রেকর্ড করা আছে।':'প্যানেল ৫ মিনিটে উত্তর দেয়নি। বট এখনো চালু হয়নি, টাকা অটো রিফান্ড হয়নি — এডমিন চেক করবে। আবার অর্ডার দেওয়ার আগে এডমিনের সাথে যোগাযোগ করুন।'}</p><Button asChild><Link to="/orders">{t('nav.orders')}</Link></Button></>:<><Bot className="mx-auto h-12 w-12 animate-pulse text-primary"/><p className="font-semibold">টাকা কাটা হয়েছে — প্যানেলের উত্তরের অপেক্ষা (সর্বোচ্চ ৫ মিনিট)। আবার অর্ডার দেবেন না।</p><p>{seconds}s</p><progress className="w-full" max={330} value={330-seconds}/></>}</div>
  :<div className="max-w-xl space-y-4">
   <div className="flex items-center gap-2"><span className="rounded-full border border-border bg-card px-3 py-1 text-xs font-bold">{t('tcp.step',{n:shown})}</span><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{width:`${shown*25}%`}}/></div></div>
   {step===0?<div className={card}><h3 className="mb-3 flex items-center gap-2 font-bold"><Clock size={18} className="text-primary"/>{t('tcp.chooseDays')}</h3><div className="grid grid-cols-2 gap-3">{offers.map(o=><button type="button" key={o.days} onClick={()=>setDays(o.days)} className={cn('deal-pack relative overflow-hidden rounded-xl border-2 p-3 pt-5 text-center transition-all active:scale-95',days===o.days?'border-primary bg-primary/10 is-on':'border-border bg-background')}>{(()=>{const was=tcpCompareAt(bot??'normal',o.days,o.price);return <><span className="deal-ribbon">-{discountPct(o.price,was)}%</span><span className="block text-sm font-semibold">{t('cat.days',{n:o.days})}</span><s className="deal-was mt-1 block">৳{was}</s><b className="block text-xl">৳{o.price}</b></>;})()}</button>)}</div></div>
   :step===1?<div className={card}><label className="block space-y-2 font-bold"><span className="flex items-center gap-2"><Bot size={18} className="text-primary"/>{t('tcp.name')}</span><input className={field} maxLength={9} value={name} onChange={e=>setName(e.target.value)} aria-label={t('tcp.name')}/><span className="block text-right text-xs font-normal text-muted-foreground">{name.length}/9</span></label></div>
   :step===2?<div className={cn(card,'space-y-3')}><h3 className="flex items-center gap-2 font-bold"><Shield size={18} className="text-primary"/>{t('tcp.guild')}</h3><input className={field} value={guild} placeholder={t('tcp.guild')} onChange={e=>setGuild(e.target.value.replace(/\D/g,''))} maxLength={15} inputMode="numeric" aria-label={t('tcp.guild')}/></div>
   :<div className="space-y-4">
     <div className={cn(card,'space-y-3')}><img src={guildApproval} alt={t('tcp.guildPhoto')} loading="lazy" decoding="async" className="w-full rounded-xl border border-border"/><p role="alert" className="rounded-xl border-2 border-destructive/50 bg-destructive/10 p-3 text-sm font-semibold leading-relaxed">{t('tcp.guildWarn',{id:guild})}</p></div>
     <div className={cn(card,'paper-receipt space-y-3')}>
      <div className="flex items-center justify-between border-b border-dashed border-border pb-3"><b className="font-display">ARAFAT SHOP · {t('tcp.receipt')}</b><Bot size={20} className="text-primary"/></div>
      <Row k="Bot" v={bot==='voice'?'Premium Voice TCP Bot':'Normal TCP Bot'}/>
      <Row k={t('tcp.name')} v={name}/>
      <Row k={t('tcp.duration')} v={t('cat.days',{n:days})}/>
      <Row k={t('tcp.guild')} v={guild}/>
      
      <div className="flex items-center justify-between border-t border-dashed border-border pt-3"><span className="font-bold">{t('tcp.total')}</span><span className="text-right"><s className="deal-was block">৳{tcpCompareAt(bot??'normal',days,price)}</s><b className="text-2xl">৳{price}</b></span></div><p className="text-right text-xs font-semibold text-success">{t('deal.saved',{n:tcpCompareAt(bot??'normal',days,price)-price})}</p>
     </div>
     <PaymentPicker payment={payment} setPayment={setPayment} locked={false} balance={wallet.balance} bonus={wallet.bonus} price={price} refreshing={wallet.refreshing} onRefresh={()=>{qc.invalidateQueries({queryKey:['profile',user.id]});qc.invalidateQueries({queryKey:['telegram-balance']});}}/>
     {payment==='instant'&&<p className="text-sm text-muted-foreground">{t('cat.instantInfo')}</p>}
     <label className={cn(card,'flex cursor-pointer items-start gap-3 text-sm leading-relaxed')}><Tick on={ack} onChange={setAck}/>{t('tcp.disclaimer')}</label>
   </div>}
   <div className="flex justify-between gap-3">{<Button variant="outline" className="h-12 rounded-xl px-5" disabled={busy} onClick={()=>{key.current=null;if(step===0){setBot(null);return;}setStep(step===4?2:step-1);}}><ArrowLeft/>{t('tcp.back')}</Button>}<button className="pop-btn flex-1 text-base" disabled={!canNext} onClick={()=>step===4?void submit():setStep(step===2?4:step+1)}><span className="button_top h-12">{step===4?t('cat.pay',{n:price}):t('tcp.next')}</span></button></div>
  </div>}
 </section>;
}
function Row({k,v}:{k:string;v:string}){return <div className="flex items-start justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2.5"><span className="text-sm text-muted-foreground">{k}</span><b className="break-all text-right">{v}</b></div>;}
function Tick({on,onChange}:{on:boolean;onChange:(v:boolean)=>void}){return <span className="relative mt-0.5 shrink-0"><input type="checkbox" checked={on} onChange={e=>onChange(e.target.checked)} className="peer absolute inset-0 h-6 w-6 cursor-pointer opacity-0"/><span aria-hidden className={cn('grid h-6 w-6 place-items-center rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring',on?'border-primary bg-primary text-primary-foreground':'border-border bg-background')}>{on&&<Check size={16} strokeWidth={3}/>}</span></span>;}
