/* Presentation only. Every word and number comes from content.json via NovaLogic.
   All text is escaped; the only markup allowed in content is **bold** (see rich()). */
(function (root) {
  const L = root.NovaLogic;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  /* ---- tokens: {{path}} resolved from content, plus a few computed values ---- */
  function lookup(obj, path) {
    return path.split('.').reduce((o, k) => {
      if (o == null) return o;
      if (Array.isArray(o)) return o.find(x => x.id === k) ?? o[k];
      return o[k];
    }, obj);
  }
  function computed(c) {
    const pk = c.packages;
    return {
      packageCount: pk.length,
      fromPrice: L.fmt(Math.min(...pk.map(p => L.toCents(p.price)))),
      deliveryList: pk.map(p => `${p.name} ${pl(p.weeks, 'week')}`).join(', '),
      payment: { launchPct: 100 - c.payment.beginPct },
    };
  }
  function T(c, str, ctx) {
    if (typeof str !== 'string') return str;
    const comp = computed(c);
    return str.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, p) => {
      let v = lookup(ctx || {}, p);
      if (v == null) v = lookup(comp, p);
      if (v == null) v = lookup(c, p);
      return v == null ? m : v;
    });
  }
  const t = (c, s, ctx) => esc(T(c, s, ctx));
  const rich = (c, s, ctx) => esc(T(c, s, ctx)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

  /* ---- icons ---- */
  const P = {
    check: '<path d="M3.5 8.5l3 3 6-7"/>', arrow: '<path d="M2 7h10M8 3l4 4-4 4"/>', plus: '<path d="M7 2v10M2 7h10"/>',
    user: '<circle cx="9" cy="6" r="3.2"/><path d="M3 16c.8-3 3-4.5 6-4.5s5.2 1.5 6 4.5"/>',
    layers: '<path d="M9 2L2 6l7 4 7-4-7-4zM2 10l7 4 7-4M2 13.5L9 17l7-3.5"/>',
    globe: '<circle cx="9" cy="9" r="7"/><path d="M2 9h14M9 2c2.5 2.2 2.5 11.8 0 14M9 2c-2.5 2.2-2.5 11.8 0 14"/>',
    mail: '<rect x="2" y="4" width="14" height="10" rx="2"/><path d="M2.5 5l6.5 5 6.5-5"/>',
    menu: '<path d="M3 5h12M3 9h12M3 13h12"/>', close: '<path d="M4 4l10 10M14 4L4 14"/>', print: '<path d="M5 7V2h8v5M5 13H3V7h12v6h-2M5 11h8v5H5z"/>',
  };
  const ico = (n, s = 16, w = 1.8) => `<svg width="${s}" height="${s}" viewBox="0 0 ${n === 'check' || n === 'arrow' || n === 'plus' ? 14 : 18} ${n === 'check' || n === 'arrow' || n === 'plus' ? 14 : 18}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

  const rows = c => c.comparison.groups.flatMap(g => g.rows);
  const rowVal = (c, row, pid) => T(c, row.values[pid]);

  /* ---- section chrome ---- */
  function head(sec) {
    return `<header class="sh"><div class="sec-h"><span class="chip">${String(sec.no).padStart(2, '0')}</span><span class="lab">${esc(sec.title)}</span></div><h2 id="h-${sec.id}">${esc(sec.headline)}</h2></header>`;
  }

  const V = () => (root.NovaRender && root.NovaRender.V) || {};
  const vv = k => String(V()[k] || 1);
  const cellv = (c, v) => v === true ? `${ico('check', 16, 2.2)}<span class="vh">Included</span>` : v === false ? '<span class="dash" aria-hidden="true">&ndash;</span><span class="vh">Not included</span>' : esc(T(c, v));

  /* ---- vision: three editorial compositions (?vision=1|2|3) ---- */
  function vision(c) {
    const i = c.intro, v = vv('vision');
    const stats = (cls) => `<div class="stats${cls ? ' ' + cls : ''}">${c.ui.stats.map(s => `<div><b>${t(c, s.value)}</b><span>${t(c, s.label)}</span></div>`).join('')}</div>`;
    const letter = cls => `<div class="letter${cls ? ' ' + cls : ''}"><p class="hi">${esc(i.greeting)}</p>${i.paragraphs.map(p => `<p>${rich(c, p)}</p>`).join('')}<p class="sig">${esc(i.signoff)}</p></div>`;
    const name = `<blockquote class="pull"><span class="mini">${esc(i.symbolism.title)}</span><p>${esc(i.symbolism.text)}</p></blockquote>`;
    const duo = `<div class="duo"><div><h3 class="mini">${esc(i.audience.title)}</h3><div class="chips">${i.audience.items.map(x => `<span class="cn u">${esc(x)}</span>`).join('')}</div></div>
      <div><h3 class="mini">${esc(i.purposes.title)}</h3><ul class="ticks">${i.purposes.items.map(x => `<li>${ico('check', 16, 2)}<span>${esc(x)}</span></li>`).join('')}</ul><p class="fine">${esc(i.purposes.aim)}</p></div></div>`;
    const side = `<div class="side">${duo}</div>`;
    if (v === '2') return `<div class="vis v2">${name}<div class="v1a">${letter()}${side}</div></div>${stats()}`;
    if (v === '3') return `<div class="vis v3">${stats('vert')}<div>${letter()}${name}${duo}</div></div>`;
    return `<div class="vis v1"><div class="v1a"><div>${letter()}${name}</div>${side}</div></div>${stats()}`;
  }

  /* ---- packages: cards (?pkg=1) or one integrated board (?pkg=2); no separate decision card ---- */
  function pkgLinks(c, S) {
    return `<p class="fine plinks"><a href="#deliverables" data-act="go" data-v="deliverables">${t(c, c.ui.compareLink)} ${ico('arrow', 13)}</a>${S.pkg ? ` <button type="button" class="lnk" data-act="clear">${t(c, c.ui.clear)}</button>` : ''}</p>`;
  }
  function pkgCards(c, S) {
    if (vv('pkg') === '2') return pkgBoard(c, S);
    return `<div class="pkgs" role="group" aria-label="Website packages">${c.packages.map(p => {
      const on = S.pkg === p.id;
      return `<button type="button" class="pk${p.recommended ? ' rec' : ''}" data-act="pick" data-v="${esc(p.id)}" data-f="pk-${esc(p.id)}" aria-pressed="${on}">
        <span class="pill${p.recommended ? '' : ' ph'}">${t(c, c.ui.recommended)}</span>
        <h3>${esc(p.name)}</h3><span class="pr num">${L.fmt(L.toCents(p.price))}</span>
        <span class="d">${esc(p.description)}</span>
        <ul>${p.highlights.map(h => `<li>${ico('check', 14, 2.2)}<span>${esc(h)}</span></li>`).join('')}</ul>
        <span class="sel"><span class="rb"></span>${on ? t(c, c.ui.selected) : t(c, c.ui.choose, p)}</span></button>`;
    }).join('')}</div>${pkgLinks(c, S)}`;
  }
  function pkgBoard(c, S) {
    const rs = (c.comparison.essential || []).map(id => rows(c).find(r => r.id === id)).filter(Boolean);
    const head = c.packages.map(p => { const on = S.pkg === p.id;
      return `<button type="button" class="bh${on ? ' on' : ''}" data-act="pick" data-v="${esc(p.id)}" data-f="pk-${esc(p.id)}" aria-pressed="${on}"><span class="pill${p.recommended ? '' : ' ph'}">${t(c, c.ui.recommended)}</span><b>${esc(p.name)}</b><span class="pr num">${L.fmt(L.toCents(p.price))}</span><span class="d">${esc(p.description)}</span><span class="sel"><span class="rb"></span>${on ? t(c, c.ui.selected) : t(c, c.ui.choose, p)}</span></button>`; }).join('');
    const body = rs.map(r => `<div class="br"><div class="lb">${esc(r.label)}</div>${c.packages.map(p => `<div class="bc${S.pkg === p.id ? ' on' : ''}" data-l="${esc(p.name)}">${cellv(c, r.values[p.id])}</div>`).join('')}</div>`).join('');
    return `<div class="board" style="--n:${c.packages.length}" role="group" aria-label="Website packages"><div class="bhd"><span></span>${head}</div>${body}</div>${pkgLinks(c, S)}`;
  }

  /* ---- scope and deliverables ---- */
  function comparison(c, S) {
    const active = S.cmp || S.pkg || (c.packages.find(p => p.recommended) || c.packages[0]).id;
    const th = c.packages.map(p => `<th scope="col" data-pk="${esc(p.id)}" class="${S.pkg === p.id ? 'on' : ''}">${esc(p.name)}<small>${L.fmt(L.toCents(p.price))}</small></th>`).join('');
    const body = c.comparison.groups.map(g => `<tr class="grp"><th colspan="${c.packages.length + 1}" scope="colgroup">${esc(g.title)}</th></tr>` + g.rows.map(r => `<tr><th scope="row">${esc(r.label)}</th>${c.packages.map(p => `<td data-pk="${esc(p.id)}" class="${S.pkg === p.id ? 'on' : ''}">${cellv(c, r.values[p.id])}</td>`).join('')}</tr>`).join('')).join('');
    return `<style>@media(max-width:900px){.cmp [data-pk]:not([data-pk="${esc(active)}"]){display:none}}</style>
      <div class="tabs-m" role="group" aria-label="Show one package">${c.packages.map(p => `<button type="button" data-act="cmp" data-v="${esc(p.id)}" aria-pressed="${active === p.id}">${esc(p.name)}</button>`).join('')}</div>
      <div class="tw"><table class="cmp"><colgroup><col class="c0">${c.packages.map(() => '<col class="cp">').join('')}</colgroup><thead><tr><th scope="col"><span class="vh">Feature</span></th>${th}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="note">${esc(c.comparison.note)}</p>`;
  }
  function sitemaps(c, S) {
    return `<div class="sm-grid">${c.packages.map(p => `<div class="sm-c${S.pkg === p.id ? ' on' : ''}"><div class="smh"><h3>${esc(p.name)}</h3><span class="num">${esc(pl(p.pages.length, 'page'))}</span></div><ol class="smi">${p.pages.map(pg => `<li>${esc(pg.label)}</li>`).join('')}</ol></div>`).join('')}</div>`;
  }

  /* ---- platform: three compositions (?plat=1|2|3) ---- */
  function integrations(c) {
    const rs = c.platform.connects.map(x => ({ x, row: rows(c).find(r => r.id === x.row) })).filter(o => o.row);
    return `<div class="intg"><h3 class="mini">Connects to</h3><div class="tw"><table class="mx"><thead><tr><th scope="col"><span class="vh">Integration</span></th>${c.packages.map(p => `<th scope="col">${esc(p.name)}</th>`).join('')}</tr></thead><tbody>${rs.map(o => `<tr><th scope="row">${esc(o.x.label)}</th>${c.packages.map(p => `<td>${cellv(c, o.row.values[p.id])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  }
  function nodeCosts(c, n) {
    const o = c.operating, cell = v => typeof v === 'number' ? L.fmt(L.toCents(v)) : esc(v.text);
    if (!n.costs || !n.costs.length) return '';
    return `<dl class="nc">${n.costs.map(k => o.items[k]).filter(Boolean).map(i => `<div><dt>${esc(i.label)}</dt><dd><span><small>First year</small>${cell(i.first)}</span><span><small>After</small>${cell(i.following)}</span></dd></div>`).join('')}</dl>`;
  }
  function ownership(c, S) {
    const pf = c.platform, v = vv('plat');
    const node = (n, extra) => `<div class="fn"><span class="ic">${ico(n.icon, 22)}</span><b>${esc(n.title)}</b><span>${esc(n.text)}</span>${extra || ''}</div>`;
    const notes = `<p class="fine">${esc(pf.access)} ${esc(pf.growth)}</p>`;
    if (v === '2') {
      const layers = pf.flow.map((n, i) => `${i ? `<div class="arr">${ico('arrow', 18)}</div>` : ''}<div class="ly l${i}"><span class="ic">${ico(n.icon, 22)}</span><div><b>${esc(n.title)}</b><span>${esc(n.text)}</span></div></div>`).join('');
      return `<div class="plat v2"><div><p class="lead">${esc(pf.summary)}</p><div class="layers">${layers}</div>${notes}</div><div class="stack">${integrations(c)}<div class="costs">${operatingTable(c)}</div></div></div>`;
    }
    if (v === '3') {
      return `<p class="lead">${esc(pf.summary)}</p><div class="flow3">${pf.flow.map((n, i) => `${i ? `<div class="arr">${ico('arrow', 18)}</div>` : ''}${node(n, nodeCosts(c, n))}`).join('')}</div><p class="fine">${esc(c.operating.footnote)}</p>${notes}${integrations(c)}`;
    }
    return `<p class="lead">${esc(pf.summary)}</p><div class="flow">${pf.flow.map((n, i) => `${i ? `<div class="arr">${ico('arrow', 18)}</div>` : ''}${node(n)}`).join('')}</div>${notes}<div class="plat v1">${integrations(c)}<div class="costs">${operatingTable(c)}</div></div>`;
  }
  function operatingTable(c) {
    const o = c.operating, tot = L.operating(c);
    const cell = v => typeof v === 'number' ? L.fmt(L.toCents(v)) : esc(v.text);
    return `<h3 class="mini">${esc(o.title)}</h3><table><thead><tr><th scope="col"><span class="vh">Item</span></th><th scope="col">First year</th><th scope="col">Following years</th></tr></thead><tbody>
      ${o.items.map(i => `<tr><th scope="row">${esc(i.label)}</th><td class="num">${cell(i.first)}</td><td class="num">${cell(i.following)}</td></tr>`).join('')}
      <tr class="t"><th scope="row">Total</th><td class="num">${L.fmt(tot.first)}</td><td class="num">${L.fmt(tot.following)}</td></tr></tbody></table><p class="fine">${esc(o.footnote)}</p>`;
  }
  function domains(c, S) {
    const d = c.domains;
    return `<div class="dom"><h3>${esc(d.title)}</h3><div class="doms" role="radiogroup" aria-label="${esc(d.title)}">${d.options.map((o, i) => {
      const ok = o.status === 'available';
      return `<label class="dm${S.domain === i ? ' on' : ''}${ok ? '' : ' off'}"><input type="radio" name="dom" value="${i}" data-act="dom" data-f="dm-${i}" ${S.domain === i ? 'checked' : ''} ${ok ? '' : 'disabled'}><span class="rb"></span><span><span class="n">${esc(o.name)}</span><span class="s${ok ? ' ok' : ' no'}">${ok ? t(c, c.ui.available) : t(c, c.ui.unavailable)}</span></span></label>`;
    }).join('')}</div><p class="fine">${esc(d.note)} ${S.domain != null ? '<button type="button" class="lnk" data-act="dom-clear">Clear my preference</button>' : ''}</p></div>`;
  }

  /* ---- enhancements: selectable service catalog ---- */
  const selOf = S => ({ pkg: S.pkg, addons: S.addons, pages: S.pages, domain: S.domain });
  const money = (v, m) => L.fmt(v, m);
  function catalog(c, S) {
    const q = L.quote(c, selOf(S)), pk = S.pkg && L.byId(c.packages, S.pkg);
    const tiles = c.enhancements.items.map(e => {
      if (e.kind === 'page') {
        const on = S.pages > 0;
        return `<div class="tile${on ? ' on' : ''}"><label class="tr"><input type="checkbox" class="cb" data-act="page" data-f="en-page" ${on ? 'checked' : ''}><span class="t"><b>${esc(e.name)}</b><span>${t(c, c.ui.from)} ${L.fmt(L.toCents(e.price))} each</span></span><span class="am num">${on ? L.fmt(L.toCents(e.price) * S.pages) : t(c, c.ui.from) + ' ' + L.fmt(L.toCents(e.price))}</span></label>${on ? `<span class="step"><button type="button" data-act="pg-" aria-label="One fewer page">&minus;</button><output>${S.pages}</output><button type="button" data-act="pg+" aria-label="One more page">+</button></span>` : ''}</div>`;
      }
      if (e.priceType === 'quote') return `<div class="tile quote"><div class="tr"><span class="cb ph"></span><span class="t"><b>${esc(e.name)}</b><span>${esc(e.detail)}</span></span><span class="am">${t(c, c.ui.customQuote)}</span></div></div>`;
      const inc = L.isIncluded(c, e, S.pkg), on = !!S.addons[e.id];
      return `<div class="tile${inc ? ' inc' : on ? ' on' : ''}"><label class="tr"><input type="checkbox" class="cb" data-act="add" data-v="${esc(e.id)}" data-f="en-${esc(e.id)}" ${inc || on ? 'checked' : ''} ${inc ? 'disabled' : ''}><span class="t"><b>${esc(e.name)}</b>${inc ? `<span>${t(c, c.ui.alreadyIncluded, pk)}</span>` : ''}</span><span class="am num">${inc ? t(c, c.ui.included) : (e.priceType === 'from' ? t(c, c.ui.from) + ' ' : '') + L.fmt(L.toCents(e.price))}</span></label></div>`;
    }).join('');
    const sp = c.support.ongoing;
    const sup = `<div class="cat-sup"><div class="cs-h"><span class="tg dash-tg">Optional, paid</span><h3>${esc(sp.title)}</h3><p class="mut">${esc(sp.summary)} ${t(c, c.ui.pickSupport)}</p></div>
      <div class="cs-o" role="radiogroup" aria-label="${esc(sp.title)}">${sp.options.map(o => `<label class="tile sup${S.support === o.id ? ' on' : ''}"><input type="radio" name="sup" class="vh" value="${esc(o.id)}" data-act="sup" data-f="sp-${esc(o.id)}" ${S.support === o.id ? 'checked' : ''}><span class="tr"><span class="rb"></span><span class="t"><b class="num">${L.fmt(L.toCents(o.price))}<small> / ${esc(o.unit)}</small></b><span>${esc(o.note)}</span></span></span></label>`).join('')}</div>
      <p class="fine">${esc(sp.note)} ${t(c, c.ui.supportBilled)}. ${S.support ? `<button type="button" class="lnk" data-act="sup-clear">Clear</button>` : ''}</p></div>`;
    const strip = `<div class="pkgnow"><span class="ic">${ico('layers', 20)}</span><div><span class="mini">${t(c, c.ui.yourPackage)}</span><b>${pk ? esc(pk.name) + ' · ' + esc(pl(pk.pages.length, 'page')) : 'No package selected'}</b> <a href="#packages" data-act="go" data-v="packages">${pk ? 'change' : 'Choose a package'}</a></div><b class="am num">${pk ? L.fmt(q.web) : ''}</b></div>`;
    return `<p class="lead">${esc(c.enhancements.intro)}</p><div class="led-grid"><div class="cat">${strip}<div class="tiles">${tiles}</div><p class="fine">${t(c, c.ui.enhancementsNote)}</p>${sup}</div>${receipt(c, S, q, true)}</div>`;
  }
  function receipt(c, S, q, link) {
    const so = S.support && c.support.ongoing.options.find(o => o.id === S.support);
    return `<aside class="rcpt" aria-live="polite" aria-label="Your selection"><h3>${t(c, c.ui.yourChoice)}</h3><div class="nm">${q.pkg ? esc(q.pkg.name) : 'No package yet'}</div><div class="tot num">${money(q.total)}</div>
      <dl><div><dt>Website</dt><dd>${q.pkg ? money(q.web) : '&ndash;'}</dd></div><div><dt>Enhancements${q.lines.length ? ' (' + q.lines.length + ')' : ''}</dt><dd>${money(q.add)}</dd></div>
      <div><dt>${c.payment.beginPct}% ${t(c, c.ui.paymentToBegin)}</dt><dd>${money(q.begin, 'always')}</dd></div><div><dt>${100 - c.payment.beginPct}% ${t(c, c.ui.paymentBeforeLaunch)}</dt><dd>${money(q.launch, 'always')}</dd></div></dl>
      ${so ? `<p class="fine sepl">${esc(c.support.ongoing.title)}: ${L.fmt(L.toCents(so.price))} / ${esc(so.unit)}. ${t(c, c.ui.supportBilled)}.</p>` : ''}
      <p class="fine">${S.domain != null ? 'Web address: ' + esc(c.domains.options[S.domain].name) + '. ' : ''}${q.included.length ? 'Already included, not charged: ' + q.included.length + '. ' : ''}One-time project fee. Yearly subscriptions are separate.</p>
      ${link ? `<a class="btn o" href="#investment" data-act="go" data-v="investment">See breakdown</a>` : ''}</aside>`;
  }

  /* ---- investment: one financial statement ---- */
  function investment(c, S) {
    const q = L.quote(c, selOf(S)), o = L.operating(c), pct = c.payment.beginPct;
    const yearly = `<div class="yr"><h3 class="mini">${t(c, c.ui.separate)}</h3><dl><div><dt>First year</dt><dd class="num">${L.fmt(o.first)}</dd></div><div><dt>Following years</dt><dd class="num">${L.fmt(o.following)}</dd></div></dl><p class="fine">${t(c, c.ui.separateNote)} <a href="#platform" data-act="go" data-v="platform">${t(c, c.ui.yearlyLink)}</a></p></div>`;
    if (!q.pkg) return `<div class="emptyb"><b>${t(c, c.ui.nothingYet)}</b></div>${yearly}`;
    const lines = [`<li><span>${esc(q.pkg.name)} package <a class="e" href="#packages" data-act="go" data-v="packages">edit</a></span><b>${money(q.web)}</b></li>`]
      .concat(q.lines.map(l => `<li><span>${esc(l.name)}${l.from ? ' (from)' : ''}</span><b>${money(l.cents)}</b></li>`))
      .concat(q.included.map(l => `<li class="mut"><span>${esc(l.name)}, already included</span><b>$0</b></li>`))
      .concat(q.quoted.map(l => `<li class="mut"><span>${esc(l.name)}, quoted before any work begins</span><b>&ndash;</b></li>`));
    if (!q.lines.length) lines.push(`<li class="mut"><span>No enhancements selected <a class="e" href="#enhancements" data-act="go" data-v="enhancements">edit</a></span><b>$0</b></li>`);
    return `<div class="stmt"><div class="stl"><h3 class="mini">${t(c, c.ui.projectFee)}</h3><ul class="rl">${lines.join('')}</ul><div class="tl"><span>Project total</span><b class="gt num">${money(q.total)}</b></div>${q.estimate ? `<p class="fine">${t(c, c.ui.fromNote)}</p>` : ''}</div>
      <div class="str"><div class="pay"><h3 class="mini">${t(c, c.ui.paymentsTitle)}</h3><div class="pbar" aria-hidden="true"><i style="flex:${pct}"></i><i style="flex:${100 - pct}"></i></div>
        <div class="inst"><span class="k"><i class="sw s1"></i>${pct}% ${t(c, c.ui.paymentToBegin)}</span><b class="num">${money(q.begin, 'always')}</b></div>
        <div class="inst"><span class="k"><i class="sw s2"></i>${100 - pct}% ${t(c, c.ui.paymentBeforeLaunch)}</span><b class="num">${money(q.launch, 'always')}</b></div></div>
        ${yearly}<div class="fyl"><div><b>${t(c, c.ui.firstYear)}</b><span>${t(c, c.ui.firstYearNote)}</span></div><span class="num">${money(q.firstYear)}</span></div></div></div>`;
  }

  /* ---- timeline: three milestone diagrams (?tl=1|2|3) ---- */
  function timeline(c, S) {
    const max = Math.max(...c.packages.map(p => p.weeks)), st = c.timeline.steps, v = vv('tl');
    const who = s => s.owner === 'you' ? 'You' : esc(c.meta.author.name);
    let dia;
    if (v === '2') {
      const card = (s, i) => `<div class="lc"><b>${esc(s.title)}</b><span>${t(c, s.text)}</span></div>`;
      dia = `<div class="lanes"><div class="lh"><span>You</span><span></span><span>${esc(c.meta.author.name)}</span></div>${st.map((s, i) => `<div class="lr2 ${s.owner}"><div class="ls">${s.owner === 'you' ? card(s, i) : ''}</div><div class="spine"><i>${i + 1}</i></div><div class="ls">${s.owner === 'katie' ? card(s, i) : ''}</div></div>`).join('')}</div>`;
    } else if (v === '3') {
      dia = `<ol class="chev" style="--n:${st.length}">${st.map((s, i) => `<li class="${s.owner}"><span class="cv"><i>${i + 1}</i>${esc(s.title)}</span><span class="who">${who(s)}</span><span class="tx">${t(c, s.text)}</span></li>`).join('')}</ol>`;
    } else {
      dia = `<ol class="trackH" style="--n:${st.length}">${st.map((s, i) => `<li class="th ${s.owner}"><span class="who">${who(s)}</span><span class="dot"><i>${i + 1}</i></span><b>${esc(s.title)}</b><span>${t(c, s.text)}</span></li>`).join('')}</ol>`;
    }
    const axis = Array.from({ length: max }, (_, i) => `<span>Week ${i + 1}</span>`).join('');
    const trk = c.packages.map(p => `<div class="trk${S.pkg === p.id ? ' on' : ''}"><span class="nm">${esc(p.name)}</span><div class="lane" style="--n:${max}"><div class="fill" style="width:${p.weeks / max * 100}%">${esc(pl(p.weeks, 'week'))}</div></div></div>`).join('');
    return `${dia}<div class="tl-box"><h3>${t(c, c.ui.estimatedDelivery)}</h3><div class="axis" style="--n:${max}"><span></span>${axis}</div>${trk}<p class="fine">${t(c, c.timeline.note)}</p></div>`;
  }

  /* ---- after launch: included technical support and content updates ---- */
  function support(c, S) {
    const s = c.support, upd = rows(c).find(r => r.id === s.content.rowId);
    const li = a => a.map(x => `<li>${ico('check', 14, 2.2)}<span>${esc(x)}</span></li>`).join('');
    return `<div class="sup"><div class="sp t"><span class="tg">${t(c, c.ui.included)}</span><h3>${esc(s.technical.title)}</h3><div class="bigv">${esc(s.technical.days)} days</div><p class="sub2">${esc(s.technical.summary)}</p><ul>${li(s.technical.items)}</ul><p class="fine">${esc(s.technical.note)}</p></div>
      <div class="sp c"><span class="tg">${t(c, c.ui.included)}</span><h3>${esc(s.content.title)}</h3><p class="sub2">${esc(s.content.summary)}</p><div class="hrs">${c.packages.map(p => `<div class="${S.pkg === p.id ? 'on' : ''}"><span>${esc(p.name)}</span><b>${upd ? esc(T(c, upd.values[p.id])) : ''}</b></div>`).join('')}</div><ul>${li(s.content.items)}</ul></div></div>
      <p class="fine pointer"><a href="#enhancements" data-act="go" data-v="enhancements">${t(c, c.ui.supportPointer)}</a></p>`;
  }

  function terms(c) {
    return `<div class="terms">${c.terms.map(x => `<section class="tm"><h3>${esc(x.title)}</h3><p>${t(c, x.text)}</p></section>`).join('')}</div>`;
  }

  /* ---- acceptance: a signing document ---- */
  function accSummary(c, S) {
    const q = L.quote(c, selOf(S)), so = S.support && c.support.ongoing.options.find(o => o.id === S.support);
    const row = (l, v, sec) => `<div><dt>${l}</dt><dd>${v}${sec ? ` <a class="e" href="#${sec}" data-act="go" data-v="${sec}">edit</a>` : ''}</dd></div>`;
    return `<div class="sum"><h3 class="mini">${t(c, c.ui.reviewTitle)}</h3><dl>
      ${row('Package', q.pkg ? esc(q.pkg.name) + ' ' + money(q.web) : 'None chosen', 'packages')}
      ${row('Enhancements', q.lines.length ? q.lines.map(l => esc(l.name) + ' ' + money(l.cents)).join(', ') : 'None', 'enhancements')}
      ${q.included.length ? row('Already included', q.included.map(i => esc(i.name)).join(', ')) : ''}
      ${row('Web address', S.domain != null ? esc(c.domains.options[S.domain].name) : 'No preference yet', 'platform')}
      <div class="tot"><dt>Project total</dt><dd class="gt num">${money(q.total)}</dd></div>
      <div><dt>${c.payment.beginPct}% ${t(c, c.ui.paymentToBegin)}</dt><dd>${money(q.begin, 'always')}</dd></div><div><dt>${100 - c.payment.beginPct}% ${t(c, c.ui.paymentBeforeLaunch)}</dt><dd>${money(q.launch, 'always')}</dd></div></dl>
      <p class="fine">Separate: estimated yearly subscriptions${so ? ` and optional support (${L.fmt(L.toCents(so.price))} / ${esc(so.unit)})` : ' and optional ongoing support'}.</p>${q.pkg ? '' : '<p class="fine"><b>Choose a package before accepting.</b></p>'}</div>`;
  }
  function acceptance(c) {
    const a = c.acceptance, m = c.meta;
    return `<p class="lead">${esc(a.closing)}</p><div class="paper"><div class="ph"><div><span class="lab">${t(c, c.ui.preparedFor)} ${esc(m.client.name)}</span><b class="pt">${esc(m.client.business)}</b></div><span class="mut">${esc(m.title)} · ${t(c, c.ui.validFor)}</span></div>
      <div class="pbody"><div data-region="accsum"></div><div class="next"><h3 class="mini">${esc(a.nextTitle)}</h3><ol>${a.next.map(n => `<li>${t(c, n)}</li>`).join('')}</ol></div></div>
      <form id="sign" novalidate><div class="sg"><div class="fld"><label for="fN">Full name</label><input id="fN" type="text" autocomplete="name"></div><div class="fld"><label for="fE">Email</label><input id="fE" type="email" autocomplete="email"></div><div class="fld"><label for="fD">Date</label><input id="fD" type="date"></div><div class="fld"><label for="fS">Type your name to sign</label><input class="sig" id="fS" type="text" autocomplete="off"></div></div>
      <label class="agree"><input type="checkbox" id="fA"><span>${esc(a.agreement)}</span></label><div class="acts"><button class="btn" type="submit">Sign and accept</button><button class="btn o noprint" type="button" data-act="print">${ico('print', 16)} Download PDF</button></div><div class="status" id="fSt" role="status"></div></form></div>`;
  }

  /* ---- section registry: id -> body ---- */
  const SEC = {
    vision: { body: c => vision(c) },
    packages: { body: () => '<div data-region="pkgcards"></div>' },
    deliverables: { body: () => '<div data-region="cmp"></div><h3 class="subh">Your pages, laid out</h3><div data-region="maps"></div>' },
    platform: { body: () => '<div data-region="own"></div><div data-region="dom"></div>' },
    enhancements: { body: () => '<div data-region="ledger"></div>' },
    investment: { body: () => '<div data-region="invest"></div>' },
    timeline: { body: () => '<div data-region="timeline"></div>' },
    support: { body: () => '<div data-region="support"></div>' },
    terms: { body: c => terms(c) },
    acceptance: { body: c => acceptance(c) },
  };
  const REGIONS = {
    pkgcards: pkgCards, cmp: comparison, maps: sitemaps, own: ownership, dom: domains, ledger: catalog,
    invest: investment, timeline, support, accsum: accSummary,
  };
  const TONES = ['ts', 'ta', 'tp'];
  function page(c) {
    return L.visibleSections(c).map((s, i) => {
      const def = SEC[s.id]; if (!def) return '';
      const tone = s.id === 'enhancements' ? 'dk' : i === 0 ? 'tp' : i % 2 ? TONES[(i >> 1) % 3] : 'bg';
      return `<section class="sec tone-${tone}" id="${esc(s.id)}" data-sec="${esc(s.id)}" aria-labelledby="h-${esc(s.id)}"><div class="in">${head(s)}${def.body(c)}</div></section>`;
    }).join('');
  }

  root.NovaRender = { esc, T, t, ico, page, REGIONS, selOf, receipt, pl, V: {} };
})(window);
