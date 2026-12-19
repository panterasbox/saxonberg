# @saxonberg/mcp — the game MCP

A small program an agent (Claude Code) runs on your own machine. It holds an
**access token** you issued in the game and reaches the game only through the
doors every client uses: the CMS's web API and a real game connection. When it
starts it logs your character in; when it exits, your character leaves.

Six tools: `tree`, `read`, `write`, `diagnostics`, `run`, and `illustrate` (the
game's images: a label, the set, the pens, the spend, and — with the
`illustrate` scope, which only the Prime Minister's seat may issue — commission
and approve). A file tool names a tree — `code`, `content` or `documents` — and
a path within it.

## Setup (Claude Code)

In the game: `token issue laptop --scope read,write:content,run --extent <your lot>`
— the secret is shown once. Then, from the repo root:

```bash
claude mcp add saxonberg -e SAXONBERG_URL=http://localhost:2010 -e SAXONBERG_TOKEN=sbg_… -- node --import ./packages/mcp/node_modules/tsx/dist/loader.mjs packages/mcp/src/main.ts
```

`SAXONBERG_URL` defaults to `http://localhost:2010`. Run the program with
`node` directly, never through `pnpm run` — stdout is the protocol, and a
banner would corrupt it. (`--import tsx` resolves from the working
directory, and `tsx` is this package's, so from the repo root it is named by
path; from `packages/mcp` it is `node --import tsx src/main.ts`.)

## In this package

- `src/main.ts` — wiring and shutdown.
- `src/Tools.ts` — the six tools (`illustrate` over the images routes), and `run`'s question and long-act handling.
- `src/Rest.ts` — the CMS client (the bearer header, the tree → backend map).
- `src/Prose.ts` — the program's words: *Saved; live.* · *Not saved:* · *Refused:*.
- `src/GameConnection.ts` — the socket and its envelopes; exported as
  `@saxonberg/mcp/connection`, which the wire harness's `Session` extends.

How tokens work is [docs/subsystems/access-tokens.md](../../docs/subsystems/access-tokens.md).
