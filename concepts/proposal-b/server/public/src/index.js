/* The proposal Worker, read-only: the live version and nothing else. No drafts, no history, no writes.
   While the proposal is under review, every visit needs a sign-in. It is only skipped on this computer,
   or once PUBLIC_ACCESS is deliberately set to 'open'. A missing setting keeps it closed. */
import defaults from '../../../content.json';
import * as store from '../../shared/store.js';
import { identify } from '../../shared/auth.js';
import { published } from '../../shared/published.js';
import { S } from '../../shared/site.js';
import { headers, withHeaders, bad, asset } from '../../shared/http.js';

/* only these shipped files are public */
const FILES = /^\/(app|fixtures|ids|logic|render)\.js$|^\/(styles|tokens)\.css$|^\/(fonts|images)\/[\w.-]+$/;

export default {
  async fetch(request, env) {
    const secure = res => withHeaders(res, headers("'self'"));
    if (request.method !== 'GET' && request.method !== 'HEAD') return secure(bad(405, 'Not allowed.'));
    const url = new URL(request.url), path = url.pathname;
    try {
      if (env.PUBLIC_ACCESS !== 'open' && !['127.0.0.1', 'localhost'].includes(url.hostname)) {
        const who = await identify(request, env);
        if (!who.ok) return secure(bad(who.status, who.why));
      }
      const hit = path.match(/^\/asset\/([0-9a-f]{64})$/);
      if (hit) {
        const row = (await store.liveUses(env.DB, hit[1])) && (await store.asset(env.DB, hit[1]));
        return secure(row ? asset(row) : bad(404, 'Not found.'));
      }
      if (FILES.test(path)) return secure(await env.ASSETS.fetch(request));
      if (path === '/' || path === '/index.html') return secure(await page(request, env, url));
      return secure(bad(404, 'Not found.'));
    } catch (e) {
      console.error(e.stack || e);
      return secure(bad(500, 'The proposal is unavailable for a moment.'));
    }
  },
};

/* the live content and styling travel inside the page, so one request shows one version */
async function page(request, env, url) {
  const shell = await env.ASSETS.fetch(new URL('/', url));
  let html = await shell.text();
  const live = await store.live(env.DB, defaults).catch(() => null);
  const v = live || { content: defaults, styles: { global: {}, elements: {}, order: {} } };
  const styles = S.cleanStyles(v.styles);
  const data = JSON.stringify({ content: published(v.content), styles: { order: styles.order } }).replace(/</g, '\\u003c');
  html = html.replace('</head>', () => `<style id="liveCss">${S.styleCss(styles).replace(/</g, '')}</style>\n</head>`)
    .replace('<script src="logic.js"></script>', () => `<script type="application/json" id="nova-live">${data}</script>\n<script src="logic.js"></script>`);
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
