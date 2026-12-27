import { expect, it } from "vitest";
import { callTool } from "./mcp-client.ts";

it("answers 20 concurrent create_note calls, each with its own note", async () => {
	const titles = Array.from({ length: 20 }, (_, i) => `Customer ${i + 1}`);

	// Fire all 20 at once, so they overlap inside the same Worker isolate.
	const results = await Promise.all(
		titles.map((title, i) => callTool("create_note", { title, body: `Note for ${title}` }, i + 1)),
	);

	results.forEach((result, i) => {
		expect(result.isError).toBeFalsy();
		// Exact equality: a response about any other customer ("Customer 12" for "Customer 1") fails.
		expect(result.structuredContent?.title).toBe(titles[i]);
		expect(result.structuredContent?.body).toBe(`Note for ${titles[i]}`);
	});
	expect(new Set(results.map((r) => r.structuredContent?.id)).size).toBe(titles.length);
}, 30_000); // the first request loads agents and the MCP SDK cold, which takes a few seconds
