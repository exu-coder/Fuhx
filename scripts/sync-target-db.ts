/**
 * Owner ops script: copy the live Lovable Cloud database into the NEW target database.
 * Safe to re-run (full refresh): target public data is replaced, auth users upserted by original UUID.
 * Never writes to the live database. Password comes only from TARGET_DATABASE_PASSWORD.
 * Run from the project root:  bun scripts/sync-target-db.ts
 */
import postgres from "postgres";
import fs from "fs";
import path from "path";
import { supabaseAdmin } from "../src/integrations/supabase/client.server";

const TARGET = {
  host: process.env.TARGET_DATABASE_HOST || "YOUR_SUPABASE_POOLER_HOST",
  port: 5432,
  database: "postgres",
  username: process.env.TARGET_DATABASE_USER || "postgres.YOUR_PROJECT_REF",
};
const password = process.env.TARGET_DATABASE_PASSWORD;
if (!password) throw new Error("TARGET_DATABASE_PASSWORD missing");

const MIGRATIONS_DIR = path.join(import.meta.dir, "..", "drizzle", "migrations");
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

const sql = postgres({ ...TARGET, password, ssl: "require", connect_timeout: 15, onnotice: () => {}, max: 1 });

type Snapshot = { tables: Record<string, Record<string, unknown>[]>; metadata: Record<string, { columns: { name: string; generated: string }[]; dependencies: string[] }>; snapshot_at: string };

log("Reading live snapshot (read-only)...");
const { data, error } = await supabaseAdmin.rpc("export_shop_backup");
if (error || !data) throw new Error("Live snapshot failed: " + error?.message);
const snap = data as unknown as Snapshot;
const authUsers: any[] = [];
for (let page = 1; ; page++) {
  const r = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
  if (r.error) throw r.error;
  authUsers.push(...r.data.users);
  if (r.data.users.length < 1000) break;
}
// Sign-in details (password hashes + Google/email identity links) so users keep logging in exactly as before.
const { data: credData, error: credErr } = await (supabaseAdmin.rpc as any)("export_auth_credentials");
if (credErr || !credData) throw new Error("Auth credential export failed: " + credErr?.message);
const creds = credData as { users: { id: string; encrypted_password: string | null; banned_until: string | null }[]; identities: Record<string, unknown>[] };
const liveIds = new Set(authUsers.map(u => u.id));
const credUsers = creds.users.filter(c => liveIds.has(c.id));
const credIdentities = creds.identities.filter(i => liveIds.has(String(i.user_id)));
const livePw = credUsers.filter(c => c.encrypted_password).length;
const liveRows = Object.values(snap.tables).reduce((n, r) => n + r.length, 0);
log(`Live: ${authUsers.length} auth users, ${Object.keys(snap.tables).length} tables, ${liveRows} rows, snapshot ${snap.snapshot_at}`);

const order: string[] = [];
{
  const pending = new Set(Object.keys(snap.metadata));
  while (pending.size) {
    const ready = [...pending].filter(n => !snap.metadata[n].dependencies.some(d => pending.has(d))).sort();
    if (!ready.length) throw new Error("Cyclic FK: " + [...pending].join(","));
    order.push(...ready); ready.forEach(r => pending.delete(r));
  }
}
const q = (n: string) => `public."${n.replace(/"/g, '""')}"`;

