# Access tokens and the game MCP

A person can let their own tools act as their character. They issue an
**access token** in the game (`token issue`), hand its secret to a small
program on their own machine (**the game MCP**), and their agent then reads,
writes, checks and runs exactly what the character could, never more. Every
act is the character's, and the authorship record says it came **through an
agent**, naming the token.

The design is the MCP build's
([game-mcp-slate](../slates/platform/game-mcp-slate.md) § 3, § 3a;
[cms-connectors-slate](../slates/platform/cms-connectors-slate.md) Parts 1–2).
Rodney's stream tokens (`rodney token`) are a separate, older store and are
not part of this ([livestream.md](./livestream.md)).

## The rulings this rests on

- ⚖ **You must be logged in to do anything.** There is no bodiless principal.
  The program logs the character in when it starts, and every tool acts
  through that character. When the program exits, the character leaves.
- ⚖ **A token adds no trust.** It only narrows what the character may do: by
  scope, by extent, by expiry. A code write still needs the character's own
  title and wizard flag over the path.
- ⚖ **A command can refuse agents** (opt-out). Playing is refused; operating
  and administering stay open (lens 4: *players stay players*).
- ⚖ **Only the authorship record carries the mark** in this build. Other
  ledgers can read it later.

## The token

`lib/identity/AccessToken.ts` is the value over one `access-token` document.
`api/access-token.ts` (`AccessTokenApi`) forwards to
`platform/idea/api/AccessTokenLogic.ts`, which is the token's only writer.

| what | how |
|---|---|
| secret | `sbg_` and 43 URL-safe characters, shown once at issue, never stored |
| id and path | the sha256 hex of the secret; the document lives at `/platform/access-tokens/<hex>`, so the door finds a token in one read |
| the record | `playerId`, `userId`, `name`, `scopes`, `extent` (or none), `issuedAt`, `expiresAt`, `lastUsedAt`, `revokedAt` |
| scopes | `read` · `write:content` · `write:document` · `write:source` · `run` · `illustrate` (`TOKEN_SCOPES`, closed; `illustrate` is issued only to the Prime Minister's seat and re-checked at every commission and approval) |
| defaults | scope `read`, no extent, 30 real days; a year at most (`token-expires-max`). A `write:source` token has the same defaults |
| names | one live name per character: a name you hold is refused until you revoke it, and an expired token keeps its name until it is revoked |
| dates | real dates told in UTC, with no year (*until 12 January*, *last used 3 minutes ago*) |

The kind (`documents/kinds/shell/access-token.kind.yaml`) is `secret: true`.
`DocumentApi.findByKey` and `listOfKind` return nothing for a secret kind, so
no command can enumerate tokens; the logic reads a person's own through the
private implementation. The kind's transport is `filed: access-token`.
`wipedWithAccounts` takes a token in the nightly reset with the account it
names.

Revoking stamps `revokedAt` and keeps the document, so a later call can be
told *the token "laptop" is revoked*. Revoking also closes the token's game
connections (`ConnectionApi.endTokenSessions`), so the character leaves if
that was its last connection. Each use stamps `lastUsedAt` at most once a
minute.

### The `token` verb

`documents/cmd/shell/token.command-view.yaml`, contributed to every player by
`Avatar`'s `commandContributions.self`. Out of the fiction, like
`client-layout`. The view carries `agents: refused`: a token cannot issue,
list or revoke tokens.

```
token issue <name> [--scope <list>] [--extent <path>] [--expires <duration>]
token list
token revoke <name>
```

The issue line's secret is tagged **`record:never`**: the frame is delivered
but never written to the frame store, so `recall` and scrollback reloads
never show it ([record-layer.md](./record-layer.md)). Every refusal is a reason
row under `documents/reasons/token/`.

## The two doors

A token reaches the game only through the doors every client already uses.
Neither door accepts a token *instead of* a body.

### REST: the CMS's web API

`AuthMiddleware.requireCaller` admits either a session cookie (with its CSRF
header on a write) or `Authorization: Bearer <secret>`. A bearer header that
does not admit is a 401; it never falls through to the cookie. The five CMS
routes take it (`tree`, `read`, `stat`, `write`, `diagnostics`); no other
route does. A GET asks `read` at the door; a write's scope is asked later, by
the funnel of the tree it writes.

The request then runs through the same attribution bridge a browser's does
(`CmsSession.runAsSessionPlayer`). Its token arm resolves **the token's own
character**, already loaded in the world, and plants the **mark** on the root.
No loaded body means nothing runs, as for a session.

### The socket: the game connection

`WebSocketService.handleUpgrade` reads a bearer header before the session.
Any valid token signs in; the grant is fixed on the `Interactive` when it is
built. `Login` goes straight to the token's character (no roster): an absent
body is stood up and the room sees it arrive, and a body a browser already
plays gains a second connection.

On a token connection:

- only `command`, `prompt-response`, `prompt-cancel` and `ping` are taken;
  anything else is refused *takes commands only*;
- every command is admitted again (`AccessTokenApi.readmit`: revoked,
  expired, `run` scope), then held to the extent by where the body **stands**
  (`Stuff.standsWithin`), then dispatched under a marked root;
- its close is always a leave: nothing waits for a program to come back. If a
  browser still holds the body, the body stays;
- nobody has heard or read anything because it is there
  (`HasInteractive.isAttended`): what comes while only an agent is connected
  waits for its person.

A refusal on a token connection is said to that connection only.

## The mark

`ExecutionContextApi.getActingAgent()` returns the `AgentMark` planted on the
root by `backend/` (and only `backend/`), or null when a hand is acting. The
mark is carried by every continuation, including a detached command body. It
answers its own questions: `allows(scope)`, `covers(path)` (segment-wise:
`/world/lot-7` does not cover `/world/lot-70`) and `refusal(need, path)`.

What reads it:

- **`AccessApi.agentRefusal(need, path)`**: asked first by each tree's write
  funnel (templates, documents, the source tree) and by the CMS's read gate.
  The character's own gates run after it, unchanged. The same funnels serve
  an in-game `write` or `edit` reached through `run`, so `run` does not get
  around a missing write scope.
- **The title predicates** in `AccessRegistry`: inside a marked act, a title
  outside the token's extent answers no, and the held extents are narrowed to
  the token's. A title act reached through `run` is held to the extent.
- **The dispatcher** (refusing agents, below).
- **The authorship record** (below).

A code path's extent is its namespace path (`ModuleApi.moduleIdOfUrl`): a
kernel file and a pack's `source/` file both read as `/world/x/Foo`. A file under
no namespace is outside every extent. `tree` outside the extent is refused;
there is no browsing of ancestors.

The mark carries the token's **id** (its document's leaf, the sha256 of the
secret — never the secret; cms D22), so work the token began can be read
again later.

