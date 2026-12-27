import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { createNote, Note, NoteCategory } from "../notes.ts";
import { strictInput, withStorage } from "../tool-helpers.ts";

const CreateNoteInput = strictInput({
	title: z
		.string()
		.trim()
		.min(1)
		.max(100)
		.describe("A short title that names the customer or topic, for example \"Karachi Foods: price list\". 1 to 100 characters."),
	body: z
		.string()
		.trim()
		.min(1)
		.max(5000)
		.describe("The note's full text, for example \"Called Ali, wants a price list on Friday.\" 1 to 5,000 characters."),
	category: NoteCategory.default("general").describe(
		"The kind of note: call (a phone call), meeting, follow_up (something still to do) or general (anything else). Defaults to general.",
	),
});

export function registerCreateNote(server: McpServer): void {
	server.registerTool(
		"create_note",
		{
			title: "Create a note",
			description:
				"Create and save a new account note, such as what a customer said or what to do next. Use this when the user asks to save, add, write down or remember something about an account. It always adds a new note and cannot edit an existing one. To read saved notes, use list_notes or get_note.",
			inputSchema: CreateNoteInput,
			outputSchema: Note,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false, // only adds; never overwrites a note
				idempotentHint: false, // the same call twice saves two notes
				openWorldHint: false,
			},
		},
		async (input) =>
			withStorage(
				"The note may not have been saved. Check with list_notes before calling create_note again, so it isn't saved twice.",
				async () => {
					const note = await createNote(input);
					return {
						content: [{ type: "text", text: `Saved the note "${note.title}" with ID ${note.id}.` }],
						structuredContent: note,
					};
				},
			),
	);
}