await sql.begin(async tx => {
  await tx.unsafe(`SET LOCAL statement_timeout = '300s'`);

  // 1) Auth accounts with ORIGINAL ids so the same Gmail lands on the same balance/orders.
  const users = authUsers.map(u => ({
    id: u.id, instance_id: "00000000-0000-0000-0000-000000000000", aud: u.aud || "authenticated", role: u.role || "authenticated",
    email: u.email?.trim() ? u.email : null, phone: u.phone?.trim() ? u.phone : null,
    email_confirmed_at: u.email_confirmed_at ? new Date(u.email_confirmed_at) : null,
    phone_confirmed_at: u.phone_confirmed_at ? new Date(u.phone_confirmed_at) : null,
    created_at: new Date(u.created_at), updated_at: new Date(u.updated_at || u.created_at),
    last_sign_in_at: u.last_sign_in_at ? new Date(u.last_sign_in_at) : null,
    raw_app_meta_data: JSON.stringify(u.app_metadata || {}), raw_user_meta_data: JSON.stringify(u.user_metadata || {}),
    is_super_admin: false, is_sso_user: false,
  }));
  for (let i = 0; i < users.length; i += 100) {
    await tx`INSERT INTO auth.users ${tx(users.slice(i, i + 100))}
      ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, phone = EXCLUDED.phone,
        email_confirmed_at = EXCLUDED.email_confirmed_at, raw_app_meta_data = EXCLUDED.raw_app_meta_data,
        raw_user_meta_data = EXCLUDED.raw_user_meta_data, updated_at = EXCLUDED.updated_at`;
  }
  // GoTrue only sees rows with the zero instance_id, object metadata and non-NULL token strings ("User not found" / "Database error querying schema" otherwise).
  await tx`UPDATE auth.users SET instance_id = '00000000-0000-0000-0000-000000000000'::uuid WHERE instance_id IS NULL`;
  await tx`UPDATE auth.users SET raw_app_meta_data = (raw_app_meta_data #>> '{}')::jsonb WHERE jsonb_typeof(raw_app_meta_data) = 'string'`;
  await tx`UPDATE auth.users SET raw_user_meta_data = (raw_user_meta_data #>> '{}')::jsonb WHERE jsonb_typeof(raw_user_meta_data) = 'string'`;
  for (const c of ["confirmation_token", "recovery_token", "email_change", "email_change_token_new"])
    await tx.unsafe(`UPDATE auth.users SET "${c}" = '' WHERE "${c}" IS NULL`);
  log(`Auth users upserted: ${users.length}`);

  // 1b) Password hashes + identities (Google/email links). Copied as-is, never printed.
  for (let i = 0; i < credUsers.length; i += 200) {
    const chunk = credUsers.slice(i, i + 200).map(c => ({ id: c.id, pw: c.encrypted_password ?? "", ban: c.banned_until }));
    await tx`UPDATE auth.users u SET encrypted_password = NULLIF(x.pw, ''), banned_until = x.ban::timestamptz
      FROM jsonb_to_recordset(${tx.json(chunk as any)}::jsonb) AS x(id uuid, pw text, ban text) WHERE u.id = x.id`;
  }
  await tx`DELETE FROM auth.identities WHERE user_id = ANY(${[...liveIds]}::uuid[])`;
  for (let i = 0; i < credIdentities.length; i += 200) {
    await tx`INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
      SELECT id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
      FROM jsonb_to_recordset(${tx.json(credIdentities.slice(i, i + 200) as any)}::jsonb)
        AS x(id uuid, user_id uuid, identity_data jsonb, provider text, provider_id text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz)`;
  }
  const [{ pw: tPw, idn: tIdn }] = await tx`SELECT
    (SELECT count(*)::int FROM auth.users WHERE id = ANY(${[...liveIds]}::uuid[]) AND encrypted_password IS NOT NULL AND encrypted_password <> '') AS pw,
    (SELECT count(*)::int FROM auth.identities WHERE user_id = ANY(${[...liveIds]}::uuid[])) AS idn`;
  if (tPw !== livePw) throw new Error(`Password count mismatch: ${tPw} vs ${livePw}`);
  if (tIdn !== credIdentities.length) throw new Error(`Identity count mismatch: ${tIdn} vs ${credIdentities.length}`);
  log(`Sign-in details copied: ${tPw} passwords, ${tIdn} identities`);

  // 2) Schema: apply only migrations not yet applied on the target (tracked outside public).
  await tx.unsafe(`CREATE SCHEMA IF NOT EXISTS arafat_sync; CREATE TABLE IF NOT EXISTS arafat_sync.applied (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()); CREATE TABLE IF NOT EXISTS arafat_sync.runs (id bigserial PRIMARY KEY, snapshot_at timestamptz, rows bigint, users int, finished_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await tx`SELECT name FROM arafat_sync.applied`).map(r => r.name as string));
  const files = fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith(".sql")).sort();
  let applied = 0;
  for (const f of files) {
    if (done.has(f)) continue;
    await tx.unsafe(fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8"));
    await tx`INSERT INTO arafat_sync.applied(name) VALUES (${f})`;
    applied++;
  }
  // Live column added outside the migration files.
  await tx.unsafe(`ALTER TABLE public.like_api_state ADD COLUMN IF NOT EXISTS dispatcher_at timestamptz`);
  log(`Migrations applied this run: ${applied} (total ${files.length})`);

  // 3) Schema parity check before touching data.
  const cols = await tx`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`;
  const have = new Map<string, Set<string>>();
  for (const c of cols) { if (!have.has(c.table_name)) have.set(c.table_name, new Set()); have.get(c.table_name)!.add(c.column_name); }
  for (const t of order) for (const c of snap.metadata[t].columns)
    if (!have.get(t)?.has(c.name)) throw new Error(`Target missing ${t}.${c.name}`);

  // 4) Replace target data (target only). User triggers off so no new commissions/bonuses fire.
  await tx.unsafe(`TRUNCATE ${order.map(q).join(", ")}`);
  const trig = await tx`SELECT c.relname AS t, g.tgname AS g FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND NOT g.tgisinternal AND g.tgenabled <> 'D'`;
  for (const r of trig) await tx.unsafe(`ALTER TABLE ${q(r.t)} DISABLE TRIGGER "${r.g}"`);
  let inserted = 0;
  for (const t of order) {
    const rows = snap.tables[t] || [];
    if (!rows.length) continue;
    const list = snap.metadata[t].columns.filter(c => !c.generated).map(c => `"${c.name}"`).join(", ");
    for (let i = 0; i < rows.length; i += 500) {
      await tx.unsafe(`INSERT INTO ${q(t)} (${list}) OVERRIDING SYSTEM VALUE SELECT ${list} FROM jsonb_populate_recordset(NULL::${q(t)}, $1::jsonb)`, [tx.json(rows.slice(i, i + 500) as any)] as any);
    }
    inserted += rows.length;
  }
  for (const r of trig) await tx.unsafe(`ALTER TABLE ${q(r.t)} ENABLE TRIGGER "${r.g}"`);
  log(`Rows inserted: ${inserted}`);

  // 5) Sequences in one server-side pass (avoids hundreds of round trips).
  await tx.unsafe(`DO $$ DECLARE r record; m bigint; BEGIN
    FOR r IN SELECT c.relname t, a.attname col, pg_get_serial_sequence(format('public.%I', c.relname), a.attname) s
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
        AND pg_get_serial_sequence(format('public.%I', c.relname), a.attname) IS NOT NULL
    LOOP
      EXECUTE format('SELECT max(%I)::bigint FROM public.%I', r.col, r.t) INTO m;
      IF m IS NULL THEN PERFORM setval(r.s, 1, false); ELSE PERFORM setval(r.s, m, true); END IF;
    END LOOP; END $$`);

  // 6) Exact read-back per table.
  const counts = await tx.unsafe(order.map(t => `SELECT '${t}' AS t, count(*)::int AS n FROM ${q(t)}`).join(" UNION ALL "));
  for (const c of counts) if (c.n !== (snap.tables[c.t] || []).length) throw new Error(`Count mismatch ${c.t}: ${c.n} vs ${(snap.tables[c.t] || []).length}`);
  const [{ n: authN }] = await tx`SELECT count(*)::int AS n FROM auth.users`;
  await tx`INSERT INTO arafat_sync.runs(snapshot_at, rows, users) VALUES (${snap.snapshot_at}, ${inserted}, ${authN})`;
  log(`Verified: ${order.length} tables match exactly, auth users on target: ${authN}`);
});

const [bal] = await sql`SELECT count(*)::int AS profiles, coalesce(sum(balance),0)::text AS main, coalesce(sum(bonus_balance),0)::text AS bonus FROM public.profiles`;
log(`Target totals: ${bal.profiles} profiles, main balance ${bal.main}, bonus ${bal.bonus}`);
await sql.end();
log("SYNC DONE");
