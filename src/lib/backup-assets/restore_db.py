#!/usr/bin/env python3
"""ARAFAT owner backup importer. Default: validate only; never writes to the source.

Install: python -m pip install 'psycopg[binary]'
Set TARGET_DATABASE_URL to the NEW database's direct/session connection string.
Run: python restore_db.py arafat_backup.json
Apply: python restore_db.py arafat_backup.json --apply --confirm RESTORE_NEW_DATABASE
Schema: python restore_db.py arafat_backup.json --extract-schema ./schema
Firebase: python restore_db.py arafat_backup.json --firebase-output ./firebase.json
"""
import argparse
import json
import os
from pathlib import Path


def validate_backup(data):
    if data.get('format') != 'arafat-owner-backup-v1':
        raise ValueError('Unsupported or incomplete backup format')
    tables, metadata, summary = data['tables'], data['metadata'], data['summary']
    if not tables or set(tables) != set(metadata) or set(tables) != set(summary):
        raise ValueError('Table manifest mismatch')
    for name, rows in tables.items():
        if not isinstance(rows, list) or len(rows) != summary[name]:
            raise ValueError('Row count mismatch: ' + name)
        columns = {c['name'] for c in metadata[name]['columns']}
        if any(not isinstance(row, dict) or set(row) != columns for row in rows):
            raise ValueError('Column mismatch: ' + name)
    return tables


def insertion_order(metadata):
    pending, ordered = set(metadata), []
    while pending:
        ready = sorted(n for n in pending if not (set(metadata[n]['dependencies']) & pending))
        if not ready:
            raise ValueError('Cyclic foreign keys require a native database restore')
        ordered.extend(ready)
        pending.difference_update(ready)
    return ordered


def private_write(path, text):
    # Refuse overwrites, especially an existing backup or credentials file.
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w', encoding='utf-8') as f:
        f.write(text)


