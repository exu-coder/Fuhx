// @vitest-environment node
import { beforeAll, afterAll, beforeEach, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, chownSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import postgres from 'postgres';

// Dedicated disposable PostgreSQL with independent connections, never managed PG env.
let directory: string;
let started = false;
const pgLib = join(dirname(dirname(realpathSync("/usr/bin/initdb"))), "lib");
let db: ReturnType<typeof postgres>;
const user = '00000000-0000-0000-0000-000000000001';
const other = '00000000-0000-0000-0000-000000000002';
const command = (name: string, args: string[]) => execFileSync('runuser', ['-u', 'nobody', '--', realpathSync(`/usr/bin/${name}`), ...args], { stdio: 'pipe' });
beforeAll(async () => {
  directory = mkdtempSync(`${tmpdir()}/arafat-api-pg-`);
  chownSync(directory, 65534, 65534);
  command('initdb', ['-D', `${directory}/data`, '-A', 'trust', '-U', 'api_test', '-c', `dynamic_library_path=${pgLib}`]);
  command('pg_ctl', ['-D', `${directory}/data`, '-l', `${directory}/server.log`, '-o', `-k ${directory} -h '' -p 55439 -c max_connections=100 -c dynamic_library_path=${pgLib}`, '-w', 'start']);
  started = true;
  db = postgres({ host: directory, port: 55439, username: 'api_test', database: 'postgres', password: '', max: 70 });
  await db.unsafe('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE TABLE public.orders(id bigint);');
  await db.unsafe(readFileSync('drizzle/migrations/0036_api_keys.sql', 'utf8'));
  await db.unsafe(readFileSync('drizzle/migrations/0038_like_api_atomic_guards.sql', 'utf8'));
}, 30_000);
afterAll(async () => {
  if (db) await db.end();
  if (directory) {
    try { if (started) command('pg_ctl', ['-D', `${directory}/data`, '-m', 'immediate', '-w', 'stop']); }
    finally { rmSync(directory, { recursive: true, force: true }); }
  }
});
beforeEach(async () => { await db.unsafe('TRUNCATE public.api_requests, public.api_keys'); });
const swap = (owner: string, hash: string) => db`SELECT public.swap_api_key(${owner}::uuid, ${hash}, 'fx_live_', '1234') AS id`;
it('two simultaneous creates serialize and leave exactly one active key', async () => {
  const results = await Promise.all([swap(user, 'a'.repeat(64)), swap(user, 'b'.repeat(64))]);
  expect(results.map(r => r[0]?.['id'])).toHaveLength(2);
  const rows = await db`SELECT * FROM public.api_keys WHERE user_id=${user}::uuid`;
  expect(rows).toHaveLength(2);
  expect(rows.filter(r => r['revoked_at'] === null)).toHaveLength(1);
});
it('partial unique index rejects a second active row outside the swap RPC', async () => {
  await swap(user, 'a'.repeat(64));
  await expect(db`INSERT INTO public.api_keys(user_id,key_hash,prefix,last4) VALUES(${user}::uuid,${'b'.repeat(64)},'fx_live_','1234')`).rejects.toMatchObject({ code: '23505' });
});
it('insert conflict retries once then rolls back revocation of the previous key', async () => {
  await swap(user, 'a'.repeat(64)); await swap(other, 'b'.repeat(64));
  await expect(swap(user, 'b'.repeat(64))).rejects.toMatchObject({ code: '23505' });
  expect((await db`SELECT key_hash FROM public.api_keys WHERE user_id=${user}::uuid AND revoked_at IS NULL`)[0]?.['key_hash']).toBe('a'.repeat(64));
});
it('61 simultaneous independent-session admissions accept 60 and reject exactly one', async () => {
  const key = (await swap(user, 'a'.repeat(64)))[0]?.['id'];
  // Hold the key lock while all competing calls arrive, then release them together.
  let release: () => void = () => {};
  let acquired: () => void = () => {};
  const ready = new Promise<void>(r => { acquired = r; });
  const barrier = new Promise<void>(r => { release = r; });
  const blocker = db.begin(async tx => { await tx`SELECT id FROM public.api_keys WHERE id=${key}::uuid FOR UPDATE`; acquired(); await barrier; });
  await ready;
  const pending = Array.from({ length: 61 }, () => db`SELECT public.admit_api_request(${key}::uuid) AS count`.execute());
  release(); await blocker;
  const counts = (await Promise.all(pending)).map(r => Number(r[0]?.['count']));
  expect(counts.filter(n => n <= 60)).toHaveLength(60);
  expect(counts.filter(n => n === 61)).toHaveLength(1);
  expect((await db`SELECT count(*)::int AS count FROM public.api_requests WHERE key_id=${key}::uuid`)[0]?.['count']).toBe(60);
}, 30_000);
it('expired requests do not count toward the rolling 60/minute window', async () => {
  const key = (await swap(user, 'a'.repeat(64)))[0]?.['id'];
  await db`INSERT INTO public.api_requests(key_id,created_at) SELECT ${key}::uuid, clock_timestamp()-interval '61 seconds' FROM generate_series(1,60)`;
  expect((await db`SELECT public.admit_api_request(${key}::uuid) AS count`)[0]?.['count']).toBe(1);
});
it('revoked keys cannot record requests and browsers cannot execute privileged RPCs', async () => {
  const key = (await swap(user, 'a'.repeat(64)))[0]?.['id'];
  await db`UPDATE public.api_keys SET revoked_at=now() WHERE id=${key}::uuid`;
  expect((await db`SELECT public.admit_api_request(${key}::uuid) AS count`)[0]?.['count']).toBe(-1);
  for (const role of ['anon', 'authenticated']) {
    const rights = await db`SELECT has_function_privilege(${role}, 'public.swap_api_key(uuid,text,text,text)', 'EXECUTE') AS swap, has_function_privilege(${role}, 'public.admit_api_request(uuid)', 'EXECUTE') AS admit`;
    expect(rights[0]).toMatchObject({ swap: false, admit: false });
  }
});