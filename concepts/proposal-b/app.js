/* State, navigation and wiring. No copy and no prices live here.
   Developer-only URL options (no visible controls):
     ?fixture=long|short|extra|reorder   stress-test layouts with changed content (see fixtures.js)
     ?state=none|pkg|enh|dom             start with a ready-made selection
     ?content=name.json                  load another content file from this folder */
(async function () {
  const L = NovaLogic, R = NovaRender, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const q = new URLSearchParams(location.search);

  /* the published page carries its live content with it; a plain folder of files reads content.json */
  const liveData = document.getElementById('nova-live');
  let content;
  if (liveData) { const live = JSON.parse(liveData.textContent); content = live.content; window.NOVA_STYLES = live.styles; q.forEach((v, k) => { if (k !== 'go') q.delete(k); }); }
  else try { content = await (await fetch(/^[\w-]+\.json$/.test(q.get('content') || '') ? q.get('content') : 'content.json')).json(); }
  catch (e) { document.body.innerHTML = '<p style="padding:40px;font:16px system-ui">Could not load content.json. Open this page through a local web server (see docs/EDITING.md).</p>'; return; }
  content = Fixtures.apply(content, q.get('fixture'));
  /* never trust numeric or enum fields that reach markup or style attributes */
  const pctN = Number(content.payment && content.payment.beginPct);
  content.payment.beginPct = Number.isFinite(pctN) ? Math.min(99, Math.max(1, pctN)) : 50;
  for (const p of content.packages) { const w = Number(p.weeks); p.weeks = Number.isFinite(w) && w > 0 ? w : 1; }
  for (const s of content.timeline.steps) s.owner = s.owner === 'katie' ? 'katie' : 'you';

  /* ---- state ---- */
  const KEY = 'nova-b:' + content.meta.version + ':' + (q.get('fixture') || '');
  const BASE = () => ({ pkg: null, addons: {}, pages: 0, domain: null, support: null });
  const ENH = { logo: 1, card: 1, sched: 1, inv: 1 };
  const PRESETS = { none: {}, pkg: { pkg: 'p' }, enh: { pkg: 'p', addons: ENH }, dom: { pkg: 'p', addons: ENH, domain: 1 } };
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

  /* ---- build the page (the editor calls build() again after changing content) ---- */
  let secs = L.visibleSections(content);
  const U = k => R.t(content, content.ui[k]);
  const navItem = s => `<li data-k="${R.esc(s.id)}"><a class="navlink" href="#${R.esc(s.id)}" data-act="go" data-v="${R.esc(s.id)}" data-s="${R.esc(s.id)}"><i class="navno">${String(s.no).padStart(2, '0')}</i><span class="nm">${R.esc(s.nav)}</span></a></li>`;
  /* fixed words in the page shell come from the content file too */
  const shell = () => { for (const [sel, k] of [['.skip', 'skipLink'], ['.mtop .mark', 'brandShort'], ['#mnavBtn span', 'indexButton'], ['#mbar a', 'reviewButton']]) { const el = $(sel); if (el) el.textContent = R.T(content, content.ui[k]); } };
  function build() {
    secs = L.visibleSections(content);
    const mt = content.meta;
    $('#docin').innerHTML = R.page(content);
    $('#railNav').innerHTML = secs.map(navItem).join('');
    $('#menuList').innerHTML = secs.map(navItem).join('');
    $('#railBrand').innerHTML = `<div class="mast"><span class="sqm" aria-hidden="true"></span><p class="idx">${U('siteKicker')}</p></div><p class="mastn">${R.esc(mt.client.business)}</p><p class="mut">${U('preparedLabel')} ${R.esc(mt.prepared || '')}</p>`;
    shell();
    spy.done = 0; renderAll(); spy();
  }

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
  function chrome() {
    const mt = content.meta, qt = L.quote(content, R.selOf(S));
    $('#railSum').innerHTML = qt.pkg
      ? `<span class="idx">${U('railSelected')}</span><b>${R.esc(qt.pkg.name)} · ${L.fmt(qt.total)}</b><span class="mut">${U('railPlatform')}</span>`
      : `<span class="idx">${U('railSelected')}</span><b>${U('railNone')}</b><span class="mut">${U('railPlatform')}</span>`;
    $('#mbarInfo').innerHTML = qt.pkg ? `<span>${R.esc(qt.pkg.name)}</span><b class="num">${L.fmt(qt.total)}</b>` : '';
    barVisibility();
  }
  function renderAll() { regions(); chrome(); NovaIds.apply(document, window.NOVA_STYLES); const d = $('#fD'); if (d && !d.value) d.value = new Date().toISOString().slice(0, 10); }

  /* ---- navigation ---- */
  let current = null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const drawer = $('#mnav'), dbtn = $('#mnavBtn');
  function drawerOpen(open) { drawer.hidden = !open; dbtn.setAttribute('aria-expanded', open); barVisibility(); }
  function go(id) {
    const el = document.getElementById(id); if (!el) return;
    drawerOpen(false);
    el.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
    const h = $('h1,h2', el); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    history.replaceState(null, '', '#' + id);
  }
  function spy() {
    const line = innerHeight * 0.35; let id = secs[0].id;
    for (const s of secs) { const e = document.getElementById(s.id); if (e && e.getBoundingClientRect().top <= line) id = s.id; }
    if (id !== current || !spy.done) {
      current = id; spy.done = 1;
      $$('[data-s]').forEach(a => a.getAttribute('data-s') === id ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current'));
      const s = secs.find(x => x.id === id);
      $('#mtTitle').textContent = `${String(s.no).padStart(2, '0')} ${s.title}`;
      barVisibility();
    }
  }
  function barVisibility() {
    const qt = L.quote(content, R.selOf(S));
    const hide = current === 'investment' || current === 'acceptance' || !drawer.hidden;
    $('#mbar').classList.toggle('show', !!qt.pkg && !hide);
    document.body.classList.toggle('hasbar', !!qt.pkg);
  }
  let tick = 0; addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; spy(); }); }, { passive: true });
  addEventListener('resize', spy);
  dbtn.addEventListener('click', () => drawerOpen(drawer.hidden));
  addEventListener('keydown', e => { if (e.key === 'Escape' && !drawer.hidden) { drawerOpen(false); dbtn.focus(); } });

  /* ---- events ---- */
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const pe = content.enhancements.items.find(x => x.kind === 'page');
    const a = b.dataset.act, v = b.dataset.v;
    if (a === 'go') { e.preventDefault(); return go(v); }
    if (a === 'print') return print();
    if (a === 'pick') { S.pkg = v; }
    else if (a === 'clear') { S.pkg = null; }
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
  addEventListener('beforeprint', () => $$('details').forEach(d => { d.dataset.was = d.open ? 1 : 0; d.open = true; }));
  addEventListener('afterprint', () => $$('details').forEach(d => { d.open = d.dataset.was === '1'; }));

  /* Acceptance: checks every requirement and says exactly what is missing.
     Nothing is sent anywhere; the signing service is not part of this phase. */
  document.addEventListener('submit', e => {
    if (e.target.id !== 'sign') return; e.preventDefault();
    const st = $('#fSt'), val = id => $(id).value.trim();
    const check = L.validateSelection(content, R.selOf(S));
    const missing = [];
    if (!S.pkg) missing.push(content.ui.needPackage);
    else if (!check.ok) missing.push(content.ui.needSelection + ' (' + check.errors.join(' ') + ')');
    if (!val('#fN')) missing.push(content.ui.needName);
    if (!$('#fE').checkValidity() || !val('#fE')) missing.push(content.ui.needEmail);
    if (!val('#fD')) missing.push(content.ui.needDate);
    if (!val('#fS') || val('#fS').toLowerCase() !== val('#fN').toLowerCase()) missing.push(content.ui.needSignature);
    if (!$('#fA').checked) missing.push(content.ui.needAgree);
    st.className = 'status show' + (missing.length ? ' err' : ' ok');
    st.textContent = missing.length ? `${content.ui.signNeeds} ${missing.join(', ')}.` : content.ui.signNote;
  });

  build();
  if (location.hash && document.getElementById(location.hash.slice(1))) setTimeout(() => go(location.hash.slice(1)), 60);
  else if (q.get('go')) setTimeout(() => go(q.get('go')), 60);
  window.__nova = { content, state: () => S, L, R, build };
})();
