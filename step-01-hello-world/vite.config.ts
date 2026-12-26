import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// cf builds and runs the Worker through Cloudflare's Vite plugin, which reads cloudflare.config.ts.
export default defineConfig({
	plugins: [cloudflare()],
});
