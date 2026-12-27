import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { deleteNote, getNote, NoteId } from "../notes.ts";
import { noteNotFound, strictInput, withStorage } from "../tool-helpers.ts";

const DeleteNoteInput = strictInput({ id: NoteId });

const DeleteNoteOutput = z.object({
	id: NoteId,
	title: z.string().describe("The title of the note that was deleted."),
	deleted: z.literal(true).describe("Always true: a failed delete returns an error instead."),
});

export function registerDeleteNote(server: McpServer): void {
	server.registerTool(
		"delete_note",
		{
			title: "Delete a note",
			description:
				"Permanently delete one saved account note, by ID. It cannot be undone. Use this only when the user asks to delete or remove a particular note. If you only know the title or topic, use list_notes to find the ID, or get_note to check what the note says.",
			inputSchema: DeleteNoteInput,
			outputSchema: DeleteNoteOutput,
			annotations: {
				readOnlyHint: false,
				destructiveHint: true, // lets the host ask the user before it runs
				idempotentHint: true, // deleting the same note again changes nothing more
				openWorldHint: false,
			},
		},
		async ({ id }) =>
			withStorage("The note may not have been deleted. Check with list_notes.", async () => {
				// KV deletes a missing key without complaint, so look first. Otherwise a wrong ID
				// would be reported to the user as a successful delete.
				const note = await getNote(id);
				if (!note) return noteNotFound(id);
				await deleteNote(id);
				return {
					content: [{ type: "text", text: `Deleted the note "${note.title}" (${id}).` }],
					structuredContent: { id, title: note.title, deleted: true as const },
				};
			}),
	);
}
