import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const S = createRequire(import.meta.url)('../editor/schema.js');
const load = () => JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'));

test('approved content passes with no errors', () => assert.deepEqual(S.validate(load(), {})[0], []));

test('publishing is blocked for broken money, hidden contract sections or missing terms', () => {
  const c = load(); c.packages[0].price = -1; c.payment.beginPct = 100;
  c.sections.find(s => s.id === 'acceptance').visible = false; c.terms = c.terms.filter(t => t.id !== 'privacy');
  assert.equal(S.validate(c, {})[0].length, 4);
});

test('styles cannot inject CSS or selectors', () => {
  const css = S.styleCss({
    global: { '--linen': 'red;}body{display:none', '--evil': '#000000' },
    elements: { 's:vision': { all: { color: 'url(x)', fontFamily: '}*{', background: '#ffffff', evil: 1 } }, 'x"]}body{': { all: { color: '#000000' } } },
  });
  assert.equal(css, '[data-el="s:vision"]:where(:not([aria-current])){background-color:#ffffff!important}');
});

test('side-by-side layout set for all sizes still collapses on phones', () => {
  const css = S.styleCss({ elements: { 's:x': { all: { columns: '7:5' } } } });
  assert.match(css, /^@media\(min-width:768px\)/);
});

test('imported content with unsafe names is refused', () => {
  const c = load(); c.intro['a"><img'] = 'x';
  assert.equal(S.validate(c, {})[0].length, 1);
});

test('imported styles keep only allowed, well-formed values', () => {
  const x = '"><img src=x onerror=alert(1)>';
  const out = S.cleanStyles({
    global: { '--g-md': x, '--bw': [x], '--body-md': [400, x, 24, 'Figtree'], '--section': 64, '--evil': 1 },
    elements: { 's:vision': { all: { fontSize: x, color: '#000000', nope: x } }, [x]: { all: { color: '#000000' } } },
  });
  assert.deepEqual(out, { global: { '--section': 64 }, elements: { 's:vision': { all: { color: '#000000' } } }, order: {} });
});

test('navigation states, kinds and component order are allow-listed', () => {
  const styles = S.cleanStyles({
    elements: { '*navlink': { 'all:hover': { color: '#112233' }, 'all:current': { background: '#eeeeee' }, 'all:focus': { color: '#000000' } } },
    order: { 'vision/div.g12': ['a', '"]}body{', 7], '}x{': ['a'] },
  });
  assert.deepEqual(Object.keys(styles.elements['*navlink']), ['all:hover', 'all:current']);
  assert.deepEqual(styles.order, { 'vision/div.g12': ['a'] });
  const css = S.styleCss(styles);
  assert.match(css, /\[data-kind="navlink"\]:hover/);
  assert.match(css, /\[data-kind="navlink"\]\[aria-current\]/);
});

test('contract sections cannot be hidden through styling either', () => {
  const [errors] = S.validate(load(), { elements: { 'acceptance/div.acc': { all: { hidden: true } } } });
  assert.equal(errors.length, 1);
});
