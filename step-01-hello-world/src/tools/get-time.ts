import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const GetTimeInput = z.object({
	timezone: z
		.string()
		.trim()
		.min(1)
		.max(64)
		.optional()
		.describe(
			"An IANA timezone name such as \"Asia/Karachi\", \"Europe/London\" or \"America/New_York\". Leave it out to get the time in UTC.",
		),
});

const GetTimeOutput = z.object({
	timezone: z.string().describe("The IANA timezone the local time is shown in."),
	local: z.string().describe("The current date and time in that timezone, human-readable."),
	utc: z.string().describe("The same instant as an ISO 8601 UTC timestamp."),
});

// Intl throws a RangeError for a name it doesn't know, so this is our validity check.
function isValidTimeZone(timeZone: string): boolean {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone });
		return true;
	} catch {
		return false;
	}
}

export function registerGetTime(server: McpServer): void {
	server.registerTool(
		"get_time",
		{
			title: "Get the current time",
			description:
				"Return the current date and time, in UTC or in one IANA timezone. Use this when the user asks what time or date it is, here or somewhere else.",
			inputSchema: GetTimeInput,
			outputSchema: GetTimeOutput,
			annotations: {
				readOnlyHint: true,
				idempotentHint: false, // the answer changes every second
				openWorldHint: false,
			},
		},
		async ({ timezone = "UTC" }) => {
			if (!isValidTimeZone(timezone)) {
				// A recoverable error the model can act on, rather than a thrown exception.
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `"${timezone}" is not a known IANA timezone. Try a name like "Asia/Karachi" or "Europe/London", or leave timezone out for UTC.`,
						},
					],
				};
			}

			const now = new Date();
			const local = new Intl.DateTimeFormat("en-US", {
				timeZone: timezone,
				dateStyle: "full",
				timeStyle: "long",
			}).format(now);
			const output = { timezone, local, utc: now.toISOString() };
			// The formatted UTC time already ends in "UTC", so only name other zones.
			const summary = timezone === "UTC" ? `It is ${local}.` : `It is ${local} (${timezone}).`;

			return {
				content: [{ type: "text", text: summary }],
				structuredContent: output,
			};
		},
	);
}
