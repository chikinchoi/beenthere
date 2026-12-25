import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "beenthere",
		compatibilityDate: "2026-12-24",
		entrypoint: "worker/index.ts",
		observability: {
			enabled: true,
			traces: {
				enabled: true,
			},
		},
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: ["/api/*"],
		},
	},
});
