// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { fbGetDepositTotal } from '@/lib/firebase.server';
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
it('reads transactions/{telegram_uid} and counts deposit amounts, never total_deposit', async () => {
  vi.stubEnv('FIREBASE_DATABASE_URL', 'https://firebase.example.test');
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', JSON.stringify({ client_email: 'test@example.test', private_key: '-----BEGIN PRIVATE KEY-----\nAA==\n-----END PRIVATE KEY-----' }));
  vi.spyOn(crypto.subtle, 'importKey').mockResolvedValue({} as CryptoKey);
  vi.spyOn(crypto.subtle, 'sign').mockResolvedValue(new ArrayBuffer(1));
  const paths: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'test-token', expires_in: 3600 });
    paths.push(url.pathname);
    return Response.json({ one: { type: 'deposit', amount: 120 }, two: { type: 'deposit', amount: 80 }, three: { type: 'refund', amount: 40 } });
  }));
  expect(await fbGetDepositTotal('123456789')).toBe(200);
  expect(paths).toEqual(['/transactions/123456789.json']);
});