/* The private editor Worker. Nothing here is reachable without a valid sign-in. */
import defaults from '../../../content.json';
import { identify } from '../../shared/auth.js';
import { check, MAX_BODY } from '../../shared/check.js';
import { inspect, sha256, MAX_IMAGE } from '../../shared/images.js';
import * as store from '../../shared/store.js';
import { headers, withHeaders, json, bad, body, asset } from '../../shared/http.js';

export default {
  async fetch(request, env) {
    const secure = res => withHeaders(res, headers("'self'"));
    const who = await identify(request, env);
    if (!who.ok) return secure(bad(who.status, who.why));
    const url = new URL(request.url), path = url.pathname;
    try {
      if (path.startsWith('/api/')) return secure(await api(request, env, url, who));
      const hit = path.match(/^\/asset\/([0-9a-f]{64})$/);
      if (hit) { const row = await store.asset(env.DB, hit[1]); return secure(row ? asset(row) : bad(404, 'No such picture.')); }
      if (request.method !== 'GET' && request.method !== 'HEAD') return secure(bad(405, 'Not allowed.'));
      if (path === '/') return Response.redirect(new URL('/editor/', url), 302);
      /* the preview loads ../index.html; the hosted file server would send that to '/', which is the editor */
      if (path === '/index.html') return withHeaders(secure(await env.ASSETS.fetch(new URL('/', url))), { 'cache-control': 'no-store' });
      return withHeaders(secure(await env.ASSETS.fetch(request)), { 'cache-control': 'no-store' });
    } catch (e) {
      console.error(e.stack || e);
      return secure(bad(500, 'Something went wrong on the server. Your work has not been changed.'));
    }
  },
};

async function api(request, env, url, who) {
  const db = env.DB, path = url.pathname, method = request.method;
  const writing = method !== 'GET' && method !== 'HEAD';
  /* a page on another site cannot forge these two together */
  if (writing && (request.headers.get('origin') !== url.origin || request.headers.get('x-nova-editor') !== '1')) return bad(403, 'This request did not come from the editor.');
  await store.seed(db, defaults);

  if (method === 'GET' && path === '/api/session') return json({ email: who.email, publicUrl: env.PUBLIC_URL || '' });
  if (method === 'GET' && path === '/api/draft') return json(await store.draft(db, defaults));
  if (method === 'GET' && path === '/api/versions') return json(await store.versions(db));
  let m = path.match(/^\/api\/versions\/(\d{1,9})$/);
  if (method === 'GET' && m) { const v = await store.version(db, +m[1], defaults); return v ? json(v) : bad(404, 'No such version.'); }

  if (method === 'POST' && path === '/api/assets') {
    const bytes = await body(request, MAX_IMAGE);
    if (!bytes) return bad(413, 'Images must be under 1 MB.');
    const info = inspect(bytes);
    if (!info || info.mime !== request.headers.get('content-type')) return bad(415, 'That is not a PNG, JPEG or WebP picture the editor can accept.');
    const sha = await sha256(bytes);
    await store.putAsset(db, sha, info, bytes, who.email);
    return json({ name: 'asset:' + sha, width: info.width, height: info.height }, 201);
  }

  if (!writing) return bad(404, 'Not found.');
  if (request.headers.get('content-type') !== 'application/json') return bad(415, 'Send JSON.');
  const raw = await body(request, MAX_BODY);
  if (!raw) return bad(413, 'That is too large to save.');
  let data;
  try { data = JSON.parse(new TextDecoder().decode(raw)); } catch (e) { return bad(400, 'That is not valid JSON.'); }
  if (!Number.isInteger(data?.revision)) return bad(400, 'The draft revision is missing.');
  const stale = () => bad(409, 'A newer draft was saved somewhere else.');

  if (method === 'PUT' && path === '/api/draft') {
    const { errors, styles } = check(data.content, data.styles);
    if (errors.length) return bad(422, errors[0], { errors });
    if (!(await store.hasAssets(db, pictures(data.content)))) return bad(422, 'A picture in this draft has not been uploaded.');
    const saved = await store.saveDraft(db, { revision: data.revision, content: data.content, styles }, who.email);
    return saved ? json(saved) : stale();
  }
  if (method === 'POST' && path === '/api/publish') {
    const d = await store.draft(db, defaults);
    if (d.revision !== data.revision) return stale();
    const { errors } = check(d.content, d.styles, { publishing: true });
    if (errors.length) return bad(422, errors[0], { errors });
    const number = await store.publish(db, data.revision, String(data.note || 'Edited').slice(0, 200), who.email);
    return number ? json({ number }, 201) : stale();
  }
  m = path.match(/^\/api\/versions\/(\d{1,9})\/restore$/);
  if (method === 'POST' && m) {
    if (!(await store.version(db, +m[1], defaults))) return bad(404, 'No such version.');
    const done = await store.restore(db, +m[1], data.revision, who.email);
    return done ? json(done, 201) : stale();
  }
  return bad(404, 'Not found.');
}

const pictures = content => [...new Set(JSON.stringify(content).match(/asset:[0-9a-f]{64}/g) || [])];
