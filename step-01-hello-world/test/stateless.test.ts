import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

// The 2026-07-28 protocol has no handshake: every request carries the protocol
// version and client capabilities in _meta, and tools/call names the tool in the
// Mcp-Name header as well as in the body.
const PROTOCOL_VERSION = "2026-07-28";

type GreetResult = {
	result?: {
		content: { type: string; text: string }[];
		structuredContent?: { greeting: string };
		isError?: boolean;
	};
	error?: { code: number; message: string };
	id: number;
};

async function callGreet(id: number, name: string): Promise<GreetResult> {
	const response = await exports.default.fetch("http://localhost/mcp", {
		method: "POST",
		headers: {
			// A direct exports.default.fetch sends no Host header, and the handler refuses
			// requests without one; localhost is in its default allowed hostnames.
			Host: "localhost",
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": PROTOCOL_VERSION,
			"Mcp-Method": "tools/call",
			"Mcp-Name": "greet",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method: "tools/call",
			params: {
				name: "greet",
				arguments: { name },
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
	return JSON.parse(json) as GreetResult;
}

describe("stateless server", () => {
	it("answers 20 concurrent greet calls, each with its own name", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `User ${i + 1}`);

		// Fire all 20 at once, so they overlap inside the same Worker isolate.
		const results = await Promise.all(names.map((name, i) => callGreet(i + 1, name)));

		results.forEach((reply, i) => {
			const name = names[i];
			const expected = `Hello, ${name}! Welcome to Stockroom's MCP server.`;

			expect(reply.error).toBeUndefined();
			expect(reply.id).toBe(i + 1); // the reply belongs to this request
			expect(reply.result?.isError).toBeFalsy();
			// Exact equality: a response naming any other user ("User 12" for "User 1") fails.
			expect(reply.result?.content[0]?.text).toBe(expected);
			expect(reply.result?.structuredContent?.greeting).toBe(expected);
		});

		// No two requests got the same greeting.
		const greetings = results.map((r) => r.result?.structuredContent?.greeting);
		expect(new Set(greetings).size).toBe(names.length);
	}, 30_000); // the first request loads agents and the MCP SDK cold, which takes a few seconds
});
