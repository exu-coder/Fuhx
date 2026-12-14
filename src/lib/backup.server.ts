/** Owner-private export only. Never imported by browser-facing functions. */
import pythonSource from './backup-assets/restore_db.py?raw';
import restoreGuide from './backup-assets/RESTORE.md?raw';

const migrationSources = import.meta.glob('/drizzle/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const MAX_BYTES = 40_000_000;

export function assertBackupOwner(chat: string) {
  const owner = process.env['TG_LOG_CHAT_ID'];
  if (!owner || chat !== owner) throw new Error('Backup owner required');
}

export async function sendBackupDocument(chat: string, filename: string, content: string, caption: string) {
  assertBackupOwner(chat);
  const token = process.env['TG_LOG_BOT_TOKEN'];
  if (!token) throw new Error('Bot unavailable');
  const blob = new Blob([content], { type: filename.endsWith('.json') ? 'application/json' : 'text/plain;charset=utf-8' });
  if (blob.size > MAX_BYTES) throw new Error('Backup file too large');
  const form = new FormData();
  form.set('chat_id', chat);
  form.set('document', blob, filename);
  form.set('caption', caption);
  const response = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json() as { ok?: boolean; result?: { document?: { file_id?: string } } };
  if (!response.ok || result.ok !== true || !result.result?.document?.file_id) {
    // Never log provider URLs, tokens or the uploaded payload.
    throw new Error(`Backup document delivery failed (${response.status})`);
  }
  return result.result.document.file_id;
}

type Snapshot = {
  tables: Record<string, Record<string, unknown>[]>;
  metadata: Record<string, unknown>;
  snapshot_at: string;
};

export async function buildOwnerBackup(chat: string) {
  assertBackupOwner(chat);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data, error } = await supabaseAdmin.rpc('export_shop_backup');
  if (error || !data) throw new Error('Database snapshot failed');
  const snapshot = data as unknown as Snapshot;
  if (!snapshot.tables || !snapshot.metadata) throw new Error('Incomplete snapshot');
  const authUsers: { id: string; email: string | null; phone: string | null; providers: string[]; created_at: string; email_confirmed_at: string | null; phone_confirmed_at: string | null }[] = [];
  for (let page = 1; ; page++) {
    const result = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (result.error) throw new Error('Auth account export failed');
    for (const user of result.data.users) {
      authUsers.push({ id: user.id, email: user.email ?? null, phone: user.phone ?? null,
        providers: (user.identities ?? []).map(i => i.provider), created_at: user.created_at,
        email_confirmed_at: user.email_confirmed_at ?? null, phone_confirmed_at: user.phone_confirmed_at ?? null });
    }
    if (result.data.users.length < 1000) break;
  }
  const ids = new Set(authUsers.map(u => u.id));
  if (snapshot.tables['profiles']?.some(p => !ids.has(String(p['id'])))) throw new Error('Auth/profile snapshot mismatch; retry while writes are paused');
  const firebaseConfigured = Boolean(process.env['FIREBASE_SERVICE_ACCOUNT_JSON'] && process.env['FIREBASE_DATABASE_URL']);
  const hasTelegramUsers = snapshot.tables['profiles']?.some(p => Boolean(p['telegram_id']));
  if (hasTelegramUsers && !firebaseConfigured) throw new Error('Firebase configuration required for Telegram balances');
  const firebase = firebaseConfigured
    ? { included: true, root: await (await import('./firebase.server')).fbExportRoot(), read_at: new Date().toISOString() }
    : { included: false, root: null, read_at: null };
  return {
    format: 'arafat-owner-backup-v1', exported_at: new Date().toISOString(), snapshot_at: snapshot.snapshot_at,
    tables: snapshot.tables, metadata: snapshot.metadata,
    summary: Object.fromEntries(Object.entries(snapshot.tables).map(([name, rows]) => [name, rows.length])),
    auth_accounts: authUsers, firebase,
    schema_migrations: Object.entries(migrationSources).sort(([a], [b]) => a.localeCompare(b)).map(([path, sql]) => ({ name: path.split('/').pop(), sql })),
    limitations: ['No Auth password hashes or sessions', 'No environment credentials', 'No external media bytes',
      'Database/Auth/Firebase reads are not one atomic snapshot; pause writes for final migration',
      'Auth UUIDs must be migrated separately; new signup/password reset does not relink accounts',
      'Schema migrations are source history, not a native live schema dump',
      'Reconcile pending provider operations before starting jobs on target'],
  };
}

export async function sendOwnerRestoreFiles(chat: string) {
  assertBackupOwner(chat);
  await sendBackupDocument(chat, 'restore_db.py', pythonSource, 'Python restore: আগে validate, তারপর শুধু নতুন database-এ import।');
  await sendBackupDocument(chat, 'RESTORE.md', restoreGuide, 'Auth UUID, Firebase ও নিরাপদ restore-এর নির্দেশনা।');
}

export async function sendOwnerDatabaseBackup(chat: string) {
  assertBackupOwner(chat);
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: locked, error } = await supabaseAdmin.rpc('acquire_job_lock', { _name: 'owner-db-backup', _seconds: 180 });
  if (error || !locked) throw new Error('Backup busy; wait 3 minutes');
  const backup = await buildOwnerBackup(chat);
  const filename = `arafat_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const text = JSON.stringify(backup);
  await sendBackupDocument(chat, filename, text,
    `ARAFAT SHOP ব্যক্তিগত ব্যাকআপ\n${Object.keys(backup.tables).length} tables · ${Object.values(backup.summary).reduce((a, b) => a + b, 0)} rows\nFirebase: ${backup.firebase.included ? 'included' : 'not configured'}\nPassword hash/environment secret নেই; Auth আলাদা migration লাগবে।`);
  await sendOwnerRestoreFiles(chat);
  console.info('owner backup delivered', { tables: Object.keys(backup.tables).length, rows: Object.values(backup.summary).reduce((a, b) => a + b, 0), bytes: new Blob([text]).size });
}