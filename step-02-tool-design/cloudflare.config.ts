import { bindings, defineConfig } from "cf/config";
// cf reads only this module's path (and infers the Worker's types from it); it doesn't run it here.
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		// Each step deploys as its own Worker, so earlier steps stay live while they are graded.
		name: "learn-mcp-step-02",
		// The day this step was created, in UTC. No Node.js compatibility flag is
		// needed: it is on by default for dates from 2026-08-04.
		compatibilityDate: "2026-12-27",
		entrypoint,
		env: {
			// This step's own KV namespace, learn-mcp-step-02-notes. The ID is not a secret.
			NOTES: bindings.kv({ id: "b4bf9e8edbe24088a377b0861bb89064" }),
		},
		// Workers Logs only, so you can read console output in the dashboard.
		// Traces and the rest of observability arrive in step 17.
		observability: {
			enabled: true,
			logs: { enabled: true },
		},
	},
});
