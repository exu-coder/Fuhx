// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn(), depositTotal: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock('@/integrations/supabase/auth-middleware', () => ({ requireSupabaseAuth: {} }));
vi.mock('@tanstack/react-start', () => ({ createServerFn: () => ({ middleware() { return this; }, handler(fn: unknown) { return fn; } }) }));
vi.mock('@/lib/firebase.server', () => ({ fbGetDepositTotal: mocks.depositTotal }));

import { apiAccessFor } from '@/lib/api.server';

beforeEach(() => { vi.clearAllMocks(); });

describe('server-side lifetime recharge', () => {
  function dataFor(telegramId: string | null, siteAmount: number) {
    mocks.from.mockImplementation((table: string) => {
      const result = { data: table === 'profiles' ? { telegram_id: telegramId, banned: false } : table === 'deposits' ? [{ amount: siteAmount }] : null, error: null };
      const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range: vi.fn().mockResolvedValue(result), single: vi.fn().mockResolvedValue(result), maybeSingle: vi.fn().mockResolvedValue(result), then(resolve: (v: unknown) => unknown) { return Promise.resolve(result).then(resolve); } };
      return query;
    });
  }
  it('combines the 120 bot deposit total with 80 approved site deposits exactly once', async () => {
    dataFor('123456789', 80);
    mocks.depositTotal.mockResolvedValue(120);
    const access = await apiAccessFor('website-user');
    expect(access.recharged).toBe(200);
    expect(access.eligible).toBe(true);
    expect(mocks.depositTotal).toHaveBeenCalledExactlyOnceWith('123456789');
  });
  it('never reads Firebase for a website-native account', async () => {
    dataFor(null, 200);
    expect((await apiAccessFor('website-user')).recharged).toBe(200);
    expect(mocks.depositTotal).not.toHaveBeenCalled();
  });
  it('includes old and new site deposits beyond the 1000-row query cap', async () => {
    dataFor(null, 0);
    const fallback = mocks.from.getMockImplementation();
    mocks.from.mockImplementation((table: string) => {
      if (table !== 'deposits') return fallback?.(table);
      return { select() { return this; }, eq() { return this; }, order() { return this; }, range: async (offset: number) => ({ data: offset === 0 ? Array.from({ length: 1000 }, () => ({ amount: 1 })) : [{ amount: 200 }], error: null }) };
    });
    expect((await apiAccessFor('website-user')).recharged).toBe(1200);
  });
  it('returns site-only locked progress and unknown Telegram verification on read failure', async () => {
    dataFor('123456789', 80);
    mocks.depositTotal.mockRejectedValue(new Error('Firebase read failed'));
    expect(await apiAccessFor('website-user')).toMatchObject({ recharged: 80, remaining: 120, progress: 40, eligible: false, verifyPending: true });
  });
  it('a site-only total above 200 never guesses verified eligibility during an outage', async () => {
    dataFor('123456789', 250);
    mocks.depositTotal.mockRejectedValue(new Error('Firebase read failed'));
    expect(await apiAccessFor('website-user')).toMatchObject({ recharged: 250, eligible: false, verifyPending: true });
  });
});