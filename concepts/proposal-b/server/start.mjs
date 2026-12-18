/* Starts the proposal and its editor on this computer. Nothing is deployed or sent anywhere.
     npm start                 public page http://127.0.0.1:8788, editor http://127.0.0.1:8787
   Saved work lives in server/.state and survives restarts and updates. */
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generateKeyPair, exportJWK } from 'jose';

const at = p => fileURLToPath(new URL(p, import.meta.url));
const state = process.env.NOVA_STATE || at('.state');
const DB_ID = '00000000-0000-4000-8000-00000000a001';

/* 1. the files each Worker may serve */
const SITE = ['index.html', 'app.js', 'fixtures.js', 'ids.js', 'logic.js', 'render.js', 'styles.css', 'tokens.css', 'content.json', 'fonts', 'images'];
rmSync(at('.build'), { recursive: true, force: true });
for (const [dir, files] of [['public', SITE.filter(f => f !== 'content.json')], ['admin', [...SITE, 'editor']]]) {
  mkdirSync(at(`.build/${dir}`), { recursive: true });
  for (const f of files) cpSync(at('../' + f), at(`.build/${dir}/${f}`), { recursive: true });
}

/* 2. a sign-in key that exists only on this computer */
if (!existsSync(at('.local/auth.json'))) {
  const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
  mkdirSync(at('.local'), { recursive: true });
  writeFileSync(at('.local/auth.json'), JSON.stringify({
    issuer: 'https://local.nova.invalid', audience: 'nova-local', email: 'editor@localhost',
    publicKey: { ...(await exportJWK(publicKey)), kid: 'local', alg: 'RS256' }, privateKey: await exportJWK(privateKey),
  }));
}

/* 3. database changes that have not been applied yet (additive; saved work is kept) */
const cf = at('node_modules/cf/bin/cf');
const bin = existsSync(cf) ? [process.execPath, [cf]] : ['cf', []];
const migrate = spawnSync(bin[0], [...bin[1], 'd1', 'migrations', 'apply', DB_ID, '--local', '--persist-to', state, '--dir', at('migrations')], { stdio: 'inherit', cwd: at('.') });
if (migrate.status !== 0) { console.error('The database could not be prepared. Nothing was started.'); process.exit(1); }
if (process.argv.includes('--prepare-only')) process.exit(0);

/* 4. both Workers */
const vite = at('node_modules/vite/bin/vite.js');
const running = [];
const stop = () => { for (const p of running) p.kill(); };
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stop(); process.exit(0); });
/* one after the other: two processes opening the database for the first time at once lock each other out */
for (const [name, port] of [['admin', 8787], ['public', 8788]]) {
  const p = spawn(process.execPath, [vite, '--config', at(`${name}/vite.config.js`)], { cwd: at(name), stdio: 'inherit', env: { ...process.env, NOVA_STATE: state, X_LOCAL_EXPLORER: 'false' } });
  running.push(p);
  p.on('exit', code => { if (code) { stop(); process.exit(code); } });
  for (let i = 0; ; i++) {
    try { await fetch(`http://127.0.0.1:${port}/api/session`, { signal: AbortSignal.timeout(30000) }); break; }
    catch (e) { if (i > 120) { console.error(`${name} did not start.`); stop(); process.exit(1); } await new Promise(r => setTimeout(r, 500)); }
  }
}
console.log('\n  Editor:          http://127.0.0.1:8787/editor/\n  Public proposal: http://127.0.0.1:8788/\n  Press Ctrl+C to stop.\n');
