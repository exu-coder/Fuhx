import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
 quote: vi.fn(), insert: vi.fn(), provider: vi.fn(), notify: vi.fn(),
}));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => ({
 middleware() { return this; }, inputValidator() { return this; }, handler(fn: unknown) { return fn; },
}) }));
vi.mock('@tanstack/react-start/server', () => ({ getRequestUrl: () => new URL('https://fflikesbd.shop') }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/lib/proof', () => ({ requestProof: {} }));
vi.mock('@/lib/orders.server', () => ({ quoteOrder: mocks.quote }));
vi.mock('@/lib/gateway.server', () => ({ gatewayKey: vi.fn(), gatewayRequest: mocks.provider, confirmGatewayPayment: vi.fn() }));
vi.mock('@/lib/spam.server', () => ({ spamWatch: vi.fn(), servicePaused: vi.fn() }));
vi.mock('@/lib/alerts.server', () => ({ isBanned: async () => false, logAlert: vi.fn() }));
vi.mock('@/lib/activity.server', () => ({ logActivity: vi.fn() }));
vi.mock('@/lib/tg-log.server', () => ({ tgLog: mocks.notify }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
 from: () => ({ insert: mocks.insert, update: () => ({ eq: async () => ({ error: null }) }) }),
} }));

import { startCheckout } from '@/lib/payment.functions';
const checkout = startCheckout as unknown as (input: {
 data: { kind: 'instant'; uid: string; customLikes: number };
 context: { userId: string; claims: { email: string }; supabase: unknown };
}) => Promise<{ paymentUrl: string }>;
function run() {
 return checkout({ data: { kind: 'instant', uid: '10343903840', customLikes: 1760 }, context: {
  userId: '22222222-2222-4222-8222-222222222222', claims: { email: 'checkout-test@example.com' },
  supabase: { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { display_name: 'Test' } }) }) }) }) },
 } });
}
beforeEach(() => {
 vi.clearAllMocks();
 mocks.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: '11111111-1111-4111-8111-111111111111' }, error: null }) }) });
 mocks.provider.mockResolvedValue({ status: true, payment_url: 'https://fflikesbd.shop/pay/test' });
 mocks.notify.mockResolvedValue(undefined);
});
describe('server-priced checkout minimum', () => {
 it.each([4, 19.99, 16])('rejects a ৳%s quote before saving intent, calling provider or notifying Telegram', async price => {
  mocks.quote.mockResolvedValue({ price, name: 'Likes', likes: 220 });
  await expect(run()).rejects.toThrow('২০ টাকা');
  expect(mocks.insert).not.toHaveBeenCalled();
  expect(mocks.provider).not.toHaveBeenCalled();
  expect(mocks.notify).not.toHaveBeenCalled();
 });
 it('allows exactly ৳20 using the server quote', async () => {
  mocks.quote.mockResolvedValue({ price: 20, name: 'Likes', likes: 1760 });
  await expect(run()).resolves.toEqual({ paymentUrl: 'https://fflikesbd.shop/pay/test' });
  expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ amount: 20 }));
  expect(mocks.provider).toHaveBeenCalledWith('create', expect.objectContaining({ amount: '20' }));
 });
});