// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ orderId: 12 as number | null, region: 'IND', calls: [] as string[], rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  rpc: state.rpc,
  from: (table: string) => {
    const data = table === 'settings' ? null : table === 'like_delivery_queue' ? { order_id: state.orderId } : { server_name: state.region };
    return { select() { return this; }, eq() { return this; }, single: async () => ({ data, error: null }), maybeSingle: async () => ({ data, error: null }) };
  },
} }));
import { executeQueueAttempt } from '@/lib/like-queue.server';

beforeEach(() => {
  state.calls = []; state.orderId = 12; state.region = 'IND'; state.rpc.mockReset();
  state.rpc.mockImplementation(async (name: string) => ({ data: name === 'begin_like_queue_attempt' ? { url: 'https://provider.example/like?uid={uid}&server_name=BD&key=test', uid: '123456789', requested: 200, attempt: 1 } : null, error: null }));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { state.calls.push(url); return Response.json({ status: 1, LikesGivenByAPI: 100 }); }));
});
afterEach(() => vi.unstubAllGlobals());
it('the real dispatcher forwards persisted API region on both provider attempts', async () => {
  await executeQueueAttempt('job', 'owner');
  await executeQueueAttempt('job', 'owner');
  expect(state.calls).toHaveLength(2);
  expect(state.calls.map(url => new URL(url).searchParams.get('server_name'))).toEqual(['IND', 'IND']);
  expect(state.rpc).toHaveBeenCalledWith('record_like_queue_attempt', expect.objectContaining({ _delivered: 100 }));
});
it('subscription and test jobs without an order default to BD', async () => {
  state.orderId = null;
  await executeQueueAttempt('job', 'owner');
  expect(new URL(state.calls[0] ?? '').searchParams.get('server_name')).toBe('BD');
});