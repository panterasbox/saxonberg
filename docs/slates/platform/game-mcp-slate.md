# MCP slate — one MCP for every agent that reaches the game from outside

> **Maturity:** mostly built · 2026-12-14 (!886 built the core; § 4.3 lists what remains)
> **Status: DESIGNED** — 2026-11-29, out of capital demand ([budget-slate](./budget-slate.md) § *Driving the books*), and
> folding in [cms-connectors-slate](./cms-connectors-slate.md) Part 2 (the authoring tools, 2026-09-01; promoted to *the
> primary creator path* 2026-10-04). Nothing is built. Rulings — the owner: *"yes to all"*.
> **Left:** scoped personal access tokens — **token auth on both doors** is the build's core (§ 3b; ⚠ no non-session auth
> exists in the backend) · the server, beside the game · the five tools · versioned writes · the attribution mark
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

## 3a. ⭐⭐⭐ Players stay players — the agent policy (2026-11-29) **[DECIDED — the owner: *"yes to all"*]**

The owner, on agents driving player characters: *"what's gonna be our policy on people using the mcp to just drive their
player characters to do whatever … it's kind of like our policy on scripting except it's more than that because its
intelligent"* — and then: *"if you're going to drive something with an LLM it should be an NPC you commission to work on
your behalf. players should just stay players, I dont want to muddy that."*

Standing rulings it extends: scripting's *a script is a tool you operate, not a deputy that replaces you*
([scripting.md](../../subsystems/scripting.md)); the absent-body doctrine — *automate only the reflexive, never the
strategic; strategy-by-proxy is faking*.

1. **A player character is played by its person, never driven by an LLM** — no deputy, attended or not; no autonomous play.
2. **The automaton stays words only** ([automata-slate](../engine/automata-slate.md) § 2–3: it watches your session and
   advises; it never acts).
3. ⭐ **LLM-driven work means commissioning an NPC** — an NPC you hire **acts as itself** (its own principal, its own
   presence, never as you), **paid by you** in zorkmids through the shipped employment machinery (the *pay somebody* limb
   [standing-instructions-slate](../engine/standing-instructions-slate.md) already preferred), **earning no standing**
   (NPCs hold no voice), its LLM cost under [llm-economy-slate](./llm-economy-slate.md)'s NPC budget.
4. **`run` is for operating, not playing** — testing what you built, and office administration (the owner's caretaker
   acts, marked — the autopen precedent: still the officeholder's act). ⭐ **Enforced by the token's extent**: a creator's
   `run` works only inside the extent the token is scoped to (your own parcel, where you test your content) and is refused
   outside it; the owner's administration token is scoped to the root. *Don't play through the MCP* is mostly a scope, not
   an honor rule.
5. **Hidden automation is a conduct matter** — an agent clicking the client to play a character, the one case a scope
   cannot catch: the conduct code's rule 8 ([moderation-slate](../society/moderation-slate.md) § 15).
6. **What MCP acts earn** — authoring: labor; administration: marked as the officeholder's; play: there is none.

## 3b. ⭐⭐ Tokens and scopes — the rulings (2026-12-13) **[DECIDED — the owner: *"yeah write it up"*]**

1. ⭐ **`write:source` is a scope — on a wizard's own token.** The owner: *"you can absolutely write source from the game, that's
   the whole point of HMR."* A source write through the MCP goes through **exactly the gate the CMS uses** — the wizard axis plus
   title over the path ([access.md](../../subsystems/access.md) — `AccessApi.sourceWriteRefusal`), then validate · persist · hot
   reload. An agent writes source only where its holder could.
   - ⚠ **Corrects** [cms-connectors-slate](./cms-connectors-slate.md) Part 2a § 2, which ruled *"a token may never carry source
     scope"* by reading the agency rule (*"if Bob is a wizard, Alice-as-Bob's-agent is not"* — [agency-slate](../engine/agency-slate.md))
     as covering a personal token. That rule is about **another person**; a token is **its holder's own tool**.
   - ⭐ **The agency rule still holds, for people:** a token is issued to its holder for their own tools and **can never be given
     to or used by another person** — Alice cannot carry Bob's code trust, with a token or without.
   - **A source token is the most dangerous kind to leak** (code can reach around the permissions — why TypeScript is locked
     down), so by default it **expires sooner** and is **scoped to an extent** (your own paths); every act is marked, like all
     agent acts (§ 3.3).
2. ⭐ **An `illustrate` scope, issued only to the PM's seat at alpha** — the owner's ruling that the PM alone commissions images
   until beta ([image-provenance-slate](./image-provenance-slate.md) § 11). It reverses cms-connectors Part 2a § 3 (*no image
   generation through a connector*) for the commissioner; a creator's token still has no such scope until beta widens
   commissioning.
3. ⭐⭐ **The build's core is token auth on both doors.** No non-session auth exists in the backend: REST and the game connection
   both authenticate by session cookie. A token is checked **as a header on REST and on the game connection's upgrade**, beside the
   session; issued in-game, stored hashed, listable and revocable by its holder.
4. **Where the server runs** (open question 1) — **on each person's own machine**, launched by their Claude Code with the token in
   its config, talking to the prod instance over HTTPS: no shared server to secure, and a token never leaves its owner's computer.
5. **Server-side confirmation** (open question 2) — **none at alpha** beyond Claude Code's per-tool prompt; grave acts (a sentence,
   an offering opening, approving a live image) are on the record marked as agent acts. Revisit if anything goes wrong.

