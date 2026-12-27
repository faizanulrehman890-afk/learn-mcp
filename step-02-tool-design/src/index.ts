import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server.ts";

// Created once, when the Worker starts. The handler holds no request data: it only
// remembers the factory and its options, and calls createServer() for every request.
// Pass the factory itself, never a server you built once and reuse.
const handler = createMcpHandler(createServer, { route: "/mcp" });

export default {
	// Wrap the handler instead of exporting it directly: a function default export
	// would be treated as an entrypoint class.
	fetch(request, env, ctx) {
		const { pathname } = new URL(request.url);
		if (pathname !== "/mcp") {
			return new Response("Not found. The MCP endpoint is at /mcp.", { status: 404 });
		}
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
