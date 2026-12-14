import { lookupPlayer } from './uid.server';
import { parseApiDays, API_DAYS_MESSAGE } from './api-rules';
import { LIKE_STEP, customLikesError, snapCustomLikes, customPrice, isValidCatalogProduct, resellerLikePrice, instantLikesClosed, INSTANT_MAX_LIKES, quotaDayStart, uidLockStatuses } from './rules';
/** True if this UID had any finished instant like hit (even 0 likes) since 04:00 AM Dhaka. */
export async function uidHitToday(uid:string){
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data,error}=await supabaseAdmin.from('orders').select('id').eq('player_uid',uid).in('status',[...uidLockStatuses,'processing']).lte('likes',INSTANT_MAX_LIKES).gte('created_at',quotaDayStart().toISOString()).limit(1);
 if(error) throw new Error('Temporary error; try again');
 return (data?.length ?? 0) > 0;
}
export async function quoteOrder(data:{uid:string;packageId?:string | undefined;customLikes?:number | undefined;days?:number | undefined},userId?:string,opts?:{skipLookup?:boolean}) {
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');

    let name: string, likes: number, price: number;
    let fulfillment = "likes";
    let categoryName = "FF ID Like";
    let kind = "single", days = 1;
    const { data: mt } = await supabaseAdmin.from("settings").select("value").eq("key", "maintenance").maybeSingle();
    const m = mt?.value as { on?: boolean; message?: string } | null;
    if (m?.on) throw new Error(m.message || "Maintenance চলছে, একটু পরে আবার চেষ্টা করুন।");
    if (await (await import("./spam.server")).servicePaused("likes")) throw new Error("Like অর্ডার সাময়িক বন্ধ আছে, একটু পরে চেষ্টা করুন।");
    if (data.packageId) {
      const { data: pkg } = await supabaseAdmin
        .from("packages")
        .select("*")
        .eq("id", data.packageId)
        .eq("active", true)
        .single();
      if (!pkg) throw new Error("Package not available");
      if (pkg.category_id) {
        const { data: category } = await supabaseAdmin
          .from("categories")
          .select("name,fulfillment")
          .eq("id", pkg.category_id)
          .eq("active", true)
          .single();
        if (!category) throw new Error("Category not available");
        fulfillment = category.fulfillment;
        categoryName = category.name;
      }
      kind = pkg.kind;
      days = pkg.days;
      name = pkg.name;
      likes = pkg.likes;
      price = Number(pkg.price);
    } else if (data.days !== undefined) {
      // API `day=N`: N-day auto-like at the custom per-220 rate (220 likes per day).
      const n = parseApiDays(String(data.days));
      if (n === null) throw new Error(API_DAYS_MESSAGE);
      const { data: category } = await supabaseAdmin.from("categories").select("id").eq("fulfillment", "likes").eq("active", true).limit(1).maybeSingle();
      if (!category) throw new Error("Auto-like unavailable");
      const { data: s } = await supabaseAdmin.from("settings").select("value").eq("key", "custom_price_per_220").single();
      kind = "membership";
      days = n;
      likes = LIKE_STEP;
      price = customPrice(LIKE_STEP * n, Number(s?.value ?? 9));
      name = `${n} Day Auto-Like`;
    } else if (data.customLikes) {
      const { data: category } = await supabaseAdmin
        .from("categories")
        .select("id")
        .eq("fulfillment", "likes")
        .eq("active", true)
        .limit(1)
        .maybeSingle();
      if (!category) throw new Error("Custom likes unavailable");
      const { data: s } = await supabaseAdmin
        .from("settings")
        .select("value")
        .eq("key", "custom_price_per_220")
        .single();
      const minError = customLikesError(data.customLikes);
      if (minError) throw new Error(minError);
      likes = snapCustomLikes(data.customLikes);
      price = customPrice(likes, Number(s?.value ?? 9));
      name = `Custom ${likes} Likes`;
    } else throw new Error("Choose a package");

    if (!isValidCatalogProduct(price, likes, fulfillment))
      throw new Error("Product configuration is invalid. Contact support.");

    if (fulfillment === "likes" && kind !== "membership" && likes <= INSTANT_MAX_LIKES) {
      const { data: lim } = await supabaseAdmin.from("settings").select("value").eq("key", "like_limit_hit").maybeSingle();
      if (instantLikesClosed((lim?.value as { day?: string } | null)?.day))
        throw new Error("আজকের ইনস্ট্যান্ট লাইক লিমিট শেষ। সকাল ৪টার পর আবার চেষ্টা করুন, অথবা প্যাকেজ অর্ডার করুন।");
      if (await uidHitToday(data.uid))
        throw new Error("এই UID-তে আজ লাইক পাঠানো হয়েছে (0 like)। সকাল ৪টার পর আবার চেষ্টা করুন।");
    }
    let normalPrice = price, reseller = false;
    if (userId && fulfillment === "likes") {
      const { data: r } = await supabaseAdmin.from("tcp_resellers").select("user_id,like_rate").eq("user_id", userId).maybeSingle();
      if (r) {
        const { data: cfg } = await supabaseAdmin.from("tcp_config").select("reseller_like_rate").eq("id", 1).maybeSingle();
        const total = kind === "membership" ? likes * Math.max(1, days) : likes;
        price = resellerLikePrice(price, total, Number(r.like_rate ?? cfg?.reseller_like_rate ?? 0));
        reseller = true;
      }
    }

    // Public Like API hits the like provider directly; no player lookup in between.
    const player = opts?.skipLookup ? { nickname: "" } : await lookupPlayer(data.uid);
    if (!player) throw new Error("Player UID could not be verified");


 return {name,likes,price,fulfillment,categoryName,uid:data.uid,nickname:player.nickname,packageId:data.packageId || '',kind,days,normalPrice,reseller};
}
/** Payment was already deducted; direct provider hit and settlement, same as the public API. */
export async function deliverLikes(orderId:number,uid:string,likes:number){
 const {deliverDirect}=await import('./api.server');
 return deliverDirect(orderId,uid,likes,null);
}

