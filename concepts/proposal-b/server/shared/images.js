/* Uploads are judged by their bytes, never by the name or type the browser claims. */
export const MAX_IMAGE = 1024 * 1024, MAX_SIDE = 4000;

const u16 = (b, i) => (b[i] << 8) | b[i + 1];
const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const le24 = (b, i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

function png(b) {
  if (b.length < 45 || ![137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v) || ascii(b, 12, 4) !== 'IHDR') return null;
  if (ascii(b, b.length - 8, 4) !== 'IEND') return null;
  return { mime: 'image/png', width: u32(b, 16), height: u32(b, 20) };
}
function jpeg(b) {
  if (b.length < 20 || b[0] !== 0xff || b[1] !== 0xd8 || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return null;
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { mime: 'image/jpeg', height: u16(b, i + 5), width: u16(b, i + 7) };
    i += 2 + u16(b, i + 2);
  }
  return null;
}
function webp(b) {
  if (b.length < 30 || ascii(b, 0, 4) !== 'RIFF' || ascii(b, 8, 4) !== 'WEBP') return null;
  if ((b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24)) + 8 !== b.length) return null;
  const kind = ascii(b, 12, 4);
  if (kind === 'VP8 ') return { mime: 'image/webp', width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
  if (kind === 'VP8L' && b[20] === 0x2f) return { mime: 'image/webp', width: 1 + (b[21] | ((b[22] & 0x3f) << 8)), height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)) };
  if (kind === 'VP8X') return { mime: 'image/webp', width: 1 + le24(b, 24), height: 1 + le24(b, 27) };
  return null;
}

/* bytes: Uint8Array -> { mime, width, height } or null */
export function inspect(bytes) {
  if (!bytes || !bytes.length || bytes.length > MAX_IMAGE) return null;
  const info = png(bytes) || jpeg(bytes) || webp(bytes);
  return info && info.width > 0 && info.height > 0 && info.width <= MAX_SIDE && info.height <= MAX_SIDE ? info : null;
}
export const sha256 = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
