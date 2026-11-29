# MCP slate — one MCP for every agent that reaches the game from outside

> **Status: DESIGNED** — 2026-11-29, out of capital demand ([budget-slate](./budget-slate.md) § *Driving the books*), and
> folding in [cms-connectors-slate](./cms-connectors-slate.md) Part 2 (the authoring tools, 2026-09-01; promoted to *the
> primary creator path* 2026-10-04). Nothing is built. Rulings — the owner: *"yes to all"*.
> **Left:** scoped personal access tokens (the prerequisite — cms-connectors Part 1; ⚠ no non-session auth exists in the
> backend) · the server, beside the game · the five tools · versioned writes · the attribution mark
> **Size:** a small build after the tokens (the tools are 1:1 with shipped methods; the wire client exists)

## 0. Why **[DECIDED]**

The owner: *"I'm gonna wanna manage the budget myself through just driving a claude agent through a live browser or
whatever we need to do once we stand up the demo instance. we might want to invest in building an MCP"* — and *"I know we
talked about one for the CMS. I assume one MCP covers all use cases."* At launch the owner is caretaker of nearly
everything, which makes them the game's busiest operator; and creators who bring an agent *"wont even use the cms UI."*

## 1. The tools (cms-connectors Part 2)

| tool | wraps | note |
|---|---|---|
| `tree` | `CmsApi.listTree` | |
| `read` | `CmsApi.read` | returns a version (§ 3) |
| `write` | `CmsApi.write` | going live is already in this path (validate · persist · reload); must match the version |
| `diagnostics` | `/api/cms/diagnostics` | what an agent needs to see if its edit broke something |
| `run` | a verb through the command bus | ⭐ *`run` + reading the envelope IS the live-drive loop* (Part 2a) |

An MCP tool carries a schema and a description, so every operation afforded to an agent is documented by construction —
`callable == visible == cared-about` extended to agents.

## 2. ⭐⭐ One MCP, every use case **[DECIDED]**

| use case | tools |
|---|---|
| creators authoring content and code | `tree` · `read` · `write` · `diagnostics`, and `run` to try it |
| the owner as caretaker — appointments, assessments, holds, the offering, court day | `run` as the owner's character |
| a build's drive and walk | `run` + the envelope (today's drives use a browser) |
| the soak lane's checks | `read` · `run` |

**Not here:** a player's own automaton runs **inside** the server (*MCP earns its place only across a boundary* —
[llm-content-slate](./llm-content-slate.md)); the books stay repo edits (budget-slate).

## 3. The rules **[DECIDED]**

1. **The token decides what it can do.** Scopes: `read` · `write:content` · `write:source` · `run` · optionally **one
   extent** (a token good only for your own parcel — a leaked token nearly harmless) · an expiry. A creator's token has
   no `run`; the owner's does. (Settles cms-connectors open questions 1 and 6.)
2. **Beside the server, through the same doors every client uses** — the REST API for `tree`/`read`/`write`/
   `diagnostics`, the game's **real wire** for `run` (the `packages/wire` harness — [testing.md](../../testing.md)).
   **No new trusted path**: the server enforces every gate as it does for a person typing; an agent can do nothing its
   token's character could not. (Settles open question 3.)
3. **Every act lands on the attribution bridge** as the token's character, **marked as done through an agent, the token
   named** — authorship stays the labor plane, and the record tells a hand from an agent. (Open question 4.)
4. **Writes carry a version** — `read` returns one, `write` must match it — so an agent, Monaco and an editor cannot
   silently overwrite each other: optimistic concurrency, not last-write-wins. (Open question 5.)
5. **Confirmation lives in the client** — Claude Code asks per tool; `read` apart from `run` lets reads be allowed freely
   and `run` stay behind a prompt.
6. **No anonymous read-only MCP for now** — a leak surface with no user. (Open question 7.)
7. **Until it exists**, an agent can drive the live client in a browser (the chrome-devtools MCP) — it works, but clicks a
   UI and is brittle.

## 4. Open

1. How the server holds a token, and where it may run (the owner's machine; beside the demo box).
2. Whether any act wants a server-side confirmation beyond the client's prompt (an offering opening; a sentence).
