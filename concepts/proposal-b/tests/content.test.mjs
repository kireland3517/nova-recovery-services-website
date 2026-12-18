import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../logic.js');
const raw = readFileSync(new URL('../content.json', import.meta.url), 'utf8');
const c = JSON.parse(raw);
const rows = c.comparison.groups.flatMap(g => g.rows);
const row = id => rows.find(r => r.id === id);

test('the six approved deliverable categories exist, in order', () => {
  assert.deepEqual(c.comparison.groups.map(g => g.title),
    ['Website Design', 'Content & Messaging', 'Features & Functionality', 'Business Essentials', 'Marketing Materials', 'Training & Support']);
});

test('every row has a value for every package', () => {
  for (const r of rows) for (const p of c.packages) assert.ok(p.id in r.values, `${r.id} missing ${p.id}`);
});

test('quantities and eligibility match nova-proposal-updated.md', () => {
  const v = (id) => Object.values(row(id).values);
  /* page counts are derived from each package's page list, so they cannot drift apart */
  assert.deepEqual(v('pages'), ['{{pages.f}}', '{{pages.p}}', '{{pages.g}}']);
  assert.deepEqual(c.packages.map(p => p.pages.length), [1, 4, 7]);
  assert.deepEqual(v('training'), ['30 minutes', '60 minutes', '90 minutes']);
  assert.deepEqual(v('revisions'), ['1', '2', '2']);
  assert.deepEqual(v('contentUpdates'), ['None', '1 hour within 30 days', '3 hours within 90 days']);
  assert.deepEqual(v('scheduling'), [false, true, true]);
  assert.deepEqual(v('signature'), [false, true, true]);
  assert.deepEqual(v('tagline'), [false, true, true]);
  for (const id of ['inquiryForm', 'invoicing', 'brochure', 'analytics']) assert.deepEqual(v(id), [false, false, true], id);
  for (const id of ['contact', 'domain', 'email', 'qr']) assert.deepEqual(v(id), [true, true, true], id);
  assert.deepEqual(c.packages.map(p => p.weeks), [1, 2, 3]);
});

test('domain and professional email are separate rows', () => {
  assert.ok(row('domain') && row('email'));
  assert.equal(row('domainEmail'), undefined);
});

test('unapproved scope is not present', () => {
  const text = raw.toLowerCase();
  for (const bad of ['intake', 'multi-step', 'automated workflow', 'clinical', 'lock-in', 'lock in', '100% yours', 'full control', 'no hourly', 'styled business name']) assert.ok(!text.includes(bad), bad);
});

test('no em dashes anywhere in the copy', () => assert.ok(!raw.includes('\u2014')));

test('enhancements are the approved eight, with approved prices', () => {
  assert.deepEqual(c.enhancements.items.map(e => [e.name, e.price ?? null, e.priceType]), [
    ['Logo design', 250, 'from'], ['Business card design with QR code', 150, 'fixed'], ['Consultation scheduling setup', 75, 'fixed'],
    ['Invoicing setup', 75, 'fixed'], ['Professional email signature', 50, 'fixed'], ['Digital services brochure', 150, 'fixed'],
    ['Additional standard website page', 150, 'from'], ['Training materials or advanced integrations', null, 'quote']]);
  assert.deepEqual(c.support.ongoing.options.map(o => [o.price, o.unit]), [[50, 'hour'], [125, 'month']]);
});

test('add-on inclusion rules still point at real comparison rows', () => {
  for (const e of c.enhancements.items) if (e.includedBy) assert.ok(row(e.includedBy), e.id);
});

test('no package is preselected and exactly one is recommended', () => {
  assert.equal(c.packages.filter(p => p.recommended).length, 1);
  assert.equal(c.packages.find(p => p.recommended).name, 'Professional');
  assert.equal(L.quote(c, { pkg: null, addons: {}, pages: 0, domain: null }).total, 0);
});

test('platform copy is a recommendation, not a commitment, and both available domains are equal', () => {
  assert.match(c.platform.summary, /^I recommend Squarespace Core for NOVA/);
  assert.match(c.platform.assumption, /assume Squarespace Core/);
  assert.match(c.platform.assumption, /If you would prefer another platform/);
  assert.deepEqual(c.platform.points.map(p => p.title), ['Full Ownership', 'Easy to Manage']);
  assert.equal(c.platform.flowTitle, 'Your Digital Foundation');
  assert.ok(c.domains.options.every(o => !('recommended' in o)));
  assert.deepEqual(c.domains.options.filter(o => o.status === 'available').map(o => o.name), ['recoverwithnova.com', 'novarecoverysupport.com']);
});

test('payments, cents and recurring costs', () => {
  const q = L.quote(c, { pkg: 'g', addons: { logo: true }, pages: 1, domain: null });
  assert.equal(q.total, (1500 + 250 + 150) * 100);
  assert.equal(q.begin + q.launch, q.total);
  const odd = L.quote({ ...c, packages: [{ id: 'z', name: 'Z', price: 100.01 }], enhancements: { items: [] } }, { pkg: 'z', addons: {}, pages: 0 });
  assert.equal(odd.begin, 5001); assert.equal(odd.launch, 5000);                 // half rounds up, parts add up
  assert.deepEqual(L.operating(c), { first: 34800, following: 45200 });
  assert.equal(q.firstYear, q.total + 34800);
});
