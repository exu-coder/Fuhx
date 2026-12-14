import { describe,it,expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifiedPaymentSchema,paymentMatches,trustedPaymentUrl,paymentLinkAllowed,checkoutMethodAllowed,requirePaymentMinimum } from '@/lib/payment-rules';
import { validWebhook } from '@/lib/gateway.server';
import { pointerTilt,clampTilt } from '@/lib/motion';
const intent={id:'11111111-1111-4111-8111-111111111111',user_id:'22222222-2222-4222-8222-222222222222',kind:'deposit',amount:100};
const payment={status:'COMPLETED',amount:'100.000',transaction_id:'TX_123',metadata:{order_id:intent.id,user_id:intent.user_id,type:'deposit'}};
describe('payment link minimum',()=>{
 it('rejects the reported ৳4 order and every price below ৳20',()=>{
  for(const amount of [4,0,-1,19,19.99,NaN,Infinity]){
   expect(paymentLinkAllowed(amount)).toBe(false);
   expect(checkoutMethodAllowed('instant',amount)).toBe(false);
   expect(()=>requirePaymentMinimum(amount)).toThrow();
  }
 });
 it('allows exactly ৳20 and larger totals',()=>{
  for(const amount of [20,20.01,32]){
   expect(paymentLinkAllowed(amount)).toBe(true);
   expect(()=>requirePaymentMinimum(amount)).not.toThrow();
  }
 });
 it('does not block wallet purchases below ৳20',()=>{
  expect(checkoutMethodAllowed('wallet',4)).toBe(true);
  expect(checkoutMethodAllowed('wallet',19.99)).toBe(true);
 });
 it('uses the final reseller payable amount, not the catalog reference price',()=>{
  expect(paymentLinkAllowed(32)).toBe(true);
  expect(checkoutMethodAllowed('instant',16)).toBe(false);
  expect(()=>requirePaymentMinimum(16)).toThrow();
 });
});
describe('verified gateway payments',()=>{
 it('requires independent COMPLETED verification before credit',()=>{expect(verifiedPaymentSchema.safeParse(payment).success).toBe(true);expect(verifiedPaymentSchema.safeParse({...payment,status:'PENDING'}).success).toBe(false);expect(verifiedPaymentSchema.safeParse({...payment,status:'ERROR'}).success).toBe(false);});
 it('binds amount, owner, intent, type and transaction',()=>{const p=verifiedPaymentSchema.parse(payment);expect(paymentMatches(p,intent,'TX_123')).toBe(true);expect(paymentMatches(p,{...intent,amount:100.01},'TX_123')).toBe(false);expect(paymentMatches(p,{...intent,user_id:'33333333-3333-4333-8333-333333333333'},'TX_123')).toBe(false);expect(paymentMatches(p,{...intent,kind:'instant'},'TX_123')).toBe(false);expect(paymentMatches(p,intent,'TX_456')).toBe(false);});
 it('allows only secure NagorikPay checkout hosts',()=>{expect(trustedPaymentUrl('https://fflikesbd.shop/pay/123')).toBe(true);expect(trustedPaymentUrl('https://nagorikpay.com.attacker.example/pay')).toBe(false);expect(trustedPaymentUrl('http://secure-pay.nagorikpay.com/pay')).toBe(false);});
 it('verifies exact raw webhook bytes and rejects stale signatures',()=>{const t='1800000000',body='transactionId=TX_123&status=completed',key='test-signing-key';const signature='sha256='+createHmac('sha256',key).update(t+'.'+body).digest('hex');expect(validWebhook(t,signature,body,key,1800000000000)).toBe(true);expect(validWebhook(t,signature,body+' ',key,1800000000000)).toBe(false);expect(validWebhook(t,signature,body,key,1800000301000)).toBe(false);expect(validWebhook(t,'invalid',body,key,1800000000000)).toBe(false);});
});
describe('tactile motion bounds',()=>{it('caps touch and phone tilt to safe normalized range',()=>{expect(clampTilt(4)).toBe(1);expect(clampTilt(-4)).toBe(-1);expect(pointerTilt(100,50,200,100)).toEqual({x:0,y:0});expect(pointerTilt(-100,1000,200,100)).toEqual({x:-1,y:1});});});