type MergedSub={sub_id:string;merged:boolean;fresh:boolean;send_now:boolean;likes_left:number;into_order?:number|null};
/** One running package per buyer + UID: a repeat order adds its likes to the running package (SQL row-locked, idempotent per order). */
async function mergeOrCreateSub(orderId:number,order:{user_id:string;price:number}|null,o:{uid:string;nickname?:string|null;name:string},total:number):Promise<{sub:MergedSub|null;error:unknown}>{
 if(!order)return {sub:null,error:new Error('Order missing')};
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data,error}=await supabaseAdmin.rpc('merge_auto_like_order',{_order:orderId,_user:order.user_id,_name:o.name,_uid:o.uid,_nick:o.nickname??'',_total:total,_price:Number(order.price)});
 return {sub:(data as MergedSub|null)??null,error};
}
function subNote(sub:MergedSub|null,total:number){return sub?.merged?`Merged into order #${sub.into_order??'-'}: +${total} likes (${sub.likes_left} left)`:`Auto-like active: ${total} likes`;}

/** Auto-like package: tracks total likes; first batch goes now, then up to 220 daily at 04:30 AM Dhaka. */
export async function startAutoLike(orderId:number,o:{uid:string;nickname?:string|null;likes:number;days:number;name:string;kind?:string}){
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data:order}=await supabaseAdmin.from('orders').select('user_id,price').eq('id',orderId).single();
 const total=o.kind==='membership'?o.likes*Math.max(1,o.days):o.likes;
 const {sub,error}=await mergeOrCreateSub(orderId,order,o,total);
  const ok=!error&&!!sub;
 await supabaseAdmin.rpc('finish_order',{_id:orderId,_ok:ok,_note:ok?subNote(sub,total):'Auto-like setup failed'});
 if(!ok)return {ok:false as const,error:'Auto-like setup failed. Your balance has been refunded.'};
 const {instantFirstBatch}=await import('./rules');
 if(sub.send_now&&(sub.fresh||sub.merged)&&instantFirstBatch(sub.likes_left))await sendAutoLikeBatch(sub.sub_id,'first').then(r=>{if(!r.queued)throw new Error('not queued');}).catch(async(e)=>{console.error(e);const {logAlert}=await import('./alerts.server');await logAlert(order?.user_id??null,'first_batch_failed',{order:orderId}).catch(()=>undefined);const {tgLog}=await import('./tg-log.server');await tgLog(`First 220 likes NOT queued #${orderId}`,{UID:o.uid,Fix:`/sub ${orderId}`},order?.user_id).catch(()=>undefined);});
 return {ok:true as const,orderId};
}

/** Telegram refund destination is retained on the durable job. */
export async function deliverLikesTelegram(orderId:number,uid:string,likes:number,telegramId:string){
 const {deliverDirect}=await import('./api.server');
 return deliverDirect(orderId,uid,likes,telegramId);
}

/** Telegram-balance auto-like package: same schedule, but setup failure refunds to Firebase. */
export async function startAutoLikeTelegram(orderId:number,o:{uid:string;nickname?:string|null;likes:number;days:number;name:string;kind?:string},telegramId:string){
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 const {data:order}=await supabaseAdmin.from('orders').select('user_id,price').eq('id',orderId).single();
 const total=o.kind==='membership'?o.likes*Math.max(1,o.days):o.likes;
 const {sub,error}=await mergeOrCreateSub(orderId,order,o,total);
 const ok=!error&&!!sub;
 if(!ok){
  const {data}=await supabaseAdmin.rpc('settle_order_telegram',{_id:orderId,_delivered:0,_note:'Auto-like setup failed',_resp:null as never});
  const s=data as {refunded:number}|null;
  if(s&&Number(s.refunded)>0){const {fbCreditBalance}=await import('./firebase.server');await fbCreditBalance(telegramId,Number(s.refunded),`order-${orderId}-refund`).catch(console.error);}
  return {ok:false as const,error:'Auto-like setup failed. Your balance has been refunded.'};
 }
 await supabaseAdmin.rpc('finish_order',{_id:orderId,_ok:true,_note:subNote(sub,total)});
 const {instantFirstBatch}=await import('./rules');
 if(sub.send_now&&(sub.fresh||sub.merged)&&instantFirstBatch(sub.likes_left))await sendAutoLikeBatch(sub.sub_id,'first').then(r=>{if(!r.queued)throw new Error('not queued');}).catch(async(e)=>{console.error(e);const {logAlert}=await import('./alerts.server');await logAlert(order?.user_id??null,'first_batch_failed',{order:orderId}).catch(()=>undefined);const {tgLog}=await import('./tg-log.server');await tgLog(`First 220 likes NOT queued #${orderId}`,{UID:o.uid,Fix:`/sub ${orderId}`},order?.user_id).catch(()=>undefined);});
 return {ok:true as const,orderId};
}

/** All first, scheduled and manual sends share the same global queue. */
export async function sendAutoLikeBatch(subId:string,source:'first'|'daily'|'manual'|'retry',wake=true){
 const {enqueueSubscription}=await import('./like-queue.server');
 return enqueueSubscription(subId,source,wake);
}
