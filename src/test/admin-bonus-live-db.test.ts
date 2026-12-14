// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach, expect, it } from 'vitest';

let db: PGlite;
const a = '00000000-0000-4000-8000-0000000000a1';
const b = '00000000-0000-4000-8000-0000000000b2';
const c = '00000000-0000-4000-8000-0000000000c3';
const d = '00000000-0000-4000-8000-0000000000d4';
const value = async (sql: string) => (await db.query<{ v: unknown }>(sql)).rows[0]?.v;
const stats = async () => (await db.query<{ v: { live: number; live_signed_in: number; paid: number } }>('SELECT public.admin_live_stats(120) v')).rows[0]!.v;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY, display_name text, support_pin text NOT NULL DEFAULT '', telegram_id text,
      balance numeric NOT NULL DEFAULT 0, bonus_balance numeric NOT NULL DEFAULT 0 CHECK (bonus_balance >= 0), total_spend numeric NOT NULL DEFAULT 0);
    CREATE TABLE public.deposits(id bigserial PRIMARY KEY, user_id uuid, status text);
    CREATE TABLE public.admin_audit_log(admin_id uuid, action text, target text, details jsonb, ip text);
  `);
  await db.exec(readFileSync('drizzle/migrations/0092_live_visitors_and_bonus_adjust.sql', 'utf8'));
}, 30000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec(`TRUNCATE public.profiles, public.deposits, public.admin_audit_log, public.live_visitors;
    INSERT INTO public.profiles(id, bonus_balance, balance) VALUES ('${a}', 10, 5);`);
});

it('admin bonus add goes to bonus balance only and is audited', async () => {
  expect(await value(`SELECT public.admin_adjust_bonus('${a}', 50, 'gift', null, 'web') v`)).toBe('60');
  expect(await value(`SELECT balance v FROM public.profiles WHERE id='${a}'`)).toBe('5');
  expect(await value(`SELECT action v FROM public.admin_audit_log`)).toBe('bonus_adjust');
});

it('admin bonus minus can never push bonus below 0', async () => {
  await expect(db.query(`SELECT public.admin_adjust_bonus('${a}', -11, 'x', null, 'web')`)).rejects.toThrow(/BONUS_INVALID/);
  expect(await value(`SELECT bonus_balance v FROM public.profiles WHERE id='${a}'`)).toBe('10');
  expect(await value(`SELECT public.admin_adjust_bonus('${a}', -10, 'x', null, 'web') v`)).toBe('0');
});

it('live counts only visitors seen in the last 2 minutes and drops rows older than 1 hour', async () => {
  await db.exec(`INSERT INTO public.live_visitors(visitor_id, user_id, last_seen) VALUES
    ('aaaaaaaaaaaaaaaa1', '${a}', now()), ('aaaaaaaaaaaaaaaa2', null, now() - interval '60 seconds'),
    ('aaaaaaaaaaaaaaaa3', null, now() - interval '5 minutes'), ('aaaaaaaaaaaaaaaa4', null, now() - interval '2 hours');`);
  const s = await stats();
  expect(s.live).toBe(2);
  expect(s.live_signed_in).toBe(1);
  expect(await value('SELECT count(*)::int v FROM public.live_visitors')).toBe(3);
});

it('paid users = balance, spend, Telegram-linked or an approved deposit (same as the recharge gate)', async () => {
  await db.exec(`UPDATE public.profiles SET balance = 0, bonus_balance = 10 WHERE id='${a}';
    INSERT INTO public.profiles(id, total_spend) VALUES ('${b}', 4);
    INSERT INTO public.profiles(id, telegram_id) VALUES ('${c}', '123');
    INSERT INTO public.profiles(id) VALUES ('${d}');
    INSERT INTO public.deposits(user_id, status) VALUES ('${d}', 'pending');`);
  expect((await stats()).paid).toBe(2);
  await db.exec(`INSERT INTO public.deposits(user_id, status) VALUES ('${d}', 'approved');`);
  expect((await stats()).paid).toBe(3);
});
