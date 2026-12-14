// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ publicFrom: vi.fn(), privateFrom: vi.fn(), createClient: vi.fn(), access: vi.fn(), wallet: vi.fn(), usage: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => ({ middleware() { return this; }, handler(fn: unknown) { return fn; } }) }));
vi.mock('@tanstack/react-start/server', () => ({ getRequest: () => new Request('https://fflikesbd.shop/api/docs') }));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.privateFrom } }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@/lib/api.server', () => ({ apiAccessFor: mocks.access, walletBalance: mocks.wallet, todayApiUsage: mocks.usage }));
import { getPublicApiDocs } from '@/lib/api-docs.functions';
import { getApiDocs } from '@/lib/api.functions';
import { apiKeyPanelState } from '@/lib/api-key-panel';

const publicDocs = () => (getPublicApiDocs as unknown as () => Promise<Awaited<ReturnType<typeof getPublicApiDocs>>>)();
const personalDocs = () => (getApiDocs as unknown as (i: { context: { userId: string } }) => Promise<Awaited<ReturnType<typeof getApiDocs>>>)({ context: { userId: 'owner' } });
const chain = (result: unknown) => ({ select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue(result), then(resolve: (r: unknown) => unknown) { return Promise.resolve(result).then(resolve); } });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('SUPABASE_URL', 'https://backend.invalid');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_TEST_DUMMY_KEY');
  mocks.createClient.mockReturnValue({ from: mocks.publicFrom });
  mocks.publicFrom.mockImplementation((table: string) => chain({ error: null, data: table === 'categories' ? [{ id: 'likes-category' }] : [{ id: 'pkg', name: '200 Likes', likes: 200, price: '4', kind: 'single' }, { id: 'membership', name: 'Membership', likes: 3000, price: '60', kind: 'membership' }] }));
  mocks.privateFrom.mockReturnValue(chain({ error: null, data: { last4: 'abcd', created_at: '2026-10-21T00:00:00Z', revoked_at: null } }));
  mocks.access.mockResolvedValue({ eligible: true, banned: false, verifyPending: false, reseller: false, telegramId: null });
  mocks.wallet.mockResolvedValue(96); mocks.usage.mockResolvedValue(7);
});

it('signed-out public payload has all generic sections and no personal fields or privileged reads', async () => {
  const docs = await publicDocs();
  expect(Object.keys(docs).sort()).toEqual(['baseUrl', 'content', 'membershipUrl', 'packages']);
  expect(docs.baseUrl).toBe('https://fflikesbd.shop/api/public/v1/like');
  expect(docs.membershipUrl).toBe('https://fflikesbd.shop/api/public/v1/membership');
  expect(docs.packages).toEqual([{ id: 'pkg', name: '200 Likes', likes: 200, price: 4, type: 'instant', totalLikes: 200 }, { id: 'membership', name: 'Membership', likes: 3000, price: 60, type: 'auto', totalLikes: 3000 }]);
  expect(docs.content.params.map(p => p.name)).toEqual(['uid', 'key', 'package', 'day']);
  expect(Object.keys(docs.content.responses).sort()).toEqual(['already', 'auto', 'delivered', 'error', 'membership', 'pending']);
  expect(docs.content.errors.length).toBeGreaterThan(0);
  expect(Object.keys(docs.content.code)).toEqual(['curl', 'python', 'go', 'php', 'javascript']);
  expect(docs.content.code.curl).toContain('key=YOUR_API_KEY');
  const personalFields = new Set(['key', 'masked', 'last4', 'prefix', 'key_hash', 'user_id', 'telegramId', 'usage', 'recharged', 'reseller']);
  function inspect(value: unknown) {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      expect(personalFields.has(key), `unexpected personal field ${key}`).toBe(false);
      inspect(child);
    }
  }
  // Fixed example balances are not personal wallet state.
  expect(docs.content.responses.error.balance).toBe(2.5);
  expect(docs.content.responses.delivered.Balance).toBe(96);
  inspect(docs);
  expect(mocks.publicFrom.mock.calls.map(([table]) => table)).toEqual(['categories', 'packages']);
  expect(mocks.privateFrom).not.toHaveBeenCalled();
  expect(mocks.access).not.toHaveBeenCalled();
  expect(mocks.wallet).not.toHaveBeenCalled();
});
it('signed-out panel is sign-in even if an old personal response is cached', () => {
  expect(apiKeyPanelState(false, false)).toBe('sign-in');
  expect(apiKeyPanelState(false, false, { locked: false })).toBe('sign-in');
  expect(apiKeyPanelState(false, true, { locked: false })).toBe('loading');
});
it('ineligible account receives full public content alongside a locked private key panel', async () => {
  mocks.access.mockResolvedValue({ eligible: false, banned: false, verifyPending: false, recharged: 80, remaining: 120, progress: 40 });
  const docs = await publicDocs();
  const panel = await personalDocs();
  expect(docs.content.params).toHaveLength(4);
  expect(docs.content.code.python).toContain('ARAFAT_API_KEY');
  expect(panel).toEqual({ locked: true, verifyPending: false, recharged: 80, remaining: 120, progress: 40 });
  expect(apiKeyPanelState(true, false, panel)).toBe('locked');
  expect(mocks.privateFrom).not.toHaveBeenCalled();
  expect(mocks.wallet).not.toHaveBeenCalled();
});
it('eligible personal state retains masked key, balance, usage and reseller status only', async () => {
  mocks.access.mockResolvedValue({ eligible: true, banned: false, verifyPending: false, reseller: true, telegramId: 'tg-user' });
  const panel = await personalDocs();
  expect(panel).toEqual({ locked: false, reseller: true, balance: 96, usage: 7, key: { masked: 'fx_live_••••••••abcd', created_at: '2026-10-21T00:00:00Z', revoked_at: null } });
  expect(apiKeyPanelState(true, false, panel)).toBe('eligible');
  expect(mocks.wallet).toHaveBeenCalledExactlyOnceWith('owner', 'tg-user');
  expect(mocks.usage).toHaveBeenCalledExactlyOnceWith('owner');
  expect(mocks.privateFrom).toHaveBeenCalledExactlyOnceWith('api_keys');
  expect(mocks.publicFrom).not.toHaveBeenCalled();
});
it('public docs include the AI NOTE with the sequential 3-second rule', async () => {
  const docs = await publicDocs();
  expect(docs.content.aiNote.startsWith('AI NOTE')).toBe(true);
  expect(docs.content.aiNote).toContain('Never send parallel or simultaneous requests');
  expect(docs.content.aiNote).toContain('wait at least 3 SECONDS');
  expect(docs.content.aiNote).toContain('maximum 60 requests per minute per key');
});
