# Step 01 notes: Hello World MCP server

**Live MCP URL:** https://learn-mcp-step-01.faizanurrehman890.workers.dev/mcp
Route: FDE Hackathon
Hours: in class 1 · at home 1 · total 2
Practice: skipped (not taken yet)

A minimal remote MCP server on Cloudflare Workers, with two read-only tools: `greet` (takes a `name`) and `get_time` (takes an optional IANA `timezone`, UTC by default). No auth yet.

## How to run, test and deploy

Run these from inside `step-01-hello-world/`:

| Task | Command | Notes |
| --- | --- | --- |
| Install | `npm install` | |
| Run locally | `npm run dev` | Serves `http://localhost:8787/mcp` (other paths return 404). |
| Type-check | `npm run typecheck` | Generates Worker types (`cf workers types`), then runs `tsc` with `noEmit`. |
| Test | `npm test` | Vitest inside the Workers runtime (`@cloudflare/vitest-plugin`). |
| Deploy | `npm run deploy` | `cf deploy` to the Worker `learn-mcp-step-01`. Needs `npx cf auth login` first. |

To inspect it locally, start the MCP Inspector (`npx -y @modelcontextprotocol/inspector@2.20.0`), add a **streamable-http** server at `http://localhost:8787/mcp`, and set **Settings → Protocol Era** to **Modern (2026-07-28)**. The Inspector defaults to the older handshake, which the server also accepts.

## How the server is built

- `src/index.ts` creates the handler **once**, at module level: `createMcpHandler(createServer, { route: "/mcp" })`. It is handed the factory function, never a finished server.
- `src/server.ts` is that factory. The handler calls it for **every request**, and it builds a brand-new `McpServer` and registers the tools on it.
- `src/tools/` holds one file per tool, each with a Zod `z.object` input and output schema, read-only annotations and a short text summary plus `structuredContent`.
- Packages: `agents` 0.38.1, `@modelcontextprotocol/server` 2.6.0 (MCP SDK v2, the version `agents` asks for), `zod` 4.6.7, TypeScript 7.1.2, `cf` 1.4.0.

## Why `McpServer` must be built per request, not at module level

A Worker creates the **handler** once, when it starts, but builds a **new `McpServer` for every request** inside `createServer()`. One copy of a Worker (an *isolate*) handles many requests at the same time, and anything at module level is shared by all of them.

If `new McpServer(...)` moved to module level, all 20 requests in our statelessness test would share **one** server object. An MCP SDK server is built to serve one connection at a time: it remembers which request it is answering and where to send the reply. With 20 requests arriving together, they would overwrite each other's connection, and the test would fail in one of three ways:

1. **Crossed replies.** A reply goes to the wrong request, so "User 3" gets the answer meant for "User 7", or a request never gets an answer and the test times out.
2. **Errors.** The second request finds the server already busy with the first and fails with an "already connected" error instead of a greeting.
3. **Tools registered twice.** If registration also ran per request on that shared server, the second request would fail because `greet` already exists.

Worse, the bug might not show up when testing by hand, one request at a time. It only appears under real traffic, when requests overlap. That is why the test (`test/stateless.test.ts`) sends 20 calls at once, "User 1" to "User 20", and checks that every reply carries exactly its own name. It is also why the 2026-07-28 MCP spec removed sessions: the server keeps nothing in memory between requests. Anything that has to last goes in a store (KV, D1, Neon or a Durable Object), never in a module-level variable.

## Things I ran into

- **workers.dev subdomain.** The first deploy failed because a new Cloudflare account has no `workers.dev` subdomain. It has to be registered once in the dashboard (Workers & Pages → Account details → Subdomain). `cf` 1.4.0 has no command for it.
- **`Mcp-Name` header.** In the 2026-07-28 protocol, a `tools/call` must also send the tool's name in an `Mcp-Name` header that matches the body. Claude, ChatGPT and the Inspector do this themselves; it only matters when testing with curl.
- **`Host` header in tests.** Calling `exports.default.fetch` in Vitest sends no `Host` header, and the handler refuses requests without one, so the test sets `Host: localhost`.
- **Cold start in tests.** The first request loads `agents` and the SDK and takes about 3 seconds in the test runtime, so the test has a 30-second timeout.

## Screenshots

- [`claude.png`](claude.png): Claude calling `greet` through the custom connector.
- [`chatgpt.png`](chatgpt.png): ChatGPT calling `greet` through the custom MCP plugin.

## Reflection

- What I learned: How to build a stateless remote MCP server in TypeScript using createMcpHandler and MCP SDK v2, and deploy it to Cloudflare Workers.
- What was hard and how I got past it: Setting up the workers.dev subdomain for the first deployment and fixing the missing Host header in the concurrent test; I got past them by configuring the subdomain in the Cloudflare dashboard and adding Host: localhost to the test fetch requests.
- What I will learn next on my own: How to add OAuth authentication and persistent storage (like D1 or KV) to MCP servers in the upcoming steps.
