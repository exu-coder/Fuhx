// @vitest-environment node
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { fbDeductBalance, fbCreditBalance } from '@/lib/firebase.server';
const id = '123456789';
let root: Record<string, any>, puts: number, lostResponse: boolean, conflicts: number;
beforeEach(() => {
  root = { users: { [id]: { balance: 100, secret_code: 'test-only' } }, unrelated: { preserved: true } };
  puts = 0; lostResponse = false; conflicts = 0;
  vi.stubEnv('FIREBASE_DATABASE_URL', 'https://firebase.example.test');
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', JSON.stringify({ client_email: 'test@example.test', private_key: '-----BEGIN PRIVATE KEY-----\nAA==\n-----END PRIVATE KEY-----' }));
  vi.spyOn(crypto.subtle, 'importKey').mockResolvedValue({} as CryptoKey);
  vi.spyOn(crypto.subtle, 'sign').mockResolvedValue(new ArrayBuffer(1));
  vi.stubGlobal('fetch', vi.fn(async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'test-only', expires_in: 3600 });
    // Every wallet read/write must target root, never a separate balance or receipt path.
    expect(url.pathname).toBe('/.json');
    if (init?.method === 'PUT') {
      puts++;
      expect(new Headers(init.headers).get('if-match')).toBe('test-etag');
      const payload = JSON.parse(String(init.body));
      expect(payload.users[id]).toHaveProperty('balance');
      expect(Object.values(payload.order_charges[id])).toEqual(expect.arrayContaining([expect.objectContaining({ balance: payload.users[id].balance, delta: expect.any(Number) })]));
      if (conflicts-- > 0) return new Response(null, { status: 412 });
      root = payload;
      if (lostResponse) { lostResponse = false; throw new Error('response lost after commit'); }
      return Response.json(root);
    }
    return Response.json(root, { headers: { ETag: 'test-etag' } });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
it('charge and receipt share one conditional write, preserving unrelated data', async () => {
  expect(await fbDeductBalance(id, 4, 'api-test')).toEqual({ ok: true, balance: 96 });
  expect(await fbDeductBalance(id, 4, 'api-test')).toEqual({ ok: true, balance: 96 });
  expect(puts).toBe(1);
  expect(root['unrelated']).toEqual({ preserved: true });
  expect(root['users'][id].secret_code).toBe('test-only');
});
it('retry after process/lost-response crash cannot charge twice', async () => {
  lostResponse = true;
  await expect(fbDeductBalance(id, 4, 'api-test')).rejects.toThrow('response lost after commit');
  expect(await fbDeductBalance(id, 4, 'api-test')).toEqual({ ok: true, balance: 96 });
  expect(puts).toBe(1);
});
it('refund replay credits once with the same atomic receipt', async () => {
  await fbCreditBalance(id, 4, 'refund');
  expect(await fbCreditBalance(id, 4, 'refund')).toEqual({ ok: true, balance: 104 });
  expect(puts).toBe(1);
});
it('insufficient balance writes nothing and records no receipt', async () => {
  expect(await fbDeductBalance(id, 101, 'unpaid')).toEqual({ ok: false, balance: 100 });
  expect(puts).toBe(0);
  expect(root['order_charges']).toBeUndefined();
  root['users'][id].balance = 200;
  expect(await fbDeductBalance(id, 101, 'unpaid')).toEqual({ ok: true, balance: 99 });
});
it('eight ETag conflicts exhaust exactly eight writes without changing money', async () => {
  conflicts = 8;
  await expect(fbDeductBalance(id, 4, 'busy')).rejects.toThrow('Balance is busy');
  expect(puts).toBe(8);
  expect(root['users'][id].balance).toBe(100);
});
it('ETag conflicts retry from the latest root then commit both values', async () => {
  conflicts = 2;
  expect(await fbDeductBalance(id, 4, 'retry')).toEqual({ ok: true, balance: 96 });
  expect(puts).toBe(3);
});