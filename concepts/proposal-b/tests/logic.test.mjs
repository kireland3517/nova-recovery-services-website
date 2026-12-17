import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../logic.js');
const load = () => JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'));
const sel = o => ({ pkg: null, addons: {}, pages: 0, domain: null, ...o });

test('approved package prices are unchanged', () => {
  const c = load();
  assert.deepEqual(c.packages.map(p => [p.name, p.price]), [['Foundation', 450], ['Professional', 800], ['Business Growth', 1500]]);
});

test('inclusion rules are derived from the comparison matrix', () => {
  const c = load(), e = id => c.enhancements.items.find(x => x.id === id);
  assert.deepEqual(L.includedIn(c, e('sched')), ['p', 'g']);
  assert.deepEqual(L.includedIn(c, e('inv')), ['g']);
  assert.deepEqual(L.includedIn(c, e('sig')), ['p', 'g']);
  assert.deepEqual(L.includedIn(c, e('bro')), ['g']);
  assert.deepEqual(L.includedIn(c, e('logo')), []);
});

test('included enhancements are never charged twice', () => {
  const c = load();
  const q = L.quote(c, sel({ pkg: 'p', addons: { logo: true, card: true, sched: true, inv: true, sig: true } }));
  assert.equal(q.total, (800 + 250 + 150 + 75) * 100);       // inv charged; sched and sig included
  assert.deepEqual(q.included.map(i => i.id).sort(), ['sched', 'sig']);
  const g = L.quote(c, sel({ pkg: 'g', addons: { inv: true, sched: true } }));
  assert.equal(g.total, 150000);                              // both included in Business Growth
});

test('switching package re-prices retained selections without duplicates', () => {
  const c = load(), addons = { inv: true };
  assert.equal(L.quote(c, sel({ pkg: 'p', addons })).total, 87500);
  assert.equal(L.quote(c, sel({ pkg: 'g', addons })).total, 150000);
});

test('payments split 50/50 to two decimals and always sum to the total', () => {
  const c = load();
  const q = L.quote(c, sel({ pkg: 'p', addons: { logo: true, card: true, inv: true } }));
  assert.equal(q.total, 127500);
  assert.equal(q.begin + q.launch, q.total);
  assert.equal(L.fmt(q.begin, 'always'), '$637.50');
  c.packages[1].price = 801.01;                                // odd cents
  const odd = L.quote(c, sel({ pkg: 'p' }));
  assert.equal(odd.total, 80101);
  assert.equal(odd.begin, 40051);                              // half up
  assert.equal(odd.launch, 40050);
  assert.equal(odd.begin + odd.launch, odd.total);
});

test('percent split follows the data, not a hard-coded 50', () => {
  const c = load(); c.payment.beginPct = 40;
  const q = L.quote(c, sel({ pkg: 'f' }));
  assert.deepEqual([q.begin, q.launch], [18000, 27000]);
});

test('extra pages are priced from the page enhancement, quote items add no charge', () => {
  const c = load();
  const q = L.quote(c, sel({ pkg: 'f', pages: 2, addons: { quote: true } }));
  assert.equal(q.total, 45000 + 30000);
  assert.equal(q.estimate, true);
  assert.deepEqual(q.quoted.map(i => i.id), ['quote']);
});

test('operating costs stay out of the project total', () => {
  const c = load();
  const q = L.quote(c, sel({ pkg: 'p' }));
  assert.deepEqual(q.operating, { first: 34800, following: 45200 });
  assert.equal(q.total, 80000);
  assert.equal(q.firstYear, 80000 + 34800);
});

test('server validation rejects offers the proposal does not make', () => {
  const c = load();
  assert.equal(L.validateSelection(c, sel({ pkg: 'p', domain: 1 })).ok, true);
  assert.equal(L.validateSelection(c, sel({ pkg: 'x' })).ok, false);
  assert.equal(L.validateSelection(c, sel({ pkg: 'p', addons: { nope: true } })).ok, false);
  assert.equal(L.validateSelection(c, sel({ pkg: 'p', domain: 0 })).ok, false);   // taken
  assert.equal(L.validateSelection(c, sel({ pkg: 'p', pages: 99 })).ok, false);
});

test('acceptance record freezes content and prices against later edits', () => {
  const c = load();
  const rec = L.acceptanceRecord(c, sel({ pkg: 'p', addons: { logo: true } }), { name: 'K' }, new Date('2026-01-01T00:00:00Z'));
  c.packages[1].price = 999;                                   // Katie edits afterwards
  assert.equal(rec.content.packages[1].price, 800);
  assert.equal(rec.quote.total, 105000);
  assert.equal(rec.publishedVersion, 'draft-1');
});

test('hidden sections drop out and numbering closes up', () => {
  const c = load(); c.sections.find(s => s.id === 'timeline').visible = false;
  const v = L.visibleSections(c);
  assert.equal(v.length, 9);
  assert.equal(v.find(s => s.id === 'support').no, 7);
});
