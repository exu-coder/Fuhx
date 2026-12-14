import { describe, it, expect } from 'vitest';
import { INSTANT_MAX_LIKES } from '@/lib/rules';
import { paymentMatches } from '@/lib/payment-rules';
describe('instant limit and TCP instant pay', () => {
  it('instant delivery limit is 220 likes', () => { expect(INSTANT_MAX_LIKES).toBe(220); });
  it('TCP gateway payments match only TCP intents', () => {
    const id='11111111-1111-4111-8111-111111111111', u='22222222-2222-4222-8222-222222222222';
    const v={status:'COMPLETED',transaction_id:'T1',amount:93,metadata:{order_id:id,user_id:u,type:'tcp' as const}};
    expect(paymentMatches(v,{id,user_id:u,kind:'tcp',amount:93},'T1')).toBe(true);
    expect(paymentMatches(v,{id,user_id:u,kind:'instant',amount:93},'T1')).toBe(false);
  });
});
