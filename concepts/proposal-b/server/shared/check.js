/* Server-side validation. The editor's own checks are a convenience; these are the ones that count. */
import { L, R, S } from './site.js';

export const MAX_BODY = 700000;

/* Returns { errors, styles }. errors stop the save (draft) or the publication (publish). */
export function check(content, styles, { publishing = false } = {}) {
  const fail = e => ({ errors: [e], styles: null });
  if (!content || typeof content !== 'object' || Array.isArray(content)) return fail('The content is missing.');
  const clean = S.cleanStyles(styles);
  const [errors] = S.validate(content, clean);
  /* names, sizes and structure are refused even in a draft; unfinished wording is not */
  const structural = errors.filter(e => /not allowed|too large|missing required parts|damaged|PNG, JPEG/.test(e));
  if (structural.length) return { errors: structural, styles: clean };
  if (publishing && errors.length) return { errors, styles: clean };
  const broken = renderProblem(content);
  if (broken) return { errors: [broken], styles: clean };
  return { errors: [], styles: clean };
}

/* a page that cannot be drawn, or that would carry script, is never stored */
function renderProblem(content) {
  try {
    const c = JSON.parse(JSON.stringify(content));
    c.payment.beginPct = Math.min(99, Math.max(1, Number(c.payment.beginPct) || 50));
    for (const p of c.packages) p.weeks = Number(p.weeks) > 0 ? Number(p.weeks) : 1;
    let html = R.page(c);
    const pkgs = [null, ...c.packages.map(p => p.id)];
    for (const pkg of pkgs) {
      const state = { pkg, addons: Object.fromEntries(c.enhancements.items.map(e => [e.id, true])), pages: 1, domain: null, support: null };
      for (const region of Object.values(R.REGIONS)) html += region(c, state);
    }
    L.quote(c, { pkg: c.packages[0]?.id ?? null, addons: {}, pages: 0 });
    if (/<script|<iframe|<object|<embed|<[a-z][^<>]*\son[a-z]+\s*=|(href|src)\s*=\s*"\s*javascript:/i.test(html)) return 'The content contains markup that is not allowed.';
    return null;
  } catch (e) {
    return 'The content is missing required parts.';
  }
}
