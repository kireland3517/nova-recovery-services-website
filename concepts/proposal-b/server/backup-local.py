"""Copies the local database into backups/<time>/ and writes its rows as SQL for Cloudflare D1.

    python backup-local.py

Creates: database.sqlite (exact copy), data.sql (rows only, for an empty migrated D1), manifest.json.
Version 1 was published when the proposal column was 920px wide with 40px margins. In data.sql (not in
the copy) it gets those two values written in, so it still looks as it did if you restore it later.
"""
import datetime, glob, hashlib, json, os, sqlite3, sys

here = os.path.dirname(os.path.abspath(__file__))
state = os.environ.get('NOVA_STATE') or os.path.join(here, '.state')
found = [f for f in glob.glob(os.path.join(state, 'v3', 'd1', '**', '*.sqlite'), recursive=True) if not f.endswith('metadata.sqlite')]
if len(found) != 1:
    sys.exit(f'Expected one database under {state}, found {len(found)}.')

out = os.path.join(here, 'backups', datetime.datetime.now().strftime('%Y-%m-%d-%H%M%S'))
os.makedirs(out)
source = sqlite3.connect(found[0])
copy = sqlite3.connect(os.path.join(out, 'database.sqlite'))
source.backup(copy)
source.close()


def literal(v):
    if v is None:
        return 'NULL'
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, bytes):
        return "X'" + v.hex() + "'"
    return "'" + v.replace("'", "''") + "'"


lines, counts = [], {}
copy.row_factory = sqlite3.Row
for table in ('drafts', 'versions', 'assets'):
    rows = [dict(r) for r in copy.execute(f'SELECT * FROM {table}')]
    counts[table] = len(rows)
    for row in rows:
        if table == 'versions' and row['number'] == 1 and row['published_by'] == 'setup':
            styles = json.loads(row['styles_json'])
            styles['global'] = {'--content': 920, '--page-margin': 40, **styles.get('global', {})}
            row['styles_json'] = json.dumps(styles, separators=(',', ':'))
        line = f"INSERT INTO {table} ({','.join(row)}) VALUES ({','.join(literal(v) for v in row.values())});"
        if len(line.encode()) > 100_000:
            sys.exit(f'A row in {table} is too large for a D1 SQL import; it needs to be moved another way.')
        lines.append(line)

sql = '\n'.join(lines) + '\n'
open(os.path.join(out, 'data.sql'), 'w', encoding='utf8', newline='\n').write(sql)
digest = lambda name: hashlib.sha256(open(os.path.join(out, name), 'rb').read()).hexdigest()
json.dump({'counts': counts, 'sha256': {n: digest(n) for n in ('database.sqlite', 'data.sql')}},
          open(os.path.join(out, 'manifest.json'), 'w'), indent=2)
print(out, counts)
