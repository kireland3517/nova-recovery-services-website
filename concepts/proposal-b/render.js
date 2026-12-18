/* PRESENTATION ONLY. Every word and number comes from content.json via NovaLogic.
   All text is escaped; the only markup allowed in content is **bold** (see rich()).
   Each section has one function below. Look for "SECTION 0N" to find it. */
(function (root) {
  const L = root.NovaLogic;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pl = (c, n, w) => `${n} ${c.ui[w + (n === 1 ? 'One' : 'Many')] || w}`;
  /* uploaded images are stored by hash; the public Worker serves them from /asset/ */
  const src = v => String(v).replace(/^asset:/, '/asset/');
  const two = n => String(n).padStart(2, '0');

  /* ---- tokens: {{path}} resolved from content, plus a few computed values ---- */
  function lookup(obj, path) {
    return path.split('.').reduce((o, k) => {
      if (o == null) return o;
      if (Array.isArray(o)) return o.find(x => x.id === k) ?? o[k];
      return o[k];
    }, obj);
  }
  function computed(c) {
    const pk = c.packages, wk = pk.map(p => p.weeks);
    const min = Math.min(...wk), max = Math.max(...wk);
    return {
      packageCount: pk.length,
      fromPrice: L.fmt(Math.min(...pk.map(p => L.toCents(p.price)))),
      deliveryList: pk.map(p => `${p.name} ${pl(c, p.weeks, 'week')}`).join(', '),
      deliveryRange: min === max ? pl(c, min, 'week') : `${min} ${c.ui.rangeWord} ${pl(c, max, 'week')}`,
      delivery: Object.fromEntries(pk.map(p => [p.id, pl(c, p.weeks, 'week')])),
      pages: Object.fromEntries(pk.map(p => [p.id, p.pages.length])),
      row: Object.fromEntries(c.comparison.groups.flatMap(g => g.rows).map(r => [r.id, r.values])),
      payment: { launchPct: 100 - c.payment.beginPct },
    };
  }
  function T(c, str, ctx) {
    if (typeof str !== 'string') return str;
    const comp = computed(c);
    const fill = (x, depth) => x.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, p) => {
      let v = lookup(ctx || {}, p);
      if (v == null) v = lookup(comp, p);
      if (v == null) v = lookup(c, p);
      return v == null ? m : typeof v === 'string' && depth < 3 ? fill(v, depth + 1) : v;
    });
    return fill(str, 0);
  }
  const t = (c, s, ctx) => esc(T(c, s, ctx));
  const rich = (c, s, ctx) => esc(T(c, s, ctx)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

  /* ---- icons (inline SVG, 24 grid, currentColor) ---- */
  const P = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13 7l4 4"/>',
    school: '<path d="M2 9l10-5 10 5-10 5-10-5z"/><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5"/>',
    support: '<path d="M4 14v-2a8 8 0 0116 0v2"/><path d="M4 14h3v5H5a1 1 0 01-1-1v-4zM20 14h-3v5h2a1 1 0 001-1v-4z"/><path d="M17 19c0 1.5-2 2-5 2"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    print: '<path d="M7 9V3h10v6"/><path d="M7 17H4V9h16v8h-3"/><path d="M7 14h10v7H7z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  };
  const ico = (n, s = 20, w = 1.8) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[n] || ''}</svg>`;

  const rows = c => c.comparison.groups.flatMap(g => g.rows);
  const selOf = S => ({ pkg: S.pkg, addons: S.addons, pages: S.pages, domain: S.domain });
  const money = (v, m) => L.fmt(v, m);
  const TONES = ['sky', 'turquoise', 'cerulean'];

  /* value cell: true = check, false = dash, string = text. Always readable by screen readers. */
  const cellv = (c, v) => v === true ? `<span class="ok">${ico('checkc', 20, 1.8)}</span><span class="vh">${t(c, c.ui.includedSr)}</span>`
    : v === false ? `<span class="no" aria-hidden="true">&ndash;</span><span class="vh">${t(c, c.ui.notIncludedSr)}</span>`
    : `<span class="tx">${esc(T(c, v))}</span>`;

  /* ---- section chrome ---- */
  function head(sec) {
    return `<header class="sh${sec.desc ? ' has-d' : ''}"><div><span class="idx">${two(sec.no)} / ${esc(sec.title)}</span><h2 id="h-${esc(sec.id)}">${esc(sec.headline)}</h2></div>${sec.desc ? `<p class="sd">${esc(sec.desc)}</p>` : ''}</header>`;
  }
  const btn = (c, p, on, extra = '') => `<button type="button" class="btn ${on ? 'btn-primary' : 'btn-outline'}" data-act="pick" data-v="${esc(p.id)}" data-f="pk-${esc(p.id)}${extra}" aria-pressed="${on}">${on ? ico('check', 16, 2.4) + ' ' + t(c, c.ui.selected) + ' · ' + esc(p.name) : t(c, c.ui.choose, p)}</button>`;

  /* ============ SECTION 01  The Vision ============ */
  function vision(c, sec) {
    const i = c.intro, mt = c.meta, fg = i.figure, dg = i.diagram;
    const bar = `<div class="vbar"><div><span class="idx">${two(sec.no)} / ${esc(sec.title)}</span><span class="sep" aria-hidden="true">/</span><span class="lb">${esc(mt.client.business)}</span></div><span class="idx mut">${t(c, c.ui.preparedFor)} ${esc(mt.client.name)}</span></div>`;
    const principles = (i.principles || []).map(p => `<div class="pr ${esc(p.tone)}" data-k="${esc(p.id)}"><span class="idx">${t(c, p.title)}</span><span>${t(c, p.text)}</span></div>`).join('');
    const left = `<div class="c7 stack">
        <h1 id="h-${esc(sec.id)}">${esc(sec.headline)}</h1>
        <p class="hi">${esc(i.greeting)}</p>
        ${i.paragraphs.map(p => `<p class="lead" data-k="${esc(p.id)}">${rich(c, p.text)}</p>`).join('')}
        <blockquote class="nova"><span class="idx">${esc(i.symbolism.title)}</span><p>${esc(i.symbolism.text)}</p></blockquote>
        <div class="principles">${principles}</div>
      </div>`;
    const steps = dg.steps.map(s => `<div class="dr${s.tone === 'jade' ? ' jade' : ''}" data-k="${esc(s.id)}"><span class="lab">${esc(s.label)}</span><span class="idx">${t(c, s.tag)}</span></div>`).join('');
    const right = `<div class="c5 stack">
        <figure class="fig"><img src="${esc(src(fg.src))}" alt="${esc(fg.alt)}" width="1600" height="1000"><figcaption><span class="idx mut">${esc(fg.label)}</span><span>${esc(fg.caption)}</span></figcaption></figure>
        <div class="diagram sky"><span class="idx">${esc(dg.title)}</span>${steps}</div>
      </div>`;
    const duo = `<div class="duo"><div><h3 class="idx">${esc(i.audience.title)}</h3><ul class="sq">${i.audience.items.map(x => `<li data-k="${esc(x.id)}">${t(c, x.text)}</li>`).join('')}</ul></div>
      <div><h3 class="idx">${esc(i.purposes.title)}</h3><ul class="ticks">${i.purposes.items.map(x => `<li data-k="${esc(x.id)}">${ico('check', 18, 2.2)}<span>${t(c, x.text)}</span></li>`).join('')}</ul><p class="fine">${esc(i.purposes.aim)}</p></div></div>`;
    return `${bar}<div class="g12">${left}${right}</div>${duo}`;
  }

  /* ============ SECTION 02  Website Packages (ledger) ============ */
  function pkgRow(key, label, cells, cls = '') {
    return `<div class="pbr ${cls}" data-k="r-${key}"><div class="pbl">${label}</div>${cells}</div>`;
  }
  function packages(c, S) {
    const P2 = c.packages, n = P2.length;
    const cell = (p, inner, extra = '') => `<div class="pbc${p.recommended ? ' rec' : ''}${S.pkg === p.id ? ' on' : ''}${extra}" data-k="${esc(p.id)}" data-l="${esc(p.name)}">${inner}</div>`;
    const heads = P2.map((p, i) => cell(p, `<span class="pk-top">${p.recommended ? `<span class="badge">${t(c, c.ui.recommended)}</span>` : `<span class="idx mut">${t(c, c.ui.tierLabel)} ${two(i + 1)}</span>`}${S.pkg === p.id ? `<span class="chosen">${ico('check', 14, 2.6)} ${t(c, c.ui.selected)}</span>` : ''}</span><span class="pk-name">${esc(p.name)}</span><span class="pk-price num">${L.fmt(L.toCents(p.price))}</span>`, ' phd')).join('');
    const body = [
      pkgRow('structure', t(c, c.ui.structureLabel), P2.map(p => cell(p, `<span class="strong">${t(c, c.ui.pagesWebsite, { count: p.pages.length })}</span>`)).join('')),
      pkgRow('delivery', t(c, c.ui.deliveryLabel), P2.map(p => cell(p, `<span class="num">${esc(pl(c, p.weeks, 'week'))}</span>`)).join('')),
      pkgRow('focus', t(c, c.ui.focusLabel), P2.map(p => cell(p, `<span>${t(c, p.description)}</span>`)).join('')),
      pkgRow('highlights', t(c, c.ui.highlightsLabel), P2.map(p => cell(p, `<ul class="hl">${p.highlights.map(h => `<li data-k="${esc(h.id)}">${ico('check', 16, 2.2)}<span>${t(c, h.text)}</span></li>`).join('')}</ul>`)).join('')),
      pkgRow('select', t(c, c.ui.selectLabel), P2.map(p => cell(p, btn(c, p, S.pkg === p.id), '')).join(''), 'sel'),
    ].join('');
    return `<div class="pboard" style="--n:${n}" role="group" aria-label="${t(c, c.ui.packagesAria)}"><div class="pbr pbh" data-k="r-head"><div class="pbl"><span class="idx mut">${t(c, c.ui.comparisonLabel)}</span></div>${heads}</div>${body}</div>
      <p class="fine plinks"><a href="#deliverables" data-act="go" data-v="deliverables">${t(c, c.ui.compareLink)} ${ico('arrow', 14)}</a>${S.pkg ? ` <button type="button" class="lnk" data-act="clear">${t(c, c.ui.clear)}</button>` : ''}</p>`;
  }

  /* ============ SECTION 03  Scope & Deliverables ============ */
  function comparison(c, S) {
    const P2 = c.packages, cols = P2.length + 1;
    const th = P2.map(p => `<th scope="col" role="columnheader" data-k="${esc(p.id)}" class="${p.recommended ? 'rec' : ''}${S.pkg === p.id ? ' on' : ''}">${p.recommended ? `<span class="badge sm">${t(c, c.ui.recommended)}</span>` : ''}<span class="cn">${esc(p.name)}</span><span class="cp num">${L.fmt(L.toCents(p.price))}</span>${S.pkg === p.id ? `<span class="chosen">${ico('check', 12, 2.8)} ${t(c, c.ui.selected)}</span>` : ''}</th>`).join('');
    const body = c.comparison.groups.map(g => `<tr class="grp" role="row" data-k="${esc(g.id)}"><th colspan="${cols}" scope="colgroup" role="columnheader">${esc(g.title)}</th></tr>` +
      g.rows.map(r => `<tr role="row" data-k="${esc(r.id)}"><th scope="row" role="rowheader">${t(c, r.label)}</th>${P2.map(p => `<td role="cell" data-k="${esc(p.id)}" data-l="${esc(p.name)}" class="${p.recommended ? 'rec' : ''}${S.pkg === p.id ? ' on' : ''}">${cellv(c, r.values[p.id])}</td>`).join('')}</tr>`).join('')).join('');
    return `<div class="tw"><table class="cmp" role="table" style="--n:${P2.length}"><caption class="vh">${t(c, c.ui.tableCaption)}</caption><thead><tr role="row" data-k="head"><th scope="col" role="columnheader" class="c0"><span class="idx mut">${t(c, c.ui.deliverableHeading)}</span></th>${th}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="fine">${t(c, c.comparison.note)}</p>`;
  }
  function sitemaps(c, S) {
    return `<div class="sm-grid" style="--n:${c.packages.length}">${c.packages.map(p => `<div class="sm${p.recommended ? ' rec' : ''}${S.pkg === p.id ? ' on' : ''}" data-k="${esc(p.id)}"><div class="smh"><h4>${esc(p.name)}</h4><span class="idx mut">${esc(pl(c, p.pages.length, 'page'))}</span></div>
      <ol class="smt"><li class="root" data-k="${esc(p.pages[0].id)}">${t(c, p.pages[0].label)}</li>${p.pages.slice(1).map(pg => `<li data-k="${esc(pg.id)}">${t(c, pg.label)}</li>`).join('')}</ol></div>`).join('')}</div>`;
  }

  /* ============ SECTION 04  Platform & Ownership ============ */
  function platform(c) {
    const pf = c.platform;
    const pts = pf.points.map(x => `<div class="pt" data-k="${esc(x.id)}"><span class="ic">${ico(x.icon === 'edit' ? 'edit' : 'shield', 22, 1.7)}</span><div><h3 class="label">${esc(x.title)}</h3><p>${esc(x.text)}</p></div></div>`).join('');
    const nodes = pf.flow.map((n, i) => `<div class="nd${n.tone === 'jade' ? ' jade' : ''}" data-k="${esc(n.id)}"><span class="idx">${two(i + 1)}</span><b>${esc(n.title)}</b><span>${esc(n.text)}</span></div>`).join('');
    return `<div class="g12"><div class="c6 stack"><p class="lead">${esc(pf.summary)}</p>
        <p class="assume">${esc(pf.assumption)}</p>
        <div class="pts">${pts}</div></div>
      <div class="c6 diagram sky lg"><span class="idx">${esc(pf.flowTitle)}</span><div class="nds">${nodes}</div></div></div>
      <p class="fine">${esc(pf.growth)} <a href="#investment" data-act="go" data-v="investment">${t(c, c.ui.yearlyLink)}</a></p>`;
  }
  function domains(c, S) {
    const d = c.domains;
    const ok = d.options.map((o, i) => ({ o, i })).filter(x => x.o.status === 'available');
    const no = d.options.filter(o => o.status !== 'available');
    return `<div class="dom"><h3 class="idx">${esc(d.title)}</h3><div class="doms" role="radiogroup" aria-label="${esc(d.title)}">${ok.map(({ o, i }) => `<label class="dm${S.domain === i ? ' on' : ''}" data-k="${esc(o.id)}"><input type="radio" name="dom" value="${i}" data-act="dom" data-f="dm-${i}" ${S.domain === i ? 'checked' : ''}><span class="n">${esc(o.name)}</span><span class="s">${t(c, c.ui.available)}</span></label>`).join('')}</div>
      <p class="fine">${esc(d.note)} ${S.domain != null ? `<button type="button" class="lnk" data-act="dom-clear">${t(c, c.ui.clearDomain)}</button>` : ''}</p>
      ${no.length ? `<p class="fine taken">${no.map(o => `<span class="n" data-k="${esc(o.id)}">${esc(o.name)}</span>`).join(', ')}: ${t(c, c.ui.unavailable).toLowerCase()}.</p>` : ''}</div>`;
  }

  /* ============ SECTION 05  Optional Enhancements ============ */
  function catalog(c, S) {
    const q = L.quote(c, selOf(S)), pk = S.pkg && L.byId(c.packages, S.pkg);
    const num = i => `<span class="idx">${t(c, c.ui.enhancementLabel)} ${two(i + 1)}</span>`;
    const cards = c.enhancements.items.map((e, i) => {
      const tone = TONES[i % 3];
      if (e.kind === 'page') {
        const on = S.pages > 0;
        return `<div class="enh ${tone}${on ? ' on' : ''}" data-k="${esc(e.id)}"><label class="eh"><input type="checkbox" data-act="page" data-f="en-page" ${on ? 'checked' : ''}><span class="et">${num(i)}<h3>${esc(e.name)}</h3><span class="ep">${t(c, c.ui.from)} ${L.fmt(L.toCents(e.price))} ${t(c, c.ui.eachWord)}</span></span><span class="am num">${on ? L.fmt(L.toCents(e.price) * S.pages) : ''}</span></label>${on ? `<div class="step"><button type="button" data-act="pg-" aria-label="${t(c, c.ui.fewerPage)}">${ico('minus', 16, 2.2)}</button><output aria-live="polite">${S.pages}</output><button type="button" data-act="pg+" aria-label="${t(c, c.ui.morePage)}">${ico('plus', 16, 2.2)}</button></div>` : ''}</div>`;
      }
      if (e.priceType === 'quote') return `<div class="enh ${tone} quote" data-k="${esc(e.id)}"><div class="eh"><span class="et">${num(i)}<h3>${esc(e.name)}</h3><span class="ep">${t(c, e.detail)}</span></span><span class="am">${t(c, c.ui.customQuote)}</span></div></div>`;
      const inc = L.isIncluded(c, e, S.pkg), on = !!S.addons[e.id];
      return `<div class="enh ${tone}${inc ? ' inc' : on ? ' on' : ''}" data-k="${esc(e.id)}"><label class="eh"><input type="checkbox" data-act="add" data-v="${esc(e.id)}" data-f="en-${esc(e.id)}" ${inc || on ? 'checked' : ''} ${inc ? 'disabled' : ''}><span class="et">${num(i)}<h3>${esc(e.name)}</h3><span class="ep">${inc ? t(c, c.ui.alreadyIncluded, pk) : (e.priceType === 'from' ? t(c, c.ui.from) + ' ' : '') + L.fmt(L.toCents(e.price))}</span></span><span class="am num">${inc ? t(c, c.ui.included) : ''}</span></label></div>`;
    }).join('');
    const sp = c.support.ongoing;
    const sup = `<div class="ong"><div class="ongh"><span class="idx">${t(c, c.ui.optionalSupport)}</span><h3>${esc(sp.title)}</h3><p class="mut">${esc(sp.summary)} ${t(c, c.ui.pickSupport)}</p></div>
      <div class="ono" role="radiogroup" aria-label="${esc(sp.title)}">${sp.options.map(o => `<label class="enh sup${S.support === o.id ? ' on' : ''}" data-k="${esc(o.id)}"><input type="radio" name="sup" value="${esc(o.id)}" data-act="sup" data-f="sp-${esc(o.id)}" ${S.support === o.id ? 'checked' : ''}><span class="et"><b class="ep num">${L.fmt(L.toCents(o.price))} <small>/ ${esc(o.unit)}</small></b><span class="mut">${esc(o.note)}</span></span></label>`).join('')}</div>
      <p class="fine">${esc(sp.note)} ${t(c, c.ui.supportBilled)}. ${S.support ? `<button type="button" class="lnk" data-act="sup-clear">${t(c, c.ui.clearSupport)}</button>` : ''}</p></div>`;
    const strip = `<p class="yp"><span class="idx">${t(c, c.ui.yourPackage)}</span> <b>${pk ? esc(pk.name) + ' · ' + esc(pl(c, pk.pages.length, 'page')) : t(c, c.ui.noPackageSelected)}</b> <a href="#packages" data-act="go" data-v="packages">${t(c, pk ? c.ui.changeLink : c.ui.choosePackage)}</a></p>`;
    return `${strip}<div class="enhs">${cards}</div><p class="fine">${t(c, c.ui.enhancementsNote)}</p>${sup}${receipt(c, S, q)}`;
  }
  function receipt(c, S, q) {
    const so = S.support && c.support.ongoing.options.find(o => o.id === S.support);
    return `<aside class="rcpt" aria-live="polite" aria-label="${t(c, c.ui.yourSelection)}"><div class="rh"><span class="idx">${t(c, c.ui.yourChoice)}</span><b>${q.pkg ? esc(q.pkg.name) : t(c, c.ui.noPackageYet)}</b></div>
      <dl><div><dt>${t(c, c.ui.websiteLabel)}</dt><dd class="num">${q.pkg ? money(q.web) : '&ndash;'}</dd></div><div><dt>${t(c, c.ui.enhancementsLabel)}${q.lines.length ? ' (' + q.lines.length + ')' : ''}</dt><dd class="num">${money(q.add)}</dd></div>
      <div class="tt"><dt>${t(c, c.ui.totalLabel)}</dt><dd class="num">${money(q.total)}</dd></div></dl>
      <p class="fine">${so ? esc(c.support.ongoing.title) + ': ' + L.fmt(L.toCents(so.price)) + ' / ' + esc(so.unit) + '. ' + t(c, c.ui.supportBilled) + '. ' : ''}${S.domain != null ? t(c, c.ui.webAddress) + ': ' + esc(c.domains.options[S.domain].name) + '. ' : ''}${q.included.length ? t(c, c.ui.includedNotCharged) + ': ' + q.included.length + '. ' : ''}<a href="#investment" data-act="go" data-v="investment">${t(c, c.ui.breakdownLink)}</a></p></aside>`;
  }

  /* ============ SECTION 06  Your Investment ============ */
  function operatingTable(c) {
    const o = c.operating, tot = L.operating(c);
    const cell = v => typeof v === 'number' ? L.fmt(L.toCents(v)) : esc(v.text);
    return `<table class="yt"><caption class="vh">${t(c, o.title)}</caption><thead><tr data-k="head"><th scope="col"><span class="vh">${t(c, c.ui.itemHeading)}</span></th><th scope="col">${t(c, c.ui.firstYearHeading)}</th><th scope="col">${t(c, c.ui.afterHeading)}</th></tr></thead><tbody>
      ${o.items.map(i => `<tr data-k="${esc(i.id)}"><th scope="row">${t(c, i.label)}</th><td class="num">${cell(i.first)}</td><td class="num">${cell(i.following)}</td></tr>`).join('')}
      <tr class="t" data-k="total"><th scope="row">${t(c, c.ui.estimatedTotal)}</th><td class="num">${L.fmt(tot.first)}</td><td class="num">${L.fmt(tot.following)}</td></tr></tbody></table><p class="fine">${esc(o.footnote)}</p>`;
  }
  function investment(c, S) {
    const q = L.quote(c, selOf(S)), pct = c.payment.beginPct, pk = q.pkg && L.byId(c.packages, q.pkg.id);
    const seg = `<div class="seg" role="group" aria-label="${t(c, c.ui.investSwitch)}">${c.packages.map(p => `<button type="button" data-act="pick" data-v="${esc(p.id)}" data-k="${esc(p.id)}" data-f="iv-${esc(p.id)}" aria-pressed="${S.pkg === p.id}">${esc(p.name)}</button>`).join('')}</div>`;
    let main;
    if (!pk) main = `<div class="card inv"><p class="empty"><b>${t(c, c.ui.nothingYet)}</b></p></div>`;
    else {
      const li = (a, b, cls = '', k = '') => `<li class="${cls}" data-k="${esc(k)}"><span>${a}</span><b class="num">${b}</b></li>`;
      const enh = q.lines.map(l => li(esc(l.name) + (l.from ? ' ' + t(c, c.ui.fromSuffix) : ''), money(l.cents), '', l.id))
        .concat(q.included.map(l => li(esc(l.name) + t(c, c.ui.includedSuffix), '$0', 'mut', l.id)))
        .concat(q.quoted.map(l => li(esc(l.name) + t(c, c.ui.quotedSuffix), '&ndash;', 'mut', l.id)));
      if (!enh.length) enh.push(li(t(c, c.ui.noneSelected) + ` <a class="e" href="#enhancements" data-act="go" data-v="enhancements">${t(c, c.ui.editLink)}</a>`, '$0', 'mut', 'none'));
      main = `<div class="card inv">
        <div class="invtop"><div><span class="idx mut">${esc(pk.name)} · ${t(c, c.ui.pagesWebsite, { count: pk.pages.length })}</span><span class="big num">${money(q.total)}</span><span class="fine">${t(c, c.ui.investTotal)}</span></div>
          <div class="r"><span class="idx c">${t(c, c.ui.deliveryTitle)}</span><span class="title">${esc(pl(c, pk.weeks, 'week'))}</span></div></div>
        <div class="ledger"><h3 class="idx mut">${t(c, c.ui.investPackage)}</h3><ul>${li(esc(pk.name) + ` ${t(c, c.ui.packageWord)} <a class="e" href="#packages" data-act="go" data-v="packages">${t(c, c.ui.editLink)}</a>`, money(q.web), '', 'package')}</ul>
          <h3 class="idx mut">${t(c, c.ui.investEnh)}</h3><ul>${enh.join('')}</ul>
          <div class="tl"><span>${t(c, c.ui.investTotal)}</span><b class="num">${money(q.total)}</b></div>${q.estimate ? `<p class="fine">${t(c, c.ui.fromNote)}</p>` : ''}</div>
        <div class="pay"><div class="payh"><span class="idx mut">${t(c, c.ui.scheduleLabel)} · ${pct} / ${100 - pct} ${t(c, c.ui.splitWord)}</span></div>
          <div class="pbar" aria-hidden="true"><i style="flex:${pct}"></i><i style="flex:${100 - pct}"></i></div>
          <div class="pcols"><div class="pcol t"><span class="idx">${pct}% ${t(c, c.ui.paymentToBegin)}</span><b class="num">${money(q.begin, 'always')}</b><span class="mut">${t(c, c.ui.payBeginNote)}</span></div>
            <div class="pcol c"><span class="idx">${100 - pct}% ${t(c, c.ui.paymentBeforeLaunch)}</span><b class="num">${money(q.launch, 'always')}</b><span class="mut">${t(c, c.ui.payLaunchNote)}</span></div></div></div></div>`;
    }
    const o = L.operating(c);
    const side = `<div class="card acct"><span class="idx">${t(c, c.ui.accountKicker)}</span><h3>${t(c, c.ui.accountTitle)}</h3><p class="mut">${t(c, c.ui.accountText)}</p>
      <div class="yearly"><h4 class="idx mut">${t(c, c.ui.yearlyTitle)}</h4><p class="tag">${t(c, c.ui.yearlyTag)}</p>${operatingTable(c)}</div>
      ${pk ? `<div class="fyl"><div><b>${t(c, c.ui.firstYear)}</b><span class="mut">${t(c, c.ui.firstYearNote)}</span></div><b class="num">${money(q.firstYear)}</b></div>` : ''}</div>`;
    return `<div class="segwrap">${seg}</div><div class="g12">${`<div class="c7">${main}</div>`}<div class="c5">${side}</div></div>`;
  }

  /* ============ SECTION 07  Project Timeline ============ */
  function timeline(c, S) {
    const max = Math.max(...c.packages.map(p => p.weeks)), st = c.timeline.steps, pk = S.pkg && L.byId(c.packages, S.pkg);
    const badge = pk ? t(c, c.ui.timelineBadge, { weeks: pl(c, pk.weeks, 'week'), name: pk.name }) : t(c, c.ui.timelineBadgeNone, { range: computed(c).deliveryRange });
    const who = s => s.owner === 'you' ? t(c, c.ui.youLabel) : esc(c.meta.author.name);
    const tone = ['sky', 'cerulean', 'turquoise', 'jade'];
    const phases = st.map((s, i) => `<li class="ph ${tone[i % 4]}" data-k="${esc(s.id)}"><span class="idx">${t(c, c.ui.phaseLabel)} ${two(i + 1)} · ${who(s)}</span><h3>${t(c, s.title)}</h3><p>${t(c, s.text)}</p></li>`).join('');
    const axis = Array.from({ length: max }, (_, i) => `<span>${t(c, c.ui.weekLabel)} ${i + 1}</span>`).join('');
    const trk = c.packages.map(p => `<div class="trk${S.pkg === p.id ? ' on' : ''}" data-k="${esc(p.id)}"><span class="nm">${esc(p.name)}</span><div class="lane" style="--n:${max}"><div class="fill" style="width:${p.weeks / max * 100}%">${esc(pl(c, p.weeks, 'week'))}</div></div></div>`).join('');
    return `<p class="tbadge"><span class="idx">${badge}</span></p><ol class="phs">${phases}</ol>
      <div class="card lanes"><h3 class="idx mut">${t(c, c.ui.estimatedDelivery)}</h3><div class="axis" style="--n:${max}"><span></span>${axis}</div>${trk}<p class="fine">${t(c, c.timeline.note)}</p></div>`;
  }

  /* ============ SECTION 08  After Launch ============ */
  function support(c, S) {
    const s = c.support, upd = rows(c).find(r => r.id === s.content.rowId), og = s.ongoing;
    const li = a => a.map(x => `<li data-k="${esc(x.id)}">${ico('check', 16, 2.2)}<span>${t(c, x.text)}</span></li>`).join('');
    const opts = og.options.map(o => `${L.fmt(L.toCents(o.price))} ${t(c, c.ui.perWord)} ${esc(o.unit)} (${esc(o.note.toLowerCase())})`).join(t(c, c.ui.orWord));
    return `<div class="g3">
      <div class="card sc" data-k="technical"><span class="ic cer">${ico('support', 26, 1.6)}</span><h3>${esc(s.technical.title)}</h3><span class="big2 num">${esc(s.technical.days)} ${t(c, c.ui.daysWord)}</span><p class="mut">${esc(s.technical.summary)}</p><ul class="hl">${li(s.technical.items)}</ul><p class="fine">${esc(s.technical.note)}</p></div>
      <div class="card sc" data-k="content"><span class="ic tq">${ico('edit', 26, 1.6)}</span><h3>${esc(s.content.title)}</h3><p class="mut">${esc(s.content.summary)}</p><div class="hrs">${c.packages.map(p => `<div class="${S.pkg === p.id ? 'on' : ''}" data-k="${esc(p.id)}"><span>${esc(p.name)}</span><b>${upd ? esc(T(c, upd.values[p.id])) : ''}</b></div>`).join('')}</div><ul class="hl">${li(s.content.items)}</ul></div>
      <div class="card sc" data-k="ongoing"><span class="ic jd">${ico('trend', 26, 1.6)}</span><h3>${esc(og.title)}</h3><p class="mut">${esc(og.summary)} ${opts}.</p><p class="fine">${esc(og.note)}</p><p class="fine"><a href="#enhancements" data-act="go" data-v="enhancements">${t(c, c.ui.supportPointer)}</a></p></div></div>`;
  }

  /* ============ SECTION 09  Project Terms ============ */
  function terms(c) {
    return `<div class="terms">${c.terms.map((x, i) => `<div class="tm" data-k="${esc(x.id)}"><h3 class="idx">${two(i + 1)} · ${esc(x.title)}</h3><p>${t(c, x.text)}</p></div>`).join('')}</div>`;
  }

  /* ============ SECTION 10  Acceptance ============ */
  function accSummary(c, S) {
    const q = L.quote(c, selOf(S)), so = S.support && c.support.ongoing.options.find(o => o.id === S.support);
    const row = (k, l, v, sec) => `<div data-k="${k}"><dt>${t(c, l)}</dt><dd>${v}${sec ? ` <a class="e" href="#${sec}" data-act="go" data-v="${sec}">${t(c, c.ui.editLink)}</a>` : ''}</dd></div>`;
    return `<span class="idx">${t(c, c.ui.reviewTitle)}</span>
      <div class="sumtop"><span class="label">${q.pkg ? esc(q.pkg.name) + ' · ' + t(c, c.ui.pagesWebsite, { count: L.byId(c.packages, q.pkg.id).pages.length }) : t(c, c.ui.noPackageChosen)}</span><span class="big num">${q.pkg ? money(q.total) : '&ndash;'}</span>${q.pkg ? `<span class="mut num">${c.payment.beginPct}% ${t(c, c.ui.paymentToBegin)} (${money(q.begin, 'always')}) · ${100 - c.payment.beginPct}% ${t(c, c.ui.paymentBeforeLaunch)} (${money(q.launch, 'always')})</span>` : `<p class="fine"><b>${t(c, c.ui.chooseBefore)}</b></p>`}</div>
      <dl>${row('package', c.ui.packageRow, q.pkg ? esc(q.pkg.name) + ' ' + money(q.web) : t(c, c.ui.noneChosen), 'packages')}
      ${row('enhancements', c.ui.enhancementsLabel, q.lines.length ? q.lines.map(l => esc(l.name) + ' ' + money(l.cents)).join(', ') : t(c, c.ui.noneWord), 'enhancements')}
      ${q.included.length ? row('included', c.ui.includedRow, q.included.map(i => esc(i.name)).join(', ')) : ''}
      ${row('domain', c.ui.webAddress, S.domain != null ? esc(c.domains.options[S.domain].name) : t(c, c.ui.noPreference), 'platform')}</dl>
      <p class="fine">${t(c, c.ui.platformLabel)} <b>${esc(c.meta.platformName)}</b> ${t(c, c.ui.platformNote)} ${t(c, c.ui.separateCosts)} ${so ? `${t(c, c.ui.andSupportChosen)} (${L.fmt(L.toCents(so.price))} / ${esc(so.unit)})` : t(c, c.ui.andSupport)}.</p>`;
  }
  function acceptance(c) {
    const a = c.acceptance;
    return `<p class="lead">${esc(a.closing)} <span class="sg2">${esc(c.intro.signoff)}</span></p>
      <div class="card acc"><div class="accl"><div data-region="accsum"></div><div class="next"><h3 class="idx">${esc(a.nextTitle)}</h3><ol>${a.next.map(n => `<li data-k="${esc(n.id)}">${t(c, n.text)}</li>`).join('')}</ol></div></div>
      <form id="sign" class="accf" novalidate>
        <div class="two"><label class="fld" data-k="name"><span>${t(c, c.ui.nameLabel)}</span><input id="fN" type="text" autocomplete="name" placeholder="${t(c, c.ui.namePlaceholder)}" required></label>
        <label class="fld" data-k="email"><span>${t(c, c.ui.emailLabel)}</span><input id="fE" type="email" autocomplete="email" placeholder="${t(c, c.ui.emailPlaceholder)}" required></label></div>
        <div class="two"><label class="fld" data-k="date"><span>${t(c, c.ui.dateLabel)}</span><input id="fD" type="date" required></label>
        <label class="fld" data-k="signature"><span>${t(c, c.ui.signLabel)}</span><input id="fS" class="sigin" type="text" autocomplete="off" required></label></div>
        <label class="agree"><input type="checkbox" id="fA"><span>${esc(a.agreement)}</span></label>
        <p class="fine noprint" data-k="signpending"><b>${t(c, c.ui.signPending)}</b></p>
        <div class="acts"><button class="btn btn-primary lg" type="submit">${t(c, c.ui.signButton)}</button><button class="btn btn-outline noprint" type="button" data-act="print">${ico('print', 16)} ${t(c, c.ui.printButton)}</button></div>
        <div class="status" id="fSt" role="status" aria-live="polite"></div></form></div>`;
  }

  /* ---- section registry: id -> body. Regions re-render when the client's choices change. ---- */
  const SEC = {
    vision: { body: vision, own: true },
    packages: { body: () => '<div data-region="packages"></div>' },
    deliverables: { body: c => `<div data-region="cmp"></div><h3 class="subh">${t(c, c.ui.sitemapHeading)}</h3><div data-region="maps"></div>` },
    platform: { body: c => platform(c) + '<div data-region="dom"></div>' },
    enhancements: { body: () => '<div data-region="ledger"></div>' },
    investment: { body: () => '<div data-region="invest"></div>' },
    timeline: { body: () => '<div data-region="timeline"></div>' },
    support: { body: () => '<div data-region="support"></div>' },
    terms: { body: c => terms(c) },
    acceptance: { body: c => acceptance(c) },
  };
  const REGIONS = { packages, cmp: comparison, maps: sitemaps, dom: domains, ledger: catalog, invest: investment, timeline, support, accsum: accSummary };

  /* ---- blocks you add to a section: text, picture, button, divider ---- */
  const LINK = /^(#[a-z-]+|https:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+)$/i;
  function block(c, b) {
    const at = `data-k="${esc(b.id)}" data-block="${esc(b.type)}"`;
    if (b.type === 'text') return `<div class="blk-text blk" ${at}><p>${rich(c, b.text)}</p></div>`;
    if (b.type === 'image') return `<figure class="blk-img blk" ${at}><img src="${esc(src(b.src || 'images/placeholder-photo.svg'))}" alt="${t(c, b.alt)}">${b.caption ? `<figcaption>${t(c, b.caption)}</figcaption>` : ''}</figure>`;
    if (b.type === 'button') {
      const to = LINK.test(b.link) ? b.link : '#';
      const go = to.length > 1 && to[0] === '#' ? ` data-act="go" data-v="${esc(to.slice(1))}"` : ' rel="noopener noreferrer"';
      return `<div class="blk-btn blk" ${at}><a class="btn btn-primary" href="${esc(to)}"${go}>${t(c, b.label)}</a></div>`;
    }
    return b.type === 'divider' ? `<hr class="blk-div blk" ${at}>` : '';
  }

  function page(c) {
    return L.visibleSections(c).map(s => {
      const def = SEC[s.id]; if (!def) return '';
      const inner = def.own ? def.body(c, s) : head(s) + def.body(c, s);
      return `<section class="sec" id="${esc(s.id)}" data-sec="${esc(s.id)}" aria-labelledby="h-${esc(s.id)}">${inner}${(s.blocks || []).map(b => block(c, b)).join('')}</section>`;
    }).join('');
  }

  root.NovaRender = { esc, T, t, ico, page, REGIONS, selOf, pl, computed, lookup };
})(typeof window !== 'undefined' ? window : globalThis);
