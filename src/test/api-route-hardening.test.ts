// @vitest-environment node
import { beforeEach, it, expect, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), access: vi.fn(), order: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock('@/lib/api.server', () => ({ apiAccessFor: mocks.access, runApiOrder: mocks.order }));
vi.mock('@/lib/guard.server', () => ({ siteIsDown: async () => false }));
import { Route } from '@/routes/api/public/v1/like';
const invoke = () => (Route as unknown as { server: { handlers: { GET: (input: { request: Request }) => Promise<Response> } } }).server.handlers.GET({ request: new Request(`https://fflikesbd.shop/api/public/v1/like?uid=123456789&key=fx_live_${'a'.repeat(32)}`) });
beforeEach(() => {
  vi.clearAllMocks();
  const query = { select() { return this; }, eq() { return this; }, is() { return this; }, maybeSingle: async () => ({ data: { id: 'key', user_id: 'owner' } }) };
  mocks.from.mockReturnValue(query);
  mocks.rpc.mockResolvedValue({ data: 1, error: null });
  mocks.access.mockResolvedValue({ eligible: true, banned: false, telegramId: null, verifyPending: false });
  mocks.order.mockResolvedValue({ http: 200, body: { status: 1 } });
});
it('paid like orders are never request-rate limited (no admission cap)', async () => {
  mocks.rpc.mockResolvedValue({ data: 999, error: null });
  expect((await invoke()).status).toBe(200);
  expect(mocks.rpc).not.toHaveBeenCalledWith('admit_api_request', expect.anything());
  expect(mocks.order).toHaveBeenCalledOnce();
});
it('verification outage returns generic temporary 503 and never charges', async () => {
  mocks.access.mockResolvedValue({ eligible: true, banned: false, verifyPending: true });
  const response = await invoke();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: 0, error: 'server_error', message: 'Temporary error; try again in a moment' });
  expect(mocks.order).not.toHaveBeenCalled();
});
it('eligibility infrastructure errors fail closed before money paths', async () => {
  mocks.access.mockRejectedValue(new Error('private infrastructure detail'));
  const response = await invoke(); expect(response.status).toBe(503);
  expect(await response.text()).not.toContain('private infrastructure');
  expect(mocks.order).not.toHaveBeenCalled();
});
it('ineligible accounts still cannot use the endpoint', async () => {
  mocks.access.mockResolvedValue({ eligible: false, banned: false, verifyPending: false });
  expect((await invoke()).status).toBe(403); expect(mocks.order).not.toHaveBeenCalled();
});
it('keyless public calls still return 401 before any personal or money read', async () => {
  const handler = (Route as unknown as { server: { handlers: { GET: (input: { request: Request }) => Promise<Response> } } }).server.handlers.GET;
  const response = await handler({ request: new Request('https://fflikesbd.shop/api/public/v1/like?uid=123456789') });
  expect(response.status).toBe(401);
  expect(await response.json()).toMatchObject({ status: 0, error: 'invalid_key' });
  expect(mocks.from).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
  expect(mocks.access).not.toHaveBeenCalled();
  expect(mocks.order).not.toHaveBeenCalled();
});const call = (qs: string) => (Route as unknown as { server: { handlers: { GET: (input: { request: Request }) => Promise<Response> } } }).server.handlers.GET({ request: new Request(`https://fflikesbd.shop/api/public/v1/like?uid=123456789&key=fx_live_${'a'.repeat(32)}&${qs}`) });
it('day below 7 is rejected with invalid_days and never reaches ordering', async () => {
  const response = await call('day=3');
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ status: 0, error: 'invalid_days', min_days: 7, max_days: 9999 });
  expect(mocks.order).not.toHaveBeenCalled();
});
it('day 7..9999 is passed to the order as that many days', async () => {
  expect((await call('day=30')).status).toBe(200);
  expect(mocks.order).toHaveBeenCalledWith(expect.objectContaining({ days: 30 }));
  expect((await call('day=9999')).status).toBe(200);
  expect(mocks.order).toHaveBeenLastCalledWith(expect.objectContaining({ days: 9999 }));
});
