/* Pricing and business rules. Pure functions, no DOM, no network.
   Runs in the browser (window.NovaLogic) and in Node (require), so the future signing
   service can recompute exactly what the page shows. All money is integer cents. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NovaLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const toCents = d => Math.round(Number(d) * 100);

  /* "auto" shows cents only when they exist; "always" forces two decimals (payments). */
  function fmt(c, mode = 'auto') {
    const neg = c < 0, a = Math.abs(c), whole = Math.floor(a / 100), r = a % 100;
    const cents = mode === 'always' || (mode === 'auto' && r) ? '.' + String(r).padStart(2, '0') : '';
    return (neg ? '-' : '') + '$' + whole.toLocaleString('en-US') + cents;
  }

  const byId = (list, id) => list.find(x => x.id === id);
  const allRows = c => c.comparison.groups.flatMap(g => g.rows);

  /* Which packages already include an enhancement, derived from the comparison matrix. */
  function includedIn(content, enh) {
    if (!enh.includedBy) return [];
    const row = allRows(content).find(r => r.id === enh.includedBy);
    return row ? content.packages.filter(p => row.values[p.id] === true).map(p => p.id) : [];
  }
  const isIncluded = (content, enh, pkgId) => !!pkgId && includedIn(content, enh).includes(pkgId);

  /* Round half up on integer cents, exact (no floating point on fractions). */
  const percentOf = (cents, pct) => Math.floor((cents * pct * 2 + 100) / 200);

  function operating(content) {
    const items = content.operating.items;
    const sum = k => items.reduce((s, i) => s + (typeof i[k] === 'number' ? toCents(i[k]) : 0), 0);
    return { first: sum('first'), following: sum('following') };
  }

  /* sel = { pkg: 'p'|null, addons: {id:true}, pages: 0..max, domain: number|null } */
  function quote(content, sel) {
    const pkg = sel.pkg ? byId(content.packages, sel.pkg) : null;
    const lines = [], included = [], quoted = [];
    let add = 0, estimate = false;
    const pageEnh = content.enhancements.items.find(e => e.kind === 'page');

    for (const e of content.enhancements.items) {
      if (e.kind === 'page' || !sel.addons[e.id]) continue;
      if (isIncluded(content, e, sel.pkg)) { included.push({ id: e.id, name: e.name }); continue; }
      if (e.priceType === 'quote') { quoted.push({ id: e.id, name: e.name }); continue; }
      const cents = toCents(e.price), from = e.priceType === 'from';
      lines.push({ id: e.id, name: e.name, cents, from });
      add += cents; estimate = estimate || from;
    }
    if (pageEnh && sel.pages > 0) {
      const cents = toCents(pageEnh.price) * sel.pages;
      lines.push({ id: pageEnh.id, name: ((content.ui || {})[sel.pages > 1 ? 'extraPageMany' : 'extraPageOne'] || (sel.pages > 1 ? '{{count}} additional pages' : '{{count}} additional page')).replace('{{count}}', sel.pages), cents, from: true, qty: sel.pages });
      add += cents; estimate = true;
    }

    const web = pkg ? toCents(pkg.price) : 0;
    const total = web + add;
    const begin = percentOf(total, content.payment.beginPct);
    const launch = total - begin;
    const ops = operating(content);
    return {
      pkg: pkg && { id: pkg.id, name: pkg.name }, web, add, total, begin, launch, estimate,
      lines, included, quoted,
      operating: ops, firstYear: total + ops.first,
    };
  }

  /* Server-side gate: reject anything the published proposal does not offer. */
  function validateSelection(content, sel) {
    const errors = [];
    if (!sel.pkg || !byId(content.packages, sel.pkg)) errors.push('A valid package is required.');
    for (const id of Object.keys(sel.addons || {})) {
      const e = byId(content.enhancements.items, id);
      if (!e || e.kind === 'page') errors.push(`Unknown enhancement: ${id}`);
    }
    const pageEnh = content.enhancements.items.find(e => e.kind === 'page');
    const max = pageEnh ? pageEnh.max || 0 : 0;
    if (!Number.isInteger(sel.pages || 0) || sel.pages < 0 || sel.pages > max) errors.push('Extra page count is out of range.');
    if (sel.domain != null) {
      const d = content.domains.options[sel.domain];
      if (!d || d.status !== 'available') errors.push('Domain preference is not an available option.');
    }
    return { ok: errors.length === 0, errors };
  }

  /* Visible sections in order, with their display numbers. */
  const visibleSections = content => content.sections.filter(s => s.visible !== false).map((s, i) => ({ ...s, no: i + 1 }));

  function stableStringify(v) {
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
    return JSON.stringify(v);
  }

  /* What gets stored when the proposal is accepted: the exact content and quote, frozen. */
  function acceptanceRecord(content, sel, signer, now) {
    const check = validateSelection(content, sel);
    if (!check.ok) throw new Error(check.errors.join(' '));
    return {
      schema: 1,
      acceptedAt: (now || new Date()).toISOString(),
      publishedVersion: content.meta.version,
      selection: { pkg: sel.pkg, addons: { ...sel.addons }, pages: sel.pages || 0, domain: sel.domain ?? null },
      quote: quote(content, sel),
      signer,
      content: JSON.parse(JSON.stringify(content)),
    };
  }

  return { toCents, fmt, quote, includedIn, isIncluded, percentOf, operating, validateSelection, visibleSections, stableStringify, acceptanceRecord, byId };
});
