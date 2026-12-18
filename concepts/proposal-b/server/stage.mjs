/* Copies the files each Worker may serve into .build/. Only what is listed here is ever uploaded. */
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = p => fileURLToPath(new URL(p, import.meta.url));
const SITE = ['index.html', 'app.js', 'fixtures.js', 'ids.js', 'logic.js', 'render.js', 'styles.css', 'tokens.css', 'content.json', 'fonts', 'images'];

export function stage() {
  rmSync(at('.build'), { recursive: true, force: true });
  for (const [dir, files] of [['public', SITE.filter(f => f !== 'content.json')], ['admin', [...SITE, 'editor']]]) {
    mkdirSync(at(`.build/${dir}`), { recursive: true });
    for (const f of files) cpSync(at('../' + f), at(`.build/${dir}/${f}`), { recursive: true });
  }
}
