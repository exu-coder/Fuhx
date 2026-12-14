// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import { API_GAP_MS, LIKE_API_TIMEOUT_MS, parseLikesGiven } from '@/lib/rules';

let db: PGlite;
async function scalar(sql: string, args: unknown[] = []) {
  const r = await db.query<{ v: any }>(sql, args);
  return r.rows[0]?.v;
}
async function job(key = 'a') {
  return scalar("select public.enqueue_like_delivery($1,'test','123456',200,'test') v", [key]);
}
async function claim(owner = 'owner') { return scalar('select public.claim_like_queue_job($1) v', [owner]); }
async function begin(id: string, owner = 'owner') { return scalar('select public.begin_like_queue_attempt($1,$2) v', [id, owner]); }
async function record(id: string, attempt: number, ok = true, likes = 200) {
  await scalar("select public.record_like_queue_attempt($1,'owner',$2,$3,$4,'{}','test') v", [id, attempt, ok, likes]);
}
async function finish(id: string) { return scalar("select public.finish_like_queue_job($1,'owner') v", [id]); }

describe('transactional global like queue', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(readFileSync('src/test/like-queue-fixture.sql', 'utf8'));
    const settlementFixtures: Array<[string, string]> = [
      ['drizzle/migrations/0008_delivered_likes_billing_admin_tools.sql','settle_likes_order'],
      ['drizzle/migrations/0021_telegram_login_firebase_balance.sql','settle_order_telegram'],
      ['drizzle/migrations/0025_like_api_bot_parity_and_tool_limits.sql','record_like_api_result'],
    ];
    for (const [path, functionName] of settlementFixtures) {
      const sql = readFileSync(path, 'utf8');
      const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${functionName}(`);
      const end = sql.indexOf('$$;', start);
      if (start < 0 || end < 0) throw new Error(`Missing real ${functionName} fixture`);
      await db.exec(sql.slice(start, end + 3));
    }
    await db.exec(readFileSync('drizzle/migrations/0026_serialized_like_delivery_queue.sql', 'utf8'));
    await db.exec(readFileSync('drizzle/migrations/0027_like_queue_recovery_and_daily_guard.sql', 'utf8'));
    await db.exec(readFileSync('drizzle/migrations/0028_like_queue_carry_forward_cap.sql', 'utf8'));
  }, 30000);
  afterAll(async () => { await db?.close(); });
  beforeEach(async () => {
    await db.exec("DELETE FROM public.like_delivery_queue; DELETE FROM public.orders; DELETE FROM public.profiles; DELETE FROM public.like_apis; DELETE FROM public.auto_like_subscriptions; DELETE FROM public.settings; UPDATE public.like_api_state SET active_job=NULL,dispatcher_owner=NULL,active_pair=0,next_member=0,rotation_day=public.quota_day(),last_batch_day=NULL; INSERT INTO public.like_apis(queue_position) SELECT generate_series(1,8);");
  });
  it('dispatches 1,2,1,2 with zero intentional gap and a 60s timeout', async () => {
    const positions = [];
    for (let n = 0; n < 4; n++) {
      const id = await job(String(n)); await claim(); const a = await begin(id);
      positions.push(await scalar('select queue_position v from public.like_apis where id=$1', [a.api_id]));
      await record(id, 1); await finish(id);
    }
    expect(positions).toEqual([1,2,1,2]);
    expect(API_GAP_MS).toBe(0); expect(LIKE_API_TIMEOUT_MS).toBe(60000);
  });
  it('deduplicates submissions and rejects a second dispatcher while a call is active', async () => {
    const id = await job(); expect(await job()).toBe(id);
    await claim(); await begin(id);
    expect(await claim('other-instance')).toMatchObject({ blocked: true, id });
    expect(await begin(id)).toBeNull();
    expect(await scalar('select count(*)::int v from public.like_delivery_queue')).toBe(1);
  });
  it('uses API 2 alone when 1 is exhausted, then advances to pair 3,4', async () => {
    await db.exec('UPDATE public.like_apis SET used_today=30 WHERE queue_position=1');
    const id = await job(); await claim(); const a = await begin(id);
    expect(await scalar('select queue_position v from public.like_apis where id=$1',[a.api_id])).toBe(2);
    await record(id,1); await finish(id);
    await db.exec('UPDATE public.like_apis SET used_today=30 WHERE queue_position=2');
    const next = await job('next'); await claim(); const b = await begin(next);
    expect(await scalar('select queue_position v from public.like_apis where id=$1',[b.api_id])).toBe(3);
  });
  it('allows only one failover to the partner, never a third call', async () => {
    const id=await job(); await db.query("UPDATE public.like_delivery_queue SET kind='order' WHERE id=$1",[id]);
    await db.exec("INSERT INTO public.orders(id) VALUES(1) ON CONFLICT DO NOTHING");
    await db.query('UPDATE public.like_delivery_queue SET order_id=1 WHERE id=$1',[id]);
    await claim(); const first=await begin(id); await record(id,1,false,0);
    const second=await begin(id);
    expect(second.api_id).not.toBe(first.api_id);
    expect(await scalar('select queue_position v from public.like_apis where id=$1',[second.api_id])).toBe(2);
    await record(id,2,false,0); expect(await begin(id)).toBeNull();
  });
  it('valid zero response ends the job without quota consumption or failover', async () => {
    const id=await job(); await claim(); const a=await begin(id); await record(id,1,true,0);
    expect(await begin(id)).toBeNull();
    expect(await scalar('select used_today v from public.like_apis where id=$1',[a.api_id])).toBe(0);
  });
  it('counts positive deliveries only once even if result persistence is replayed', async () => {
    const id=await job(); await claim(); const a=await begin(id);
    await record(id,1,true,49); await record(id,1,true,49);
    expect(await scalar('select used_today v from public.like_apis where id=$1',[a.api_id])).toBe(1);
  });
  it('skips circuit-broken APIs for 30 minutes after five failures', async () => {
    const api=await scalar('select id v from public.like_apis where queue_position=1');
    for(let n=0;n<5;n++) await scalar("select public.record_like_api_result($1,0,false,'failure') v",[api]);
    expect(await scalar('select extract(epoch from cooldown_until-now())::int v from public.like_apis where id=$1',[api])).toBeGreaterThan(1790);
    const id=await job(); await claim(); const a=await begin(id);
    expect(a.api_id).not.toBe(api);
  });
  it('daily reset restarts pair 1/API 1, retains fixed total usage', async () => {
    await db.exec("UPDATE public.like_apis SET used_today=30,used_total=19,quota_mode='fixed'; UPDATE public.like_api_state SET active_pair=3,next_member=1,rotation_day=public.quota_day()-1;");
    await scalar('select public.reset_like_queue_day() v');
    expect(await scalar('select jsonb_build_array(active_pair,next_member) v from public.like_api_state')).toEqual([0,0]);
    expect(await scalar('select jsonb_build_array(used_today,used_total) v from public.like_apis limit 1')).toEqual([0,19]);
  });
  it('queue and API table cannot be read by a browser role', async () => {
    expect(await scalar("select has_table_privilege('anon','public.like_apis','SELECT') v")).toBe(false);
    expect(await scalar("select has_table_privilege('authenticated','public.like_delivery_queue','SELECT') v")).toBe(false);
    expect(await scalar("select has_function_privilege('authenticated','public.claim_like_queue_job(text)','EXECUTE') v")).toBe(false);
  });
  it('daily enqueue is paused or guarded once per quota day', async () => {
    await db.exec("INSERT INTO public.settings VALUES('auto_like_paused','{\"on\":true}'); INSERT INTO public.auto_like_subscriptions DEFAULT VALUES;");
    expect(await scalar('select public.enqueue_daily_like_jobs() v')).toBe(0);
    await db.exec("DELETE FROM public.settings; UPDATE public.like_api_state SET last_batch_day=public.quota_day();");
    expect(await scalar('select public.enqueue_daily_like_jobs() v')).toBe(0);
  });
  it('falls back to after-before when the explicit counter is zero', () => {
    expect(parseLikesGiven({ LikesGivenByAPI:0, LikesbeforeCommand:100, LikesafterCommand:149 })).toBe(49);
  });
  it('first batch and daily batch share one per-day delivery even before settlement', async () => {
    const sub = await scalar('insert into public.auto_like_subscriptions default values returning id v');
    const first = await scalar("select public.enqueue_like_delivery('first','subscription','123456',200,'first',NULL,$1) v",[sub]);
    const daily = await scalar("select public.enqueue_like_delivery('daily','subscription','123456',200,'daily',NULL,$1) v",[sub]);
    expect(first).toBe(daily);
    expect(await scalar('select count(*)::int v from public.like_delivery_queue')).toBe(1);
  });
  it('failure before dispatch safely releases ownership but never replays an interrupted call', async () => {
    const id = await job(); await claim();
    expect(await scalar("select public.recover_like_queue_owner('owner') v")).toBe('recoverable');
    expect(await claim('replacement')).toMatchObject({ id, status: 'ready' });
    await begin(id,'replacement');
    expect(await scalar("select public.recover_like_queue_owner('replacement') v")).toBe('uncertain');
    expect(await claim()).toMatchObject({ blocked: true });
    expect(await begin(id,'replacement')).toBeNull();
  });
  it('settles an actual wallet order once, charging ৳0.98 for 49/200 and refunding ৳3.02', async () => {
    const user = '00000000-0000-4000-8000-000000000001';
    await db.query('insert into public.profiles(id) values($1)',[user]);
    await db.query('insert into public.orders(id,user_id,likes,price) values(9,$1,200,4)',[user]);
    const id=await scalar("select public.enqueue_like_delivery('order:9','order','123456',200,'instant',9) v");
    await claim(); await begin(id); await record(id,1,true,49); await finish(id); await finish(id);
    expect(await scalar('select jsonb_build_array(balance,total_spend) v from public.profiles')).toEqual([3.02,0.98]);
    expect(await scalar('select status v from public.orders where id=9')).toBe('completed');
  });
  it('persists a Telegram refund without touching the website wallet', async () => {
    const user='00000000-0000-4000-8000-000000000002';
    await db.query('insert into public.profiles(id,balance) values($1,100)',[user]);
    await db.query('insert into public.orders(id,user_id,likes,price) values(10,$1,200,4)',[user]);
    const id=await scalar("select public.enqueue_like_delivery('order:10','order','123456',200,'instant',10,NULL,'123') v");
    await claim(); await begin(id); await record(id,1,true,0); await finish(id);
    expect(await scalar('select balance::float v from public.profiles')).toBe(100);
    expect(await scalar('select external_refund::float v from public.like_delivery_queue where id=$1',[id])).toBe(4);
    expect(await scalar('select status v from public.orders where id=10')).toBe('refunded');
  });
  it('carried daily jobs cannot deliver another full batch after today already ran', async () => {
    const sub=await scalar('insert into public.auto_like_subscriptions default values returning id v');
    const id=await scalar("select public.enqueue_like_delivery('carried','subscription','123456',200,'daily',NULL,$1) v",[sub]);
    await db.query('update public.auto_like_subscriptions set last_run_date=public.quota_day() where id=$1',[sub]);
    await claim(); expect(await begin(id)).toEqual({ cancelled: true });
    expect(await scalar('select attempt v from public.like_delivery_queue where id=$1',[id])).toBe(0);
  });
  it('admin verified uncertain delivery settles once without a new API attempt', async () => {
    const id=await job(); await claim(); await begin(id);
    await scalar("select public.recover_like_queue_owner('owner') v");
    await db.query("update public.like_delivery_queue set started_at=now()-interval '3 minutes' where id=$1",[id]);
    await scalar('select public.resolve_uncertain_like_job($1,49) v',[id]);
    expect(await claim()).toMatchObject({ status: 'settling' });
    expect(await begin(id)).toBeNull(); await finish(id);
    expect(await scalar('select attempt v from public.like_delivery_queue where id=$1',[id])).toBe(1);
    expect(await scalar('select status v from public.like_delivery_queue where id=$1',[id])).toBe('completed');
  });
});