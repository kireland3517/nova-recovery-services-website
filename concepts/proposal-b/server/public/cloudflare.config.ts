import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.js" with { type: "cf-worker" };

/* NOVA_* values are set by ../deploy.mjs. Without them this is the copy on your computer. */
export default defineConfig({
	worker: {
		name: "nova-proposal" + (process.env.NOVA_SUFFIX || ""),
		entrypoint,
		compatibilityDate: "2026-09-01",
		assets: { runWorkerFirst: true },
		workersDev: true,
		previewUrls: false,
		env: {
			ASSETS: bindings.assets(),
			DB: bindings.d1({ name: "nova-proposal", id: process.env.NOVA_D1_ID || "00000000-0000-4000-8000-00000000a001" }),
			TEAM_DOMAIN: bindings.text(process.env.NOVA_TEAM_DOMAIN || ""),
			POLICY_AUD: bindings.text(process.env.NOVA_PUBLIC_AUD || ""),
			ALLOWED_EMAILS: bindings.text(process.env.NOVA_ALLOWED_EMAILS || ""),
			PUBLIC_ACCESS: bindings.text(process.env.NOVA_PUBLIC_ACCESS || "restricted"),
		},
	},
});
