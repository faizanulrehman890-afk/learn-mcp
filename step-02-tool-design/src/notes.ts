import { env } from "cloudflare:workers";
import { z } from "zod";

// Notes live in Workers KV, never in a module-level variable: Cloudflare runs many
// copies of this Worker, and each copy has its own memory that can vanish at any time.
const KEY_PREFIX = "note:";
const PREVIEW_LENGTH = 100;

export const NoteCategory = z.enum(["call", "meeting", "follow_up", "general"]);

export const NoteId = z
	.string()
	.regex(/^note_[0-9a-z]{17}$/, {
		error:
			"Not a valid note ID. An ID is \"note_\" followed by 17 lowercase letters or digits. Use list_notes to find the right one.",
	})
	.describe("The note's exact ID, as returned by list_notes or create_note. Not the title.");

export const NoteSummary = z.object({
	id: NoteId,
	title: z.string().describe("The note's title."),
	category: NoteCategory.describe("The kind of note."),
	created_at: z.string().describe("When the note was created, as an ISO 8601 UTC timestamp."),
	preview: z.string().describe("The start of the note's text, on one line. Ends in … if there is more."),
});
export type NoteSummary = z.infer<typeof NoteSummary>;

export const Note = NoteSummary.omit({ preview: true }).extend({
	body: z.string().describe("The note's full text, as its author wrote it."),
});
export type Note = z.infer<typeof Note>;

const noteKey = (id: string) => `${KEY_PREFIX}${id}`;

// KV lists keys in alphabetical order only. Counting the time down instead of up puts
// the newest note first, and the random part keeps two notes made together apart.
function newNoteId(now: number): string {
	const countdown = (36 ** 9 - 1 - now).toString(36).padStart(9, "0");
	const random = Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => (n % 36).toString(36)).join("");
	return `note_${countdown}${random}`;
}

function toPreview(body: string): string {
	const characters = Array.from(body.replace(/\s+/g, " "));
	return characters.length > PREVIEW_LENGTH
		? `${characters.slice(0, PREVIEW_LENGTH).join("")}…`
		: characters.join("");
}

export async function createNote(input: Pick<Note, "title" | "body" | "category">): Promise<Note> {
	const now = new Date();
	const note: Note = { id: newNoteId(now.getTime()), ...input, created_at: now.toISOString() };
	const { body, ...rest } = note;
	const summary: NoteSummary = { ...rest, preview: toPreview(body) };
	// The summary is stored as metadata, which KV returns when it lists keys. So
	// list_notes needs one read for a whole page, not one read per note.
	await env.NOTES.put(noteKey(note.id), JSON.stringify(note), { metadata: summary });
	return note;
}

export async function getNote(id: string): Promise<Note | null> {
	const stored = await env.NOTES.get(noteKey(id), "json");
	return stored === null ? null : Note.parse(stored);
}

export async function listNotes(
	limit: number,
	cursor?: string,
): Promise<{ notes: NoteSummary[]; next_cursor?: string }> {
	const page = await env.NOTES.list({ prefix: KEY_PREFIX, limit, cursor });
	const notes = page.keys.map((key) => NoteSummary.parse(key.metadata));
	return page.list_complete ? { notes } : { notes, next_cursor: page.cursor };
}

export async function deleteNote(id: string): Promise<void> {
	await env.NOTES.delete(noteKey(id));
}
