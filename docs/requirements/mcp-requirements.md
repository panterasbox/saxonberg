# The game MCP — requirements

**Kind:** infra (with a small player-facing surface: the `token` verb).
**Leads from:** kernel. First consumers, in this build: the owner's caretaker acts through `run`; a creator writing a
content row in their own parcel through `write`; this build's own drive, which drives the game through the MCP.
**Scope estimate:** about 6 waves, a 13-step blocking drive, the platform pack plus a new client program beside the
game; one shared mechanism changes (how the backend knows who is calling: a second way in beside the session), so the
plan censuses every route and gate that reads the caller.

One MCP for every agent that reaches the game from outside ([game-mcp-slate](../slates/platform/game-mcp-slate.md),
designed 2026-11-29, folding in [cms-connectors-slate](../slates/platform/cms-connectors-slate.md) Part 2). It is a small
program that runs **on the person's own machine**, beside their agent (Claude Code), holding a personal **access token**
the person issued in the game. It reaches the game only through the doors every client already uses — the CMS's web API
for reading and writing the trees, and a real game connection for running a command — so an agent can do nothing the
token's character could not do by typing. Every act is the character's, recorded as done **through an agent, the token
named**. It serves creators authoring content, the owner as caretaker running office acts, and builds driving the game.
It never plays a character (conduct rule 8; the slate § 3a).

## What already exists

- **The CMS** ([cms.md](../subsystems/cms.md)): browse, read and write the code, content and document trees, with
  diagnostics; a write goes live at once (validate, save, reload). Today it works only for a signed-in browser with the
  same person's character in the game; writes are last-write-wins (no version).
- **The game connection**: a command typed anywhere comes back as one envelope; a body may have several connections at
  once (two tabs). The test harness speaks it, but signs in only test characters.
- **Authorship** ([provenance.md](../subsystems/provenance.md)): every save is recorded to the acting character. Nothing
  records *how* the act arrived.
- **Sign-in**: Google, Twitch, Kick; nothing else. There is no token of any kind.
- **Law**: conduct rule 8 — *"nothing — an AI agent or a hidden script — plays a character for you."* The Compact has
  no provision on tokens or acting through tools.
- **No MCP exists**; agents drive the live client through a browser today.

**Therefore what is genuinely new here is:** the access token (issue, list, revoke, scoped, with an extent and an
expiry) as the backend's second way in; acting as your character without a game tab open; versions on reads and writes;
the *through an agent* mark on the record; and the MCP program with its five tools. The five tools themselves wrap what
the CMS and the game connection already do.

## Goals

- A person can issue, list and revoke **access tokens** in the game, each scoped to what it may do and where.
- An agent holding a token can **browse, read, write and check** the trees exactly as its character could through the
  CMS, with no game tab open.
- An agent can **run a command** as the character and read the answer, inside the token's extent.
- Two writers can **never silently overwrite** each other: a write names the version it read.
- The record tells **a hand from an agent**: every act through a token is the character's, marked with the token.
- Nothing an agent does is beyond what the character may do; a leaked token is bounded by its scopes, extent and expiry.

## Non-goals

- **Reporting workstation work to the alpha server** (publication-slate § 2, releases-slate § 0): not the MCP's job —
  the game server's own authoring record credits every act that lands through it (owner, 2026-12-13: *"wouldn't the
  game server's authoring service do everything?"*). Code written in git and landed by merge → its credit is
  [publication-slate](../slates/platform/publication-slate.md)'s, reworded there to say so.
- **An anonymous, read-only MCP** → nowhere, deliberately (the slate § 3.6: a leak surface with no user).
- **A server-side confirmation for grave acts** (an offering opening, a sentence) → game-mcp-slate § 4.2, after use
  shows which acts want one; the agent's client prompts per tool today.
- **NPCs commissioned to do LLM work** → [automata-slate](../slates/engine/automata-slate.md) and the employment
  machinery; an NPC holds no token.
- **A Compact provision on acting through agents and tokens** → a note owed to the law (below); written in its own
  conversation, not this build.
- **Hosting the MCP for people** (a remote MCP endpoint) → nowhere for now; it runs on your own machine.

## Placement