### Reads through `run` (cms D8)

The read funnels ask `agentRefusal('read', path)` themselves, so a read
reached through `run` is held as the MCP's `read` tool is: a content row
(`TemplateApi.row` / `rowsUnder`, the doors `cat`, `ls`, `grep` and `cp`
read through), a document (`DocumentApi.read` / `list`), a code file
(`SourceTreeApi.read` / `list`) and the diagnostics. A document served to
the game whoever reads it (a catalogued kind, an edition by its path) is
the game's read, not the token's. `recall` and `query` are at no path: with
no `read` they are refused (`path` null asks the scope alone); with it their
answers are **filtered** to the extent, and nothing says what was left out.
⚠ A recalled frame records no place it was heard, so an extent-held token
recalls no frame at all (fail closed); the console ring likewise.

### Work a token began (cms D9)

A scheduled callback, a world-clock step (a coroutine's or a `do` script's
resume) and an engagement's emission and completion each ask
`AccessTokenApi.continues(claim)` before a marked step runs: the token is
read afresh and asked only that it still **stands** — no scope. The work
was admitted at its door under that door's scope (`run` for a command,
`illustrate` for a REST commission), and a token is never re-scoped, so
the scope holds while the token does; ⚠ asking `run` here dropped every
step of work begun through another door (a REST commission's drawing).
Revoked or expired, the step does not
run, its own handle is cancelled, and the character hears *"Stopped: the
token "…" is revoked."* / *"…expired on Dec 30."* (`AccessToken.stopRefusal`
— the stop line's own date, short month and day; the door's `token-expired`
keeps *"30 December"*), **once per piece of work** (one line per mark, so a
`do` script stopped at its own engagement and at its wait says it once);
barred or its account gone, it stops with no new line. What
waited on the step ends with it: an engagement ends with the abort reason
`token-stopped` (no abandonment recorded — the worker did not walk away),
and a script's resume, `every`, `when` or slice ends the script
`token-stopped` through the schedule's `onStop` (`ScheduleApi` and
`WorldClockApi` options), which `reportStop` does not word — the `Stopped:`
line was said. ⚠ An engagement's own `onAbort` still speaks its own
interruption line where it has one (*"Your search is interrupted."*): no
abort reason is silent framework-wide. A hand's continuation takes the
synchronous path, unchanged. The three funnels are enumerated by a test
that fails on a fourth.

