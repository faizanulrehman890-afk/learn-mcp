// A DELIBERATELY BAD version of get_note, kept only for the comparison in NOTES.md
// (Instruction 6). It is never registered in server.ts, so no client ever sees it.
// Compare it line by line with src/tools/get-note.ts.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getNote } from "../notes.ts";

export function registerBadGetNote(server: McpServer): void {
	server.registerTool(
		// Vague name: "data" could mean anything, so the model can't match it to "read my note".
		"data",
		{
			// No title, no description: the model has only the name and schema to guess from.
			// Loose schema: any string, no format, no limits, no description of what "q" is.
			// The model may pass a title or a search phrase instead of a note ID.
			inputSchema: z.object({ q: z.string() }),
			// No annotations, so the host can't tell this tool is read-only and safe.
		},
		async ({ q }) => {
			const note = await getNote(q);
			// No not-found handling: a wrong ID throws, and the model sees an opaque failure
			// with no hint that list_notes would find the right ID.
			if (!note) throw new Error("not found");
			// Raw JSON as text only: no structured content, no short summary, and the note's
			// body isn't marked as data, so text inside a note could read like an instruction.
			return { content: [{ type: "text", text: JSON.stringify(note) }] };
		},
	);
}