Kernel: the token, the second way in, versions and the agent mark are platform substrate every copy of the game wants
(a private copy's owner drives their game with an agent too). The MCP program ships in the repo beside the game, as
the test harness does, and talks to any server by its address. The `token` verb is the platform pack's.

## Collisions

- **The CMS editor** gains versions: a stale save in a browser tab is refused instead of overwriting an agent's write
  (and the reverse).
- **Your own character**: `run` acts through your body like a second tab. If you are already playing, the agent's
  commands land on the body you are playing; if you are not, `run` brings your character into the world (others see you
  arrive, as at any login) and it leaves when the MCP disconnects.
- **The word *token***: the fiction has keys and travel credentials; *access token* is the out-of-fiction name, and the
  verb lives with the other out-of-fiction verbs.
- **Builds' drives and the soak lane** can drive through the MCP instead of a browser (the slate § 2); this build's own
  drive does.

## The surface

**The command sheet**

| command | does |
|---|---|
| `token issue <name> [--scope <list>] [--extent <path>] [--expires <duration>]` | makes a token and shows its secret **once**. Scopes: `read` · `write:content` · `write:document` · `write:source` · `run`, comma-separated — one write scope per tree the CMS writes (content rows, the document tree, code). |
| `token list` | your tokens: name, scopes, extent, expiry, last used. Never the secret. |
| `token revoke <name>` | the token stops working at once. |

**How a person gets it:** innate — every person, anywhere (an out-of-fiction verb, like `client-layout`). A character with
no account behind it (an NPC) has none.

**The MCP's tools** (what an agent sees; each with a schema and a description):

| tool | does | needs |
|---|---|---|
| `tree <path>` | the folder listing, as the CMS shows it | `read` |
| `read <path>` | the file and its **version** | `read` |
| `write <path> <content> <version>` | saves and goes live, if the version still matches | the scope for the path's tree: `write:content` (content rows), `write:document` (the document tree), `write:source` (code) |
| `diagnostics [<path>]` | what broke, as the CMS's diagnostics pane shows it | `read` |
| `run <command>` | runs the command as your character; returns what you would have seen | `run` |

**The transcript**

```
> token issue laptop --scope read,write:content,run --extent /world/hinkley/lot-7 --expires 30d
Token "laptop" issued: read, write:content, run, within /world/hinkley/lot-7, until 12 January.
  sbg_7Kq2…x9   ← shown once; keep it somewhere safe.

> token list
  laptop   read, write:content, run   /world/hinkley/lot-7   until 12 January   last used 3 minutes ago
  books    read, run                  everywhere             until 1 March      never used

> token revoke laptop
Token "laptop" revoked. It stops working now.
```

What an agent's tool calls answer (prose the MCP returns):

```
write /world/hinkley/lot-7/thing/bench.yaml (version 41)   → Saved; live. Now version 42.
write … (version 41, but it is 42)                         → Not saved: changed since you read it (now version 42). Read it again.
write /platform/… (no write:source)                        → Not saved: this token cannot write code.
write /home/… (no write:document)                          → Not saved: this token cannot write documents.
write /platform/… (write:source, but no title + wizard)    → Not saved: you hold no title over /platform/….
run "look" (outside the extent)                            → Refused: this token runs only within /world/hinkley/lot-7.
any tool (revoked or expired)                              → Refused: the token "laptop" is revoked.
run "look"                                                 → the same lines you would see, then the outcome.
```

**What others see:** nothing marks an agent's command to bystanders — your character acts as you would. If `run`
brings you into the world, the room sees you arrive and, when the MCP disconnects, leave.

**Names:** *access token*; the scope words `read`, `write:content`, `write:document`, `write:source`, `run`; *extent*; *version*.

**Defaults and settings:** `--scope` defaults to `read`; `--extent` defaults to none (the token reaches what the
character reaches); `--expires` defaults to 30 real days, at most a year. A token's secret is shown once and stored only
hashed.

**Costs and who may:** free. Any person may issue tokens for their own character. ⚖ `write:source` adds no trust: a
code write passes only where the character itself holds title and the wizard flag over the path — the token is the
character's own pen, never more (owner, 2026-12-13). ⚖ A token's `run` reaches only what its character could do, only
inside its extent; an office's acts through a token are that office's acts, marked (the autopen) (owner, 2026-12-13).

**What happens on its own:** a token stops working at its expiry; an MCP's game connection drops when the program exits
and the character leaves as at a logout.

**The law's notes:** conduct rule 8 (playing through an agent is forbidden) is unchanged and enforced mostly by extent.
**Owed to the law, not built here:** a provision on acting through agents and tokens, and on who holds a token at the
root — the Compact has none.

**The author's surface:** the five tools' names, schemas and descriptions are the contract an agent reads.

**Who carries it:** players only — a token is an account's, issued for one of its characters. NPCs hold none
(commissioned LLM work is an NPC acting as itself; § 3a).

**The examples it ships:** none (no substrate others build on).

**The screen:** none; the token lines are text.

## Surface decisions

- ⚖ **Source writes only with the pen** (owner, 2026-12-13).
- ⚖ **A write scope per tree** — `write:content`, `write:document`, `write:source` (owner, 2026-12-13).
- ⚖ **Run at any extent the character reaches, marked as the office's act; no new law now** (owner, 2026-12-13).
- ⚖ **No reporting half** — the server's authoring record credits every act (owner, 2026-12-13).
- **One MCP, five tools** (the slate § 2, *yes to all*).
- **The MCP runs on your machine** and talks to the game by address (the slate § 4.1 answered; lens 2 — any copy of the
  game, any agent).
- **`run` as a second connection on your body** (lens 3a — your character is in one place, acting once; no ghost
  actor).
- **Versions refuse a stale write** rather than merging (lens 1 — what you read is what you change).

## Lens pass

- **1 Pedagogy.** The MCP teaches nothing in the fiction; it makes the game's own tools reachable to the person's agent.
  Versions keep cause and effect honest for two writers.
- **2 Creative expression.** The ordinary case needs no code: issue a token, point your agent at it, author your parcel.
  It is the primary creator path for people who bring an agent (cms-connectors 2026-10-04).
- **3a Immersion.** Bystanders see a character acting; nothing ghostly. **3b Participation:** caretaking scales past one
  person typing; creators participate through their own tools.
- **4 Values.** Players stay players (decided 11-29); the token's scopes are the line, not an honor rule.
- **5 Continuity.** The token is the account's, not a device's; it survives a restart.
- **6 Economy.** Nothing is bought or sold; an agent's work is the character's labor (authorship), never play.
- **7 Governance.** An office acting through a token is still the office (the autopen); the law owes a provision; a
  leaked token is bounded by scope, extent and expiry.

## The drive

### Blocking drive

On this worktree's own world, the MCP program pointed at it. `player` = player verbs and the MCP only.

1. **Issue** (`instant`, player): `token issue drive --scope read,write:content,run --extent <the testbed lot>`; the
   secret prints once; `token list` shows it without the secret.
2. **Read** (`instant`, player): through the MCP, `tree` the lot and `read` a content row: content and a version.
3. **Write** (`instant`, player): `write` the row with that version: saved and live; `look` in the game shows the change.
4. **Stale write refused** (`instant`, player): `write` again with the old version: refused, *changed since you read
   it*.
5. **The CMS and the agent** (`instant`, staged): a save through the CMS's web API after the agent's write, using the
   old version, is refused the same way.
6. **Diagnostics** (`instant`, player): write a broken row; `diagnostics` shows what broke; fix it.
7. **Run** (`instant`, player): with no game tab open, `run "look"` returns the room's lines; the room saw the character
   arrive; the MCP disconnects and the character leaves.
8. **Extent** (`instant`, player): `run` a verb outside the lot: refused, *runs only within …*.
9. **Documents** (`instant`, player): a token without `write:document` cannot save a document in the lot's document tree (*this token cannot write documents*); with it, the save passes under the shipped title gate.
10. **Source** (`instant`, staged): a token with `write:source` on a character with no title over a code path: the write
   is refused; with title and the wizard flag (staged), it passes.
11. **The record** (`instant`, staged): the authorship record shows the writes as the character's, marked with the
    token's name; a write through the CMS in a browser is unmarked.
12. **Revoke** (`instant`, player): `token revoke drive`; every tool refuses, *revoked*.
13. **Restart** (`instant`, staged): issue a token, restart the world; it still works; an expired one (staged) is
    refused.

Light: no new place.

### Soak drive

None: nothing here runs on the clock beyond expiry, which step 12 stages.

## Acceptance criteria

- A person issues, lists and revokes access tokens in the game; a secret is shown once and never again.
- An agent with a token reads, writes, checks and runs exactly what the token's scopes and extent allow, and nothing its
  character could not do; refusals say why.
- No write, from an agent or the CMS, overwrites a change it did not read.
- The authorship record shows every agent act as the character's, marked with the token.
- A revoked or expired token does nothing; tokens survive a restart.

## Cross-references

- [game-mcp-slate](../slates/platform/game-mcp-slate.md); [cms-connectors-slate](../slates/platform/cms-connectors-slate.md)
  Parts 1–2; [publication-slate](../slates/platform/publication-slate.md) § 2, § 5; [contribution-slate](../slates/platform/contribution-slate.md) § 7
- [cms.md](../subsystems/cms.md), [connection.md](../subsystems/connection.md), [provenance.md](../subsystems/provenance.md),
  [access.md](../subsystems/access.md), [testing.md](../testing.md)