Work with no deferred step (a detached async body) is held by the mark
itself: `AccessTokenLogic` keeps one live value per admitted id, `revoke`
marks it, and expiry is a clock compare, so the body's next gated call is
refused. ⚠ A re-found `AccessTokenLogic` singleton (a live reload of the
file) starts with no live values, and a mark made before keeps the value it
closed over — such a body runs on until its next deferred step, where
`continues` reads the store.

## Commands that refuse agents

A view, or one subcommand, declares `agents: refused | allowed` (absent means
allowed). `CommandDefinition.agentRefusal` reads it, and the dispatcher asks
it **before validators, binding and the controller** whenever a mark is
acting, on the shape that claims the line. The refusal is the row
`documents/reasons/command/agent-refused.reason.yaml`:
*"`{{ verb }}` can't be run through an agent."*

It reads the mark on the root, not the connection, so a refused verb is
refused however an agent reaches it: typed through `run`, inside an alias, or
in a `do` script (the bound and script paths ask too). A bare emote names its
own word; a sigil emote names `emote`. `allowed` exists so a subcommand can
reopen a view the view marks: `chat` refuses its line-sending fallthrough and
reopens `list`, `join`, `who` and the rest. `help <verb>` says it beside the
`compellable` line.

Marked in the platform pack: combat (`fight` whole, `attack`, `defend`,
`intervene`, `shoot`), votes (`poll vote`, `election vote`, `bill support` and
`oppose`, `court decide`, `forum vote`), taking a place's money (`coffers take`,
`coffers pay`), speech (`say`, `shout`, `whisper`,
`dm`, `reply`, `hail`, `call`, `talk`, `broadcast`), emotes (`emote`,
`flourish`, `react`), chat lines (`chat`'s fallthrough, `tune`'s posting
shape), and `token`. Not marked, by ruling: forum posts and replies, throwing
or casting at a target, standing for election, party and group management,
office acts, and `soul` (the emote catalogue is administering). An author
marks a pack's own playing verbs the same way.

## The authorship record

`AuthoringEvent.agent` is `{ token, id }` when the act came through a token
and absent when a hand did it. The author is the same either way: the
character's **identity path** (`/platform/agent/Avatar/<playerId>`), never
the row its body was cloned from. A source write records a row too, keyed on
the sandbox display path. See [provenance.md](./provenance.md).

## Versions

Every CMS read returns a **version**, a short fingerprint of the stored file
(12 hex of a sha256; `new` when nothing is there; `ContentVersion`). Every
write names the version it read and is refused when the file changed since.
The compare is each store's own, inside its per-path write section (cms D6),
so a browser tab, an agent, `edit` and the Studio cannot overwrite each other
whichever door each came through. See [cms.md § Versions](./cms.md).

## The MCP program

`packages/mcp` is a stdio MCP server an agent runs on its owner's machine. Two
settings come from the environment: `SAXONBERG_URL` (default
`http://localhost:2010`) and `SAXONBERG_TOKEN`. At start it signs the token's
character in over a game connection and serves six tools. A start the game
refuses exits with one line on stderr.

| tool | does | needs |
|---|---|---|
| `tree <tree> <path>` | the folder listing (`name/` for a folder, `name  (version …)` for a file) | `read` |
| `read <tree> <path>` | `Version ….`, a blank line, the file; a content row as the YAML an author writes | `read` |
| `write <tree> <path> <content> <version> [<kind>]` | saves and goes live if the version still matches; `new` creates, and a new document also names its `kind` (`msh`, `text`) or nothing is saved | the tree's write scope |
| `diagnostics [<tree>] [<path>]` | what broke, as the CMS pane shows it | `read` |
| `run <command>` | runs the command as the character and returns what it would have seen | `run` |
| `illustrate <action> …` | images over REST (`commission` · `approve` · `label` · `pens` · `spend` · `set`) — media.md | `illustrate` to commission or approve; `read` to read |

