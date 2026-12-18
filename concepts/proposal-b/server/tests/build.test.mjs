/* Runs the Workers as they are actually built for hosting, which packages shared files differently
   from the practice copy. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { stage } from '../stage.mjs';

const at = p => fileURLToPath(new URL('../' + p, import.meta.url));
stage();
async function built(name) {
  const done = spawnSync(process.execPath, [at('node_modules/vite/bin/vite.js'), 'build'], { cwd: at(name), env: { ...process.env, NOVA_D1_ID: 'test' }, encoding: 'utf8' });
  assert.equal(done.status, 0, done.stderr);
  return (await import(pathToFileURL(at(name + '/.cloudflare/output/v1/workers/default/bundle/index.js')))).default;
}
const content = JSON.parse(readFileSync(at('../content.json'), 'utf8'));
const styles = { global: { '--content': 920 }, elements: {}, order: {} };
const row = { number: 1, revision: 1, content_json: JSON.stringify(content), styles_json: JSON.stringify(styles) };
const DB = { prepare: () => ({ bind: () => ({ first: async () => row, run: async () => ({ meta: { changes: 1 } }) }) }) };

test('built proposal Worker draws the page with its saved styles', async () => {
  const worker = await built('public');
  const ASSETS = { fetch: async () => new Response('<html><head></head><body><script src="logic.js"></script></body></html>') };
  const res = await worker.fetch(new Request('http://127.0.0.1/'), { DB, ASSETS });
  const html = await res.text();
  assert.equal(res.status, 200, html);
  assert.match(html, /--content:920px/);
});

test('built editor Worker can validate and save a draft', async () => {
  const worker = await built('admin');
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const env = { DB, TEAM_DOMAIN: 'https://t.invalid', POLICY_AUD: 'a', ALLOWED_EMAILS: 'a@b.invalid', LOCAL_JWKS: JSON.stringify({ keys: [{ ...(await exportJWK(publicKey)), alg: 'RS256' }] }) };
  const token = await new SignJWT({ email: 'a@b.invalid' }).setProtectedHeader({ alg: 'RS256' }).setIssuer(env.TEAM_DOMAIN).setAudience('a').setExpirationTime('5m').sign(privateKey);
  const res = await worker.fetch(new Request('http://127.0.0.1/api/draft', {
    method: 'PUT',
    headers: { 'cf-access-jwt-assertion': token, origin: 'http://127.0.0.1', 'x-nova-editor': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ revision: 1, content, styles }),
  }), env);
  assert.equal(res.status, 200, await res.text());
});