## 4. Open

1. ✅ How the server holds a token, and where it may run — **each person's own machine** (§ 3b.4).
2. ✅ Server-side confirmation — **none at alpha** (§ 3b.5).

3. **Built in !886 (2026-12-14)** — access tokens, the two doors, versions, the agent mark, `run`, commands that
   refuse agents, the MCP program. See [access-tokens.md](../../subsystems/access-tokens.md). What remains open:
   - **The mark on other ledgers** — only the authorship record carries it (ruled at /plan, G5). Every ledger row
     already stamps `actId`, and `ExecutionContextApi.getActingAgent()` is carried by every continuation.
   - **An engine-held extent for `run`** — the spike that would plant the token's extent as the command root's
     `jurisdictionBound` failed: under a bound even `look` is refused, at its own freshly cloned controller (a
     controller is a `place`-role object whose identity is a kernel row, stamped before register, with no host).
     Today `run` is held by where the body stands and by the title narrowing; acts that need neither (`dm`, `pay`,
     a ride out) still pass.
   - **Tombstones** — revoked token documents are kept (so *"the token is revoked"* can name it) and cleared nightly
     with the account (`wipedWithAccounts`); a retention rule is owed once accounts persist.
   - **A content row has no diagnostics** a token held to an extent can read: runtime errors key to the controller
     or the REST boundary, not the row.
   - **A question with no candidates** (*"Lock what?"* when nothing is lockable) cannot be answered by name.
   - Deferred issues from the /finalize audit: #339 (work begun under a token outlives it), #340 (versions protect
     only CMS writers), #341 (reads through `run` ignore the extent and `read`), #342 (source listing cost).
   - **The Compact owes a provision** on acting through agents and tokens; *never give a token to anyone* is a
     line on issue and a note owed to the law.

## 5. Rulings at requirements (owner, 2026-12-13)

1. **`write:source` only with the pen** — a token adds no trust; a code write passes only where the character itself
   holds title + the wizard flag over the path (settles the conflict with contribution-slate § 7).
2. **No reporting half** — *"I don't see why the mcp would be in charge of any of this. wouldn't the gameservers
   authoring service do everything?"* The server's authoring record credits every act that lands through it; the MCP is
   only a client.
3. **A write scope per tree** — `write:content` · `write:document` · `write:source` (owner: *"what about write:document for the doc tree"*).
4. **`run` at any extent the character reaches**, an office's acts marked as the office's (the autopen); a provision on
   acting through agents is owed to the law, not built now.

## Reuse ledger for the plan (2026-12-13)

| concept | what does it today | this build |
|---|---|---|
| who is calling | the session (`AuthMiddleware.requireAuthApi`) | **generalize**: a token is a second way in beside the session, through the same middleware |
| acting as the character | `CmsSession.runAsSessionPlayer` (needs a loaded Avatar; fails closed otherwise) | **generalize**: a token acts as its character with no game tab |
| the CMS ops | `CmsApi.listTree/read/write`, `/api/cms/diagnostics` | **reuse** 1:1 for `tree`/`read`/`write`/`diagnostics` |
| versions | none (`CmsReadResult`/`CmsWriteRequest` carry none; last-write-wins) | **genuinely new**: a version on read, matched on write |
| CSRF | double-submit tied to the session cookie | a token call carries no cookie → the plan decides the token path's CSRF answer |
| running a command | the wire harness: cookie → socket → `play <id>` → `cmd()` envelope | **reuse** the envelope loop; **generalize** sign-in beyond `/auth/test-login` |
| a second connection on one body | multiplexing (`HasInteractiveMixin`) | **reuse** |
| the record of who wrote | `authoring_events` (`path · author · kind · at`) | **generalize**: the *through an agent, token X* mark |
| the gate on code | `AccessApi.sourceWriteRefusal` (title + wizard) | **reuse** unchanged under a token |
| an MCP server | none in the repo | **genuinely new**: the program, beside the game like `packages/wire` |