def restore(conn, data, replace=False):
    from psycopg import sql
    tables = validate_backup(data)
    order = insertion_order(data['metadata'])
    with conn.transaction(), conn.cursor() as cur:
        cur.execute("SET LOCAL lock_timeout = '10s'")
        cur.execute("SET LOCAL statement_timeout = '120s'")
        cur.execute('SELECT id::text FROM auth.users')
        target_users = {r[0] for r in cur.fetchall()}
        required_users = {r['id'] for r in tables.get('profiles', [])}
        required_users.update(r['user_id'] for r in tables.get('user_roles', []))
        if required_users - target_users:
            raise ValueError('Auth UUIDs missing on target. Migrate Auth separately preserving original IDs first; password reset/new signup does NOT preserve IDs automatically.')
        cur.execute("SELECT tablename FROM pg_tables WHERE schemaname='public'")
        if not set(tables).issubset({r[0] for r in cur.fetchall()}):
            raise ValueError('Missing target tables. Apply matching schema/migrations first.')
        names = sql.SQL(', ').join(sql.Identifier('public', n) for n in order)
        cur.execute(sql.SQL('LOCK TABLE {} IN ACCESS EXCLUSIVE MODE').format(names))
        original_triggers = {}
        for name in order:
            cur.execute("SELECT attname,attgenerated FROM pg_attribute WHERE attrelid=%s::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum", ('public.' + name,))
            actual = {r[0]: r[1] for r in cur.fetchall()}
            expected = {c['name']: c['generated'] for c in data['metadata'][name]['columns']}
            if actual != expected:
                raise ValueError('Target columns differ: ' + name)
            cur.execute(sql.SQL('SELECT EXISTS(SELECT 1 FROM {} LIMIT 1)').format(sql.Identifier('public', name)))
            if cur.fetchone()[0] and not replace:
                raise ValueError('Target table is not empty: ' + name + '. Use a clean target, or explicitly --replace-public after backing up the target.')
            cur.execute('SELECT tgname,tgenabled FROM pg_trigger WHERE tgrelid=%s::regclass AND NOT tgisinternal', ('public.' + name,))
            original_triggers[name] = cur.fetchall()
            # Prevent historical deposits/referrals from issuing NEW credits.
            # Internal FK triggers stay enabled; do not touch managed Auth tables.
            for trigger, _ in original_triggers[name]:
                cur.execute(sql.SQL('ALTER TABLE {} DISABLE TRIGGER {}').format(sql.Identifier('public', name), sql.Identifier(trigger)))
        if replace:
            # No CASCADE: refuse if target has unexpected dependent tables.
            cur.execute(sql.SQL('TRUNCATE {}').format(names))
        for name in order:
            columns = [c['name'] for c in data['metadata'][name]['columns'] if not c['generated']]
            identifiers = sql.SQL(', ').join(map(sql.Identifier, columns))
            statement = sql.SQL('INSERT INTO {} ({}) OVERRIDING SYSTEM VALUE SELECT {} FROM jsonb_populate_recordset(NULL::{}, %s::jsonb)').format(
                sql.Identifier('public', name), identifiers, identifiers, sql.Identifier('public', name))
            for offset in range(0, len(tables[name]), 200):
                cur.execute(statement, (json.dumps(tables[name][offset:offset + 200], ensure_ascii=False),))
            cur.execute(sql.SQL('SELECT count(*) FROM {}').format(sql.Identifier('public', name)))
            if cur.fetchone()[0] != data['summary'][name]:
                raise ValueError('Target read-back mismatch: ' + name)
        # Repair sequence positions after importing explicit numeric IDs.
        for name in order:
            for col in data['metadata'][name]['columns']:
                cur.execute('SELECT pg_get_serial_sequence(%s,%s)', ('public.' + name, col['name']))
                sequence = cur.fetchone()[0]
                if sequence:
                    cur.execute(sql.SQL('SELECT max({}) FROM {}').format(sql.Identifier(col['name']), sql.Identifier('public', name)))
                    maximum = cur.fetchone()[0]
                    cur.execute('SELECT seqstart FROM pg_sequence WHERE seqrelid=%s::regclass', (sequence,))
                    start = cur.fetchone()[0]
                    cur.execute('SELECT setval(%s::regclass,%s,%s)', (sequence, max(start, maximum or start), maximum is not None))
            for trigger, state in original_triggers[name]:
                mode = {'O': 'ENABLE', 'D': 'DISABLE', 'R': 'ENABLE REPLICA', 'A': 'ENABLE ALWAYS'}[state]
                cur.execute(sql.SQL('ALTER TABLE {} {} TRIGGER {}').format(sql.Identifier('public', name), sql.SQL(mode), sql.Identifier(trigger)))
    print('Public tables restored and row counts verified. Firebase and Auth are separate; keep provider jobs paused until pending operations are reconciled.')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('backup', type=Path)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--confirm')
    parser.add_argument('--replace-public', action='store_true', help='Destructively replace target public tables only; requires --apply and confirmation')
    parser.add_argument('--extract-schema', type=Path)
    parser.add_argument('--firebase-output', type=Path)
    args = parser.parse_args()
    data = json.loads(args.backup.read_text(encoding='utf-8'))
    tables = validate_backup(data)
    insertion_order(data['metadata'])
    print('Validated:', len(tables), 'tables;', sum(map(len, tables.values())), 'rows')
    print('No password hashes, Auth sessions, environment secrets or media file bytes are included.')
    if args.extract_schema:
        args.extract_schema.mkdir(parents=True, exist_ok=True)
        for migration in data['schema_migrations']:
            name = migration['name']
            if Path(name).name != name or not name.endswith('.sql'):
                raise ValueError('Invalid migration filename')
            private_write(args.extract_schema / name, migration['sql'])
        print('Schema migrations extracted. Review before applying; some migrations include seeds/backfills and environment-specific schedules.')
    if args.firebase_output:
        if data['firebase']['included'] is not True:
            raise ValueError('Firebase was not included in this backup')
        private_write(args.firebase_output, json.dumps(data['firebase']['root'], ensure_ascii=False))
        print('Firebase root saved privately. Restore only into a NEW Firebase database, or retain the existing Firebase connection.')
    if args.replace_public and not args.apply:
        raise ValueError('--replace-public requires --apply')
    if not args.apply:
        print('Validation only. No database connection or writes were made.')
        return
    if args.confirm != 'RESTORE_NEW_DATABASE':
        raise ValueError('Apply requires --confirm RESTORE_NEW_DATABASE')
    dsn = os.environ.get('TARGET_DATABASE_URL')
    if not dsn:
        raise ValueError('Set TARGET_DATABASE_URL to your NEW database direct/session connection string')
    import psycopg
    with psycopg.connect(dsn, autocommit=True) as conn:
        restore(conn, data, args.replace_public)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        # Provider errors can contain private rows/connection details. Never print them.
        import sys
        print('Restore stopped; database transaction rolled back if started. Check Auth UUIDs, matching schema, empty target, owner privileges and connection settings. No credentials or row contents are logged.', file=sys.stderr)
        sys.exit(1)