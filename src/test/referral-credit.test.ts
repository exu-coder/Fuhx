// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), credit: vi.fn() }));
vi.mock('@/lib/like-queue.server',()=>({queueRpc:mocks.rpc}));
vi.mock('@/lib/firebase.server',()=>({fbCreditBalance:mocks.credit}));
import { flushReferralCredits, flushDepositReferrals } from '@/lib/referral-credit.server';
const row={id:2,referrer_id:'00000000-0000-4000-8000-000000000001',telegram_id:'123456',amount:18.20,deposit_id:123};
beforeEach(()=>{vi.clearAllMocks(); mocks.rpc.mockImplementation(async(name:string)=>name==='pending_referral_credits'?[row]:null);mocks.credit.mockResolvedValue({ok:true,balance:18.71});});
it('credits main Firebase wallet using stable deposit receipt before acknowledging',async()=>{
  await flushReferralCredits({referrer:row.referrer_id});
  expect(mocks.credit).toHaveBeenCalledWith('123456',18.20,'ref-dep-123');
  expect(mocks.rpc).toHaveBeenLastCalledWith('finish_referral_credit',{_id:2});
  expect(mocks.credit.mock.invocationCallOrder[0]).toBeLessThan(mocks.rpc.mock.invocationCallOrder[1] ?? 0);
});
it('lost Firebase response remains pending and retries the same receipt',async()=>{
  mocks.credit.mockRejectedValueOnce(new Error('lost response'));
  await expect(flushReferralCredits()).rejects.toThrow('pending retry');
  expect(mocks.rpc).not.toHaveBeenCalledWith('finish_referral_credit',{_id:2});
  await flushReferralCredits();
  expect(mocks.credit.mock.calls).toEqual([['123456',18.20,'ref-dep-123'],['123456',18.20,'ref-dep-123']]);
});
it('SQL acknowledgement outage retries the already-credited Firebase receipt',async()=>{
  mocks.rpc.mockImplementationOnce(async()=>[row]).mockRejectedValueOnce(new Error('database offline'));
  await expect(flushReferralCredits()).rejects.toThrow('pending retry');
  await flushReferralCredits();
  expect(mocks.credit).toHaveBeenNthCalledWith(2,'123456',18.20,'ref-dep-123');
});
it('commission failure cannot turn paid deposit into checkout failure',async()=>{
  mocks.credit.mockRejectedValue(new Error('Firebase offline'));
  await expect(flushDepositReferrals('buyer')).resolves.toBeUndefined();
  expect(mocks.rpc).toHaveBeenCalledWith('pending_referral_credits',{_referrer:null,_buyer:'buyer'});
});