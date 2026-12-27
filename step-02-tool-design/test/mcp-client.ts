import { exports } from "cloudflare:workers";
import { expect } from "vitest";

// The 2026-07-28 protocol has no handshake: every request carries the protocol
// version and client capabilities in _meta, and tools/call names the tool in the
// Mcp-Name header as well as in the body.
const PROTOCOL_VERSION = "2026-07-28";

type Reply<Result> = { id: number; result?: Result; error?: { code: number; message: string } };

export type ToolResult = {
	content: { type: string; text: string }[];
	// Each tool has its own output shape, so tests name the one they expect.
	structuredContent?: Record<string, unknown>;
	isError?: boolean;
};

export type ListedTool = {
	name: string;
	description: string;
	inputSchema: { additionalProperties?: boolean };
	annotations: Record<string, boolean>;
};

async function send<Result>(id: number, method: string, params: Record<string, unknown>): Promise<Result> {
	const response = await exports.default.fetch("http://localhost/mcp", {
		method: "POST",
		headers: {
			// A direct exports.default.fetch sends no Host header, and the handler refuses
			// requests without one; localhost is in its default allowed hostnames.
			Host: "localhost",
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": PROTOCOL_VERSION,
			"Mcp-Method": method,
			...(typeof params.name === "string" ? { "Mcp-Name": params.name } : {}),
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method,
			params: {
				...params,
				_meta: {
					"io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
					"io.modelcontextprotocol/clientCapabilities": {},
					"io.modelcontextprotocol/clientInfo": { name: "vitest", version: "0" },
				},
			},
		}),
	});
	expect(response.status).toBe(200);

	// The handler may answer as plain JSON or as one Server-Sent Event; accept both.
	const body = await response.text();
	const json = response.headers.get("content-type")?.includes("text/event-stream")
		? body
				.split("\n")
				.filter((line) => line.startsWith("data:"))
				.map((line) => line.slice("data:".length).trim())
				.join("")
		: body;
	const reply = JSON.parse(json) as Reply<Result>;
	expect(reply.error).toBeUndefined();
	expect(reply.id).toBe(id); // the reply belongs to this request
	return reply.result as Result;
}

export function callTool(name: string, args: Record<string, unknown> = {}, id = 1): Promise<ToolResult> {
	return send<ToolResult>(id, "tools/call", { name, arguments: args });
}

export async function listTools(): Promise<ListedTool[]> {
	return (await send<{ tools: ListedTool[] }>(1, "tools/list", {})).tools;
}
