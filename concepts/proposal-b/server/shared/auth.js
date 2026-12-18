/* Who is asking. Cloudflare Access signs every request it lets through; the Worker checks that
   signature itself, then checks the address against its own list. Missing settings mean no entry.
   On your computer the same check runs against a local key, and only for 127.0.0.1 or localhost. */
import { createLocalJWKSet, createRemoteJWKSet, jwtVerify } from 'jose';

const remote = new Map();

export async function identify(request, env) {
  const no = (status, why) => ({ ok: false, status, why });
  if (!env.TEAM_DOMAIN || !env.POLICY_AUD || !env.ALLOWED_EMAILS) return no(503, 'Sign-in is not configured.');
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) return no(401, 'Sign in to continue.');
  let keys;
  if (env.LOCAL_JWKS) {
    const host = new URL(request.url).hostname;
    if (host !== '127.0.0.1' && host !== 'localhost') return no(503, 'The local sign-in key cannot be used here.');
    keys = createLocalJWKSet(JSON.parse(env.LOCAL_JWKS));
  } else {
    if (!remote.has(env.TEAM_DOMAIN)) remote.set(env.TEAM_DOMAIN, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', env.TEAM_DOMAIN)));
    keys = remote.get(env.TEAM_DOMAIN);
  }
  let claims;
  try {
    ({ payload: claims } = await jwtVerify(token, keys, { issuer: env.TEAM_DOMAIN, audience: env.POLICY_AUD, algorithms: ['RS256'], requiredClaims: ['exp', 'email'] }));
  } catch (e) {
    return no(401, 'Your sign-in has expired or is not valid. Reload to sign in again.');
  }
  const email = String(claims.email).toLowerCase();
  const allowed = String(env.ALLOWED_EMAILS).split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(email) ? { ok: true, email } : no(403, 'This account is not allowed to edit.');
}
