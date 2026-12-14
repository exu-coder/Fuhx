// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach, expect, it } from 'vitest';

let db: PGlite;
const referrer = '00000000-0000-4000-8000-000000000001';
const buyer = '00000000-0000-4000-8000-000000000002';
async function value(sql: string) {
  return (await db.query<{ v: unknown }>(sql)).rows[0]?.v;
}
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,referred_by uuid,telegram_id text,balance numeric NOT NULL DEFAULT 0,bonus_balance numeric NOT NULL DEFAULT 0,ref_earned numeric NOT NULL DEFAULT 0);
    CREATE TABLE public.tcp_resellers(user_id uuid PRIMARY KEY);
    CREATE TABLE public.deposits(id bigint PRIMARY KEY,user_id uuid,amount numeric,status text);
    CREATE TABLE public.referral_commissions(id bigserial PRIMARY KEY,referrer_id uuid,buyer_id uuid,deposit_id bigint UNIQUE,amount numeric,created_at timestamptz DEFAULT now());
    CREATE TABLE public.admin_audit_log(action text,target text,details jsonb,ip text);
  `);
  await db.exec(readFileSync('drizzle/migrations/0089_referral_firebase_delivery.sql','utf8'));
  await db.exec('CREATE TRIGGER referral AFTER INSERT OR UPDATE OF status ON public.deposits FOR EACH ROW EXECUTE FUNCTION public.pay_referral_deposit_commission();');
}, 30000);
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec(`TRUNCATE public.deposits,public.referral_commissions,public.profiles,public.tcp_resellers,public.admin_audit_log RESTART IDENTITY;
    INSERT INTO public.profiles(id,balance,bonus_balance) VALUES('${referrer}',0,7);
    INSERT INTO public.profiles(id,referred_by) VALUES('${buyer}','${referrer}');`);
});
it('approved 100 deposit pays 10 into ordinary main wallet, never bonus',async()=>{
  await db.exec(`INSERT INTO public.deposits VALUES(1,'${buyer}',100,'approved');`);
  expect(await value(`SELECT balance v FROM public.profiles WHERE id='${referrer}'`)).toBe('10.00');
  expect(await value(`SELECT bonus_balance v FROM public.profiles WHERE id='${referrer}'`)).toBe('7');
  expect(await value('SELECT credit_done v FROM public.referral_commissions')).toBe(true);
});
it('Telegram commission persists for Firebase without touching ordinary or bonus balance',async()=>{
  await db.exec(`UPDATE public.profiles SET telegram_id='123456' WHERE id='${referrer}'; INSERT INTO public.deposits VALUES(1,'${buyer}',100,'approved');`);
  expect(await value(`SELECT balance v FROM public.profiles WHERE id='${referrer}'`)).toBe('0');
  expect(await value(`SELECT bonus_balance v FROM public.profiles WHERE id='${referrer}'`)).toBe('7');
  expect(await value('SELECT credit_done v FROM public.referral_commissions')).toBe(false);
  expect(await value(`SELECT ref_earned v FROM public.profiles WHERE id='${referrer}'`)).toBe('10.00');
});
it('pending/rejected deposits pay nothing, repeat approvals cannot pay twice',async()=>{
  await db.exec(`INSERT INTO public.deposits VALUES(1,'${buyer}',100,'pending'); UPDATE public.deposits SET status='rejected';`);
  expect(await value('SELECT count(*)::int v FROM public.referral_commissions')).toBe(0);
  await db.exec(`UPDATE public.deposits SET status='approved'; UPDATE public.deposits SET status='pending'; UPDATE public.deposits SET status='approved';`);
  expect(await value(`SELECT balance v FROM public.profiles WHERE id='${referrer}'`)).toBe('10.00');
  expect(await value('SELECT count(*)::int v FROM public.referral_commissions')).toBe(1);
});
it('reseller referrers earn no commission',async()=>{
  await db.exec(`INSERT INTO public.tcp_resellers VALUES('${referrer}'); INSERT INTO public.deposits VALUES(1,'${buyer}',100,'approved');`);
  expect(await value('SELECT count(*)::int v FROM public.referral_commissions')).toBe(0);
});
it('approved legacy 18.20 transfers once, preserves earned total and bonus',async()=>{
  await db.exec(`UPDATE public.profiles SET telegram_id='123456',balance=18.20,ref_earned=18.20 WHERE id='${referrer}'; INSERT INTO public.referral_commissions(referrer_id,buyer_id,deposit_id,amount) VALUES('${referrer}','${buyer}',123,5),('${referrer}','${buyer}',125,3.20),('${referrer}','${buyer}',137,10);`);
  expect(await value(`SELECT public.stage_legacy_referral_credit('${referrer}',ARRAY[1,2,3]::bigint[],18.20) v`)).toBe('18.20');
  expect(await value(`SELECT public.stage_legacy_referral_credit('${referrer}',ARRAY[1,2,3]::bigint[],18.20) v`)).toBe('0');
  expect(await value(`SELECT balance v FROM public.profiles WHERE id='${referrer}'`)).toBe('0.00');
  expect(await value(`SELECT ref_earned v FROM public.profiles WHERE id='${referrer}'`)).toBe('18.20');
  expect(await value(`SELECT bonus_balance v FROM public.profiles WHERE id='${referrer}'`)).toBe('7');
  expect(await value('SELECT count(*)::int v FROM public.referral_commissions WHERE NOT credit_done')).toBe(3);
});
it('only service can stage or acknowledge commission credits',async()=>{
  expect(await value("SELECT has_function_privilege('authenticated','public.stage_legacy_referral_credit(uuid,bigint[],numeric)','EXECUTE') v")).toBe(false);
  expect(await value("SELECT has_function_privilege('anon','public.finish_referral_credit(bigint)','EXECUTE') v")).toBe(false);
  expect(await value("SELECT has_function_privilege('service_role','public.finish_referral_credit(bigint)','EXECUTE') v")).toBe(true);
});