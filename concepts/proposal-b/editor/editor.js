/* The proposal editor. The preview is the real ../index.html with its own renderer and app.js.
   Drafts, versions and pictures live in the database behind the private editor Worker. */
(async function () {
  const L = NovaLogic, S = NovaSchema, A = NovaAssets, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const same = (a, b) => L.stableStringify(a) === L.stableStringify(b);
  const frame = $('#frame');

  /* ---------- store: the private editor Worker ---------- */
  async function call(path, method = 'GET', data) {
    let res;
    try { res = await fetch(path, { method, headers: method === 'GET' ? {} : { 'content-type': 'application/json', 'x-nova-editor': '1' }, body: data && JSON.stringify(data) }); }
    catch (e) { throw new Error('The editor server cannot be reached. Check that it is running.'); }
    const out = await res.json().catch(() => null);
    if (!res.ok || out === null) { const e = new Error(out?.error || 'Your sign-in may have expired. Reload the page.'); e.status = res.status; throw e; }
    return out;
  }
  const db = {};
  async function loadVersions() {
    db.versions = await call('/api/versions');
    db.live = await call('/api/versions/' + db.versions[0].number);
  }
  let base;
  try {
    base = await (await fetch('../content.json')).json();
    db.draft = await call('/api/draft');
    await loadVersions();
  } catch (e) {
    $('#status').textContent = e.message;
    return;
  }
  let doc = clone({ content: db.draft.content, styles: db.draft.styles });
  let rev = db.draft.revision, past = [], future = [], lastDoc = clone(doc), autosave = 0, conflict = false, problem = '';
  const live = () => ({ n: db.live.number, at: db.live.publishedAt, content: db.live.content, styles: db.live.styles });
  const dirty = () => !same(doc, { content: db.draft.content, styles: db.draft.styles });

  /* saves run one after another, so each one knows the revision the last one produced */
  let saving = Promise.resolve(true);
  function save() { clearTimeout(autosave); return (saving = saving.then(saveNow)); }
  async function saveNow() {
    if (conflict) return false;
    if (!dirty()) return true;
    const sent = clone(doc);
    try {
      const out = await call('/api/draft', 'PUT', { revision: rev, ...sent });
      rev = out.revision; db.draft = { revision: rev, updatedAt: new Date().toISOString(), ...sent }; problem = '';
    } catch (e) {
      if (e.status === 409) conflict = true; else problem = e.message;
    }
    status();
    return !conflict && !problem;
  }
  async function takeServerDraft() {
    db.draft = await call('/api/draft');
    doc = clone({ content: db.draft.content, styles: db.draft.styles }); lastDoc = clone(doc); rev = db.draft.revision; conflict = false; problem = '';
  }
  function commit(opts = {}) {
    if (same(doc, lastDoc)) return;
    past.push(lastDoc); if (past.length > 100) past.shift();
    future = []; lastDoc = clone(doc);
    clearTimeout(autosave); autosave = setTimeout(save, 1500);
    if (!opts.quiet) refresh(); else status();
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(clone(doc)); doc = from.pop(); lastDoc = clone(doc);
    clearTimeout(autosave); autosave = setTimeout(save, 1500); refresh();
  }

  const when = iso => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  /* another tab or computer may have saved while this one was away */
  addEventListener('focus', async () => {
    try { await saving; const d = await call('/api/draft'); if (d.revision !== rev && !conflict) { conflict = true; status(); } } catch (e) { /* the next save reports it */ }
  });
  function status() {
    const unpublished = !same(doc, { content: live().content, styles: live().styles });
    $('#status').innerHTML = conflict ? '<b>A newer draft was saved somewhere else.</b> <button class="link" id="reload">Load it</button>'
      : problem ? `<b>Not saved.</b> ${esc(problem)} <button class="link" id="retry">Try again</button>`
      : `${dirty() ? '<b>Unsaved changes</b>' : 'Draft saved ' + esc(when(db.draft.updatedAt))}<br>${unpublished ? 'Not published yet. ' : ''}Live: version ${live().n}, ${esc(when(live().at))}`;
    $('#undo').disabled = !past.length; $('#redo').disabled = !future.length;
    const r = $('#reload'); if (r) r.onclick = async () => { await takeServerDraft(); past = []; future = []; refresh(); };
    const t = $('#retry'); if (t) t.onclick = () => { problem = ''; save(); };
  }
  addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- content paths ---------- */
  const get = (o, p) => p.split('.').reduce((v, k) => (v == null ? v : v[k]), o);
  const set = (o, p, v) => { const a = p.split('.'), last = a.pop(); get(o, a.join('.') || '')[last] = v; };
  const getAt = p => (p ? get(doc.content, p) : doc.content);
  const setAt = (p, v) => { const a = p.split('.'), last = a.pop(); (a.length ? getAt(a.join('.')) : doc.content)[last] = v; };
  /* stable name for a path: list items use their id when they have one */
  function stableKey(p) {
    let v = doc.content;
    return p.split('.').map(k => { const next = v?.[k]; const out = Array.isArray(v) && next?.id ? next.id : k; v = next; return out; }).join('.');
  }

  /* ---------- marking: every display string carries its path through the real renderer ---------- */
  const SKIP = new Set(['id', 'type', 'link', 'original', 'tone', 'src', 'status', 'priceType', 'kind', 'includedBy', 'owner', 'version', 'rowId', 'icon', 'currency']);
  let paths = [];
  function marked() {
    paths = [];
    const walk = (v, p) => {
      if (typeof v === 'string') return `\uE000${(paths.push(p) - 1).toString(36)}\uE001${v}\uE002`;
      if (Array.isArray(v)) return v.map((x, i) => walk(x, `${p}.${i}`));
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, SKIP.has(k) ? x : walk(x, p ? `${p}.${k}` : k)]));
      return v;
    };
    const c = walk(clone(doc.content), '');
    c.payment.beginPct = Math.min(99, Math.max(1, Number(c.payment.beginPct) || 50));
    for (const p of c.packages) p.weeks = Number(p.weeks) > 0 ? Number(p.weeks) : 1;
    return c;
  }
  const M = /[\uE000-\uE002]/, strip = s => s.replace(/\uE000[0-9a-z]+\uE001|\uE002/g, '');
  function wholeMarker(s) {                       /* id if the whole string is one marked span */
    const m = s.trim().match(/^\uE000([0-9a-z]+)\uE001([\s\S]*)\uE002$/);
    if (!m) return null;
    let depth = 1;
    for (const ch of m[2]) { if (ch === '\uE000') depth++; else if (ch === '\uE002' && --depth === 0) return null; }
    return parseInt(m[1], 36);
  }
  function annotate() {
    const d = frame.contentDocument, body = d.body;
    if (!M.test(body.innerHTML)) return;
    for (const el of $$('*', body)) {
      if (/^(SCRIPT|STYLE)$/.test(el.tagName) || el.children.length) continue;
      const id = wholeMarker(el.textContent);
      if (id == null) continue;
      el.dataset.edit = paths[id];
    }
    const walker = d.createTreeWalker(body, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) if (M.test(walker.currentNode.data) && !walker.currentNode.parentElement.closest('script,style,[data-edit]')) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const frag = d.createDocumentFragment(); let depth = 0, buf = '', id = null, i = 0, s = n.data;
      const flush = () => { if (buf) { if (id != null) { const sp = d.createElement('nv-t'); sp.dataset.edit = paths[id]; sp.textContent = buf; frag.append(sp); } else frag.append(buf); } buf = ''; };
      while (i < s.length) {
        if (s[i] === '\uE000') { const end = s.indexOf('\uE001', i); if (depth === 0) { flush(); id = parseInt(s.slice(i + 1, end), 36); } depth++; i = end + 1; continue; }
        if (s[i] === '\uE002') { if (--depth <= 0) { flush(); id = null; depth = 0; } i++; continue; }
        buf += s[i++];
      }
      flush(); n.replaceWith(frag);
    }
    const all = d.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    while (all.nextNode()) if (M.test(all.currentNode.data)) all.currentNode.data = strip(all.currentNode.data);
    for (const el of $$('*', body)) {
      const found = [];
      for (const a of [...el.attributes]) {
        if (!M.test(a.value) || a.name === 'data-edit') continue;
        const id = wholeMarker(a.value);
        if (id != null && ['placeholder', 'aria-label', 'alt'].includes(a.name)) found.push(paths[id]);
        a.value = strip(a.value);
      }
      if (found.length) el.dataset.attrs = found.join(' ');
    }
  }

  /* ---------- render into the preview ---------- */
  let observer, mode = 'edit', selected = null, showing = null;
  function paint() {
    const w = frame.contentWindow, d = frame.contentDocument;
    if (!w?.__nova) return;
    observer.disconnect();
    const snapshot = showing || doc, keep = doc;
    doc = snapshot;
    const c = w.__nova.content, fresh = marked(), y = w.scrollY;
    for (const k of Object.keys(c)) delete c[k];
    Object.assign(c, fresh);
    const st = w.__nova.state();
    if (st.pkg && !L.byId(c.packages, st.pkg)) st.pkg = null;
    if (st.domain != null && !c.domains.options[st.domain]) st.domain = null;
    for (const id of Object.keys(st.addons)) if (!L.byId(c.enhancements.items, id)) delete st.addons[id];
    w.NOVA_STYLES = doc.styles;
    $('#editorCss', d).textContent = S.styleCss(doc.styles);
    w.__nova.build();           /* app.js draws the page and assigns ids, exactly as the public page does */
    decorate();
    w.scrollTo(0, y);
    doc = keep;
    observer.observe(d.body, { childList: true, subtree: true });
  }
  function decorate() { annotate(); mark(); }
  const byKey = k => frame.contentDocument.querySelector(`[data-el="${CSS.escape(k)}"]`);
  function mark() {
    const d = frame.contentDocument;
    $$('[data-sel]', d).forEach(e => e.removeAttribute('data-sel'));
    if (mode !== 'edit' || !selected) return;
    const el = byKey(selected);
    el?.setAttribute('data-sel', '');
    /* the phone menu is closed until Index is pressed: open it while one of its parts is selected */
    const menu = $('#mnav', d);
    if (el && menu.contains(el)) menu.hidden = false;
  }

  function ready() {
    const d = frame.contentDocument;
    if (!frame.contentWindow.__nova) return setTimeout(ready, 60);
    d.head.insertAdjacentHTML('beforeend', `<style id="editorCss"></style><style id="editorUi">
      body.editing [data-el]:hover:not(:has([data-el]:hover)){outline:1px dashed #6d35e0;outline-offset:1px;cursor:default}
      [data-sel]{outline:2px solid #6d35e0!important;outline-offset:-1px}
      [contenteditable]{cursor:text!important;background:#f4efff}</style>`);
    d.body.classList.add('editing');
    const stop = e => { if (mode !== 'edit' || !e.isTrusted || e.target.isContentEditable) return false; e.preventDefault(); e.stopPropagation(); return true; };
    d.addEventListener('click', e => {
      if (!stop(e)) return;
      const el = e.target.closest('svg')?.parentElement.closest('[data-el]') || e.target.closest('[data-el]');
      if (!el) return;
      const text = e.target.closest('[data-edit]');
      if (selected === el.dataset.el && text) inline(text); else select(el.dataset.el);
    }, true);
    d.addEventListener('dblclick', e => { const el = e.target.closest('[data-edit]'); if (el && mode === 'edit') { select(el.closest('[data-el]').dataset.el); inline(el); } }, true);
    d.addEventListener('submit', e => { if (mode === 'edit') { e.preventDefault(); e.stopPropagation(); } }, true);
    d.addEventListener('keydown', hotkeys);
    d.addEventListener('keydown', escUp);
    d.addEventListener('keydown', e => { if (e.key === 'Escape') fullView(false); });
    observer = new frame.contentWindow.MutationObserver(() => { observer.disconnect(); decorate(); observer.observe(d.body, { childList: true, subtree: true }); });
    paint(); left(); right(); status();
  }

  function inline(el) {
    if (el.isContentEditable) return;
    const path = el.dataset.edit, raw = getAt(path);
    if (typeof raw !== 'string') return;
    observer.disconnect();
    el.textContent = raw; el.contentEditable = 'plaintext-only'; el.focus();
    const range = frame.contentDocument.createRange(); range.selectNodeContents(el);
    const sel = frame.contentWindow.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    el.oninput = () => { setAt(path, el.textContent); status(); };
    el.onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); if (e.key === 'Escape') setAt(path, raw); el.blur(); } };
    el.onblur = () => { el.onblur = null; el.removeAttribute('contenteditable'); commit({ quiet: true }); refresh(); };
  }

  function select(key) { selected = key; mark(); left(); right(); }
  function refresh() { paint(); left(); right(); status(); }

  function keepFocus(box, draw) {
    const a = document.activeElement;
    let q = null;
    if (a && box.contains(a)) {
      if (a.id) q = '#' + CSS.escape(a.id);
      else { const at = [...a.attributes].filter(x => x.name.startsWith('data-') || x.name === 'aria-label'); if (at.length) q = a.tagName.toLowerCase() + at.map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join(''); }
    }
    draw();
    if (q) box.querySelector(q)?.focus({ preventScroll: true });
  }
  let leftTimer = 0, rightTimer = 0;
  function left() { clearTimeout(leftTimer); leftTimer = setTimeout(() => keepFocus($('#left'), drawLeft), 0); }
  function right() { clearTimeout(rightTimer); rightTimer = setTimeout(() => keepFocus($('#right'), drawRight), 0); }

  /* ---------- left panel: layers and global design ---------- */
  let tab = 'layers';
  const open = new Set();
  const FRIENDLY = { 'blk-text': 'Text block', 'blk-img': 'Picture block', 'blk-btn': 'Button block', 'blk-div': 'Divider', g12: 'Columns', c7: 'Left column', c5: 'Right column', c6: 'Column', stack: 'Stack', card: 'Card', btn: 'Button', sh: 'Section heading', fig: 'Photo', diagram: 'Diagram', principles: 'Principles', pr: 'Principle', duo: 'Two columns', pboard: 'Package table', pbr: 'Table row', pbc: 'Package cell', tw: 'Table', cmp: 'Comparison table', enhs: 'Enhancement grid', enh: 'Enhancement', terms: 'Terms', tm: 'Term', fine: 'Small print', lead: 'Lead text', img: 'Image',
    rail: 'Navigation panel', 'rail-in': 'Panel padding', brand: 'Brand block', nav: 'Menu', navlink: 'Menu item', navno: 'Item number', 'rail-sum': 'Selected package box', mtop: 'Phone header', mnav: 'Phone menu', mbar: 'Phone summary bar', idxbtn: 'Index button', shell: 'Whole layout', docin: 'Proposal content', acc: 'Acceptance block', accl: 'Review column', accf: 'Signing form', fld: 'Form field', agree: 'Agreement', acts: 'Buttons', two: 'Two fields', inv: 'Investment card', ledger: 'Price list', pay: 'Payments', phs: 'Phases', ph: 'Phase', lanes: 'Timeline chart', trk: 'Timeline bar', g3: 'Three cards', sc: 'Support card', dom: 'Domain box', dm: 'Domain choice', nds: 'Ownership diagram', nd: 'Diagram box', pts: 'Points', sm: 'Sitemap', smt: 'Sitemap pages', 'sm-grid': 'Sitemap row', badge: 'Badge', status: 'Form message' };
  const REGION_NAMES = { packages: 'Packages table', cmp: 'Comparison table', maps: 'Sitemaps', dom: 'Domain ideas', ledger: 'Enhancements', invest: 'Investment', timeline: 'Timeline', support: 'Support cards', accsum: 'Review summary' };
  const TAGS = { h1: 'Headline', h2: 'Headline', h3: 'Title', h4: 'Title', p: 'Paragraph', ul: 'List', ol: 'List', li: 'List item', figure: 'Photo', figcaption: 'Caption', table: 'Table', thead: 'Table heading', tbody: 'Table rows', tr: 'Row', td: 'Cell', th: 'Heading cell', button: 'Button', a: 'Link', form: 'Form', label: 'Field', input: 'Input', svg: 'Icon', header: 'Header', aside: 'Side panel', main: 'Main column', nav: 'Menu' };
  const textOf = el => el.textContent.trim().replace(/\s+/g, ' ');
  const labelOf = el => {
    if (el.dataset.region) return REGION_NAMES[el.dataset.region];
    const tag = el.tagName.toLowerCase(), name = [...el.classList].map(c => FRIENDLY[c]).find(Boolean) || TAGS[tag] || (el.children.length ? 'Group' : 'Text');
    const text = tag === 'input' ? el.placeholder || el.type : textOf(el).slice(0, 26);
    return text ? `${name}: ${text}` : name;
  };
  const kids = el => [...el.children].flatMap(c => (c.tagName === 'NV-T' || c.tagName === 'COLGROUP' ? [] : c.dataset.el ? [c] : kids(c))).filter(c => !(c.tagName.toLowerCase() === 'path'));
  const holds = el => { const s = selected && byKey(selected); return !!s && s !== el && el.contains(s); };
  /* parts whose order the layout owns (table cells) or the content list owns */
  const grip = name => `<button class="grip" data-grip aria-label="Reorder ${esc(name)}: drag, or press the up and down arrow keys" title="Drag, or use arrow keys">⠿</button>`;
  const FIXED = 'td,th,tr,.pbc,.pbr,.navlink,[data-s],.nav>li,.sec,.shell,.rail,#doc,.docin';
  const movable = el => !el.matches(FIXED) && !el.parentElement.closest('tr,.pbr,.nav,#menuList') && el.parentElement.dataset.el && kids(el.parentElement).length > 1;
  function node(el) {
    const k = el.dataset.el, ch = el.tagName.toLowerCase() === 'svg' ? [] : kids(el), isOpen = open.has(k) || holds(el);
    const can = movable(el) || el.hasAttribute('data-block');
    return `<li><div class="node${selected === k ? ' on' : ''}" ${can ? `data-part="${esc(k)}" data-parent="${esc(el.parentElement.dataset.el)}"` : ''}>${can ? grip(labelOf(el)) : ''}<button class="tw" data-tw="${esc(k)}" aria-label="Expand ${esc(labelOf(el))}" aria-expanded="${isOpen}" ${ch.length ? '' : 'disabled'}>${ch.length ? (isOpen ? '▾' : '▸') : ''}</button><button class="nm" data-pick="${esc(k)}">${esc(labelOf(el))}</button></div>${isOpen && ch.length ? `<ul>${ch.map(node).join('')}</ul>` : ''}</li>`;
  }
  function drawLeft() {
    const box = $('#left');
    if (tab === 'design') return designPanel(box);
    const d = frame.contentDocument, y = box.parentElement.scrollTop;
    const shellParts = ['aside.rail', 'header.mtop', '.mnav', '.mbar'].map(q => $(q, d)).filter(el => el?.dataset.el);
    box.innerHTML = `<div class="tree"><p class="hint" style="padding:0 6px 6px">Drag the ⠿ handle to reorder, or focus it and press the arrow keys. Esc selects the parent.</p><h3 style="padding:0 6px">Navigation</h3><ul style="padding:0">${shellParts.map(node).join('')}</ul><h3 style="padding:6px 6px 0">Proposal</h3><ul style="padding:0">${node($('.docin', d)).replace(/<ul>[\s\S]*<\/ul>/, '')}${doc.content.sections.map((s, i) => {
      const el = d.getElementById(s.id), shown = s.visible !== false, locked = S.LOCKED_SECTIONS.includes(s.id), k = el?.dataset.el || s.id;
      const isOpen = el && (open.has(k) || holds(el));
      return `<li><div class="node${selected === k ? ' on' : ''}${shown ? '' : ' off'}" data-sec="${i}">${grip(s.title)}<button class="tw" data-tw="${esc(k)}" aria-label="Expand ${esc(s.title)}" aria-expanded="${!!isOpen}" ${el ? '' : 'disabled'}>${isOpen ? '▾' : '▸'}</button><button class="nm" data-pick="${esc(k)}">${esc(s.title)}</button><button class="eye" data-up="${i}" aria-label="Move ${esc(s.title)} up" ${i ? '' : 'disabled'}>↑</button><button class="eye" data-eye="${i}" aria-label="${locked ? 'Required section' : shown ? 'Hide' : 'Show'} ${esc(s.title)}" ${locked ? 'disabled title="Required section"' : ''}>${locked ? 'Required' : shown ? 'Hide' : 'Show'}</button></div>${isOpen ? `<ul>${kids(el).map(node).join('')}</ul>` : ''}</li>`;
    }).join('')}</ul></div>`;
    box.parentElement.scrollTop = y;
    box.querySelector('.node.on')?.scrollIntoView({ block: 'nearest' });
  }
  /* move a component among its siblings; the order is saved by id, never by position */
  function movePart(key, target, delta) {
    const el = byKey(key), parent = el.parentElement, ids = kids(parent).map(c => c.dataset.el), from = ids.indexOf(key);
    moveItem(ids, from, target ? ids.indexOf(target) : from + delta);
    doc.styles.order[parent.dataset.el] = ids;
    commit();
  }
  const moveItem = (arr, from, to) => { if (to < 0 || to >= arr.length || from === to) return; arr.splice(to, 0, arr.splice(from, 1)[0]); };
  $('#left').addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.pick) { select(t.dataset.pick); byKey(t.dataset.pick)?.scrollIntoView({ block: 'nearest' }); }
    else if (t.dataset.tw) { open.has(t.dataset.tw) ? open.delete(t.dataset.tw) : open.add(t.dataset.tw); left(); }
    else if (t.dataset.eye) { const s = doc.content.sections[+t.dataset.eye]; s.visible = s.visible === false; commit(); }
    else if (t.dataset.up) { moveItem(doc.content.sections, +t.dataset.up, +t.dataset.up - 1); commit(); }
    else if (t.dataset.rt) { delete doc.styles.global[t.dataset.rt]; commit(); }
  });
  /* Pointer events rather than browser drag-and-drop: it works with mouse, pen and touch in every browser. */
  const ROW = '[data-sec],[data-item],[data-part]';
  const CONTAINER = el => el.matches('.sec,.stack,.c7,.c6,.c5') && !el.closest('[data-region]');
  const keyOfRow = n => n.dataset.part || n.querySelector('[data-pick]')?.dataset.pick;
  function canDrop(from, to) {
    if (from.dataset.sec != null) return to.dataset.sec != null;
    if (from.dataset.list) return to.dataset.list === from.dataset.list;
    const el = byKey(from.dataset.part), target = byKey(keyOfRow(to));
    if (!el || !target) return false;
    if (el.hasAttribute('data-block')) return !el.contains(target) && el.closest('.sec') === target.closest('.sec') && (CONTAINER(target) || CONTAINER(target.parentElement));
    return to.dataset.parent === from.dataset.parent;
  }
  function doDrop(from, to) {
    if (from.dataset.sec != null) moveItem(doc.content.sections, +from.dataset.sec, +to.dataset.sec);
    else if (from.dataset.list) moveItem(getAt(from.dataset.list), +from.dataset.item, +to.dataset.item);
    else {
      const key = from.dataset.part, el = byKey(key), target = byKey(keyOfRow(to));
      if (!el.hasAttribute('data-block') || (!CONTAINER(target) && target.parentElement === el.parentElement)) return movePart(key, target.dataset.el);
      const parent = CONTAINER(target) ? target : target.parentElement;
      placeBlock(key, parent, parent === target ? null : target.dataset.el);
    }
    commit();
  }
  /* puts a block in a container, before another element or at the end */
  function placeBlock(key, parent, before) {
    for (const [k, list] of Object.entries(doc.styles.order)) doc.styles.order[k] = list.filter(x => x !== key);
    const ids = kids(parent).map(c => c.dataset.el).filter(x => x !== key);
    ids.splice(before && ids.includes(before) ? ids.indexOf(before) : ids.length, 0, key);
    doc.styles.order[parent.dataset.el] = ids;
  }
  let drag = null;
  const unmark = () => $$('.drop').forEach(x => x.classList.remove('drop'));
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest?.('[data-grip]'); if (!h || e.button) return;
    e.preventDefault(); h.focus(); h.setPointerCapture(e.pointerId);
    drag = { from: h.closest(ROW), over: null };
  });
  document.addEventListener('pointermove', e => {
    if (!drag) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY), n = hit?.closest(ROW), panel = hit?.closest('.left,.right');
    if (panel) { const r = panel.getBoundingClientRect(); if (e.clientY < r.top + 48) panel.scrollTop -= 14; else if (e.clientY > r.bottom - 48) panel.scrollTop += 14; }
    unmark();
    drag.over = n && n !== drag.from && canDrop(drag.from, n) ? n : null;
    drag.over?.classList.add('drop');
  });
  const endDrag = cancel => { if (!drag) return; const { from, over } = drag; drag = null; unmark(); if (!cancel && over) doDrop(from, over); };
  document.addEventListener('pointerup', () => endDrag());
  document.addEventListener('pointercancel', () => endDrag(true));
  document.addEventListener('click', e => { if (e.target.closest?.('[data-grip]')) e.preventDefault(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drag) return endDrag(true);
    const h = e.target.closest?.('[data-grip]'), delta = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!h || !delta) return;
    e.preventDefault();
    const row = h.closest(ROW), panel = h.closest('#left,#right');
    const clamp = (i, n) => Math.max(0, Math.min(n - 1, i));
    let next;
    if (row.dataset.sec != null) { const i = +row.dataset.sec; moveItem(doc.content.sections, i, i + delta); next = `[data-sec="${clamp(i + delta, doc.content.sections.length)}"] [data-grip]`; commit(); }
    else if (row.dataset.list) { const i = +row.dataset.item, to = clamp(i + delta, getAt(row.dataset.list).length); moveItem(getAt(row.dataset.list), i, to); next = `details[data-list="${row.dataset.list}"][data-item="${to}"] [data-grip]`; commit(); }
    else { movePart(row.dataset.part, null, delta); next = `[data-part="${CSS.escape(row.dataset.part)}"] [data-grip]`; }
    setTimeout(() => panel.querySelector(next)?.focus(), 30);
  });

  /* measured in the preview, to start from when a unit is chosen */
  function measured(name) {
    const d = frame.contentDocument, w = frame.contentWindow, cs = q => w.getComputedStyle(d.querySelector(q));
    const px = {
      '--content-width': () => d.querySelector('.docin').offsetWidth, '--content': () => 1440,
      '--page-margin-left': () => parseFloat(cs('#doc').paddingLeft), '--page-margin-right': () => parseFloat(cs('#doc').paddingRight),
      '--sec-px': () => parseFloat(cs('.sec').paddingLeft), '--sec-py': () => parseFloat(cs('.sec').paddingBottom),
      '--section': () => parseFloat(cs('.docin').rowGap), '--rail': () => d.querySelector('.rail').offsetWidth || 260, '--nav-gap': () => parseFloat(cs('.shell').columnGap) || 0,
    }[name]();
    return Math.round(px);
  }
  function layoutRow([name, label, type, opt]) {
    const g = doc.styles.global, v = g[name], set_ = v != null, rs = `<button class="rs" data-rt="${name}" aria-label="Reset ${esc(label)}" title="Reset">↺</button>`;
    const off = g['--layout-mode'] === 'full' && (name === '--content' || name === '--content-width');
    if (type === 'choice') {
      const now = v ?? (name === '--content-align' ? 'center' : 'constrained');
      return `<div class="lay${set_ ? ' set' : ''}"><label for="l${name}">${esc(label)}</label><div class="len"><select id="l${name}" data-choice="${name}" style="grid-column:1/3">${opt.map(([val, t]) => `<option value="${val}"${now === val ? ' selected' : ''}>${t}</option>`).join('')}</select>${rs}</div></div>`;
    }
    const m = typeof v === 'number' ? [0, v, 'px'] : String(v ?? '').match(/^([\d.]+)(px|%)$/), unit = m ? m[2] : '', [min, max] = opt[unit || 'px'];
    return `<div class="lay${set_ ? ' set' : ''}"><label for="l${name}">${esc(label)}</label><div class="len"><input id="l${name}" type="number" data-len="${name}" min="${min}" max="${max}" value="${esc(m ? m[1] : '')}" placeholder="Auto" ${off ? 'disabled' : ''}><select data-unit="${name}" aria-label="${esc(label)} unit" ${off ? 'disabled' : ''}>${[['', 'Auto'], ['px', 'px'], ['%', '%']].map(([u, t]) => `<option value="${u}"${unit === u ? ' selected' : ''}>${t}</option>`).join('')}</select>${rs}</div></div>`;
  }
  const layoutPanel = () => `<details data-k="g-layout" open><summary>Page Layout</summary><div><p class="hint">Width, margins and navigation apply to screens 1024px and wider. Phones and tablets keep their own layout. Auto is the default.</p>${S.LAYOUT.map(layoutRow).join('')}<p class="hint">Percentages are of the space beside the navigation; navigation width is a share of the screen.</p></div></details>`;
  function setLayout(name, value) {
    if (value == null) delete doc.styles.global[name];
    else if (S.tokenCss(name, value) != null) doc.styles.global[name] = value;
    else return left();
    commit();
  }
  /* the preview follows while typing; the change is saved when the field is left or Enter is pressed */
  $('#left').addEventListener('input', e => {
    const name = e.target.dataset.len; if (!name) return;
    const value = e.target.value + ($(`#left [data-unit="${name}"]`).value || 'px');
    if (S.tokenCss(name, value) == null) return;
    $('#editorCss', frame.contentDocument).textContent = S.styleCss({ ...doc.styles, global: { ...doc.styles.global, [name]: value } });
  });
  $('#left').addEventListener('change', e => {
    const t = e.target.dataset;
    if (t.choice) return setLayout(t.choice, e.target.value === (t.choice === '--content-align' ? 'center' : 'constrained') ? null : e.target.value);
    if (t.len) return setLayout(t.len, e.target.value === '' ? null : e.target.value + ($(`#left [data-unit="${t.len}"]`).value || 'px'));
    if (!t.unit) return;
    const unit = e.target.value, def = S.LAYOUT.find(x => x[0] === t.unit)[3];
    if (!unit) return setLayout(t.unit, null);
    const d = frame.contentDocument, whole = t.unit === '--rail' ? frame.contentWindow.innerWidth : d.querySelector('#doc').clientWidth;
    const start = unit === 'px' ? measured(t.unit) : Math.round(measured(t.unit) / whole * 100);
    setLayout(t.unit, Math.max(def[unit][0], Math.min(def[unit][1], start)) + unit);
  });
  function openLayout() {
    tab = 'design'; $$('.tabs button').forEach(x => x.setAttribute('aria-pressed', x.dataset.l === 'design'));
    if ($('.work').classList.contains('no-left')) $('#tLeft').click();
    left(); setTimeout(() => $('#left summary')?.focus(), 40);
  }
  function designPanel(box) {
    const g = doc.styles.global, cs = frame.contentWindow.getComputedStyle(frame.contentDocument.documentElement);
    box.innerHTML = '<div class="pane"><p class="hint">Changes apply to the whole proposal. The approved design is the default.</p>' + layoutPanel() + Object.entries(S.TOKENS).map(([group, list], gi) => `<details ${gi === -1 ? 'open' : ''}><summary>${esc(group)}</summary><div>${list.map(([name, label, type, max]) => {
      const set_ = g[name] != null, rs = `<button class="rs" data-rt="${name}" title="Reset">↺</button>`;
      if (type === 'color') { const v = g[name] || cs.getPropertyValue(name).trim(); return `<div class="f${set_ ? ' set' : ''}"><label>${esc(label)}</label><input type="color" data-tok="${name}" value="${esc(v)}" aria-label="${esc(label)}">${rs}</div>`; }
      if (type === 'type') { const v = g[name] || S.TYPE_DEFAULTS[name]; return `<div class="f${set_ ? ' set' : ''}"><label>${esc(label)}</label><span></span>${rs}</div><div class="row" data-type="${name}">${['Weight', 'Size', 'Line'].map((n, i) => `<input style="width:62px" type="number" data-ti="${i}" value="${esc(v[i])}" aria-label="${esc(label)} ${n}" title="${n}">`).join('')}<select data-ti="3" aria-label="${esc(label)} font">${Object.keys(S.FONTS).map(f => `<option${v[3] === f ? ' selected' : ''}>${f}</option>`).join('')}</select></div>`; }
      const v = g[name] ?? parseFloat(cs.getPropertyValue(name));
      return `<div class="f${set_ ? ' set' : ''}"><label>${esc(label)}</label><input type="number" min="${type}" max="${max}" data-tok="${name}" value="${esc(v)}">${rs}</div>`;
    }).join('')}</div></details>`).join('') + '</div>';
  }
  $('#left').addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.tok) { const v = el.type === 'number' ? +el.value : el.value; if (S.tokenCss(el.dataset.tok, v) != null) { doc.styles.global[el.dataset.tok] = v; commit(); } else left(); }
    else if (el.dataset.ti) { const wrap = el.closest('[data-type]'), name = wrap.dataset.type; const v = $$('[data-ti]', wrap).map((x, i) => (i < 3 ? +x.value : x.value)); if (S.tokenCss(name, v) != null) { doc.styles.global[name] = v; commit(); } else left(); }
  });
  $$('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.l; $$('.tabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); left(); });

  /* ---------- right panel: content and style of the selection ---------- */
  const SECTION_CONTENT = {
    vision: ['intro.greeting', 'intro.paragraphs', 'intro.symbolism', 'intro.principles', 'intro.audience', 'intro.purposes', 'intro.figure', 'intro.diagram'],
    packages: ['packages'], deliverables: ['comparison.groups', 'comparison.note'], platform: ['platform', 'domains'],
    enhancements: ['enhancements.items', 'support.ongoing'], investment: ['payment', 'operating'], timeline: ['timeline'],
    support: ['support.technical', 'support.content'], terms: ['terms'], acceptance: ['acceptance', 'intro.signoff'],
  };
  const NAMES = { paragraphs: 'Paragraphs', beginPct: 'First payment %', weeks: 'Delivery weeks', pages: 'Sitemap pages', highlights: 'Highlights', includedBy: 'Free when this row is included', priceType: 'Price type', first: 'First year', following: 'Later years', max: 'Most pages', alt: 'Description for screen readers', src: 'Image', ui: 'Labels', next: 'Next steps', signoff: 'Sign-off', values: 'In each package' };
  const nice = k => NAMES[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
  const HIDE = new Set(['id', 'tone', 'kind', 'icon', 'rowId', 'open', 'draft']);
  const LABELS = { namePlaceholder: 'Name field placeholder', emailPlaceholder: 'Email field placeholder' };
  const itemName = v => (typeof v === 'string' ? v : v.name || v.title || v.label || v.text || 'Item').slice(0, 44);
  const openF = new Set();

  function field(path, v, label) {
    const key = path.split('.').pop(), id = 'i-' + path;
    if (key === 'original') return '';
    if (key === 'src') return `<div class="f tall"><label for="${id}">Replace ${esc(label.toLowerCase())}</label><img class="thumb" src="${esc(A.resolve(v).replace(/^images\//, '../images/'))}" alt="Current picture"><input id="${id}" type="file" accept="image/png,image/jpeg,image/webp" data-img="${path}"><div class="row"><button data-crop="${path}">Crop and position</button></div></div>`;
    const select = opts => `<div class="f tall"><label for="${id}">${esc(label)}</label><select id="${id}" data-path="${path}">${opts.map(([val, txt]) => `<option value="${esc(val)}"${(v ?? '') === val ? ' selected' : ''}>${esc(txt)}</option>`).join('')}</select></div>`;
    if (key === 'priceType') return select([['fixed', 'Fixed price'], ['from', 'Starting price'], ['quote', 'Custom quote']]);
    if (key === 'owner') return select([['you', 'Client'], ['katie', 'You']]);
    if (key === 'status') return select([['available', 'Available'], ['taken', 'Unavailable']]);
    if (key === 'includedBy') return select([['', 'Never free'], ...doc.content.comparison.groups.flatMap(g => g.rows).map(r => [r.id, r.label])]);
    if (/^(first|following)$/.test(key) && typeof v === 'object') return `<div class="f tall"><label>${esc(label)} (text)</label><input data-path="${path}.text" value="${esc(v.text)}"></div>`;
    if (typeof v === 'boolean') return `<label class="row"><input type="checkbox" data-path="${path}" ${v ? 'checked' : ''}> ${esc(label)}</label>`;
    if (typeof v === 'number') return `<div class="f tall"><label for="${id}">${esc(label)}</label><input id="${id}" type="number" step="any" min="0" data-path="${path}" value="${v}"></div>`;
    if (typeof v === 'string') return `<div class="f tall"><label for="${id}">${esc(LABELS[key] || label)}</label><textarea id="${id}" rows="1" data-path="${path}">${esc(v)}</textarea></div>`;
    if (Array.isArray(v)) {
      return `<h3>${esc(label)}</h3>${v.map((x, i) => {
        const p = `${path}.${i}`, required = path === 'terms' && S.REQUIRED_TERMS.includes(x.id);
        return `<details class="item" data-k="${p}" data-item="${i}" data-list="${path}" ${openF.has(p) ? 'open' : ''}><summary>${grip(itemName(x))}<span class="nm">${esc(itemName(x))}</span><button data-mv="${p}" data-d="-1" aria-label="Move up">↑</button><button data-mv="${p}" data-d="1" aria-label="Move down">↓</button><button data-dup="${p}" title="Duplicate">Copy</button><button data-del="${p}" ${required ? 'disabled title="Required"' : ''} title="Remove">✕</button></summary><div>${field(p, x, typeof x === 'string' ? 'Text' : '')}</div></details>`;
      }).join('')}<button data-add="${path}">Add ${esc(label.toLowerCase().replace(/s$/, ''))}</button>`;
    }
    if (key === 'values') return `<h3>${esc(label)}</h3>` + doc.content.packages.map(p => {
      const x = v[p.id], kind = x === true ? 'yes' : x === false || x === undefined ? 'no' : 'text';
      return `<div class="f"><label>${esc(p.name)}</label><span class="row" style="flex-wrap:nowrap"><select data-val="${path}.${esc(p.id)}" aria-label="${esc(p.name)}">${[['yes', 'Included'], ['no', 'Not included'], ['text', 'Text']].map(([a, b]) => `<option value="${a}"${a === kind ? ' selected' : ''}>${b}</option>`).join('')}</select>${kind === 'text' ? `<input data-path="${path}.${esc(p.id)}" value="${esc(x)}" aria-label="${esc(p.name)} text">` : ''}</span></div>`;
    }).join('');
    return Object.entries(v).filter(([k]) => !HIDE.has(k)).map(([k, x]) => field(`${path}.${k}`, x, nice(k))).join('');
  }

  /* the list item the selection belongs to, e.g. packages.1 (so clicking a price finds its package) */
  const ITEM = /^(packages\.\d+|comparison\.groups\.\d+\.rows\.\d+|comparison\.groups\.\d+|enhancements\.items\.\d+|terms\.\d+|timeline\.steps\.\d+|domains\.options\.\d+|operating\.items\.\d+|support\.ongoing\.options\.\d+|platform\.(?:points|flow)\.\d+|intro\.principles\.\d+)/;
  function itemOf(el) {
    if (el.tagName === 'TR') el = el.querySelector('[data-edit]') || el;
    if (el.matches('[data-enh],.enh')) el = el.querySelector('h3 [data-edit],h3[data-edit]') || el;
    if (!el.closest('.sec')) return null;
    for (let n = el; n && !n.classList.contains('sec'); n = n.parentElement) {
      const found = new Set([n, ...$$('[data-edit]', n)].map(x => x.dataset?.edit?.match(ITEM)?.[0]).filter(Boolean));
      if (found.size === 1) return [...found][0];
      if (found.size > 1) return null;
    }
    return null;
  }

  let scope = 'all', state = '', alike = false;
  const layerName = () => (state ? `${scope}:${state}` : scope);
  const styleKey = el => (alike ? '*' + el.dataset.kind : el.dataset.el);
  const likeIt = el => $$(`[data-kind="${CSS.escape(el.dataset.kind)}"]`, frame.contentDocument).length;
  /* every editable string inside the selection, so no wording is out of reach */
  const textsIn = el => [...new Set([el, ...$$('[data-edit],[data-attrs]', el)].flatMap(x => [x.dataset.edit, ...(x.dataset.attrs?.split(' ') || [])]).filter(Boolean))];
  const nameFor = p => (p.startsWith('ui.') ? `Label: ${LABELS[p.slice(3)] || nice(p.slice(3))} (shared wherever it appears)` : p.split('.').filter(k => !/^\d+$/.test(k)).slice(-2).map(nice).join(' › '));

  function drawRight() {
    const box = $('#right'), el = selected && byKey(selected), y = box.parentElement.scrollTop;
    if (mode !== 'edit') { box.innerHTML = '<div class="pane"><p class="hint">Preview mode: the page behaves as your client will see it. Switch to Edit to change something.</p></div>'; return; }
    if (!el) { box.innerHTML = '<div class="pane"><h2>Nothing selected</h2><p class="hint">Click anything in the preview or in Layers. Click selected text again to type on the page.</p></div>'; return; }
    const sec = el.closest('.sec'), sdef = sec && doc.content.sections.find(s => s.id === sec.id), si = doc.content.sections.indexOf(sdef);
    const crumbs = []; for (let n = el.parentElement; n && n.dataset.el; n = n.parentElement) crumbs.unshift(`<button class="link" data-pick="${esc(n.dataset.el)}">${esc(n === sec ? sdef.title : labelOf(n).split(':')[0])}</button>`);
    const isSec = el === sec, isNav = !!el.closest('.rail,.mtop,.mnav,.mbar'), block = sec && blockAt(el), item = !isSec && !block && itemOf(el);
    const texts = isSec || el.matches('.docin,.shell,#doc') ? [] : textsIn(el);
    let content = texts.slice(0, 24).map(p => field(p, getAt(p), nameFor(p))).join('');
    if (texts.some(p => /\{\{|\*\*/.test(getAt(p)))) content += '<p class="hint">{{…}} fills in from your prices and dates. **word** makes bold.</p>';
    if (texts.length > 24) content += '<p class="hint">Select a smaller part to see the rest of its wording.</p>';
    if (el.tagName === 'IMG' && !block) content = field('intro.figure', doc.content.intro.figure, '');
    if (block) content = blockFields(block);
    if (isNav && !texts.length) content = '';
    if (el.matches('aside.rail,.nav,#menuList')) content += `<h3>Menu names</h3>` + doc.content.sections.map((s, i) => field(`sections.${i}.nav`, s.nav, s.title)).join('');
    if (item) content += `<h3>This item</h3>` + field(item, getAt(item), '');
    if (isSec) content += field(`sections.${si}.title`, sdef.title, 'Section name') + field(`sections.${si}.nav`, sdef.nav, 'Menu name') + field(`sections.${si}.headline`, sdef.headline, 'Headline') + (sdef.desc != null ? field(`sections.${si}.desc`, sdef.desc, 'Short description') : '') + (SECTION_CONTENT[sec.id] || []).map(p => { const v = getAt(p); return (typeof v === 'object' && !Array.isArray(v) ? `<h3>${esc(nice(p.split('.').pop()))}</h3>` : '') + field(p, v, nice(p.split('.').pop())); }).join('');

    const key = styleKey(el), layer = layerName(), layers = doc.styles.elements[key] || {}, cur = layers[layer] || {};
    const comp = frame.contentWindow.getComputedStyle(el), tag = el.tagName.toLowerCase();
    const isImg = tag === 'img', isGrid = comp.display.includes('grid'), isBox = comp.display.includes('flex') || isGrid || el.children.length > 1;
    const canState = el.matches('.navlink,.btn,a,button,.idxbtn,.seg button'), isLink = el.matches('.navlink');
    const row = (p, label, control) => `<div class="f${cur[p] != null ? ' set' : ''}"><label>${label}</label>${control}<button class="rs" data-reset="${p}" title="Reset to default">↺</button></div>`;
    const n = (p, label, now, step = 1) => row(p, label, `<input type="number" step="${step}" data-style="${p}" value="${esc(cur[p] ?? '')}" placeholder="${esc(now ?? 'auto')}" aria-label="${label}">`);
    const o = (p, label, opts) => row(p, label, `<select data-style="${p}" aria-label="${label}"><option value="">Default</option>${opts.map(([v, t]) => `<option value="${v}"${cur[p] === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`);
    const rgb = v => { const m = v.match(/\d+(\.\d+)?/g); return m && !(m.length > 3 && +m[3] === 0) ? '#' + m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, '0')).join('') : '#ffffff'; };
    const col = (p, label, now) => row(p, label, `<input type="color" data-style="${p}" value="${esc(cur[p] || rgb(now))}" aria-label="${label}">`);
    const px = v => (v.endsWith('px') ? Math.round(parseFloat(v) * 10) / 10 : 'auto');
    const align = [['flex-start', 'Start'], ['center', 'Center'], ['flex-end', 'End'], ['stretch', 'Stretch']];
    const group = (title, body, isOpen) => `<details data-k="g-${title}" ${openF.has('g-' + title) || (isOpen && !openF.has('x-' + title)) ? 'open' : ''}><summary>${title}</summary><div>${body}</div></details>`;
    const choose = (id, label, opts, val) => `<div class="f tall"><label for="${id}">${label}</label><select id="${id}">${opts.map(([v, t]) => `<option value="${v}"${val === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
    const globalNum = (tok, label, min, max) => `<div class="f${doc.styles.global[tok] != null ? ' set' : ''}"><label>${label}</label><input type="number" min="${min}" max="${max}" data-gtok="${tok}" value="${esc(doc.styles.global[tok] ?? parseFloat(frame.contentWindow.getComputedStyle(frame.contentDocument.documentElement).getPropertyValue(tok)))}" aria-label="${label}"><button class="rs" data-gr="${tok}" title="Reset">↺</button></div>`;

    const where = `<div class="scope">${choose('alike', 'Change', [['one', 'Only this one'], ['all', `Every ${labelOf(el).split(':')[0].toLowerCase()} like it (${likeIt(el)})`]], alike ? 'all' : 'one')}${choose('scope', 'On', [['all', 'All screen sizes'], ['tablet', 'Tablet and phone only'], ['mobile', 'Phone only']], scope)}${canState ? choose('state', 'When', [['', 'Normal'], ['hover', 'Pointer is over it'], ...(isLink ? [['current', 'It is the section being read']] : [])], state) : ''}</div>`;
    const toLayout = '<button data-openlayout>Open Page Layout</button>';
    const special = el.matches('.rail,.rail-in,.shell') ? group('Navigation panel', toLayout + globalNum('--bw-accent', 'Current marker', 0, 8) + '<p class="hint">Width and gap are under Global design, Page Layout. The panel stays fixed while the page scrolls.</p>', true)
      : el.matches('.docin,#doc') ? group('Page', toLayout + '<p class="hint">Content width, margins and spacing are under Global design, Page Layout.</p>', true) : '';
    const typography = group('Typography',
      o('fontFamily', 'Font', Object.keys(S.FONTS).map(f => [f, f])) + n('fontSize', 'Size', px(comp.fontSize)) + o('fontWeight', 'Weight', [['300', 'Light'], ['400', 'Regular'], ['500', 'Medium'], ['600', 'Semibold'], ['700', 'Bold']]) +
      n('lineHeight', 'Line height', Math.round(parseFloat(comp.lineHeight) / parseFloat(comp.fontSize) * 100) / 100 || 'auto', 0.05) + n('letterSpacing', 'Letter spacing', px(comp.letterSpacing) === 'auto' ? 0 : px(comp.letterSpacing), 0.25) +
      o('textAlign', 'Align', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]) + col('color', 'Text color', comp.color), !isImg && !special);
    const appearance = group('Appearance', col('background', 'Background', comp.backgroundColor) + col('borderColor', 'Border color', comp.borderTopColor) + n('borderWidth', 'Border width', px(comp.borderTopWidth)) + n('radius', 'Corner radius', px(comp.borderTopLeftRadius)) + o('shadow', 'Shadow', [['none', 'None'], ['soft', 'Soft'], ['raised', 'Raised']]) + n('opacity', 'Opacity', comp.opacity, 0.05), false);
    const image = isImg ? group('Image', o('ratio', 'Proportions', [['16/10', '16:10'], ['4/3', '4:3'], ['1/1', 'Square'], ['3/4', 'Portrait'], ['21/9', 'Wide']]) + o('fit', 'Fit', [['cover', 'Fill and crop'], ['contain', 'Show all']]) + o('position', 'Focus', [['center', 'Center'], ['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']]), true) : '';
    const layout = group('Layout', o('widthMode', 'Width', [['auto', 'Auto (fit content)'], ['fill', 'Fill']]) + n('width', 'Fixed width', Math.round(el.getBoundingClientRect().width)) + n('maxWidth', 'Max width', px(comp.maxWidth)) + n('height', 'Min height', Math.round(el.getBoundingClientRect().height)) +
      n('padY', 'Padding ↕', px(comp.paddingTop)) + n('padX', 'Padding ↔', px(comp.paddingLeft)) + n('marginY', 'Margin ↕', px(comp.marginTop)) + n('marginX', 'Margin ↔', px(comp.marginLeft)) + o('selfAlign', 'Place in parent', align) +
      (isBox ? n('gap', 'Gap', px(comp.rowGap) === 'auto' ? 0 : px(comp.rowGap)) + o('direction', 'Direction', [['row', 'Side by side'], ['column', 'Stacked']]) + o('align', 'Align items', align) + o('justify', 'Distribute', [['flex-start', 'Start'], ['center', 'Center'], ['flex-end', 'End'], ['space-between', 'Space between']]) : '') +
      (isGrid ? row('columns', 'Columns', `<input data-style="columns" value="${esc(cur.columns ?? '')}" placeholder="e.g. 7:5" aria-label="Column proportions">`) : ''), isImg);
    const adder = sec && !block && CONTAINER(el) ? group('Add a block', `<p class="hint">It goes at the end of this ${isSec ? 'section' : 'column'}. Drag it in Layers to move it.</p><div class="row">${S.BLOCK_TYPES.map(t => `<button data-addblock="${t}">${BLOCK_NAMES[t]}</button>`).join('')}</div>`, true) : '';
    const hide = isSec || el.matches('.shell,#doc,.docin') || el.closest('#investment,#acceptance') ? '' : `<label class="row"><input type="checkbox" data-style="hidden" ${cur.hidden ? 'checked' : ''}> Hide</label>`;
    const move = movable(el) || el.hasAttribute('data-block') ? `<div class="row"><button data-part-move="-1">Move earlier</button><button data-part-move="1">Move later</button></div>` : '';

    box.innerHTML = `<div class="pane"><div class="crumbs">${crumbs.join(' / ')}</div><h2>${esc(isSec ? sdef.title : labelOf(el))}</h2>
      ${el.parentElement.dataset.el ? `<div class="row"><button data-pick="${esc(el.parentElement.dataset.el)}">Select parent</button></div>` : ''}
      ${content ? `<details data-k="g-Content" ${openF.has('x-Content') ? '' : 'open'}><summary>Content</summary><div>${content}</div></details>` : ''}${adder}${special}${where}${image}${typography}${appearance}${layout}${hide}${move}
      <div class="row"><button data-clear ${doc.styles.elements[key] || doc.styles.order[el.dataset.el] ? '' : 'disabled'}>Reset ${alike ? 'all like this' : 'element'}</button></div></div>`;
    box.parentElement.scrollTop = y;
  }

  /* ---------- added blocks ---------- */
  const NEW_BLOCK = {
    text: { text: 'New text. Double-click to edit.' },
    image: { src: 'images/placeholder-photo.svg', alt: 'Describe this picture', caption: '' },
    button: { label: 'New button', link: '#acceptance' },
    divider: {},
  };
  const BLOCK_NAMES = { text: 'Text', image: 'Picture', button: 'Button', divider: 'Divider' };
  let blockSeq = 0;
  const blockId = () => `blk-${Date.now().toString(36)}-${(++blockSeq).toString(36)}`;
  function blockAt(el) {
    const node = el.closest('[data-block]'); if (!node) return null;
    const si = doc.content.sections.findIndex(x => x.id === node.closest('.sec').id), list = doc.content.sections[si].blocks;
    const bi = list.findIndex(b => b.id === node.dataset.k);
    return bi < 0 ? null : { node, list, bi, b: list[bi], path: `sections.${si}.blocks.${bi}` };
  }
  /* the button that was just pressed is gone, so move to the first control of what is now selected */
  const focusPanel = () => setTimeout(() => ($('#right [data-path]') || $('#right [data-addblock]') || $('#right button'))?.focus(), 40);
  function addBlock(type) {
    const el = byKey(selected), sec = el.closest('.sec'), s = doc.content.sections.find(x => x.id === sec.id), id = blockId(), key = `${sec.id}/@${id}`;
    (s.blocks || (s.blocks = [])).push({ id, type, ...clone(NEW_BLOCK[type]) });
    if (el !== sec) placeBlock(key, el, null);
    selected = key; commit(); focusPanel();
  }
  function removeBlock() {
    const at = blockAt(byKey(selected)), key = at.node.dataset.el, sec = at.node.closest('.sec').dataset.el;
    at.list.splice(at.bi, 1);
    for (const k of Object.keys(doc.styles.elements)) if (k === key || k.startsWith(key + '/')) delete doc.styles.elements[k];
    for (const [k, list] of Object.entries(doc.styles.order)) doc.styles.order[k] = list.filter(x => x !== key);
    selected = sec; commit(); focusPanel();
  }
  function copyBlock() {
    const at = blockAt(byKey(selected)), key = at.node.dataset.el, id = blockId(), next = key.replace(at.b.id, id);
    at.list.splice(at.bi + 1, 0, { ...clone(at.b), id });
    copyStyles(at.b.id, id);
    for (const list of Object.values(doc.styles.order)) { const i = list.indexOf(key); if (i >= 0) list.splice(i + 1, 0, next); }
    selected = next; commit(); focusPanel();
  }
  function blockFields({ b, path }) {
    const act = '<div class="row"><button data-blockcopy>Duplicate block</button><button data-blockdel>Remove block</button></div>';
    if (b.type === 'text') return field(`${path}.text`, b.text, 'Text') + '<p class="hint">**word** makes bold.</p>' + act;
    if (b.type === 'image') return field(`${path}.src`, b.src, 'Picture') + field(`${path}.alt`, b.alt, 'Description for screen readers') + field(`${path}.caption`, b.caption || '', 'Caption') + act;
    if (b.type === 'button') {
      const places = doc.content.sections.map(s => ['#' + s.id, `Go to “${s.title}”`]), other = !places.some(p => p[0] === b.link);
      return field(`${path}.label`, b.label, 'Button label') + `<div class="f tall"><label for="bl">Where it goes</label><select id="bl" data-path="${path}.link">${places.map(([v, t]) => `<option value="${esc(v)}"${b.link === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}<option value="https://"${other ? ' selected' : ''}>A web or email address</option></select></div>` +
        (other ? `<div class="f tall"><label for="blu">Address (https:// or mailto:)</label><input id="blu" data-path="${path}.link" value="${esc(b.link)}"></div>` : '') + act;
    }
    return act;
  }

  const R = $('#right');
  R.addEventListener('toggle', e => { const k = e.target.dataset.k; if (!k) return; const x = k.replace(/^g-/, 'x-'); if (e.target.open) { openF.add(k); openF.delete(x); } else { openF.delete(k); openF.add(x); } }, true);
  R.addEventListener('input', e => { const p = e.target.dataset.path; if (p && e.target.tagName === 'TEXTAREA') { setAt(p, e.target.value); clearTimeout(R.t); R.t = setTimeout(paint, 250); status(); } });
  R.addEventListener('change', async e => {
    const t = e.target, key = selected;
    if (t.id === 'scope') { scope = t.value; if (scope !== 'all') setWidth(scope === 'mobile' ? 390 : 820); return right(); }
    if (t.id === 'state') { state = t.value; return right(); }
    if (t.id === 'alike') { alike = t.value === 'all'; return right(); }
    if (t.dataset.gtok) { if (S.tokenCss(t.dataset.gtok, +t.value) != null) { doc.styles.global[t.dataset.gtok] = +t.value; return commit(); } return right(); }
    if (t.dataset.style) {
      const p = t.dataset.style, v = t.type === 'checkbox' ? t.checked : t.value;
      const k = styleKey(byKey(key)), name = layerName(), el = doc.styles.elements[k] || (doc.styles.elements[k] = {}), layer = el[name] || (el[name] = {});
      if (v === '' || v === false || (p !== 'hidden' && S.PROPS[p][1](v) == null)) delete layer[p]; else layer[p] = v;
      if (p === 'width') delete layer.widthMode; if (p === 'widthMode') delete layer.width;
      prune(k); return commit();
    }
    if (t.dataset.val) { const cur = getAt(t.dataset.val); setAt(t.dataset.val, t.value === 'yes' ? true : t.value === 'no' ? false : typeof cur === 'string' ? cur : 'Describe'); return commit(); }
    if (t.dataset.img) {
      try { const name = await A.add(t.files[0]), box = getAt(t.dataset.img.replace(/\.src$/, '')); box.src = name; box.original = name; commit(); }
      catch (err) { alert(err.message); }
      return;
    }
    if (t.dataset.path) {
      const p = t.dataset.path, was = getAt(p);
      let v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? (t.value === '' ? 0 : +t.value) : t.value;
      if (/\.(first|following)\.text$/.test(p) && /^\$?\d+(\.\d+)?$/.test(v.trim())) return setAt(p.replace(/\.text$/, ''), +v.replace('$', '')), commit();
      if (p.endsWith('includedBy') && v === '') { delete getAt(p.replace(/\.includedBy$/, '')).includedBy; return commit(); }
      if (was !== v) setAt(p, v);
      commit();
    }
  });
  R.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset; if (b.closest('summary')) e.preventDefault();
    if (d.openlayout != null) return openLayout();
    if (d.pick) return select(d.pick);
    if (d.addblock) return addBlock(d.addblock);
    if (d.blockdel != null) return removeBlock();
    if (d.blockcopy != null) return copyBlock();
    if (d.reset) { const k = styleKey(byKey(selected)), el = doc.styles.elements[k]; if (el?.[layerName()]) delete el[layerName()][d.reset]; prune(k); return commit(); }
    if (d.clear != null) { delete doc.styles.elements[styleKey(byKey(selected))]; if (!alike) delete doc.styles.order[selected]; return commit(); }
    if (d.gr) { delete doc.styles.global[d.gr]; return commit(); }
    if (d.partMove) return movePart(selected, null, +d.partMove);
    if (d.crop) return cropDialog(d.crop);
    const split = p => { const a = p.split('.'), i = +a.pop(); return [getAt(a.join('.')), i, a.join('.')]; };
    if (d.mv) { const [arr, i] = split(d.mv); moveItem(arr, i, i + +d.d); return commit(); }
    if (d.del) { const [arr, i, p] = split(d.del); if (p === 'packages' && arr.length === 1) return; arr.splice(i, 1); selected = null; return commit(); }
    if (d.dup) { const [arr, i, p] = split(d.dup), copy = fresh(arr[i], p); arr.splice(i + 1, 0, copy); if (copy.id) copyStyles(arr[i].id, copy.id); return commit(); }
    if (d.add) { const arr = getAt(d.add); arr.push(arr.length ? fresh(arr[arr.length - 1], d.add, true) : 'New item'); openF.add(`${d.add}.${arr.length - 1}`); return commit(); }
  });
  let seq = Date.now() % 1e6;
  function fresh(src, list, blank) {
    if (typeof src === 'string') return blank ? 'New item' : src;
    const x = clone(src), old = x.id;
    if (x.id) x.id = x.id.replace(/-\d+$/, '') + '-' + ++seq;
    for (const k of ['name', 'title', 'label']) if (typeof x[k] === 'string') { x[k] = blank ? 'New item' : x[k] + ' (copy)'; break; }
    if (x.recommended) x.recommended = false;
    if (list === 'packages') for (const r of doc.content.comparison.groups.flatMap(g => g.rows)) r.values[x.id] = r.values[old];
    if (x.rows) x.rows = x.rows.map(r => ({ ...r, id: r.id + '-' + ++seq }));
    return x;
  }
  function prune(key) {
    const el = doc.styles.elements[key]; if (!el) return;
    for (const k of Object.keys(el)) if (!Object.keys(el[k]).length) delete el[k];
    if (!Object.keys(el).length) delete doc.styles.elements[key];
  }
  /* a duplicated item starts with the look of the one it came from */
  function copyStyles(from, to) {
    const part = new RegExp(`/@${from}(?=/|$)`);
    for (const [k, v] of Object.entries(doc.styles.elements)) if (part.test(k)) doc.styles.elements[k.replace(part, '/@' + to)] = clone(v);
  }
  async function cropDialog(path) {
    const box = () => getAt(path.replace(/\.src$/, '')), from = box().original || box().src;
    const url = A.get(from) || '../' + from;
    let img; try { img = await A.image(url); } catch (e) { return alert(e.message); }
    const crop = { ratio: '16/10', zoom: 1, x: 0.5, y: 0.5 };
    show(`<h2>Crop and position</h2><div class="crop"><canvas id="cv" width="960" height="600" aria-label="Crop preview. Drag to move the picture."></canvas>
      <div class="f"><label for="cr">Proportions</label><select id="cr"><option value="16/10">16:10</option><option value="4/3">4:3</option><option value="1/1">Square</option><option value="3/4">Portrait</option><option value="21/9">Wide</option><option value="original">Original</option></select></div>
      <div class="f"><label for="cz">Zoom</label><input id="cz" type="range" min="1" max="4" step="0.05" value="1"></div>
      <div class="f"><label for="cx">Left and right</label><input id="cx" type="range" min="0" max="1" step="0.01" value="0.5"></div>
      <div class="f"><label for="cy">Up and down</label><input id="cy" type="range" min="0" max="1" step="0.01" value="0.5"></div></div>
      <p class="hint">The original is kept, so you can crop again later.</p>
      <div class="acts"><button data-close>Cancel</button><button class="primary" id="useCrop">Use this crop</button></div>`);
    const cv = $('#cv');
    const draw = () => {
      const [x, y, w, h] = A.frameOf(img, crop);
      cv.width = 960; cv.height = Math.round(960 * h / w);
      cv.getContext('2d').drawImage(img, x, y, w, h, 0, 0, cv.width, cv.height);
    };
    const sync = () => { crop.ratio = $('#cr').value; crop.zoom = +$('#cz').value; crop.x = +$('#cx').value; crop.y = +$('#cy').value; draw(); };
    for (const id of ['cr', 'cz', 'cx', 'cy']) $('#' + id).oninput = sync;
    cv.onpointerdown = e => {
      cv.setPointerCapture(e.pointerId);
      let last = [e.clientX, e.clientY];
      cv.onpointermove = m => {
        for (const [id, i, c] of [['cx', 0, m.clientX], ['cy', 1, m.clientY]]) { const el = $('#' + id); el.value = Math.min(1, Math.max(0, +el.value - (c - last[i]) / cv.clientWidth)); }
        last = [m.clientX, m.clientY]; sync();
      };
      cv.onpointerup = () => { cv.onpointermove = null; };
    };
    $('#useCrop').onclick = async () => {
      try {
        const original = box().original || (A.get(from) ? from : await A.put(await asWebp(img)));
        box().src = await A.cropped(A.get(original), crop); box().original = original;
        dlg.close(); commit();
      } catch (e) { alert(e.message); }
    };
    draw();
  }
  /* a shipped picture has to become an upload before it can be kept as the original */
  async function asWebp(img) {
    const c = document.createElement('canvas'); c.width = img.naturalWidth || 1600; c.height = img.naturalHeight || 1000;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', 0.84);
  }
  function escUp(e) {
    if (e.key !== 'Escape' || e.target.isContentEditable || dlg.open || mode !== 'edit') return;
    const up = selected && byKey(selected)?.parentElement.dataset.el;
    if (up) { e.preventDefault(); select(up); }
  }
  /* ---------- toolbar ---------- */
  /* The preview is a real window of the chosen size (width x height). Zoom only scales the picture of it,
     so breakpoints and layout are the same at every zoom level. */
  let view = { w: 1440, h: 900, zoom: 'fit', fit: false };
  const heightFor = w => (w <= 480 ? 844 : w <= 900 ? 1180 : w <= 1200 ? 768 : w <= 1680 ? 900 : w <= 2200 ? 1080 : 1440);
  function fit() {
    const st = $('#stage'), canvas = $('#canvas'), shot = $('#shot'), gap = document.body.classList.contains('fullview') ? 0 : 12;
    canvas.style.width = canvas.style.height = '0px';
    const sw = st.clientWidth, sh = st.clientHeight;
    if (view.fit) { view.w = Math.max(320, Math.min(2560, sw - 2 * gap)); view.h = Math.max(320, sh - 2 * gap); }
    const k = view.fit ? Math.min(1, (sw - 2 * gap) / view.w) : view.zoom === 'fit' ? Math.min(1, (sw - 2 * gap) / view.w, (sh - 2 * gap) / view.h) : +view.zoom;
    const cw = Math.max(sw, view.w * k + 2 * gap), ch = Math.max(sh, view.h * k + 2 * gap);
    Object.assign(canvas.style, { width: cw + 'px', height: ch + 'px' });
    Object.assign(shot.style, { width: view.w + 'px', height: view.h + 'px', transform: `scale(${k})`, left: (cw - view.w * k) / 2 + 'px', top: gap + 'px' });
    if (document.activeElement !== $('#width')) $('#width').value = view.w;
    if (document.activeElement !== $('#height')) $('#height').value = view.h;
    $('#zoom').value = view.fit ? '1' : view.zoom; $('#zoom').disabled = view.fit;
    $('#viewInfo').textContent = `${view.w} × ${view.h}, shown at ${Math.round(k * 100)}%`;
    $$('[data-w]').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === 'fit' ? view.fit : !view.fit && +b.dataset.w === view.w));
  }
  function setWidth(w) { view = w === 'fit' ? { ...view, fit: true } : { ...view, fit: false, w: +w, h: heightFor(+w) }; fit(); }
  addEventListener('resize', fit);
  new ResizeObserver(() => fit()).observe($('#stage'));
  $$('[data-w]').forEach(b => b.onclick = () => setWidth(b.dataset.w));
  for (const [id, key, min, max] of [['width', 'w', 320, 2560], ['height', 'h', 320, 2000]]) {
    $('#' + id).onchange = e => {
      const v = Math.round(Math.max(min, Math.min(max, +e.target.value || view[key])));
      view = { ...view, fit: false, [key]: v, ...(key === 'w' ? { h: heightFor(v) } : {}) };
      e.target.value = v; fit();
    };
  }
  $('#zoom').onchange = e => { view.zoom = e.target.value; fit(); };
  for (const [btn, cls] of [['#tLeft', 'no-left'], ['#tRight', 'no-right']]) {
    $(btn).onclick = () => { const off = $('.work').classList.toggle(cls); $(btn).setAttribute('aria-pressed', !off); };
  }

  /* full-screen preview: only the proposal, as a visitor would use it */
  let before = null;
  function fullView(on) {
    if (on === !!before) return;
    document.body.classList.toggle('fullview', on); $('#exitFull').hidden = !on;
    if (on) {
      before = { view, mode };
      view = { ...view, fit: true }; setMode('view'); $('#exitFull').focus();
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      view = before.view; setMode(before.mode); before = null; $('#full').focus();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
    fit();
  }
  $('#full').onclick = () => fullView(true); $('#exitFull').onclick = () => fullView(false);
  addEventListener('keydown', e => { if (e.key === 'Escape') fullView(false); });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) fullView(false); });
  call('/api/session').then(x => { if (x.publicUrl) { $('#openPub').href = x.publicUrl; $('#openPub').hidden = false; } }).catch(() => {});
  setWidth(1440);
  function setMode(m) {
    mode = m; $('#mEdit').setAttribute('aria-pressed', m === 'edit'); $('#mView').setAttribute('aria-pressed', m === 'view');
    frame.contentDocument.body.classList.toggle('editing', m === 'edit'); mark(); right();
  }
  $('#mEdit').onclick = () => setMode('edit'); $('#mView').onclick = () => setMode('view');
  $('#undo').onclick = () => step(past, future); $('#redo').onclick = () => step(future, past);
  $('#save').onclick = save;
  function hotkeys(e) {
    if (!(e.ctrlKey || e.metaKey) || e.target.isContentEditable || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); save(); }
    if (k === 'z') { e.preventDefault(); e.shiftKey ? step(future, past) : step(past, future); }
    if (k === 'y') { e.preventDefault(); step(future, past); }
  }
  addEventListener('keydown', hotkeys);
  addEventListener('keydown', escUp);

  /* ---------- publish, history, backup ---------- */
  const dlg = $('#dlg'), body = $('#dlgBody');
  const show = html => { body.innerHTML = html; if (!dlg.open) dlg.showModal(); (body.querySelector('button.primary:not(:disabled)') || body.querySelector('button,input'))?.focus(); };
  dlg.addEventListener('close', () => { if (showing) { showing = null; refresh(); } });
  function flat(o, p, out) { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) flat(v, p ? `${p}.${k}` : k, out); else out[p] = o; return out; }
  const pathName = p => p.split('.').map(k => (/^\d+$/.test(k) ? '#' + (+k + 1) : nice(k))).join(' › ');
  function totals(c) { return c.packages.map(p => { const q = L.quote(c, { pkg: p.id, addons: {}, pages: 0 }); return { id: p.id, name: p.name, total: L.fmt(q.total), pay: `${L.fmt(q.begin, 'always')} + ${L.fmt(q.launch, 'always')}` }; }); }
  /* measures what is actually on screen, so any combination of settings is covered */
  function lowContrast() {
    const d = frame.contentDocument, w = frame.contentWindow;
    /* computed colors come as rgb(), rgba() or, for mixed tints, color(srgb …) */
    const read = v => { const n = (v.match(/[\d.]+(e-?\d+)?/g) || []).map(Number); if (v.startsWith('color(')) return [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1]; return n.length < 3 ? [0, 0, 0, 0] : [n[0], n[1], n[2], n[3] ?? 1]; };
    const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
    const behind = el => (el ? over(read(w.getComputedStyle(el).backgroundColor), behind(el.parentElement)) : [255, 255, 255, 1]);
    const hex = c => '#' + c.slice(0, 3).map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
    const bad = [];
    for (const el of $$('[data-el]', d)) {
      if (!el.getClientRects().length || el.closest('[aria-hidden=true],.vh') || ![...el.childNodes].some(n => (n.nodeType === 3 && n.data.trim()) || n.nodeName === 'NV-T')) continue;
      const cs = w.getComputedStyle(el), bg = behind(el), fg = over(read(cs.color), bg);
      const ratio = S.contrast(hex(fg), hex(bg)), large = parseFloat(cs.fontSize) >= 24;
      if (ratio < (large ? 3 : 4.5)) bad.push(`Hard to read: "${el.textContent.trim().slice(0, 30)}" (contrast ${ratio.toFixed(1)}:1).`);
    }
    return [...new Set(bad)];
  }
  function review() {
    const a = flat({ content: live().content, styles: live().styles }, '', {}), b = flat(doc, '', {});
    const changes = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => a[k] !== b[k]);
    const [errors, warnings] = S.validate(doc.content, doc.styles);
    const overflow = frame.contentDocument.documentElement.scrollWidth > frame.contentWindow.innerWidth + 1;
    if (overflow) warnings.push('Something is wider than the preview screen. Check the mobile view.');
    const short = v => { const s = v === undefined ? '—' : String(v); return s.startsWith('asset:') ? 'uploaded image' : s.length > 90 ? s.slice(0, 90) + '…' : s; };
    const faint = lowContrast();
    warnings.push(...faint.slice(0, 6));
    if (faint.length > 6) warnings.push(`…and ${faint.length - 6} more pieces of faint text.`);
    const was = totals(live().content);
    show(`<h2>Review before publishing</h2>
      ${errors.length ? `<div class="msg bad"><b>Fix these first</b><ul>${errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${warnings.length ? `<div class="msg warn"><b>Worth a look</b><ul>${warnings.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <h3>Package totals your client will see</h3><table><tr><th>Package</th><th>Live now</th><th>After publishing</th><th>Payments</th></tr>${totals(doc.content).map(t => `<tr><td>${esc(t.name)}</td><td>${esc(was.find(x => x.id === t.id)?.total ?? 'new')}</td><td>${t.total}</td><td>${t.pay}</td></tr>`).join('')}</table>
      <h3>${changes.length} change${changes.length === 1 ? '' : 's'}</h3>${changes.length ? `<table><tr><th>Setting</th><th>Was</th><th>Now</th></tr>${changes.slice(0, 60).map(k => `<tr><td>${esc(pathName(k.replace(/^content\./, '')))}</td><td>${esc(short(a[k]))}</td><td>${esc(short(b[k]))}</td></tr>`).join('')}</table>${changes.length > 60 ? '<p class="hint">Showing the first 60.</p>' : ''}` : '<p class="hint">The draft matches the live version.</p>'}
      <label class="f tall"><span>Note for your history</span><input id="note" placeholder="What changed?"></label>
      <div class="acts"><button data-close>Keep editing</button><button class="primary" id="go" ${errors.length || !changes.length ? 'disabled' : ''}>Publish version ${live().n + 1}</button></div>`);
    $('#go').onclick = async () => {
      $('#go').disabled = true;
      const note = $('#note').value || 'Edited';
      if (!(await save())) return failed('Not published', problem || 'A newer draft was saved somewhere else. Load it first.');
      try {
        await call('/api/publish', 'POST', { revision: rev, note });
        await loadVersions(); status(); done(`Version ${live().n} is published. The published proposal shows it the next time it is loaded.`);
      } catch (e) { if (e.status === 409) conflict = true; status(); failed('Not published', e.message); }
    };
  }
  const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname);
  if (LOCAL) $('#where').textContent = 'Practice copy on this computer. Changes here do not reach the online proposal. Signing is not switched on yet.';
  const done = msg => show(`<h2>Done</h2><p>${esc(msg)}</p>${LOCAL ? '<p class="hint">This is the practice copy on your computer. It does not change the online proposal.</p>' : ''}<div class="acts"><button data-close class="primary">Back to editor</button></div>`);
  const failed = (title, why) => show(`<h2>${esc(title)}</h2><div class="msg bad">${esc(why)}</div><div class="acts"><button data-close class="primary">Back to editor</button></div>`);
  $('#publish').onclick = review;
  function historyDlg() {
    show(`<h2>Version history</h2><p class="hint">Published versions never change. Restoring one publishes a copy as a new version and replaces your draft (Undo brings the draft back).</p><table>${db.versions.map((v, i) => `<tr><td><b>Version ${v.number}</b>${i === 0 ? ' (live)' : ''}<br><span class="hint">${esc(when(v.publishedAt))}</span></td><td>${esc(v.note)}</td><td><button data-view="${v.number}" aria-label="View version ${v.number}">View</button> <button data-restore="${v.number}" aria-label="Restore version ${v.number}" ${i === 0 ? 'disabled' : ''}>Restore</button></td></tr>`).join('')}</table><div class="acts"><button data-close>Close</button></div>`);
  }
  async function viewVersion(n) {
    try { showing = await call('/api/versions/' + n); } catch (e) { return failed('Could not open it', e.message); }
    paint(); show(`<h2>Viewing version ${n}</h2><p class="hint">The preview behind this box shows it. Close to return to your draft.</p><div class="acts"><button data-back>Back to history</button><button data-close class="primary">Close</button></div>`);
  }
  async function restoreVersion(n) {
    if (!(await save())) return failed('Not restored', problem || 'A newer draft was saved somewhere else.');
    const before = clone(doc);
    try {
      const out = await call(`/api/versions/${n}/restore`, 'POST', { revision: rev });
      await takeServerDraft(); past.push(before); future = [];
      await loadVersions(); refresh(); done(`Version ${n} was restored as version ${out.number}.`);
    } catch (e) { if (e.status === 409) conflict = true; status(); failed('Not restored', e.message); }
  }
  $('#history').onclick = historyDlg;
  $('#files').onclick = () => show(`<h2>Backup</h2><p class="hint">A backup holds your content and styling. Importing loads it into the draft only, so you can review before publishing.</p><div class="row"><button id="exp">Export JSON</button></div><label class="f tall"><span>Import JSON</span><input type="file" id="imp" accept="application/json"></label><div id="impMsg"></div><div class="acts"><button data-close>Close</button></div>`);
  const picturesIn = x => [...new Set(JSON.stringify(x).match(/asset:[0-9a-f]{64}/g) || [])];
  async function backup() {
    const snap = clone(doc), assets = {};
    for (const name of picturesIn(snap)) assets[name] = await A.dataUrl(name);
    return { schema: 2, ...snap, assets };
  }
  async function restoreBackup(text) {
    let x;
    try { x = JSON.parse(text); } catch (e) { throw new Error('That file is not a backup.'); }
    if (x?.schema !== 2 || !x.content) throw new Error('This is not a proposal backup from this editor.');
    /* an older backup lacks newer wording settings: take them from the shipped file */
    x.content.ui = { ...base.ui, ...x.content.ui };
    const styles = S.cleanStyles(x.styles), [errors] = S.validate(x.content, styles);
    const fatal = errors.find(e => /not allowed|too large|missing required parts|damaged|PNG, JPEG/.test(e));
    if (fatal) throw new Error(fatal);
    /* a picture is accepted only if it really is what its name says */
    for (const [name, url] of Object.entries(x.assets || {})) {
      if (await A.nameOf(url) !== name) throw new Error('A picture in this backup is damaged.');
      await A.put(url);
    }
    /* the server checks the whole file first; the screen changes only if it is accepted */
    if (!(await save())) throw new Error(problem || 'A newer draft was saved somewhere else. Load it first.');
    const before = clone(doc);
    try { await call('/api/draft', 'PUT', { revision: rev, content: x.content, styles }); }
    catch (e) { if (e.status === 409) { conflict = true; status(); } throw e; }
    await takeServerDraft(); past.push(before); future = []; refresh();
  }

  body.addEventListener('click', e => {
    const d = e.target.dataset;
    if (d.close != null) dlg.close();
    else if (d.view) viewVersion(+d.view);
    else if (d.back != null) { showing = null; refresh(); historyDlg(); }
    else if (d.restore) restoreVersion(+d.restore);
    else if (e.target.id === 'exp') {
      backup().then(data => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })); a.download = `nova-proposal-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); }, err => failed('Not exported', err.message));
    }
  });
  body.addEventListener('change', async e => {
    if (e.target.id !== 'imp') return;
    const msg = $('#impMsg');
    try { await restoreBackup(await e.target.files[0].text()); msg.innerHTML = '<p>Loaded into your draft. Review before publishing.</p>'; }
    catch (err) { msg.innerHTML = `<div class="msg bad">Not imported. ${esc(err.message)}</div>`; }
  });


  window.__editor = { backup, restoreBackup, lowContrast, save, state: () => ({ doc, db, selected, rev }) };   /* used by the browser checks */
  /* start last: the preview may already have loaded while the content file was being fetched */
  frame.addEventListener('load', ready);
  if (frame.contentDocument?.readyState === 'complete' && frame.contentDocument.getElementById('docin')) ready();
})();
