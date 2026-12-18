import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { inspect } from '../shared/images.js';

/* In Node these two files export with module.exports; in the Worker they set globals. */
const require = createRequire(import.meta.url);
globalThis.NovaLogic = require('../../logic.js');
globalThis.NovaSchema = require('../../editor/schema.js');
const { check } = await import('../shared/check.js');

const shipped = () => JSON.parse(readFileSync(new URL('../../content.json', import.meta.url), 'utf8'));
const styles = { global: {}, elements: {}, order: {} };
const withBlock = block => { const c = shipped(); c.sections[0].blocks = [{ id: 'blk-t1', ...block }]; return c; };
const draft = c => check(c, styles).errors;
const publish = c => check(c, styles, { publishing: true }).errors;

test('the shipped proposal can be saved and published', () => {
  assert.deepEqual(draft(shipped()), []);
  assert.deepEqual(publish(shipped()), []);
});

test('unfinished blocks save as a draft but cannot be published', () => {
  for (const b of [{ type: 'text', text: '  ' }, { type: 'button', label: 'Go', link: 'https://' }, { type: 'image', src: 'images/placeholder-photo.svg', alt: '' }]) {
    assert.deepEqual(draft(withBlock(b)), [], b.type);
    assert.ok(publish(withBlock(b)).length, b.type);
  }
});

test('unsafe links and damaged structure are refused even in a draft', () => {
  for (const link of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x', 'vbscript:x'])
    assert.match(draft(withBlock({ type: 'button', label: 'Go', link }))[0], /not allowed/, link);
  assert.ok(draft(withBlock({ type: 'video' })).length);
  assert.ok(draft(withBlock({ type: 'image', src: 'x" onerror="1', alt: 'a' })).length);
  const c = shipped(); c.timeline = {};
  assert.ok(draft(c).length);
});

test('markup typed as text is drawn as text', () => {
  const c = shipped(); c.sections[0].headline = '<script>alert(1)</script>';
  assert.deepEqual(draft(c), []);
});

test('pictures are identified by their bytes, not their name', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  assert.equal(inspect(new Uint8Array(png))?.mime, 'image/png');
  for (const bad of ['<svg onload="x"/>', '\x89PNG\r\n\x1a\n<script>', 'GIF89a'])
    assert.ok(!inspect(new Uint8Array(Buffer.from(bad, 'latin1'))), bad);
});
