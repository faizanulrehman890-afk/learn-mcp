import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { NoteSummary } from "../src/notes.ts";
import { callTool, listTools } from "./mcp-client.ts";

const MISSING_ID = "note_00000000000000000";

async function create(title: string, body = "Wants a price list on Friday."): Promise<string> {
	const result = await callTool("create_note", { title, body });
	expect(result.isError).toBeFalsy();
	return result.structuredContent?.id as string;
}

// Local, simulated KV: these tests never touch the namespace on Cloudflare.
beforeEach(async () => {
	const { keys } = await env.NOTES.list();
	await Promise.all(keys.map((key) => env.NOTES.delete(key.name)));
}, 30_000);

describe("tool definitions", () => {
	it("offers exactly the four notes tools, with strict inputs and every annotation set", async () => {
		const tools = await listTools();
		const hints = Object.fromEntries(
			tools.map(({ name, annotations: a }) => [
				name,
				[a.readOnlyHint, a.destructiveHint, a.idempotentHint, a.openWorldHint],
			]),
		);

		expect(hints).toEqual({
			list_notes: [true, false, true, false],
			get_note: [true, false, true, false],
			create_note: [false, false, false, false],
			delete_note: [false, true, true, false],
		});
		for (const tool of tools) expect(tool.inputSchema.additionalProperties).toBe(false);
	}, 30_000);
});

describe("notes", () => {
	it("creates, reads and deletes a note", async () => {
		const created = await callTool("create_note", {
			title: "  Karachi Foods  ",
			body: "Called Ali.\nWants a price list on Friday.",
			category: "call",
		});
		const id = created.structuredContent?.id as string;
		expect(created.content[0]?.text).toContain(id);

		const read = await callTool("get_note", { id });
		expect(read.structuredContent).toEqual(created.structuredContent);
		expect(read.structuredContent).toMatchObject({ title: "Karachi Foods", category: "call" });
		expect(read.content[0]?.text).toContain("Wants a price list on Friday.");

		const deleted = await callTool("delete_note", { id });
		expect(deleted.structuredContent).toEqual({ id, title: "Karachi Foods", deleted: true });
		expect((await callTool("get_note", { id })).isError).toBe(true);
	});

	it("lists newest first, a page at a time, with previews instead of full text", async () => {
		for (const title of ["First", "Second", "Third"]) {
			await create(title, "long text ".repeat(50));
			await new Promise((resolve) => setTimeout(resolve, 5)); // give each note its own millisecond
		}

		const page1 = await callTool("list_notes", { limit: 2 });
		const notes1 = page1.structuredContent?.notes as NoteSummary[];
		expect(notes1.map((n) => n.title)).toEqual(["Third", "Second"]);
		expect(notes1[0]?.preview.length).toBeLessThan(110);
		expect(notes1[0]).not.toHaveProperty("body");

		const page2 = await callTool("list_notes", { limit: 2, cursor: page1.structuredContent?.next_cursor });
		expect((page2.structuredContent?.notes as NoteSummary[]).map((n) => n.title)).toEqual(["First"]);
		expect(page2.structuredContent).not.toHaveProperty("next_cursor");
	});

	it("says what to do when there are no notes", async () => {
		const result = await callTool("list_notes");
		expect(result.isError).toBeFalsy();
		expect(result.content[0]?.text).toContain("create_note");
	});

	it("keeps the longest title and body, in any script", async () => {
		const id = await create("ک".repeat(100), "😀".repeat(2500));
		const [listed] = (await callTool("list_notes")).structuredContent?.notes as NoteSummary[];
		expect(listed).toMatchObject({ title: "ک".repeat(100), preview: `${"😀".repeat(100)}…` });
		expect((await callTool("get_note", { id })).structuredContent?.body).toBe("😀".repeat(2500));
	});
});

describe("errors the model can act on", () => {
	it.each(["get_note", "delete_note"])("%s points to list_notes when the note doesn't exist", async (tool) => {
		const result = await callTool(tool, { id: MISSING_ID });
		expect(result.isError).toBe(true);
		expect(result.content[0]?.text).toContain(MISSING_ID);
		expect(result.content[0]?.text).toContain("list_notes");
	});

	it("explains a malformed ID", async () => {
		const result = await callTool("get_note", { id: "Karachi Foods" });
		expect(result.isError).toBe(true);
		expect(result.content[0]?.text).toContain("Use list_notes");
	});

	it.each([
		["list_notes", { page: 2 }, "limit, cursor"],
		["get_note", { id: MISSING_ID, title: "x" }, "id"],
		["create_note", { title: "x", body: "y", tag: "z" }, "title, body, category"],
		["delete_note", { id: MISSING_ID, force: true }, "id"],
	])("%s rejects an unknown field and names the allowed ones", async (tool, args, allowed) => {
		const result = await callTool(tool, args);
		expect(result.isError).toBe(true);
		expect(result.content[0]?.text).toContain(`accepts only: ${allowed}.`);
	});

	it.each([
		["a blank title", { title: "  ", body: "y" }],
		["a title over 100 characters", { title: "x".repeat(101), body: "y" }],
		["a body over 5,000 characters", { title: "x", body: "y".repeat(5001) }],
		["an unknown category", { title: "x", body: "y", category: "urgent" }],
	])("create_note rejects %s and saves nothing", async (_case, args) => {
		expect((await callTool("create_note", args)).isError).toBe(true);
		expect((await env.NOTES.list()).keys).toHaveLength(0);
	});
});
