/* Puts the current code online. Editing and publishing never need this; only changes to the code do.
     node deploy.mjs              deploys both Workers
     node deploy.mjs --dry-run    builds and checks without uploading
   Settings are read from .local/deploy.json, which is not committed:
     { "d1": "<database id>", "allowedEmails": "you@example.com", "teamDomain": "https://<team>.cloudflareaccess.com",
       "adminAud": "...", "publicAud": "...", "publicUrl": "https://nova-proposal.<subdomain>.workers.dev/" }
   Without the Access values both sites still deploy, and refuse every visitor. */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stage } from './stage.mjs';

const at = p => fileURLToPath(new URL(p, import.meta.url));
const s = JSON.parse(readFileSync(at(process.env.NOVA_SETTINGS || '.local/deploy.json'), 'utf8'));
if (!s.d1 || !s.allowedEmails) { console.error('.local/deploy.json needs "d1" and "allowedEmails".'); process.exit(1); }

stage();
const env = {
  ...process.env,
  NOVA_SUFFIX: s.suffix || '',
  NOVA_D1_ID: s.d1,
  NOVA_ALLOWED_EMAILS: s.allowedEmails,
  NOVA_TEAM_DOMAIN: s.teamDomain || '',
  NOVA_POLICY_AUD: s.adminAud || '',
  NOVA_PUBLIC_AUD: s.publicAud || '',
  NOVA_PUBLIC_URL: s.publicUrl || '',
};
/* Vite builds each Worker, then cf uploads exactly that build */
const node = (script, args, cwd) => spawnSync(process.execPath, [at(script), ...args], { cwd, stdio: 'inherit', env }).status === 0;
for (const name of ['public', 'admin']) {
  const cwd = at(name);
  if (!node('node_modules/vite/bin/vite.js', ['build'], cwd) || !node('node_modules/cf/bin/cf', ['deploy', '--prebuilt', ...process.argv.slice(2)], cwd)) {
    console.error(`The ${name} site was not deployed.`); process.exit(1);
  }
}
