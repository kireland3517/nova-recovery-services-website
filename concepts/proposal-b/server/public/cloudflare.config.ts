import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.js" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "nova-proposal",
		entrypoint,
		compatibilityDate: "2026-09-01",
		assets: { runWorkerFirst: true },
		env: {
			ASSETS: bindings.assets(),
			DB: bindings.d1({ name: "nova-proposal", id: "00000000-0000-4000-8000-00000000a001" }),
		},
	},
});
