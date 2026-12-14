// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ access: vi.fn(), from: vi.fn(), rpc: vi.fn(), update: vi.fn(), eq: vi.fn(), is: vi.fn() }));
vi.mock('@/lib/api.server', () => ({ apiAccessFor: mocks.access, walletBalance: vi.fn(), todayApiUsage: vi.fn(), apiPackages: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => ({ middleware() { return this; }, handler(fn: unknown) { return fn; } }) }));
import { createApiKey, revokeApiKey, getApiDocs } from '@/lib/api.functions';
const invoke = (fn: unknown) => (fn as (input: { context: { userId: string } }) => Promise<unknown>)({ context: { userId: 'owner' } });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.access.mockResolvedValue({ eligible: true, banned: false, verifyPending: false });
  const query = { update: mocks.update, eq: mocks.eq, is: mocks.is };
  mocks.from.mockReturnValue(query); mocks.update.mockReturnValue(query); mocks.eq.mockReturnValue(query);
  mocks.is.mockResolvedValue({ error: null }); mocks.rpc.mockResolvedValue({ data: 'key-id', error: null });
});
it('an ineligible signed-in owner can revoke without verifying eligibility', async () => {
  mocks.access.mockResolvedValue({ eligible: false, banned: false });
  await expect(invoke(revokeApiKey)).resolves.toEqual({ ok: true });
  expect(mocks.access).not.toHaveBeenCalled();
  expect(mocks.eq).toHaveBeenCalledWith('user_id', 'owner');
});
it('an ineligible user still cannot create', async () => {
  mocks.access.mockResolvedValue({ eligible: false, banned: false });
  await expect(invoke(createApiKey)).rejects.toThrow('API access requires');
  expect(mocks.from).not.toHaveBeenCalled();
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it('revoke is owner-scoped and changes only currently active keys', async () => {
  await invoke(revokeApiKey);
  expect(mocks.eq).toHaveBeenCalledWith('user_id', 'owner');
  expect(mocks.is).toHaveBeenCalledWith('revoked_at', null);
  expect(mocks.update).toHaveBeenCalledWith({ revoked_at: expect.any(String) });
});
it('generation performs one atomic hash-only swap, never two database writes', async () => {
  const result = await invoke(createApiKey) as { key: string };
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('swap_api_key', expect.any(Object));
  const stored = mocks.rpc.mock.calls[0]?.[1];
  expect(stored._user).toBe('owner');
  expect(stored._hash).toHaveLength(64);
  expect(stored._last4).toBe(result.key.slice(-4));
  expect(JSON.stringify(stored)).not.toContain(result.key);
  expect(mocks.from).not.toHaveBeenCalled();
});
it('unverified Telegram eligibility cannot create even if site totals or reseller imply eligibility', async () => {
  mocks.access.mockResolvedValue({ eligible: true, banned: false, verifyPending: true });
  await expect(invoke(createApiKey)).rejects.toThrow('try again in a moment');
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it('pending verification returns only locked progress, never keys or documentation', async () => {
  mocks.access.mockResolvedValue({ eligible: true, banned: false, verifyPending: true, recharged: 250, remaining: 0, progress: 100 });
  expect(await invoke(getApiDocs)).toEqual({ locked: true, verifyPending: true, recharged: 250, remaining: 0, progress: 100 });
  expect(mocks.from).not.toHaveBeenCalled();
});
it('failed atomic swap does not report a usable new key', async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: { message: 'conflict' } });
  await expect(invoke(createApiKey)).rejects.toThrow('Could not create key');
});
it('a revoke write failure is not reported as success', async () => {
  mocks.is.mockResolvedValue({ error: { message: 'unavailable' } });
  await expect(invoke(revokeApiKey)).rejects.toThrow('Could not revoke key');
});