/* PROTOTYPE editor. The preview is the real ../index.html with its own renderer and app.js.
   The editor changes that page's content object in place and re-renders; public files are untouched.
   "Server" behaviour (drafts, versions, conflicts) is simulated with localStorage. */
(async function () {
  const L = NovaLogic, S = NovaSchema, A = NovaAssets, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = o => JSON.parse(JSON.stringify(o));
  const same = (a, b) => L.stableStringify(a) === L.stableStringify(b);
  const frame = $('#frame'), KEY = 'nova-editor-proto';

  /* ---------- store (stands in for D1 + the private Worker) ---------- */
  const base = await (await fetch('../content.json')).json();
  const BLANK = () => ({ global: {}, elements: {}, order: {} });
  await A.load();
  const read = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); if (x.schema !== 2) return null; for (const r of [x.draft, ...x.versions]) r.styles = S.cleanStyles(r.styles); return x; } catch (e) { return null; } };
  const write = db => { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { alert('This browser is out of storage space for the prototype.'); return false; } };
  let db = read();
  if (!db) { const old = localStorage.getItem(KEY); if (old) localStorage.setItem(KEY + '-before-update', old); const at = new Date().toISOString(); db = { schema: 2, draft: { rev: 1, at, content: clone(base), styles: BLANK() }, versions: [{ n: 1, at, note: 'Approved proposal', content: clone(base), styles: BLANK() }] }; write(db); }
  let doc = clone({ content: db.draft.content, styles: db.draft.styles });
  let rev = db.draft.rev, past = [], future = [], lastDoc = clone(doc), autosave = 0, conflict = false;
  const live = () => db.versions[db.versions.length - 1];
  const dirty = () => !same(doc, { content: db.draft.content, styles: db.draft.styles });

  function save() {
    clearTimeout(autosave);
    const now = read();
    if (now && now.draft.rev !== rev) { conflict = true; status(); return false; }   /* someone else saved first */
    db = now || db;
    db.draft = { rev: rev + 1, at: new Date().toISOString(), content: clone(doc.content), styles: clone(doc.styles) };
    if (!write(db)) return false;
    rev++; status(); return true;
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
  function status() {
    const unpublished = !same(doc, { content: live().content, styles: live().styles });
    $('#status').innerHTML = conflict ? '<b>Another tab saved a newer draft.</b> <button class="link" id="reload">Load it</button>'
      : `${dirty() ? '<b>Unsaved changes</b>' : 'Draft saved ' + esc(when(db.draft.at))}<br>${unpublished ? 'Not published yet. ' : ''}Live: version ${live().n}, ${esc(when(live().at))}`;
    $('#undo').disabled = !past.length; $('#redo').disabled = !future.length;
    const r = $('#reload'); if (r) r.onclick = () => { db = read(); doc = clone({ content: db.draft.content, styles: db.draft.styles }); lastDoc = clone(doc); rev = db.draft.rev; past = []; future = []; conflict = false; refresh(); };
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
  const SKIP = new Set(['id', 'tone', 'src', 'status', 'priceType', 'kind', 'includedBy', 'owner', 'version', 'rowId', 'icon', 'currency']);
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
    /* uploads are shown from the local image store */
    fresh.intro.figure.src = A.resolve(fresh.intro.figure.src);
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

  /* ---------- left panel: layers and global design ---------- */
  let tab = 'layers';
  const open = new Set();
  const FRIENDLY = { g12: 'Columns', c7: 'Left column', c5: 'Right column', c6: 'Column', stack: 'Stack', card: 'Card', btn: 'Button', sh: 'Section heading', fig: 'Photo', diagram: 'Diagram', principles: 'Principles', pr: 'Principle', duo: 'Two columns', pboard: 'Package table', pbr: 'Table row', pbc: 'Package cell', tw: 'Table', cmp: 'Comparison table', enhs: 'Enhancement grid', enh: 'Enhancement', terms: 'Terms', tm: 'Term', fine: 'Small print', lead: 'Lead text', img: 'Image',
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
  const FIXED = 'td,th,tr,.pbc,.pbr,.navlink,[data-s],.nav>li,.sec,.shell,.rail,#doc,.docin';
  const movable = el => !el.matches(FIXED) && !el.parentElement.closest('tr,.pbr,.nav,#menuList') && el.parentElement.dataset.el && kids(el.parentElement).length > 1;
  function node(el) {
    const k = el.dataset.el, ch = el.tagName.toLowerCase() === 'svg' ? [] : kids(el), isOpen = open.has(k) || holds(el);
    return `<li><div class="node${selected === k ? ' on' : ''}" ${movable(el) ? `draggable="true" data-part="${esc(k)}" data-parent="${esc(el.parentElement.dataset.el)}"` : ''}><button class="tw" data-tw="${esc(k)}" aria-label="Expand" ${ch.length ? '' : 'disabled'}>${ch.length ? (isOpen ? '▾' : '▸') : ''}</button><button class="nm" data-pick="${esc(k)}">${esc(labelOf(el))}</button></div>${isOpen && ch.length ? `<ul>${ch.map(node).join('')}</ul>` : ''}</li>`;
  }
  function left() {
    const box = $('#left');
    if (tab === 'design') return designPanel(box);
    const d = frame.contentDocument, y = box.parentElement.scrollTop;
    const shellParts = ['aside.rail', 'header.mtop', '.mnav', '.mbar'].map(q => $(q, d)).filter(el => el?.dataset.el);
    box.innerHTML = `<div class="tree"><p class="hint" style="padding:0 6px 6px">Drag to reorder. Esc selects the parent.</p><h3 style="padding:0 6px">Navigation</h3><ul style="padding:0">${shellParts.map(node).join('')}</ul><h3 style="padding:6px 6px 0">Proposal</h3><ul style="padding:0">${node($('.docin', d)).replace(/<ul>[\s\S]*<\/ul>/, '')}${doc.content.sections.map((s, i) => {
      const el = d.getElementById(s.id), shown = s.visible !== false, locked = S.LOCKED_SECTIONS.includes(s.id), k = el?.dataset.el || s.id;
      const isOpen = el && (open.has(k) || holds(el));
      return `<li><div class="node${selected === k ? ' on' : ''}${shown ? '' : ' off'}" draggable="true" data-sec="${i}"><button class="tw" data-tw="${esc(k)}" aria-label="Expand" ${el ? '' : 'disabled'}>${isOpen ? '▾' : '▸'}</button><button class="nm" data-pick="${esc(k)}">${esc(s.title)}</button><button class="eye" data-up="${i}" aria-label="Move ${esc(s.title)} up" ${i ? '' : 'disabled'}>↑</button><button class="eye" data-eye="${i}" ${locked ? 'disabled title="Required section"' : ''}>${locked ? 'Required' : shown ? 'Hide' : 'Show'}</button></div>${isOpen ? `<ul>${kids(el).map(node).join('')}</ul>` : ''}</li>`;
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
  let drag = null;
  document.addEventListener('dragstart', e => { const n = e.target.closest?.('[data-sec],[data-item],[data-part]'); if (n) { drag = n; e.dataTransfer.setData('text/plain', ''); } });
  document.addEventListener('dragover', e => { const n = e.target.closest?.('[data-sec],[data-item],[data-part]'); if (!n || !drag) return; if (drag.dataset.sec != null ? n.dataset.sec != null : drag.dataset.part ? n.dataset.parent === drag.dataset.parent : n.dataset.list != null && n.dataset.list === drag.dataset.list) { e.preventDefault(); $$('.drop').forEach(x => x.classList.remove('drop')); n.classList.add('drop'); } });
  document.addEventListener('drop', e => {
    const n = e.target.closest?.('[data-sec],[data-item],[data-part]'); if (!n || !drag) return; e.preventDefault();
    if (drag.dataset.part && n.dataset.parent !== drag.dataset.parent) return;
    if (drag.dataset.sec != null && n.dataset.sec != null) moveItem(doc.content.sections, +drag.dataset.sec, +n.dataset.sec);
    else if (drag.dataset.part) { const [from, to] = [drag.dataset.part, n.dataset.part]; drag = null; return movePart(from, to); }
    else if (drag.dataset.list && n.dataset.list === drag.dataset.list) moveItem(getAt(drag.dataset.list), +drag.dataset.item, +n.dataset.item);
    drag = null; commit();
  });
  document.addEventListener('dragend', () => { drag = null; $$('.drop').forEach(x => x.classList.remove('drop')); });

  function designPanel(box) {
    const g = doc.styles.global, cs = frame.contentWindow.getComputedStyle(frame.contentDocument.documentElement);
    box.innerHTML = '<div class="pane"><p class="hint">Changes apply to the whole proposal. The approved design is the default.</p>' + Object.entries(S.TOKENS).map(([group, list], gi) => `<details ${gi === 0 ? 'open' : ''}><summary>${esc(group)}</summary><div>${list.map(([name, label, type, max]) => {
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
        return `<details class="item" data-k="${p}" data-item="${i}" data-list="${path}" draggable="true" ${openF.has(p) ? 'open' : ''}><summary><span class="nm">${esc(itemName(x))}</span><button data-mv="${p}" data-d="-1" aria-label="Move up">↑</button><button data-mv="${p}" data-d="1" aria-label="Move down">↓</button><button data-dup="${p}" title="Duplicate">Copy</button><button data-del="${p}" ${required ? 'disabled title="Required"' : ''} title="Remove">✕</button></summary><div>${field(p, x, typeof x === 'string' ? 'Text' : '')}</div></details>`;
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

  function right() {
    const box = $('#right'), el = selected && byKey(selected), y = box.parentElement.scrollTop;
    if (mode !== 'edit') { box.innerHTML = '<div class="pane"><p class="hint">Preview mode: the page behaves as your client will see it. Switch to Edit to change something.</p></div>'; return; }
    if (!el) { box.innerHTML = '<div class="pane"><h2>Nothing selected</h2><p class="hint">Click anything in the preview or in Layers. Click selected text again to type on the page.</p></div>'; return; }
    const sec = el.closest('.sec'), sdef = sec && doc.content.sections.find(s => s.id === sec.id), si = doc.content.sections.indexOf(sdef);
    const crumbs = []; for (let n = el.parentElement; n && n.dataset.el; n = n.parentElement) crumbs.unshift(`<button class="link" data-pick="${esc(n.dataset.el)}">${esc(n === sec ? sdef.title : labelOf(n).split(':')[0])}</button>`);
    const isSec = el === sec, isNav = !!el.closest('.rail,.mtop,.mnav,.mbar'), item = !isSec && itemOf(el);
    const texts = isSec || el.matches('.docin,.shell,#doc') ? [] : textsIn(el);
    let content = texts.slice(0, 24).map(p => field(p, getAt(p), nameFor(p))).join('');
    if (texts.some(p => /\{\{|\*\*/.test(getAt(p)))) content += '<p class="hint">{{…}} fills in from your prices and dates. **word** makes bold.</p>';
    if (texts.length > 24) content += '<p class="hint">Select a smaller part to see the rest of its wording.</p>';
    if (el.tagName === 'IMG') content = field('intro.figure', doc.content.intro.figure, '');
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
    const special = el.matches('.rail,.rail-in,.shell') ? group('Navigation panel', globalNum('--rail', 'Panel width', 200, 380) + globalNum('--bw-accent', 'Current marker', 0, 8) + '<p class="hint">The panel stays fixed while the page scrolls. Below 1024px it becomes the phone header and menu.</p>', true)
      : el.matches('.docin,#doc') ? group('Page', globalNum('--content', 'Content width', 640, 1280) + globalNum('--page-margin', 'Side margin', 0, 96) + globalNum('--section', 'Section spacing', 24, 160), true) : '';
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
    const hide = isSec || el.matches('.shell,#doc,.docin') || el.closest('#investment,#acceptance') ? '' : `<label class="row"><input type="checkbox" data-style="hidden" ${cur.hidden ? 'checked' : ''}> Hide</label>`;
    const move = movable(el) ? `<div class="row"><button data-part-move="-1">Move earlier</button><button data-part-move="1">Move later</button></div>` : '';

    box.innerHTML = `<div class="pane"><div class="crumbs">${crumbs.join(' / ')}</div><h2>${esc(isSec ? sdef.title : labelOf(el))}</h2>
      ${el.parentElement.dataset.el ? `<div class="row"><button data-pick="${esc(el.parentElement.dataset.el)}">Select parent</button></div>` : ''}
      ${content ? `<details data-k="g-Content" ${openF.has('x-Content') ? '' : 'open'}><summary>Content</summary><div>${content}</div></details>` : ''}${special}${where}${image}${typography}${appearance}${layout}${hide}${move}
      <div class="row"><button data-clear ${doc.styles.elements[key] || doc.styles.order[el.dataset.el] ? '' : 'disabled'}>Reset ${alike ? 'all like this' : 'element'}</button></div></div>`;
    box.parentElement.scrollTop = y;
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
    if (d.pick) return select(d.pick);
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
        const original = box().original || await A.put(url.startsWith('data:') ? url : await asWebp(img));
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
  let width = 1280;
  function setWidth(w) {
    width = w; $('#width').value = w; $('#widthOut').textContent = w + 'px';
    $$('[data-w]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.w === w));
    fit();
  }
  function fit() {
    const st = $('#stage'), shot = $('#shot'), k = Math.min(1, (st.clientWidth - 24) / width);
    Object.assign(shot.style, { width: width + 'px', height: (st.clientHeight - 24) / k + 'px', transform: `scale(${k})`, left: Math.max(12, (st.clientWidth - width * k) / 2) + 'px' });
  }
  addEventListener('resize', fit);
  $$('[data-w]').forEach(b => b.onclick = () => setWidth(+b.dataset.w));
  $('#width').oninput = e => setWidth(+e.target.value);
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
  const show = html => { body.innerHTML = html; if (!dlg.open) dlg.showModal(); };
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
      <div class="acts"><button data-close>Keep editing</button><button class="primary" id="go" ${errors.length || !changes.length ? 'disabled' : ''}>Publish version ${live().n + 1} (simulated)</button></div>`);
    $('#go').onclick = () => { if (save()) { publish(doc, $('#note').value || 'Edited'); done(`Version ${live().n} is published in this prototype.`); } else dlg.close(); };
  }
  function publish(snap, note) { db.versions.push({ n: live().n + 1, at: new Date().toISOString(), note, content: clone(snap.content), styles: clone(snap.styles) }); write(db); status(); }
  const done = msg => show(`<h2>Done</h2><p>${esc(msg)}</p><p class="hint">In the real system the public address would show it on the next page load, with no redeploy. Here nothing has left your browser.</p><div class="acts"><button data-close class="primary">Back to editor</button></div>`);
  $('#publish').onclick = review;
  function historyDlg() {
    show(`<h2>Version history</h2><p class="hint">Published versions never change. Restoring one publishes a copy as a new version.</p><table>${[...db.versions].reverse().map((v, i) => `<tr><td><b>Version ${v.n}</b>${i === 0 ? ' (live)' : ''}<br><span class="hint">${esc(when(v.at))}</span></td><td>${esc(v.note)}</td><td><button data-view="${v.n}">View</button> <button data-restore="${v.n}" ${i === 0 ? 'disabled' : ''}>Restore</button></td></tr>`).join('')}</table><div class="acts"><button data-close>Close</button></div>`);
  }
  $('#history').onclick = historyDlg;
  $('#files').onclick = () => show(`<h2>Backup</h2><p class="hint">A backup holds your content and styling. Importing loads it into the draft only, so you can review before publishing.</p><div class="row"><button id="exp">Export JSON</button></div><label class="f tall"><span>Import JSON</span><input type="file" id="imp" accept="application/json"></label><div id="impMsg"></div><div class="row"><button class="link" id="wipe">Reset the prototype to the approved proposal</button></div><div class="acts"><button data-close>Close</button></div>`);
  function backup() {
    const figure = doc.content.intro.figure, assets = {};
    for (const name of [figure.src, figure.original]) if (A.get(name)) assets[name] = A.get(name);
    return { schema: 2, ...doc, assets };
  }
  async function restoreBackup(text) {
    const x = JSON.parse(text);
    if (x.schema !== 2) throw new Error('This is not a proposal backup from this editor.');
    const styles = S.cleanStyles(x.styles), [errors] = S.validate(x.content, styles);
    if (errors.length) throw new Error(errors[0]);
    /* a picture is accepted only if it really is what its name says */
    for (const [name, url] of Object.entries(x.assets || {})) { if (await A.nameOf(url) !== name) throw new Error('A picture in this backup is damaged.'); await A.put(url); }
    const src = x.content.intro.figure.src;
    if (src.startsWith('asset:') && !A.get(src)) throw new Error('The backup is missing its picture.');
    doc = { content: x.content, styles }; commit();
  }
  body.addEventListener('click', e => {
    const d = e.target.dataset;
    if (d.close != null) dlg.close();
    else if (d.view) { showing = db.versions.find(v => v.n === +d.view); paint(); show(`<h2>Viewing version ${showing.n}</h2><p class="hint">The preview behind this box shows it. Close to return to your draft.</p><div class="acts"><button data-back>Back to history</button><button data-close class="primary">Close</button></div>`); }
    else if (d.back != null) { showing = null; refresh(); historyDlg(); }
    else if (d.restore) { const v = db.versions.find(x => x.n === +d.restore); doc = clone({ content: v.content, styles: v.styles }); commit(); if (save()) { publish(doc, `Restored version ${v.n}`); done(`Version ${v.n} was restored as version ${live().n}.`); } }
    else if (e.target.id === 'exp') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(backup(), null, 1)], { type: 'application/json' })); a.download = 'nova-proposal-backup.json'; a.click(); }
    else if (e.target.id === 'wipe') { if (confirm('Delete the prototype draft and history in this browser?')) { localStorage.removeItem(KEY); doc = lastDoc = clone({ content: db.draft.content, styles: db.draft.styles }); location.reload(); } }
  });
  body.addEventListener('change', async e => {
    if (e.target.id !== 'imp') return;
    const msg = $('#impMsg');
    try { await restoreBackup(await e.target.files[0].text()); msg.innerHTML = '<p>Loaded into your draft. Review before publishing.</p>'; }
    catch (err) { msg.innerHTML = `<div class="msg bad">Not imported. ${esc(err.message)}</div>`; }
  });
  addEventListener('storage', e => { if (e.key === KEY && e.newValue && JSON.parse(e.newValue).draft.rev !== rev && !conflict) { conflict = true; status(); } });

  setWidth(1280);
  window.__editor = { backup, restoreBackup, lowContrast, state: () => ({ doc, db, selected }) };   /* prototype only: used by the browser checks */
  /* start last: the preview may already have loaded while the content file was being fetched */
  frame.addEventListener('load', ready);
  if (frame.contentDocument?.readyState === 'complete' && frame.contentDocument.getElementById('docin')) ready();
})();