`<tree>` is `code` · `content` · `documents` (mapped 1:1 onto the CMS's
`source` · `content` · `document` backends in `Rest.BACKEND`). A content path
has no extension.

The program's words (`Prose.ts`): the game words every refusal, and the
program decides only the prefix. *Refused:* for a read, a `run` and any
refusal at the door; *Not saved:* for a write that did not land; *Saved;
live. Now version ….* or *Saved, but not live: <what broke>. Now version ….*
for one that did. A refusal a `run` meets (a scope, the extent, a refused
verb) replaces the game's own fragment with the prefixed line. The socket's
401 carries the same `{ error, reason, message }` body as the CMS door's,
so a refused sign-in (revoked, expired, unknown) is worded too. The lines a
`run` returns are plain text with the MML entities decoded, as a client
shows them.

`run`, a question and a long act (D15):

- A command that asks a question returns the lines so far and the question
  (a choice or a thing lists its options by label); the **next** `run` is
  sent as the answer (`prompt-response`). It is sent as the client's own
  answer would be (`Prose.answerTo`): `y`/`yes`/`n`/`no` for a yes-or-no, a
  choice's response for its label, a thing's id for its name; anything else
  as typed. ⚠ A thing the game asks for with no candidates (`lock` →
  *Lock what?* where nothing is lockable) cannot be answered by name: the
  game resolves a typed thing only among the matches it offered.
- `run` waits at most 60 real seconds, then returns what came and
  *Still running.*; what arrives later leads the next `run`'s answer.
- A connection lost mid-session (a restart, a revocation) is reopened once,
  on the next tool call; a reopen the game refuses is that call's answer.

`GameConnection` (the socket and its envelopes) is exported as
`@saxonberg/mcp/connection`. The wire harness's `Session` extends it: a test
depends on the program, never the reverse.

### Setup

In the game:

```
token issue laptop --scope read,write:content,run --extent /world/hinkley/lot-7
```

Then, from the repo root, for Claude Code:

```bash
claude mcp add saxonberg -e SAXONBERG_URL=http://localhost:2010 -e SAXONBERG_TOKEN=sbg_… -- node --import ./packages/mcp/node_modules/tsx/dist/loader.mjs packages/mcp/src/main.ts
```

Run it with `node` directly, never through `pnpm run`: stdout is the protocol
and a banner would corrupt it. The package README says the same.

## What it does not do

- **Acts at a distance.** Inside its extent, a `run` token can still do what
  needs no title and no place (`pay`, a `tpa` ride out, after which it is
  refused everything). The engine-held jurisdiction bound for `run` was
  spiked and failed (every verb was denied at its own freshly cloned
  controller); it is a deferred seam.
- **Blind in-game writes stay blind** (cms D7). `write`, `cp`, `mv` and an
  `edit` that names no version are held by scope and extent, queue in the
  store's write section with every other writer and land; they move the
  version, so a versioned writer after them is told it is stale, but they
  cannot be told they lost a race they were never in. `edit` names the
  version it read through its structured payload field `version`.
- **The Studio's class saves are unversioned** — its create names `new`;
  `commitClass` and `publishBlueprint` stay blind.
- **A content row has no diagnostics.** What the diagnostics pane carries is
  runtime errors (keyed to the controller or the backend, not the row) and
  code that does not compile, so a token held to an extent sees *No
  diagnostics.* for a row it broke. A row that would not load is refused at
  the write instead (*there is no class …*).
- **Grave acts get no server-side confirmation**; the agent's client prompts
  per tool (game-mcp-slate § 4.2).
- **No delete or rename tools** (cms-connectors-slate Part 3), no hosted MCP
  endpoint, no anonymous read-only MCP.
- **The character stands in the world while the program runs.** It hungers,
  tires and can be acted on like any idle body; the program keeps only the
  lines since the last `run`.
- **The law** has no provision yet on acting through agents and tokens, or on
  never giving a token to another person; the issue line says it, and code
  does not pretend to enforce it.

## Cross-references

[cms.md](./cms.md) · [connection.md](./connection.md) ·
[provenance.md](./provenance.md) · [access.md](./access.md) ·
[document-store.md](./document-store.md) ·
[command-spec.md](./command-spec.md) · [record-layer.md](./record-layer.md) ·
[testing.md](../testing.md)
