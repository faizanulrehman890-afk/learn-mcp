import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * An input schema that rejects fields it doesn't know. A plain z.object drops them
 * silently, so a misspelled field would look like it worked and give a wrong answer.
 */
export function strictInput<Shape extends z.ZodRawShape>(shape: Shape) {
	const allowed = Object.keys(shape).join(", ");
	return z.strictObject(shape, {
		error: (issue) =>
			issue.code === "unrecognized_keys"
				? `Unknown field: ${issue.keys.join(", ")}. This tool accepts only: ${allowed}.`
				: undefined,
	});
}

/** An error the model can read and act on, rather than a thrown exception. */
export function toolError(text: string): CallToolResult {
	return { isError: true, content: [{ type: "text", text }] };
}

export function noteNotFound(id: string): CallToolResult {
	return toolError(
		`No note has the ID ${id}. It may have been deleted, or created less than a minute ago and not visible everywhere yet. Use list_notes to see the current notes and their IDs.`,
	);
}

/** Runs a storage call. If KV fails, logs the cause and tells the model what to do next. */
export async function withStorage(
	nextStep: string,
	run: () => Promise<CallToolResult>,
): Promise<CallToolResult> {
	try {
		return await run();
	} catch (error) {
		console.error("Notes storage failed", error);
		return toolError(`The notes storage did not respond as expected. ${nextStep}`);
	}
}
