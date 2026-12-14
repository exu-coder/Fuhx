// @vitest-environment node
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), quote: vi.fn(), deduct: vi.fn(), filters: [] as [string, unknown][] }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock('@/lib/orders.server', () => ({ quoteOrder: mocks.quote, deliverLikes: vi.fn(), deliverLikesTelegram: vi.fn(), uidHitToday: vi.fn(async () => false) }));
vi.mock('@/lib/firebase.server', () => ({ fbDeductBalance: mocks.deduct, fbGetBalance: vi.fn(async () => 10) }));
import { runApiOrder } from '@/lib/api.server';
const uid = '123456789';
let created: number, error: unknown;
beforeEach(() => {
  vi.clearAllMocks(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-21T06:00:00Z'));
  created = Date.now() - 29 * 60_000; error = null; mocks.filters = [];
  mocks.quote.mockRejectedValue(new Error('stop before money'));
  mocks.from.mockImplementation((table: string) => {
    const result = table === 'categories' ? [{ id: 'category' }] : table === 'packages' ? [{ id: 'package', name: 'Likes', kind: 'single', likes: 200, price: 4 }] : [];
    const filters: [string, unknown][] = [];
    return { select() { return this; }, eq(k: string, v: unknown) { filters.push([k, v]); if (table === 'orders') mocks.filters.push([k,v]); return this; }, in() { return this; }, order() { return this; }, gt() { return this; }, gte(k: string, v: unknown) { filters.push([k,v]); if (table === 'orders') mocks.filters.push([k,v]); return this; }, limit: async () => ({ data: filters.some(([k,v]) => k === 'status' && v === 'processing') && created >= Date.parse(String(filters.find(([k]) => k === 'created_at')?.[1])) ? [{ id: 42, user_id: 'user-A' }] : [], error }), then(resolve: (v: unknown) => unknown) { return Promise.resolve({ data: result, error: null }).then(resolve); } };
  });
});
afterEach(() => vi.useRealTimers());
const invoke = () => runApiOrder({ userId: 'user-B', telegramId: '123456789', uid, server: 'BD' });
it('busy UID answers "already received" (status 2) with no charge', async () => {
  expect(await invoke()).toMatchObject({ http: 200, body: { status: 2, message: 'UID already received likes today', Charged: 0 } });
  expect(mocks.filters).toContainEqual(['player_uid', uid]);
  expect(mocks.filters).toContainEqual(['created_at', '2026-10-21T05:30:00.000Z']);
  expect(mocks.filters.some(([k]) => k === 'user_id')).toBe(false);
  expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.deduct).not.toHaveBeenCalled(); expect(mocks.quote).not.toHaveBeenCalled();
});
it('processing orders older than 30 minutes are ignored', async () => {
  created = Date.now() - 30 * 60_000 - 1;
  expect((await invoke()).http).toBe(400);
  expect(mocks.quote).toHaveBeenCalledOnce();
});
it('busy lookup failure fails closed before either wallet can be charged', async () => {
  error = { message: 'read failed' };
  expect((await invoke()).http).toBe(503);
  expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.deduct).not.toHaveBeenCalled();
});