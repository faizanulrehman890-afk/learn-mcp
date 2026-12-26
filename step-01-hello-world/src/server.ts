import { McpServer } from "@modelcontextprotocol/server";
import { registerGetTime } from "./tools/get-time.ts";
import { registerGreet } from "./tools/greet.ts";

/**
 * The server factory. createMcpHandler calls this once for EVERY request, so each
 * request gets a brand-new McpServer with its own tool registrations. Nothing built
 * here outlives the request it answers, which is what makes the server stateless:
 * any copy of the Worker can answer any request.
 */
export function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-01",
		version: "0.1.0",
	});

	// Registered fresh on this request's server, so no tool state is shared between requests.
	registerGreet(server);
	registerGetTime(server);

	return server;
}
