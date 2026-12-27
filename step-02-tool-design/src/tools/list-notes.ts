import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { listNotes, NoteSummary } from "../notes.ts";
import { strictInput, withStorage } from "../tool-helpers.ts";

const ListNotesInput = strictInput({
	limit: z
		.number()
		.int()
		.min(1)
		.max(50)
		.default(20)
		.describe("How many notes to return, from 1 to 50. Defaults to 20."),
	cursor: z
		.string()
		.min(1)
		.max(1024)
		.optional()
		.describe("The next_cursor from the previous list_notes result, to get the next page. Leave it out for the first page."),
});

const ListNotesOutput = z.object({
	notes: z.array(NoteSummary).describe("One page of notes, newest first."),
	next_cursor: z.string().optional().describe("Pass this as cursor to get the next page. Missing on the last page."),
});

export function registerListNotes(server: McpServer): void {
	server.registerTool(
		"list_notes",
		{
			title: "List notes",
			description:
				"List saved account notes, newest first, with each note's ID, title, category, date and a short preview. Use this to browse or show recent notes, or to find a note's ID. It does not return full text (use get_note for that) and cannot search or filter.",
			inputSchema: ListNotesInput,
			outputSchema: ListNotesOutput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ limit, cursor }) =>
			withStorage(
				cursor
					? "The cursor may be wrong or too old: call list_notes without a cursor to start again."
					: "Nothing was changed. Try list_notes again in a minute.",
				async () => {
					const page = await listNotes(limit, cursor);
					const lines = page.notes.map((note) => `- ${note.id} | ${note.category} | ${note.title}`);
					if (lines.length === 0) {
						lines.push(cursor ? "No more notes." : "No notes yet. Use create_note to save one.");
					}
					if (page.next_cursor) {
						lines.push(`More notes are available. Call list_notes with cursor "${page.next_cursor}".`);
					}
					return {
						content: [{ type: "text", text: lines.join("\n") }],
						structuredContent: page,
					};
				},
			),
	);
}
