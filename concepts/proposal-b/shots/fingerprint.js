/* layout + text fingerprint of the public page, at several widths and selection states */
window.fingerprint = async function () {
  const out = {};
  const f = document.createElement('iframe');
  document.body.appendChild(f);
  for (const w of [1440, 820, 390]) for (const st of ['none', 'dom']) {
    f.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:900px;border:0;z-index:999`;
    await new Promise(r => { f.onload = r; f.src = '/index.html?state=' + st + '&t=' + Math.random(); });
    const d = f.contentDocument, W = f.contentWindow;
    await d.fonts.ready; await new Promise(r => setTimeout(r, 400));
    const base = d.body.getBoundingClientRect();
    out[w + st] = [...d.body.querySelectorAll('*')].filter(e => !e.closest('svg') && e.tagName !== 'SCRIPT').map(e => {
      const r = e.getBoundingClientRect(), cs = W.getComputedStyle(e);
      const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('').replace(/\s+/g, ' ').trim();
      return [e.tagName, Math.round(r.x - base.x), Math.round(r.y - base.y), Math.round(r.width), Math.round(r.height), cs.color, cs.fontSize, own].join('|');
    });
  }
  f.remove();
  return out;
};
