import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { importJWK, SignJWT } from 'jose';
import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

const at = p => fileURLToPath(new URL(p, import.meta.url));

/* Stands in for Cloudflare Access on this computer: signs you in by adding the same signed header
   Access would add. The Worker verifies it exactly as it will verify the real one.
   Only for this local dev server; it is not part of anything that gets deployed. */
function localAccess() {
  return {
    name: 'local-access',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const file = at('../.local/auth.json');
        const host = String(req.headers.host || '').replace(/:\d+$/, '');
        if (!existsSync(file) || (host !== '127.0.0.1' && host !== 'localhost') || req.headers['x-local-signed-out'] || req.headers['cf-access-jwt-assertion']) return next();
        const a = JSON.parse(readFileSync(file, 'utf8'));
        const token = await new SignJWT({ email: a.email }).setProtectedHeader({ alg: 'RS256', kid: a.publicKey.kid })
          .setIssuer(a.issuer).setAudience(a.audience).setIssuedAt().setExpirationTime('10m').sign(await importJWK(a.privateKey, 'RS256'));
        req.headers['cf-access-jwt-assertion'] = token;
        req.rawHeaders.push('cf-access-jwt-assertion', token);
        next();
      });
    },
  };
}

export default defineConfig({
  root: at('.'),
  publicDir: at('../.build/admin'),
  server: { host: '127.0.0.1', port: 8787, strictPort: true, cors: false, fs: { allow: [at('../..')] } },
  plugins: [localAccess(), cloudflare({ persistState: { path: process.env.NOVA_STATE || at('../.state') } })],
});
