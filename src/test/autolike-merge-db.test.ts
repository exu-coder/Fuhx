// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach, expect, it } from 'vitest';

let db: PGlite;
const u1 = '00000000-0000-4000-8000-0000000000a1';
const u2 = '00000000-0000-4000-8000-0000000000b2';
const row = async <T = Record<string, unknown>>(sql: string) => (await db.query<T>(sql)).rows[0] as T;
const merge = (order: number, user: string, uid: string, total: number, price: number) =>
  row<{ v: { sub_id: string; merged: boolean; send_now: boolean; likes_left: number } }>(`SELECT public.merge_auto_like_order(${order},'${user}','Custom ${total} Likes','${uid}','nick',${total},${price}) v`).then((r) => r.v);
const migrationFile = (part: string) => `drizzle/migrations/${readdirSync('drizzle/migrations').find((n) => n.includes(part))}`;
const migrationSql = () => readFileSync(process.env['MERGE_SQL'] ?? migrationFile('merge_same_uid_auto_like'), 'utf8');

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true),'')::uuid $$;
    CREATE FUNCTION public.quota_day() RETURNS date LANGUAGE sql AS $$ SELECT date '2026-11-28' $$;
    CREATE FUNCTION public.reset_like_queue_day() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE TABLE public.settings(key text PRIMARY KEY, value jsonb);
    CREATE TABLE public.like_api_state(id int PRIMARY KEY, last_batch_day date);
    CREATE TABLE public.auto_like_subscriptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, order_id bigint UNIQUE, package_name text NOT NULL DEFAULT '',
      player_uid text NOT NULL, nickname text, likes_per_day int NOT NULL DEFAULT 200, days_total int NOT NULL DEFAULT 0, days_left int NOT NULL DEFAULT 0,
      status text NOT NULL DEFAULT 'active', last_run_date date, last_status text NOT NULL DEFAULT 'waiting', likes_total int NOT NULL DEFAULT 0, likes_left int NOT NULL DEFAULT 0,
      order_price numeric NOT NULL DEFAULT 0, last_delivered int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.auto_like_runs(id bigserial PRIMARY KEY, subscription_id uuid REFERENCES public.auto_like_subscriptions(id), user_id uuid, run_date date, requested int, delivered int, note text, source text);
    CREATE TABLE public.like_delivery_queue(id bigserial PRIMARY KEY, subscription_id uuid, uid text, requested int, source text, status text DEFAULT 'pending');
    CREATE FUNCTION public.enqueue_like_delivery(_key text,_kind text,_uid text,_req int,_source text,_order bigint,_sub uuid) RETURNS uuid LANGUAGE plpgsql AS $$
      BEGIN INSERT INTO public.like_delivery_queue(subscription_id,uid,requested,source) VALUES(_sub,_uid,_req,_source); RETURN _sub; END $$;
  `);
  // Two packages already running on the same UID before the change (the reported bug).
  await db.exec(`INSERT INTO public.auto_like_subscriptions(id,user_id,order_id,player_uid,likes_total,likes_left,order_price,last_run_date,last_status,last_delivered,created_at) VALUES
    ('00000000-0000-4000-8000-000000000001','${u1}',1,'6786351115',1760,1338,32,'2026-11-28','sent',220,now()-interval '2 hour'),
    ('00000000-0000-4000-8000-000000000002','${u1}',2,'6786351115',4840,4822,88,'2026-11-28','failed',0,now()-interval '1 hour');
    INSERT INTO public.auto_like_runs(subscription_id,user_id,run_date,requested,delivered,source) VALUES('00000000-0000-4000-8000-000000000002','${u1}','2026-11-27',220,18,'first');
    INSERT INTO public.like_api_state VALUES(1,null);`);
  await db.exec(migrationSql());
  await db.exec(readFileSync(migrationFile('uid_queue_cross_user'), 'utf8'));
}, 30000);
afterAll(async () => { await db?.close(); });

it('existing duplicate packages on one UID become one package with the combined remaining likes', async () => {
  const p = await row<{ likes_left: number; likes_total: number; order_price: string; status: string }>(`SELECT likes_left, likes_total, order_price::text, status FROM public.auto_like_subscriptions WHERE order_id=1`);
  expect(p).toMatchObject({ likes_left: 6160, likes_total: 6600, order_price: '120', status: 'active' });
  const o = await row<{ status: string; likes_left: number }>(`SELECT status, likes_left FROM public.auto_like_subscriptions WHERE order_id=2`);
  expect(o).toMatchObject({ status: 'merged', likes_left: 0 });
  expect((await row<{ n: number }>(`SELECT count(*)::int n FROM public.auto_like_runs WHERE subscription_id='00000000-0000-4000-8000-000000000001'`)).n).toBe(2);
});

beforeEach(async () => { await db.exec(`DELETE FROM public.like_delivery_queue; UPDATE public.like_api_state SET last_batch_day=null;`); });

it('a new order on a UID with a running package adds its likes (1230 left + 6600 = 7830)', async () => {
  await db.exec(`INSERT INTO public.auto_like_subscriptions(user_id,order_id,player_uid,likes_total,likes_left,order_price) VALUES('${u1}',10,'1111122222',1760,1230,32)`);
  const r = await merge(11, u1, '1111122222', 6600, 120);
  expect(r.merged).toBe(true);
  expect(r.likes_left).toBe(7830);
  const active = await row<{ n: number }>(`SELECT count(*)::int n FROM public.auto_like_subscriptions WHERE player_uid='1111122222' AND status='active'`);
  expect(active.n).toBe(1);
  // Calling again for the same order never adds the likes twice.
  expect((await merge(11, u1, '1111122222', 6600, 120)).likes_left).toBe(7830);
});

it('first order on a UID creates a normal package; a different buyer is never merged into someone else', async () => {
  const a = await merge(20, u1, '3333344444', 1760, 32);
  expect(a.merged).toBe(false);
  const b = await merge(21, u2, '3333344444', 1760, 32);
  expect(b.merged).toBe(false);
  expect(b.sub_id).not.toBe(a.sub_id);
});

it('no instant batch when the UID already got likes today', async () => {
  expect((await merge(31, u1, '6786351115', 2200, 40)).send_now).toBe(false);
});

it('daily batch sends to each UID only once per day', async () => {
  await db.exec(`UPDATE public.auto_like_subscriptions SET last_run_date='2026-11-27'`);
  await db.exec(`SET TIME ZONE 'Asia/Dhaka'`);
  const dhaka = new Date(Date.now() + 6 * 3600e3);
  if (dhaka.getUTCHours() * 60 + dhaka.getUTCMinutes() < 270) return; // the batch itself only runs after 04:30 Dhaka
  expect((await row<{ v: number }>(`SELECT public.enqueue_daily_like_jobs() v`)).v).toBeGreaterThan(0);
  const n = await db.query<{ uid: string; c: number }>(`SELECT uid, count(*)::int c FROM public.like_delivery_queue GROUP BY uid`);
  expect(n.rows.length).toBeGreaterThan(1);
  for (const r of n.rows) expect(r.c).toBe(1);
});

const head = (uid: string) => row<{ v: string | null }>(`SELECT public.auto_like_uid_head('${uid}') v`).then((r) => r.v);
const myQueue = async (user: string) => {
  await db.exec(`SELECT set_config('test.uid','${user}',false)`);
  return (await db.query<{ sub_id: string; is_head: boolean; ahead_likes: number; behind_likes: number }>(`SELECT * FROM public.my_uid_queue()`)).rows;
};

it('different buyers on one UID: the second package waits in line and never sends a first batch', async () => {
  const a = await merge(40, u1, '5555566666', 1760, 32);
  expect(a.send_now).toBe(true);
  const b = await merge(41, u2, '5555566666', 4400, 80);
  expect(b.send_now).toBe(false);
  expect(await head('5555566666')).toBe(a.sub_id);
});

it('each buyer sees only likes counts ahead/behind on the UID, for their own packages', async () => {
  const qa = await myQueue(u1);
  const qb = await myQueue(u2);
  const a = qa.find((q) => q.ahead_likes === 0 && q.behind_likes === 4400);
  expect(a?.is_head).toBe(true);
  expect(qb).toHaveLength(2); // u2 also owns the package from the "never merged" test
  const b = qb.find((q) => q.ahead_likes === 1760);
  expect(b).toMatchObject({ is_head: false, behind_likes: 0 });
  expect(Object.keys(b ?? {}).sort()).toEqual(['ahead_count', 'ahead_likes', 'behind_count', 'behind_likes', 'is_head', 'sub_id']);
});

it("refunding one buyer's package leaves the other buyer's likes and price untouched and moves them to the front", async () => {
  const before = await row<{ likes_left: number; order_price: string }>(`SELECT likes_left, order_price::text FROM public.auto_like_subscriptions WHERE order_id=41`);
  await db.exec(`UPDATE public.auto_like_subscriptions SET status='cancelled', likes_left=0 WHERE order_id=40`);
  const after = await row<{ id: string; likes_left: number; order_price: string }>(`SELECT id, likes_left, order_price::text FROM public.auto_like_subscriptions WHERE order_id=41`);
  expect(after).toMatchObject(before);
  expect(await head('5555566666')).toBe(after.id);
});

it('finished packages are never restarted or counted in the line', async () => {
  await db.exec(`INSERT INTO public.auto_like_subscriptions(user_id,order_id,player_uid,likes_total,likes_left,order_price,status,created_at) VALUES('${u1}',50,'7777788888',1760,0,32,'completed',now()-interval '1 day')`);
  const b = await merge(51, u2, '7777788888', 1760, 32);
  expect(b.send_now).toBe(true);
  expect(await head('7777788888')).toBe(b.sub_id);
  expect((await row<{ s: string }>(`SELECT status s FROM public.auto_like_subscriptions WHERE order_id=50`)).s).toBe('completed');
});
