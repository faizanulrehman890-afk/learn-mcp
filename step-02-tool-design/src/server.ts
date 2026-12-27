import { McpServer } from "@modelcontextprotocol/server";
import { registerCreateNote } from "./tools/create-note.ts";
import { registerDeleteNote } from "./tools/delete-note.ts";
import { registerGetNote } from "./tools/get-note.ts";
import { registerListNotes } from "./tools/list-notes.ts";

/**
 * The server factory. createMcpHandler calls this once for EVERY request, so each
 * request gets a brand-new McpServer with its own tool registrations. Nothing built
 * here outlives the request it answers, which is what makes the server stateless:
 * any copy of the Worker can answer any request.
 */
export function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-02",
		version: "0.1.0",
	});

	// Registered fresh on this request's server, so no tool state is shared between requests.
	registerListNotes(server);
	registerGetNote(server);
	registerCreateNote(server);
	registerDeleteNote(server);

	return server;
}
