/* Pictures. The browser shrinks each upload to WebP; the editor Worker checks the bytes,
   names them by their SHA-256 and stores them in the database, where they never change. */
(function (root) {
  const MAX = 1024 * 1024;
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const bytes = url => Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0));
  const nameOf = async url => 'asset:' + hex(await crypto.subtle.digest('SHA-256', bytes(url)));
  const get = name => (/^asset:[0-9a-f]{64}$/.test(name) ? '/asset/' + name.slice(6) : null);

  async function put(url) {
    const type = (url.match(/^data:(image\/(?:png|jpeg|webp));base64,[A-Za-z0-9+/=]+$/) || [])[1];
    if (!type || bytes(url).length > MAX) throw new Error('Images must be PNG, JPEG or WebP under 1 MB.');
    const res = await fetch('/api/assets', { method: 'POST', headers: { 'content-type': type, 'x-nova-editor': '1' }, body: bytes(url) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'The picture could not be uploaded.');
    return data.name;
  }
  /* a stored picture as a data URL, so a backup file is complete on its own */
  async function dataUrl(name) {
    const res = await fetch(get(name));
    if (!res.ok) throw new Error('A picture could not be read for the backup.');
    const blob = await res.blob();
    return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  }
  /* draws (part of) a picture into a WebP no wider or taller than 1600px and no bigger than 1 MB */
  function encode(source, sx, sy, sw, sh) {
    const k = Math.min(1, 1600 / sw, 1600 / sh), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    c.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
    for (const q of [0.84, 0.7, 0.55, 0.4]) { const url = c.toDataURL('image/webp', q); if (bytes(url).length <= MAX) return url; }
    throw new Error('That picture is too detailed to fit under 1 MB. Try a smaller one.');
  }
  async function add(file) {
    if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.');
    if (file.size > 20 * MAX) throw new Error('Choose an image under 20 MB.');
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('That file is not a picture the browser can open.'); }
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

  root.NovaAssets = { put, add, image, frameOf, cropped, nameOf, dataUrl, get, resolve: v => get(v) || v };
})(window);
