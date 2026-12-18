/* PROTOTYPE image store (stands in for the D1 assets table): uploads are optimised, named by the
   SHA-256 of their bytes and never changed, so every draft and published version finds the same picture.
   IndexedDB keeps them across refreshes. */
(function (root) {
  const MAX = 1024 * 1024, TYPES = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const cache = new Map();   /* 'asset:<sha>' -> data URL */
  const open = () => new Promise((ok, no) => { const r = indexedDB.open('nova-editor-assets', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('a', mode), out = fn(t.objectStore('a')); t.oncomplete = () => { db.close(); ok(out); }; t.onerror = () => no(t.error); }); };
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const bytes = url => Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0));
  const nameOf = async url => 'asset:' + hex(await crypto.subtle.digest('SHA-256', bytes(url)));

  async function load() {
    const found = [];
    await tx('readonly', s => { s.openCursor().onsuccess = e => { const c = e.target.result; if (c) { found.push([c.key, c.value]); c.continue(); } }; });
    for (const [k, v] of found) cache.set(k, v);
  }
  async function put(url) {
    if (!TYPES.test(url) || bytes(url).length > MAX) throw new Error('Images must be PNG, JPEG or WebP under 1 MB.');
    const name = await nameOf(url);
    await tx('readwrite', s => { s.put(url, name); });
    cache.set(name, url);
    return name;
  }
  /* draws (part of) a picture into a WebP no wider than 1600px and no bigger than 1 MB */
  function encode(source, sx, sy, sw, sh) {
    const k = Math.min(1, 1600 / sw), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    c.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
    for (const q of [0.84, 0.7, 0.55, 0.4]) { const url = c.toDataURL('image/webp', q); if (bytes(url).length <= MAX) return url; }
    throw new Error('That picture is too detailed to fit under 1 MB. Try a smaller one.');
  }
  async function add(file) {
    if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.');
    if (file.size > 20 * MAX) throw new Error('Choose an image under 20 MB.');
    const bmp = await createImageBitmap(file);
    return put(encode(bmp, 0, 0, bmp.width, bmp.height));
  }
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not open that picture.')); i.src = src; });
  /* crop = { ratio, zoom, x, y } with x and y between 0 and 1 */
  function frameOf(img, crop) {
    const [rw, rh] = crop.ratio === 'original' ? [img.naturalWidth, img.naturalHeight] : crop.ratio.split('/').map(Number);
    let w = img.naturalWidth, h = w * rh / rw;
    if (h > img.naturalHeight) { h = img.naturalHeight; w = h * rw / rh; }
    w /= crop.zoom; h /= crop.zoom;
    return [(img.naturalWidth - w) * crop.x, (img.naturalHeight - h) * crop.y, w, h];
  }
  async function cropped(src, crop) { const img = await image(src); return put(encode(img, ...frameOf(img, crop))); }

  root.NovaAssets = { load, put, add, image, frameOf, cropped, nameOf, resolve: v => cache.get(v) || v, get: k => cache.get(k) };
})(window);
