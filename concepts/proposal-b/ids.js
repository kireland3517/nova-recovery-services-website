/* Permanent element ids, shared by the public page and the editor.
   An id is built from the nearest content item (data-k: a package, row, term and so on) plus the
   element's place inside that item, so reordering, adding or removing items never moves a style. */
(function (root) {
  const STATE = new Set(['on', 'rec', 'inc', 'quote', 'sel', 'jade', 'sky', 'turquoise', 'cerulean', 'mut', 'lg', 'sm', 'show', 'ok', 'err', 'editing']);
  const cls = el => [...el.classList].find(c => !STATE.has(c)) || '';
  const clean = s => String(s).replace(/[^\w-]/g, '');

  function walk(el, scope, tail, parentName) {
    const seen = {};
    for (const ch of el.children) {
      const tag = ch.tagName.toLowerCase();
      /* nv-t: text wrappers the editor adds. They must never shift anyone's id. */
      if (/^(script|style|template|noscript|iframe|nv-t)$/.test(tag)) continue;
      const name = tag + (cls(ch) ? '.' + cls(ch) : '');
      const sec = ch.classList.contains('sec');
      const key = sec ? ch.id : ch.getAttribute('data-k') || ch.getAttribute('data-region') || ch.id;
      let s = scope, t = tail;
      /* an added block is named after its section, so moving it into a column keeps its styling */
      if (ch.hasAttribute('data-block')) { s = clean(ch.closest('.sec').id) + '/@' + clean(key); t = ''; }
      else if (key) { s = sec ? clean(key) : scope + '/@' + clean(key); t = ''; }
      else { seen[name] = (seen[name] || 0) + 1; t = `${tail}/${name}${seen[name] > 1 ? ':' + seen[name] : ''}`; }
      ch.setAttribute('data-el', s + t);
      /* "kind" groups look-alikes, so one setting can apply to all of them */
      ch.setAttribute('data-kind', cls(ch) || `${parentName}>${tag}`);
      if (tag !== 'svg') walk(ch, s, t, cls(ch) || tag);
    }
  }
  /* saved component order: { parentId: [childId, ...] }. Moves real elements, so reading order matches. */
  function arrange(doc, order) {
    for (const [parent, list] of Object.entries(order || {})) {
      const el = doc.querySelector(`[data-el="${CSS.escape(parent)}"]`);
      if (!el) continue;
      /* blocks listed under a column move into it. Never into areas that redraw themselves. */
      if (!el.closest('[data-region]')) for (const id of list) {
        const b = doc.querySelector(`[data-el="${CSS.escape(id)}"]`);
        if (b && b.hasAttribute('data-block') && b.parentElement !== el && !b.contains(el) && b.closest('.sec') === el.closest('.sec')) el.appendChild(b);
      }
      const kids = [...el.children];
      const rank = k => { const i = list.indexOf(k.getAttribute('data-el')); return i < 0 ? list.length + kids.indexOf(k) : i; };
      const sorted = [...kids].sort((a, b) => rank(a) - rank(b));
      if (sorted.some((k, i) => k !== kids[i])) sorted.forEach(k => el.appendChild(k));
    }
  }
  function apply(doc, styles) { walk(doc.body, 'page', '', 'body'); arrange(doc, styles && styles.order); }
  root.NovaIds = { apply };
})(window);
