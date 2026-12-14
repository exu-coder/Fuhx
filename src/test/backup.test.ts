// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), listUsers: vi.fn(), firebase: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { rpc: mocks.rpc, auth: { admin: { listUsers: mocks.listUsers } } } }));
vi.mock('@/lib/firebase.server', () => ({ fbExportRoot: mocks.firebase }));
import { assertBackupOwner, buildOwnerBackup, sendBackupDocument, sendOwnerDatabaseBackup } from '@/lib/backup.server';

beforeEach(() => {
  vi.restoreAllMocks(); vi.clearAllMocks();
  vi.stubEnv('TG_LOG_CHAT_ID', '123456'); vi.stubEnv('TG_LOG_BOT_TOKEN', 'test-token');
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', 'configured'); vi.stubEnv('FIREBASE_DATABASE_URL', 'configured');
  mocks.rpc.mockResolvedValue({ data: { tables: { profiles: [{ id: 'user-1', telegram_id: '654321', balance: 0, bonus_balance: 100 }], future_empty_table: [] }, metadata: { profiles: {}, future_empty_table: {} }, snapshot_at: '2026-11-27T03:03:00Z' }, error: null });
  mocks.listUsers.mockResolvedValue({ data: { users: [{ id: 'user-1', email: 'test@example.invalid', created_at: '2026-01-01', identities: [{ provider: 'google' }], password_hash: 'never-export', access_token: 'never-export' }] }, error: null });
  mocks.firebase.mockResolvedValue({ users: { '654321': { balance: 273 } }, order_charges: { receipt: true } });
});
it('only owner private chat can export; denied callers make zero privileged reads', async () => {
  expect(() => assertBackupOwner('other')).toThrow();
  await expect(buildOwnerBackup('other')).rejects.toThrow();
  expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.listUsers).not.toHaveBeenCalled();
});
it('exports all snapshot tables including future empty tables, separate bonus and Firebase receipts', async () => {
  const backup = await buildOwnerBackup('123456');
  expect(backup.summary).toEqual({ profiles: 1, future_empty_table: 0 });
  expect(backup.tables['profiles']?.[0]?.['bonus_balance']).toBe(100);
  expect(backup.firebase.root).toEqual({ users: { '654321': { balance: 273 } }, order_charges: { receipt: true } });
  expect(backup.schema_migrations.some(m => m.name === '0090_owner_database_backup.sql')).toBe(true);
  expect(JSON.stringify(backup.auth_accounts)).not.toContain('never-export');
});
it('Firebase failure prevents claiming a complete backup', async () => {
  mocks.firebase.mockRejectedValue(new Error('read failed'));
  await expect(buildOwnerBackup('123456')).rejects.toThrow();
});
it('snapshot errors never produce a partial successful backup', async () => {
  mocks.rpc.mockResolvedValue({ data: null, error: { message: 'private details' } });
  await expect(buildOwnerBackup('123456')).rejects.toThrow('Database snapshot failed');
  expect(mocks.listUsers).not.toHaveBeenCalled();
});
it('concurrent or repeated export is stopped by the existing server lock', async () => {
  mocks.rpc.mockResolvedValue({ data: false, error: null });
  await expect(sendOwnerDatabaseBackup('123456')).rejects.toThrow('wait 3 minutes');
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('acquire_job_lock', { _name: 'owner-db-backup', _seconds: 180 });
  expect(mocks.listUsers).not.toHaveBeenCalled();
});
it('Telegram delivery requires both HTTP success and a confirmed document', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ok: false }, { status: 200 })));
  await expect(sendBackupDocument('123456', 'backup.json', '{}', 'Backup')).rejects.toThrow('delivery failed');
});
it('Telegram upload goes only to owner and uses a downloadable multipart document', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ ok: true, result: { document: { file_id: 'file-1' } } }));
  vi.stubGlobal('fetch', fetcher);
  expect(await sendBackupDocument('123456', 'backup.json', '{}', 'Backup')).toBe('file-1');
  const init = fetcher.mock.calls[0]?.[1] as RequestInit;
  const form = init.body as FormData;
  expect(form.get('chat_id')).toBe('123456');
  expect((form.get('document') as File).name).toBe('backup.json');
});