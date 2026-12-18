import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

const at = p => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: at('.'),
  publicDir: at('../.build/public'),
  server: { host: '127.0.0.1', port: 8788, strictPort: true, cors: false, fs: { allow: [at('../..')] } },
  plugins: [cloudflare({ persistState: { path: process.env.NOVA_STATE || at('../.state') } })],
});
