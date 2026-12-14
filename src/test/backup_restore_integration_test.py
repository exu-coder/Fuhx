"""Run against a disposable local PostgreSQL instance ONLY.
TEST_BACKUP_DATABASE_URL must identify a local test database, never production.
"""
import importlib.util
import os
import pathlib
import unittest

path = pathlib.Path(__file__).parents[1] / 'lib' / 'backup-assets' / 'restore_db.py'
spec = importlib.util.spec_from_file_location('restore_db', path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

@unittest.skipUnless(os.environ.get('TEST_BACKUP_DATABASE_URL', '').startswith('postgresql://nobody@127.0.0.1:55439/'), 'Requires explicitly disposable local database')
class DatabaseRestore(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import psycopg
        cls.db = psycopg.connect(os.environ['TEST_BACKUP_DATABASE_URL'], autocommit=True)
        for role in ['anon', 'authenticated', 'service_role']:
            if not cls.db.execute('SELECT 1 FROM pg_roles WHERE rolname=%s', (role,)).fetchone():
                from psycopg import sql
                cls.db.execute(sql.SQL('CREATE ROLE {}').format(sql.Identifier(role)))
        cls.db.execute("CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY); INSERT INTO auth.users VALUES('00000000-0000-4000-8000-000000000001');")
        cls.db.execute("""CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id),balance numeric,bonus_balance numeric);
            CREATE TABLE public.orders(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id uuid REFERENCES public.profiles(id),price numeric CHECK(price>=0),doubled numeric GENERATED ALWAYS AS (price*2) STORED);
            CREATE TABLE public.commission_log(id bigserial PRIMARY KEY);
            CREATE FUNCTION public.fake_credit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO public.commission_log DEFAULT VALUES; RETURN NEW; END; $$;
            CREATE TRIGGER credits AFTER INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.fake_credit();
            INSERT INTO public.profiles VALUES('00000000-0000-4000-8000-000000000001',273,100);
            INSERT INTO public.orders(user_id,price) SELECT '00000000-0000-4000-8000-000000000001',2.5 FROM generate_series(1,1101);
            TRUNCATE commission_log;""")
        migration = pathlib.Path(__file__).parents[2] / 'drizzle/migrations/0090_owner_database_backup.sql'
        cls.db.execute(migration.read_text())
        snapshot = cls.db.execute('SELECT public.export_shop_backup()').fetchone()[0]
        cls.backup = {**snapshot, 'format': 'arafat-owner-backup-v1', 'summary': {k: len(v) for k,v in snapshot['tables'].items()}}
    @classmethod
    def tearDownClass(cls): cls.db.close()
    def setUp(self):
        self.db.execute('TRUNCATE public.orders,public.profiles,public.commission_log')
    def test_restore_preserves_money_generated_columns_and_sequence_without_duplicate_commission(self):
        module.restore(self.db, self.backup)
        self.assertEqual(self.db.execute('SELECT balance,bonus_balance FROM profiles').fetchone(), (273,100))
        self.assertEqual(self.db.execute('SELECT count(*),max(doubled) FROM orders').fetchone(), (1101,5))
        self.assertEqual(self.db.execute('SELECT count(*) FROM commission_log').fetchone()[0], 0)
        self.assertEqual(self.db.execute("INSERT INTO orders(user_id,price) VALUES('00000000-0000-4000-8000-000000000001',2.5) RETURNING id").fetchone()[0], 1102)
        self.assertEqual(self.db.execute('SELECT count(*) FROM commission_log').fetchone()[0], 1)
    def test_nonempty_target_is_refused_without_modifying_wallet(self):
        self.db.execute("INSERT INTO profiles VALUES('00000000-0000-4000-8000-000000000001',9,8)")
        with self.assertRaises(ValueError): module.restore(self.db, self.backup)
        self.assertEqual(self.db.execute('SELECT balance,bonus_balance FROM profiles').fetchone(), (9,8))
    def test_bad_row_rolls_back_entire_import_and_trigger_state(self):
        import copy
        backup = copy.deepcopy(self.backup); backup['tables']['orders'][400]['price'] = -2
        with self.assertRaises(Exception): module.restore(self.db, backup)
        self.assertEqual(self.db.execute('SELECT count(*) FROM profiles').fetchone()[0], 0)
        self.assertEqual(self.db.execute("SELECT tgenabled FROM pg_trigger WHERE tgname='credits'").fetchone()[0], 'O')
    def test_missing_auth_uuid_fails_before_wallet_writes(self):
        self.db.execute('DELETE FROM auth.users')
        try:
            with self.assertRaises(ValueError): module.restore(self.db, self.backup)
            self.assertEqual(self.db.execute('SELECT count(*) FROM profiles').fetchone()[0], 0)
        finally: self.db.execute("INSERT INTO auth.users VALUES('00000000-0000-4000-8000-000000000001')")
    def test_explicit_replacement_replay_preserves_balance_no_commission(self):
        module.restore(self.db, self.backup)
        module.restore(self.db, self.backup, replace=True)
        self.assertEqual(self.db.execute('SELECT balance,bonus_balance FROM profiles').fetchone(), (273,100))
        self.assertEqual(self.db.execute('SELECT count(*) FROM commission_log').fetchone()[0], 0)

if __name__ == '__main__': unittest.main()