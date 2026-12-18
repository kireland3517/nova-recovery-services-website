/* Guards work already saved: every element id a release has used must still exist, and reading
   older drafts must never drop or overwrite what was saved.
   After adding elements to the page, record them with:  RECORD_IDS=1 npm test */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { published } from '../shared/published.js';
import { upgradeContent, upgradeStyles } from '../shared/upgrade.js';

const root = new URL('../../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const content = () => JSON.parse(read('content.json'));
const manifest = new URL('ids.manifest.json', import.meta.url);

/* runs the real public page scripts and returns every element id they give out */
async function pageIds(selection) {
  const { window, document } = parseHTML(read('index.html'));
  document.body.insertAdjacentHTML('beforeend', '<script type="application/json" id="nova-live"></script>');
  document.getElementById('nova-live').textContent = JSON.stringify({ content: content(), styles: { order: {} } });
  const box = {
    window: null, document, console, URLSearchParams, setTimeout: () => 0, clearTimeout: () => {},
    location: { search: '', hash: '' }, history: { replaceState() {} }, innerHeight: 900, innerWidth: 1440, scrollY: 0,
    sessionStorage: { getItem: () => JSON.stringify(selection), setItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, requestAnimationFrame: () => 0, IntersectionObserver: class { observe() {} disconnect() {} },
  };
  box.window = box;
  vm.createContext(box);
  for (const f of ['logic.js', 'render.js', 'ids.js', 'fixtures.js', 'app.js']) vm.runInContext(read(f), box, { filename: f });
  await new Promise(r => setImmediate(r));
  return [...document.querySelectorAll('[data-el]')].map(e => e.getAttribute('data-el'));
}

test('no element id used before has disappeared', async () => {
  const all = new Set();
  for (const pkg of [null, ...content().packages.map(p => p.id)])
    for (const id of await pageIds({ pkg, addons: pkg ? { logo: 1 } : {}, pages: 0 })) all.add(id);
  assert.ok(all.size > 300, 'the page was not fully drawn: ' + all.size);
  if (process.env.RECORD_IDS) {
    const before = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : [];
    writeFileSync(manifest, JSON.stringify([...new Set([...before, ...all])].sort(), null, 1) + '\n');
  }
  const gone = JSON.parse(readFileSync(manifest, 'utf8')).filter(id => !all.has(id));
  assert.deepEqual(gone, [], 'saved styling would be lost. Restore the id, or add it to RENAMES in shared/upgrade.js and remove it from the list');
});

test('opening older work adds new settings and keeps everything saved', () => {
  const saved = content(), now = content();
  const key = Object.keys(saved.ui)[0];
  saved.ui[key] = 'My own wording';
  saved.sections.pop(); saved.sections[0].headline = 'Mine';
  now.ui.brandNew = 'Added by an update'; now.newArea = { a: 1 };
  const before = JSON.stringify(saved), out = upgradeContent(saved, now);
  assert.equal(out.ui[key], 'My own wording');
  assert.equal(out.ui.brandNew, 'Added by an update');
  assert.deepEqual(out.newArea, { a: 1 });
  assert.equal(out.sections.length, saved.sections.length, 'a removed item must stay removed');
  assert.equal(out.sections[0].headline, 'Mine');
  assert.equal(JSON.stringify(saved), before, 'stored work is not rewritten');
});

test('a renamed element keeps its styling and position', () => {
  const styles = { global: { x: '1' }, elements: { old: { all: { color: '#000000' } }, other: {} }, order: { old: ['a'], p: ['old', 'b'] } };
  const out = upgradeStyles(styles, [['old', 'new']]);
  assert.deepEqual(out.elements.new, { all: { color: '#000000' } });
  assert.equal('old' in out.elements, false);
  assert.deepEqual(out.order, { new: ['a'], p: ['new', 'b'] });
  assert.deepEqual(out.global, { x: '1' });
});

test('uncropped originals never reach the public page', () => {
  const c = { intro: { figure: { src: 'asset:aa', original: 'asset:bb' } }, sections: [{ blocks: [{ src: 'asset:cc', original: 'asset:dd' }] }] };
  const out = JSON.stringify(published(c));
  assert.ok(out.includes('asset:aa') && out.includes('asset:cc'));
  assert.ok(!out.includes('asset:bb') && !out.includes('asset:dd'));
  assert.equal(c.intro.figure.original, 'asset:bb');
});
