import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Tests run inside the Workers runtime, using the same cloudflare.config.ts as the deploy.
export default defineConfig({
	plugins: [cloudflareTest({ config: true })],
});
