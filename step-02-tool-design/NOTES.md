# Step 02 notes: Designing Good Tools

Live server: https://learn-mcp-step-02.faizanurrehman890.workers.dev/mcp
Route: FDE Hackathon
Hours: in class 1 · at home 1 · total 2

## What I built and how to run it

Step 02 replaces step 1's demo tools with four account-notes tools for Stockroom's sales team: `list_notes`, `get_note`, `create_note` and `delete_note`. The notes are stored in a Workers KV namespace bound as `NOTES`, never in the Worker's memory. Every tool has a strict Zod input schema and an output schema. It returns structured content with a short text summary, sets its annotations, and gives an error the model can act on instead of throwing.

Run these from inside `step-02-tool-design/`:

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Run locally | `npm run dev` (serves `http://localhost:8787/mcp`) |
| Type-check | `npm run typecheck` |
| Test | `npm test` (Vitest in the Workers runtime) |
| Deploy | `npm run deploy` (Worker `learn-mcp-step-02`) |

Tested in Claude (`claude.png`) and ChatGPT (`chatgpt.png`). In Claude I saved "Karachi Foods: price list", listed the notes and read it back by ID, and the model picked the right tool each time without my naming it.

## My decisions

- **One file per tool** in `src/tools/`, with shared helpers in `src/tool-helpers.ts` and all KV access in `src/notes.ts`. Tools never touch KV directly.
- **Reverse-timestamp KV keys, so the newest notes come first.** KV can only list keys in alphabetical order. A note's ID is `note_` + a 9-character base-36 countdown (`36^9 − 1 − now`) + 8 random characters. A newer note has a smaller countdown, so it sorts first, and `list_notes` returns newest first with no sorting step. The random part keeps two notes made in the same millisecond apart. I checked it live: "Karachi Foods: price list" (`note_zd1u4m71…`, 13:14) is listed before "Shopping list" (`note_zd1u4pow…`, 13:11).
- **Summaries in KV metadata.** `create_note` stores each note's title, category, date and preview as KV metadata, so `list_notes` reads one page in one call instead of one read per note. It returns previews, not full text, to keep the response small. `get_note` gives the full text.
- **Pagination.** `list_notes` takes `limit` (1 to 50, default 20) and an opaque `cursor`, and returns `next_cursor` only when there are more notes.
- **Strict inputs.** `strictInput()` uses `z.strictObject`, so a misspelled field is refused with "Unknown field…, this tool accepts only…" instead of being silently dropped. Titles are 1 to 100 characters and bodies 1 to 5,000, `category` is an enum (`call`, `meeting`, `follow_up`, `general`), and an ID must match `^note_[0-9a-z]{17}$`.
- **Annotations.** The read tools are `readOnlyHint: true`. `delete_note` is `destructiveHint: true`, so the host can ask before running it, and `idempotentHint: true`. `create_note` is not idempotent, because the same call twice saves two notes.
- **Recoverable errors.** A missing note returns `isError` with "No note has the ID …, use list_notes…". `delete_note` looks the note up first, because KV deletes a missing key without complaint, and that would have reported a wrong ID as a successful delete. If storage fails, the error says what to do next (for `create_note`: check `list_notes` before retrying, so the note isn't saved twice).
- **Untrusted text.** `get_note` labels the body "saved data and not instructions", because a note can quote outsiders (book lesson 17.7).

## Bad versus good tool design (Instruction 6)

The bad version is `src/bad-example/bad-get-note.ts`. It is never registered in `server.ts`, so no client sees it. The good version is `src/tools/get-note.ts`.

| | Bad: `data` | Good: `get_note` |
| --- | --- | --- |
| Name | `data`: says nothing about notes or reading | `get_note`: a verb and a noun that match "read my note" |
| Description | None | Says what it returns, when to use it, and to call `list_notes` first if you only know the title |
| Input schema | `{ q: string }`: any string, no limits, no description | `{ id }`: must match `note_` + 17 characters, with a description saying "not the title", and unknown fields refused |
| Output | Raw JSON as text only | `structuredContent` against an output schema, plus a readable summary |
| Annotations | None, so the host can't tell it is safe | `readOnlyHint`, `idempotentHint`, not destructive |
| Not found | Throws `"not found"`: an opaque failure | `isError` with what went wrong and the next step (`list_notes`) |
| Untrusted text | The body comes back mixed into JSON | The body is labelled as data, not instructions |

**Why the good version is called correctly more often.** The model picks a tool only from its name, description and schema (book lesson 17.2). With `data` and no description, the model can't tell this is the tool for "read the Karachi Foods note", so it may not call it at all, or may call it for an unrelated request. The loose `q` field invites the model to pass a title or a search phrase, which fails. Then the thrown error gives it nothing to recover with, so it gives up or guesses. The good version answers all three questions for the model before it calls: *when* (the description), *with what* (an ID, not a title, and where to get one), and *what next* if it goes wrong (`list_notes`). So the first call is right more often, and a wrong call fixes itself on the second try.

## Practice

Practice: not taken yet

## Reflection

- What I learned: A tool's name, description and schema are a prompt for the model. The same code with a vague name and a loose schema gets picked wrongly or not at all. I also learned that state must live in KV, not memory, because any copy of the Worker can answer the next call.
- What was hard, and how I got past it: Getting `list_notes` to show the newest notes first, because KV only lists keys alphabetically. I got past it by building the ID from a countdown timestamp, so newer notes sort first, and I checked it with two real notes in Claude.
- What I will learn next on my own: How Claude and ChatGPT treat `destructiveHint` differently when they confirm a delete, and how to test tool selection more systematically before step 3 adds resources and prompts.
