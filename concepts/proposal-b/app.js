/* State, navigation and wiring. No copy and no prices live here. */
(async function () {
  const L = NovaLogic, R = NovaRender, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const q = new URLSearchParams(location.search);
  document.documentElement.dataset.palette = ['a', 'b', 'c'].includes(q.get('p')) ? q.get('p') : 'a';
  const DIRS = ['editorial', 'botanical', 'creative', 'boutique'];
  if (DIRS.includes(q.get('dir'))) document.documentElement.dataset.dir = q.get('dir');
  /* section alternatives: ?vision=1|2|3 &pkg=1|2 &plat=1|2|3 &tl=1|2|3 (whitelisted) */
  NovaRender.V = { vision: ['1', '2', '3'], pkg: ['1', '2'], plat: ['1', '2', '3'], tl: ['1', '2', '3'] };
  for (const k of Object.keys(NovaRender.V)) NovaRender.V[k] = NovaRender.V[k].includes(q.get(k)) ? q.get(k) : '1';

  let content;
  try { content = await (await fetch(/^[\w-]+\.json$/.test(q.get('content') || '') ? q.get('content') : 'content.json')).json(); }
  catch (e) { document.body.innerHTML = '<p style="padding:40px;font:16px system-ui">Could not load content.json. Open this page through a local web server (see README).</p>'; return; }
  content = Fixtures.apply(content, q.get('fixture'));
  /* never trust numeric or enum fields that reach markup or style attributes */
  const pctN = Number(content.payment && content.payment.beginPct);
  content.payment.beginPct = Number.isFinite(pctN) ? Math.min(99, Math.max(1, pctN)) : 50;
  for (const p of content.packages) { const w = Number(p.weeks); p.weeks = Number.isFinite(w) && w > 0 ? w : 1; }
  for (const s of content.timeline.steps) s.owner = s.owner === 'katie' ? 'katie' : 'you';
  if (q.get('review') === '0') document.body.classList.add('noreview');

  /* ---- state ---- */
  const KEY = 'nova-b:' + content.meta.version + ':' + (q.get('fixture') || '');
  const BASE = () => ({ pkg: null, addons: {}, pages: 0, domain: null, cmp: null, support: null });
  const ENH = { logo: 1, card: 1, sched: 1, inv: 1 };
  const PRESETS = {
    none: {}, pkg: { pkg: 'p' }, enh: { pkg: 'p', addons: ENH },
    dom: { pkg: 'p', addons: ENH, domain: 1 }, acc: { pkg: 'p', addons: ENH, domain: 1 },
  };
  let S = BASE();
  try { Object.assign(S, JSON.parse(sessionStorage.getItem(KEY)) || {}); } catch (e) {}
  if (q.get('state') && PRESETS[q.get('state')]) S = Object.assign(BASE(), clone(PRESETS[q.get('state')]));
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function sanitize() {          // content may have changed (editor, fixtures): drop stale choices
    if (S.pkg && !L.byId(content.packages, S.pkg)) S.pkg = null;
    S.addons = Object.fromEntries(Object.entries(S.addons || {}).filter(([k]) => L.byId(content.enhancements.items, k)));
    const d = content.domains.options[S.domain];
    if (S.domain != null && (!d || d.status !== 'available')) S.domain = null;
    if (S.support && !content.support.ongoing.options.some(o => o.id === S.support)) S.support = null;
    const pe = content.enhancements.items.find(e => e.kind === 'page');
    S.pages = pe ? Math.min(Math.max(0, S.pages | 0), pe.max || 0) : 0;
  }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  sanitize(); save();

  /* ---- build the page ---- */
  const secs = L.visibleSections(content);
  const doc = $('#doc');
  doc.insertAdjacentHTML('beforeend', R.page(content));
  const mt = content.meta;
  $('#docHead').innerHTML = `<div class="in"><div><span class="lab">${R.t(content, content.ui.preparedFor)} ${R.esc(mt.client.name)}</span><h1>${R.esc(mt.client.business)}</h1><p class="sub">${R.esc(mt.title)} · ${R.t(content, content.ui.validFor)}</p></div></div>`;
  $('#railNav').innerHTML = secs.map(s => `<li><a href="#${R.esc(s.id)}" data-act="go" data-v="${R.esc(s.id)}" data-s="${R.esc(s.id)}"><i>${String(s.no).padStart(2, '0')}</i><span class="nm">${R.esc(s.nav)}</span><span class="stat" data-st="${R.esc(s.id)}"></span></a></li>`).join('');
  $('#menuList').innerHTML = secs.map(s => `<li><a href="#${R.esc(s.id)}" data-act="go" data-v="${R.esc(s.id)}" data-s="${R.esc(s.id)}"><i>${String(s.no).padStart(2, '0')}</i><span class="nm">${R.esc(s.title)}</span><span class="stat" data-st="${R.esc(s.id)}"></span></a></li>`).join('');
  $('#railBrand').innerHTML = `<b>${R.esc(mt.client.business)}</b><span>${R.esc(mt.title)}</span>`;

  /* ---- review bar (design review only; remove with ?review=0) ---- */
  const href = o => { const u = new URLSearchParams(location.search); Object.entries(o).forEach(([k, v]) => v == null ? u.delete(k) : u.set(k, v)); return '?' + u; };
  const cur = { p: document.documentElement.dataset.palette, f: q.get('fixture') || '', s: q.get('state') || '' };
  const lk = (label, o, on) => `<a href="${R.esc(href(o))}"${on ? ' aria-current="true"' : ''}>${R.esc(label)}</a>`;
  $('#review').innerHTML = `<b>Design review</b><span>Palette ${[['a', 'A Emerald'], ['b', 'B Slate'], ['c', 'C Plum']].map(x => lk(x[1], { p: x[0] }, cur.p === x[0])).join('')}</span>
    <span>State ${[['none', 'No package'], ['pkg', 'Package'], ['enh', 'Add-ons'], ['dom', 'Domain']].map(x => lk(x[1], { state: x[0] }, cur.s === x[0])).join('')}</span>
    <span>Direction ${[['', 'Palettes'], ['editorial', 'Editorial'], ['botanical', 'Botanical'], ['creative', 'Creative'], ['boutique', 'Boutique']].map(x => lk(x[1], { dir: x[0] || null }, (q.get('dir') || '') === x[0])).join('')}</span>
    <span>Content test ${lk('Approved', { fixture: null }, !cur.f)}${Fixtures.names.map(n => lk(n, { fixture: n }, cur.f === n)).join('')}</span>`;

  /* ---- regions ---- */
  const DYN = Object.keys(R.REGIONS);
  function regions() {
    DYN.forEach(name => {
      $$(`[data-region="${name}"]`).forEach(el => {
        const f = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.f : null;
        el.innerHTML = R.REGIONS[name](content, S);
        if (f) { const t = el.querySelector(`[data-f="${f}"]`); if (t) t.focus({ preventScroll: true }); }
      });
    });
  }
  const status = () => '';   /* navigation marks only the section being read */
  function chrome() {
    const qt = L.quote(content, R.selOf(S));
    $$('[data-st]').forEach(e => { e.textContent = status(e.dataset.st); });
    $('#railSum').innerHTML = qt.pkg || qt.add ? `<span class="k">${R.esc(qt.pkg ? qt.pkg.name : 'Add-ons')}</span><b class="num">${L.fmt(qt.total)}</b><span class="k">${R.esc(content.payment.beginPct + '% ' + content.ui.paymentToBegin)} ${L.fmt(qt.begin, 'always')}</span>` : `<span class="k">${R.t(content, content.ui.noPackage).split('.')[0]}.</span>`;
    $('#mbarInfo').innerHTML = `<span>${R.esc(qt.pkg ? qt.pkg.name : 'Your selection')}</span><b class="num">${L.fmt(qt.total)}</b>`;
    barVisibility();
  }
  function renderAll() { regions(); chrome(); const d = $('#fD'); if (d && !d.value) d.value = new Date().toISOString().slice(0, 10); }

  /* ---- navigation ---- */
  let current = secs[0].id;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function go(id) {
    const el = document.getElementById(id); if (!el) return;
    const dlg = $('#menu'); if (dlg.open) dlg.close();
    el.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
    const h = $('h2', el); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    history.replaceState(null, '', '#' + id);
  }
  function spy() {
    const line = innerHeight * 0.35; let id = secs[0].id;
    for (const s of secs) { const e = document.getElementById(s.id); if (e && e.getBoundingClientRect().top <= line) id = s.id; }
    if (id !== current || !spy.done) {
      current = id; spy.done = 1;
      $$('[data-s]').forEach(a => a.getAttribute('data-s') === id ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
      const s = secs.find(x => x.id === id);
      $('#mtNo').textContent = `${String(s.no).padStart(2, '0')} of ${String(secs.length).padStart(2, '0')}`;
      $('#mtTitle').textContent = s.title;
      barVisibility();
    }
    const max = document.documentElement.scrollHeight - innerHeight;
    document.documentElement.style.setProperty('--prog', max > 0 ? Math.min(1, scrollY / max).toFixed(3) : 0);
  }
  function barVisibility() {
    const qt = L.quote(content, R.selOf(S)), has = qt.pkg || qt.add;
    const hide = current === 'investment' || current === 'acceptance' || $('#menu').open;
    $('#mbar').classList.toggle('show', !!has && !hide);
    document.body.classList.toggle('hasbar', !!has);
  }
  let tick = 0; addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; spy(); }); }, { passive: true });
  addEventListener('resize', spy);

  /* ---- events ---- */
  const pe = content.enhancements.items.find(e => e.kind === 'page');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, v = b.dataset.v;
    if (a === 'go') { e.preventDefault(); return go(v); }
    if (a === 'menu') { $('#menu').showModal(); barVisibility(); return; }
    if (a === 'menu-close') { $('#menu').close(); return; }
    if (a === 'print') return print();
    if (a === 'pick') { S.pkg = v; S.cmp = null; }
    else if (a === 'clear') { S.pkg = null; }
    else if (a === 'cmp') { S.cmp = v; }
    else if (a === 'pg+') { S.pages = Math.min(pe.max || 9, S.pages + 1); }
    else if (a === 'pg-') { S.pages = Math.max(1, S.pages - 1); }
    else if (a === 'dom-clear') { S.domain = null; }
    else if (a === 'sup-clear') { S.support = null; }
    else return;
    save(); renderAll();
  });
  document.addEventListener('change', e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
    if (a === 'add') { const id = b.dataset.v; if (e.target.checked) S.addons[id] = true; else delete S.addons[id]; }
    else if (a === 'page') { S.pages = e.target.checked ? 1 : 0; }
    else if (a === 'dom') { S.domain = +e.target.value; }
    else if (a === 'sup') { S.support = e.target.value; }
    else return;
    save(); renderAll();
  });
  $('#menu').addEventListener('close', barVisibility);
  $('#menu').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  addEventListener('beforeprint', () => $$('details').forEach(d => { d.dataset.was = d.open ? 1 : 0; d.open = true; }));
  addEventListener('afterprint', () => $$('details').forEach(d => { d.open = d.dataset.was === '1'; }));
  document.addEventListener('submit', e => {
    if (e.target.id !== 'sign') return; e.preventDefault();
    const st = $('#fSt'), v = id => $(id).value.trim();
    const check = L.validateSelection(content, R.selOf(S));
    const ok = v('#fN') && v('#fE') && v('#fS').toLowerCase() === v('#fN').toLowerCase() && $('#fA').checked && check.ok;
    st.className = 'status show';
    st.textContent = ok ? content.ui.signNote : 'Needs a package, your name, email, a matching typed signature and the agreement box.';
  });

  renderAll(); spy();
  if (location.hash && document.getElementById(location.hash.slice(1))) setTimeout(() => go(location.hash.slice(1)), 60);
  else if (q.get('go')) setTimeout(() => go(q.get('go')), 60);
  window.__nova = { content, state: () => S, L, R };
})();
