import importlib.util
import pathlib
import tempfile
import unittest

path = pathlib.Path(__file__).parents[1] / 'lib' / 'backup-assets' / 'restore_db.py'
spec = importlib.util.spec_from_file_location('restore_db', path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class BackupRules(unittest.TestCase):
    def fixture(self):
        return {'format': 'arafat-owner-backup-v1', 'tables': {'profiles': [{'id': 'user', 'balance': 273, 'bonus_balance': 100}], 'orders': []},
                'metadata': {'profiles': {'columns': [{'name': n} for n in ['id','balance','bonus_balance']], 'dependencies': []},
                             'orders': {'columns': [{'name': 'id'}], 'dependencies': ['profiles']}}, 'summary': {'profiles': 1, 'orders': 0}}
    def test_exact_values_and_empty_tables(self):
        tables = module.validate_backup(self.fixture())
        self.assertEqual(tables['profiles'][0]['balance'], 273)
        self.assertEqual(tables['profiles'][0]['bonus_balance'], 100)
        self.assertEqual(tables['orders'], [])
    def test_missing_rows_fail(self):
        data = self.fixture(); data['summary']['profiles'] = 2
        with self.assertRaises(ValueError): module.validate_backup(data)
    def test_missing_columns_fail(self):
        data = self.fixture(); del data['tables']['profiles'][0]['balance']
        with self.assertRaises(ValueError): module.validate_backup(data)
    def test_foreign_key_order(self):
        self.assertEqual(module.insertion_order(self.fixture()['metadata']), ['profiles', 'orders'])
    def test_cycles_fail(self):
        data = self.fixture()['metadata']; data['profiles']['dependencies'] = ['orders']
        with self.assertRaises(ValueError): module.insertion_order(data)
    def test_private_files_never_overwrite(self):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / 'backup.json'
            module.private_write(path, 'original')
            with self.assertRaises(FileExistsError): module.private_write(path, 'overwrite')
            self.assertEqual(path.read_text(), 'original')
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)

if __name__ == '__main__': unittest.main()