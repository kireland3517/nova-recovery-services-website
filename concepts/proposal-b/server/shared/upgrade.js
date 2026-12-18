/* Makes work saved by an older release fit the current code, without rewriting what is stored.
   Runs every time a draft or version is read. Two rules:
   1. New settings are added from the shipped content. Nothing you saved is overwritten.
   2. If a release ever changes an element id, add [oldId, newId] to RENAMES so styling follows.
      server/tests/preserve.test.mjs fails when an id disappears, so this cannot be missed. */
export const FORMAT = 1;
export const RENAMES = [];

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const copy = v => JSON.parse(JSON.stringify(v));

function fill(target, defaults) {
  for (const [k, v] of Object.entries(defaults)) {
    if (!(k in target)) target[k] = copy(v);
    else if (plain(v) && plain(target[k])) fill(target[k], v);
  }
}

export function upgradeContent(content, defaults) {
  const out = copy(content);
  /* only fixed wording and settings are back-filled: items you removed stay removed */
  if (!out.ui) out.ui = {};
  fill(out.ui, defaults.ui || {});
  for (const [k, v] of Object.entries(defaults)) if (!(k in out)) out[k] = copy(v);
  return out;
}

export function upgradeStyles(styles, renames = RENAMES) {
  const out = copy(styles);
  for (const [from, to] of renames) {
    if (out.elements?.[from]) { out.elements[to] = out.elements[from]; delete out.elements[from]; }
    if (out.order?.[from]) { out.order[to] = out.order[from]; delete out.order[from]; }
    for (const list of Object.values(out.order || {})) list.forEach((id, i) => { if (id === from) list[i] = to; });
  }
  return out;
}
