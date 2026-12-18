import { existsSync, readFileSync } from "node:fs";
import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.js" with { type: "cf-worker" };

/* For deployment, set NOVA_TEAM_DOMAIN, NOVA_POLICY_AUD and NOVA_ALLOWED_EMAILS from Cloudflare Access.
   Without them this is a local run with a key made on this computer, which the Worker refuses to
   accept on any address except 127.0.0.1 and localhost. */
/* set by ../deploy.mjs: a deployed Worker never carries the local key */
const real = process.env.NOVA_TEAM_DOMAIN;
const deploying = !!process.env.NOVA_D1_ID;
const keyFile = new URL("../.local/auth.json", import.meta.url);
const local = !deploying && !real && existsSync(keyFile) ? JSON.parse(readFileSync(keyFile, "utf8")) : null;

export default defineConfig({
	worker: {
		name: "proposal-editor" + (process.env.NOVA_SUFFIX || ""),
		entrypoint,
		compatibilityDate: "2026-09-01",
		assets: { runWorkerFirst: true },
		workersDev: true,
		previewUrls: false,
		env: {
			ASSETS: bindings.assets(),
			DB: bindings.d1({ name: "nova-proposal", id: process.env.NOVA_D1_ID || "00000000-0000-4000-8000-00000000a001" }),
			TEAM_DOMAIN: bindings.text(real || local?.issuer || ""),
			POLICY_AUD: bindings.text(process.env.NOVA_POLICY_AUD || local?.audience || ""),
			ALLOWED_EMAILS: bindings.text(process.env.NOVA_ALLOWED_EMAILS || local?.email || ""),
			PUBLIC_URL: bindings.text(process.env.NOVA_PUBLIC_URL || (local ? "http://127.0.0.1:8788/" : "")),
			LOCAL_JWKS: bindings.text(local ? JSON.stringify({ keys: [local.publicKey] }) : ""),
		},
	},
});
