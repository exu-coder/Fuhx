// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, expect, it } from 'vitest';
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,balance numeric,bonus_balance numeric);
    CREATE TABLE public.orders(id bigint PRIMARY KEY,user_id uuid REFERENCES profiles(id),price numeric);
    CREATE TABLE public.future_empty_table(key text PRIMARY KEY);
    INSERT INTO profiles VALUES('00000000-0000-4000-8000-000000000001',273,100);
    INSERT INTO orders SELECT n,'00000000-0000-4000-8000-000000000001',2.5 FROM generate_series(1,1101) n;`);
  await db.exec(readFileSync('drizzle/migrations/0090_owner_database_backup.sql', 'utf8'));
}, 30_000);
afterAll(async () => { await db?.close(); });
it('snapshot includes every row beyond API 1000 limit and empty future tables', async () => {
  const result = await db.query<{ backup: { tables: Record<string, unknown[]>; metadata: Record<string, { dependencies: string[] }> } }>('SELECT public.export_shop_backup() backup');
  const backup = result.rows[0]?.backup;
  expect(backup?.tables['orders']?.length).toBe(1101);
  expect(backup?.tables['future_empty_table']).toEqual([]);
  expect(backup?.metadata['orders']?.dependencies).toEqual(['profiles']);
  expect(backup?.tables['profiles']?.[0]).toMatchObject({ balance: 273, bonus_balance: 100 });
});
it('anonymous and signed-in customers have no export permission; service only', async () => {
  const result = await db.query<{ anon: boolean; customer: boolean; service: boolean }>(`SELECT has_function_privilege('anon','public.export_shop_backup()','EXECUTE') anon,has_function_privilege('authenticated','public.export_shop_backup()','EXECUTE') customer,has_function_privilege('service_role','public.export_shop_backup()','EXECUTE') service`);
  expect(result.rows[0]).toEqual({ anon: false, customer: false, service: true });
});