/* Response helpers and the security headers both Workers send. */
export const headers = frames => ({
  'content-security-policy': `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors ${frames}`,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
});

export const withHeaders = (res, extra) => {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(extra)) out.headers.set(k, v);
  return out;
};

export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const bad = (status, error, more = {}) => json({ error, ...more }, status);

/* returns the request body, or null when it is bigger than `limit`. An oversized body is still read
   to the end and thrown away, so the sender gets a clear answer instead of a dropped connection. */
export async function body(request, limit) {
  const parts = []; let size = 0;
  if (request.body) for await (const chunk of request.body) { size += chunk.length; if (size > limit) parts.length = 0; else parts.push(chunk); }
  if (size > limit) return null;
  const out = new Uint8Array(size); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export function asset(row) {
  return new Response(new Uint8Array(row.bytes), { headers: { 'content-type': row.mime, 'cache-control': 'private, max-age=31536000, immutable' } });
}
