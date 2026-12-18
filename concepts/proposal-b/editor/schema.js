/* Shared content and style rules: pure functions, no DOM.
   The editor uses them now; the private Worker would run the same file before saving or publishing. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../logic.js'));
  else root.NovaSchema = factory(root.NovaLogic);
})(typeof self !== 'undefined' ? self : this, function (L) {
  const FONTS = { Urbanist: 'var(--font-display)', Figtree: 'var(--font-body)', 'IBM Plex Mono': 'var(--font-mono)' };
  const SHADOWS = { none: 'none', soft: '0 2px 8px rgba(40,46,78,.10)', raised: '0 8px 24px rgba(40,46,78,.16)' };
  const LOCKED_SECTIONS = ['investment', 'acceptance'];
  const REQUIRED_TERMS = ['payment', 'scope', 'ownership', 'privacy', 'validity'];
  const BREAKPOINTS = { all: '', tablet: '(max-width:1023px)', mobile: '(max-width:767px)' };

  /* a layer is a screen size, optionally with a pointer or current-page state */
  const STATES = ['', 'hover', 'current'];
  const LAYERS = Object.keys(BREAKPOINTS).flatMap(bp => STATES.map(st => (st ? bp + ':' + st : bp)));
  /* text settings also reach the things inside a container */
  const INHERIT = new Set(['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color', 'textAlign']);
  /* these must not wipe out the highlight on the current navigation item */
  const STATEFUL = new Set(['color', 'background', 'borderColor', 'fontWeight']);
  /* '*name' styles every element of that kind; anything else is one element's permanent id */
  const KEY_RE = /^\*?[\w\-.:>()\/@ ]+$/;
  const hex = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : null);
  const num = (min, max, unit = 'px') => v => ((typeof v === 'number' || (typeof v === 'string' && v !== '')) && Number.isFinite(+v) && +v >= min && +v <= max ? +v + unit : null);
  const oneOf = (...a) => v => (a.includes(v) ? v : null);

  /* Every style an element may override. Anything not listed here is dropped. */
  const PROPS = {
    fontFamily: ['font-family', v => (Object.hasOwn(FONTS, v) ? FONTS[v] : null)],
    fontSize: ['font-size', num(10, 120)],
    fontWeight: ['font-weight', oneOf('300', '400', '500', '600', '700')],
    lineHeight: ['line-height', num(0.8, 2.4, '')],
    letterSpacing: ['letter-spacing', num(-4, 8)],
    textAlign: ['text-align', oneOf('left', 'center', 'right')],
    color: ['color', hex],
    background: ['background-color', hex],
    borderColor: ['border-color', hex],
    borderWidth: ['border-width', num(0, 12)],
    radius: ['border-radius', num(0, 32)],
    shadow: ['box-shadow', v => (Object.hasOwn(SHADOWS, v) ? SHADOWS[v] : null)],
    opacity: ['opacity', num(0.2, 1, '')],
    widthMode: ['width', v => ({ auto: 'auto', fill: '100%' })[v] || null],
    width: ['width', num(40, 1400)],
    maxWidth: ['max-width', num(80, 1400)],
    padY: ['padding-block', num(0, 160)],
    padX: ['padding-inline', num(0, 160)],
    marginY: ['margin-block', num(0, 160)],
    marginX: ['margin-inline', num(0, 160)],
    gap: ['gap', num(0, 96)],
    align: ['align-items', oneOf('flex-start', 'center', 'flex-end', 'stretch')],
    justify: ['justify-content', oneOf('flex-start', 'center', 'flex-end', 'space-between')],
    selfAlign: ['align-self', oneOf('flex-start', 'center', 'flex-end', 'stretch')],
    direction: ['flex-direction', oneOf('row', 'column')],
    columns: ['grid-template-columns', v => {
      const p = String(v).split(':').map(Number);
      return p.length >= 2 && p.length <= 4 && p.every(n => n >= 1 && n <= 12) ? p.map(n => `minmax(0,${n}fr)`).join(' ') : null;
    }],
    fit: ['object-fit', oneOf('cover', 'contain')],
    position: ['object-position', oneOf('center', 'top', 'bottom', 'left', 'right')],
    ratio: ['aspect-ratio', oneOf('16/10', '4/3', '1/1', '3/4', '21/9')],
    height: ['min-height', num(0, 900)],
    hidden: ['display', v => (v === true ? 'none' : null)],
  };

  /* Global design settings: each maps to one variable in tokens.css. */
  const TOKENS = {
    'Color palette': [['--deep-slate-ink', 'Headings', 'color'], ['--deep-slate', 'Body text', 'color'], ['--cerulean', 'Links and labels', 'color'], ['--turquoise-deep', 'Button fill', 'color'], ['--turquoise-tint', 'Button text and tint', 'color'], ['--turquoise', 'Accent bars', 'color'], ['--linen', 'Page background', 'color'], ['--border-hairline', 'Borders', 'color']],
    'Type styles': [['--display-lg', 'Page headline', 'type'], ['--headline-lg', 'Section headline', 'type'], ['--headline-md', 'Subheading', 'type'], ['--title-lg', 'Card title', 'type'], ['--body-lg', 'Lead text', 'type'], ['--body-md', 'Body text', 'type']],
    'Navigation': [['--bw-accent', 'Current-item marker', 0, 8]],
    'Spacing': [['--g-sm', 'Small', 0, 32], ['--g-md', 'Medium', 4, 48], ['--g-lg', 'Large', 8, 64], ['--g-xl', 'Extra large', 12, 96]],
    'Borders and corners': [['--bw', 'Border width', 0, 4], ['--r-sm', 'Button corners', 0, 16], ['--r', 'Other corners', 0, 16]],
  };
  /* Page Layout: a length is a number (pixels), 'Npx' or 'N%'. Leaving one unset means automatic. */
  const LAYOUT = [
    ['--layout-mode', 'Layout', 'choice', [['constrained', 'Constrained width'], ['full', 'Full width']]],
    ['--content-width', 'Main content width', 'len', { px: [320, 2400], '%': [30, 100] }],
    ['--content', 'Maximum content width', 'len', { px: [640, 2400], '%': [40, 100] }],
    ['--content-align', 'Content alignment', 'choice', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']]],
    ['--page-margin-left', 'Left page margin', 'len', { px: [0, 200], '%': [0, 15] }],
    ['--page-margin-right', 'Right page margin', 'len', { px: [0, 200], '%': [0, 15] }],
    ['--sec-px', 'Section padding, sides', 'len', { px: [0, 160], '%': [0, 10] }],
    ['--sec-py', 'Section padding, top and bottom', 'len', { px: [0, 160], '%': [0, 10] }],
    ['--section', 'Section spacing', 'len', { px: [0, 200], '%': [0, 10] }],
    ['--rail', 'Navigation width', 'len', { px: [200, 480], '%': [12, 35] }],
    ['--nav-gap', 'Gap between navigation and content', 'len', { px: [0, 200], '%': [0, 15] }],
  ];
  /* settings saved by the first release that the panel no longer shows */
  const OLD_TOKENS = [['--page-margin', 'Page side margin', 0, 96]];
  const TYPE_DEFAULTS = {
    '--display-lg': [300, 52, 56, 'Urbanist'], '--headline-lg': [400, 36, 42, 'Urbanist'], '--headline-md': [500, 24, 30, 'Urbanist'],
    '--title-lg': [600, 20, 26, 'Urbanist'], '--body-lg': [400, 17, 27, 'Figtree'], '--body-md': [400, 15, 24, 'Figtree'],
  };

  function tokenCss(name, value) {
    const def = [...Object.values(TOKENS).flat(), ...LAYOUT, ...OLD_TOKENS].find(t => t[0] === name);
    if (!def) return null;
    if (def[2] === 'choice') return def[3].some(o => o[0] === value) ? value : null;
    if (def[2] === 'len') {
      const m = typeof value === 'number' ? [0, value, 'px'] : typeof value === 'string' && value.match(/^(\d{1,4}(?:\.\d{1,2})?)(px|%)$/);
      return m ? num(def[3][m[2]][0], def[3][m[2]][1], m[2])(m[1]) : null;
    }
    if (def[2] === 'color') return hex(value);
    if (def[2] === 'type') {
      if (!Array.isArray(value) || value.slice(0, 3).some(n => typeof n !== 'number')) return null;
      const [w, s, lh, fam] = value;
      return PROPS.fontWeight[1](String(w)) && PROPS.fontSize[1](s) && s <= lh * 1.25 && num(10, 160)(lh) && FONTS[fam]
        ? `${w} ${+s}px/${+lh}px ${FONTS[fam]}` : null;
    }
    return num(def[2], def[3])(value);
  }

  /* styles = { global:{token:value}, elements:{key:{layer:{prop:value}}}, order:{parentId:[childIds]} } -> safe CSS */
  function styleCss(styles) {
    const root = Object.entries(styles.global || {}).map(([k, v]) => [k, tokenCss(k, v)]).filter(x => x[1] != null && x[0] !== '--content-align' && x[0] !== '--layout-mode');
    const align = tokenCss('--content-align', styles.global?.['--content-align']);
    if (align) root.push(['--content-ml', align === 'left' ? '0' : 'auto'], ['--content-mr', align === 'right' ? '0' : 'auto']);
    /* last, so full width wins over any saved widths without deleting them */
    if (styles.global?.['--layout-mode'] === 'full') root.push(['--content', 'none'], ['--content-width', '100%']);
    let out = root.length ? `:root{${root.map(([k, v]) => `${k}:${v}`).join(';')}}` : '';
    const entries = Object.entries(styles.elements || {}).filter(([k]) => KEY_RE.test(k)).sort((a, b) => (b[0][0] === '*') - (a[0][0] === '*'));
    const target = k => (k[0] === '*' ? `[data-kind="${k.slice(1)}"]` : `[data-el="${k}"]`);
    for (const bp of Object.keys(BREAKPOINTS)) {
      const inherited = [], own = [], states = [];
      for (const [key, layers] of entries) {
        const sel = target(key);
        for (const st of STATES) {
          const props = layers[st ? bp + ':' + st : bp]; if (!props) continue;
          const decl = [], calm = [], text = [], textCalm = [], guarded = [];
          let collapse = false;
          for (const [p, v] of Object.entries(props)) {
            const def = Object.hasOwn(PROPS, p) && PROPS[p]; if (!def) continue;
            const css = def[1](v); if (css == null) continue;
            const line = `${def[0]}:${css}!important`, quiet = !st && STATEFUL.has(p);
            if (INHERIT.has(p)) (quiet ? textCalm : text).push(line);
            /* side-by-side layouts set for all sizes still collapse on phones */
            if (bp === 'all' && (p === 'columns' || (p === 'direction' && v === 'row'))) guarded.push(line);
            else (quiet ? calm : decl).push(line);
            if (p === 'width') decl.push('max-width:100%!important');
            if (p === 'borderWidth') decl.push('border-style:solid!important');
            if (p === 'direction' && v === 'row') decl.push('flex-wrap:wrap!important', 'display:flex!important');
            if (p === 'direction' && v === 'column') { decl.push('grid-template-columns:minmax(0,1fr)!important'); collapse = true; }
            if (p === 'columns') { guarded.push('display:grid!important'); collapse = true; }
          }
          const rule = (s, d) => (d.length ? `${s}{${d.join(';')}}` : '');
          if (st) {
            const on = st === 'hover' ? ':hover' : '[aria-current]';
            states.push(rule(`${sel}${on},${sel}${on} :where(*)`, [...text, ...textCalm]) + rule(sel + on, [...decl, ...calm].filter(l => !text.includes(l))));
            continue;
          }
          inherited.push(rule(`${sel} :where(*)`, text) + rule(`${sel} :where(*:not([aria-current],[aria-current] *))`, textCalm));
          own.push(rule(sel, decl) + rule(`${sel}:where(:not([aria-current]))`, calm));
          const kids = collapse ? `${sel}>*{grid-column:auto!important}` : '';
          if (guarded.length) own.push(`@media(min-width:768px){${rule(sel, guarded)}${kids}}`);
          else if (kids) own.push(kids);
        }
      }
      const block = inherited.join('') + own.join('') + states.join('');
      if (block) out += BREAKPOINTS[bp] ? `@media${BREAKPOINTS[bp]}{${block}}` : block;
    }
    return out;
  }

  /* Keeps only settings on the allow-list. Run on anything that did not come from the controls (imports, stored drafts). */
  function cleanStyles(s) {
    const entries = o => (o && typeof o === 'object' ? Object.entries(o) : []);
    const global = Object.fromEntries(entries(s && s.global).filter(([k, v]) => tokenCss(k, v) != null));
    const elements = {}, order = {};
    for (const [key, layers] of entries(s && s.elements)) {
      if (!KEY_RE.test(key)) continue;
      for (const layer of LAYERS) {
        const ok = entries(layers && layers[layer]).filter(([p, v]) => Object.hasOwn(PROPS, p) && PROPS[p][1](v) != null);
        if (ok.length) (elements[key] || (elements[key] = {}))[layer] = Object.fromEntries(ok);
      }
    }
    for (const [key, list] of entries(s && s.order)) if (KEY_RE.test(key) && Array.isArray(list)) order[key] = list.filter(k => typeof k === 'string' && KEY_RE.test(k)).slice(0, 80);
    return { global, elements, order };
  }

  const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

  /* shipped files, or uploads named by the hash of their bytes */
  const imageSrc = s => /^images\/[\w-]+\.(svg|png|jpe?g|webp)$/.test(s) || /^asset:[0-9a-f]{64}$/.test(s);

  /* added blocks */
  const BLOCK_TYPES = ['text', 'image', 'button', 'divider'];
  const LINK = /^(#[a-z-]+|https:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+)$/i;
  /* a link that names a protocol other than https or mailto is refused even in a draft */
  const unsafeLink = v => { const m = String(v || '').replace(/[\u0000-\u0020]/g, '').match(/^([a-z][a-z0-9+.-]*):/i); return !!m && !/^(https|mailto)$/i.test(m[1]); };
  function blockErrors(c) {
    const errors = [], seen = new Set();
    for (const s of c.sections) {
      if (s.blocks === undefined) continue;
      if (!Array.isArray(s.blocks) || s.blocks.length > 30) return ['A section has too many blocks or a damaged block list.'];
      for (const b of s.blocks) {
        const where = `${s.title || s.id}: the ${b && b.type} block`;
        if (!b || typeof b !== 'object' || !BLOCK_TYPES.includes(b.type) || !/^blk-[\w-]+$/.test(b.id) || seen.has(b.id)) { errors.push('A block is damaged and cannot be saved.'); continue; }
        seen.add(b.id);
        if (['text', 'label', 'link', 'alt', 'caption', 'src'].some(k => b[k] !== undefined && typeof b[k] !== 'string')) errors.push('A block is damaged and cannot be saved.');
        else if (b.type === 'text' && !b.text.trim()) errors.push(`${where} is empty.`);
        else if (b.type === 'image' && !imageSrc(b.src)) errors.push(`${where} must be a PNG, JPEG or WebP image.`);
        else if (b.type === 'image' && !String(b.alt || '').trim()) errors.push(`${where} needs a description for screen readers.`);
        else if (b.type === 'button' && unsafeLink(b.link)) errors.push(`${where} has a kind of link that is not allowed.`);
        else if (b.type === 'button' && !String(b.label || '').trim()) errors.push(`${where} has no label.`);
        else if (b.type === 'button' && !LINK.test(b.link || '')) errors.push(`${where} needs a section, an https:// address or a mailto: address.`);
      }
    }
    return errors;
  }

  /* Returns [errors, warnings]. Errors block publishing. */
  function validate(c, styles) {
    const errors = [], warnings = [];
    const badKey = o => o && typeof o === 'object' && Object.entries(o).some(([k, v]) => !/^[\w-]+$/.test(k) || (k === 'id' && !/^[\w-]+$/.test(String(v))) || badKey(v));
    if (badKey(c)) return [['The content contains names that are not allowed.'], []];
    if (JSON.stringify(c ?? null).length > 400000) return [['The content is too large.'], []];
    const need = (v, what) => { if (!String(v ?? '').trim()) errors.push(`${what} is empty.`); };
    try {
      if (!c.packages.length) errors.push('At least one package is required.');
      c.packages.forEach(p => {
        need(p.name, 'A package name');
        if (!(typeof p.price === 'number' && p.price >= 0 && p.price <= 1e6)) errors.push(`${p.name || 'A package'}: price must be a number of dollars.`);
        if (!(p.weeks > 0)) errors.push(`${p.name}: weeks must be above zero.`);
        if (!p.pages.length) errors.push(`${p.name}: needs at least one page.`);
      });
      c.sections.forEach(s => { need(s.headline, `${s.title || s.id} headline`); if (LOCKED_SECTIONS.includes(s.id) && s.visible === false) errors.push(`${s.title} cannot be hidden.`); });
      const pct = c.payment.beginPct;
      if (!(pct >= 1 && pct <= 99)) errors.push('The first payment must be between 1% and 99%.');
      REQUIRED_TERMS.forEach(id => { const t = c.terms.find(x => x.id === id); if (!t) errors.push(`The required "${id}" term is missing.`); else need(t.text, `The ${t.title} term`); });
      const rows = c.comparison.groups.flatMap(g => g.rows);
      c.enhancements.items.forEach(e => {
        need(e.name, 'An enhancement name');
        if (e.priceType !== 'quote' && !(typeof e.price === 'number' && e.price >= 0)) errors.push(`${e.name}: price must be a number.`);
        if (e.includedBy && !rows.some(r => r.id === e.includedBy)) errors.push(`${e.name}: the comparison row that includes it was removed.`);
      });
      need(c.acceptance.agreement, 'The agreement wording');
      if (!imageSrc(c.intro.figure.src)) errors.push('The photo must be a PNG, JPEG or WebP image.');
      if (c.packages.filter(p => p.recommended).length > 1) warnings.push('More than one package is marked Recommended.');
      need(c.intro.figure.alt, 'The photo description');
      errors.push(...blockErrors(c));
    } catch (e) { errors.push('The content file is missing required parts.'); }
    const g = (styles && styles.global) || {};
    const col = (k, d) => g[k] || d;
    [[col('--turquoise-tint', '#E6F4F1'), col('--turquoise-deep', '#006A66'), 'Button text on button fill'],
     [col('--deep-slate', '#4C5274'), col('--linen', '#F7F5F0'), 'Body text on the page background'],
     [col('--cerulean', '#2F5D9B'), col('--linen', '#F7F5F0'), 'Links on the page background']]
      .forEach(([a, b, what]) => { if (contrast(a, b) < 4.5) warnings.push(`${what} is hard to read (contrast ${contrast(a, b).toFixed(1)}:1, aim for 4.5:1).`); });
    for (const [key, layers] of Object.entries((styles && styles.elements) || {})) for (const p of Object.values(layers)) {
      if (p.hidden && /^\*?(investment|acceptance)(\/|$)/.test(key)) errors.push('Parts of Your Investment and Acceptance cannot be hidden.');
      if (p.color && p.background && contrast(p.color, p.background) < 4.5) warnings.push(`An element has low text contrast (${key}).`);
      if (p.fontSize && +p.fontSize < 12) warnings.push(`An element uses text smaller than 12px (${key}).`);
      if (p.width && +p.width > 343) warnings.push(`A fixed width of ${p.width}px will be squeezed to fit on phones.`);
      if (p.hidden) warnings.push(`A hidden element will not appear to the client (${key}).`);
    }
    return [errors, [...new Set(warnings)]];
  }

  return { BLOCK_TYPES, LINK, FONTS, LAYERS, KEY_RE, PROPS, TOKENS, LAYOUT, TYPE_DEFAULTS, LOCKED_SECTIONS, REQUIRED_TERMS, styleCss, cleanStyles, tokenCss, contrast, validate, imageSrc };
});
