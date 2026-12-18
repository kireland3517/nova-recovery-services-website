"""Compares every row in the online database with the newest backup.   python verify-d1.py <database-id>"""
import glob, json, sqlite3, subprocess, sys
src = sqlite3.connect(':memory:')
src.executescript(open('migrations/0001_init.sql', encoding='utf8').read())
src.executescript(open(sorted(glob.glob('backups/*/data.sql'))[-1], encoding='utf8').read())
src.row_factory = sqlite3.Row
for table, order in (('drafts', 'proposal_id'), ('versions', 'number'), ('assets', 'sha256')):
    columns = 'sha256,mime,hex(bytes) AS bytes,width,height,created_at,created_by' if table == 'assets' else '*'
    sql = f'SELECT {columns} FROM {table} ORDER BY {order}'
    r = subprocess.run(['node', 'node_modules/cf/bin/cf', 'd1', 'query', sys.argv[1], '--sql', sql], capture_output=True, text=True, encoding='utf8', timeout=60, check=True)
    online = json.loads(r.stdout)[0]['results']
    saved = [dict(x) for x in src.execute(sql)]
    print(table, len(saved), 'in backup,', len(online), 'online,', 'identical' if saved == online else 'DIFFERENT')
