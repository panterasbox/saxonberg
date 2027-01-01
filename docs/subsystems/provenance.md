# Provenance: the authorship ledger

Who authored a content path — **derived from an append-only ledger, never
read from a mutable stamp**. This is the **first concrete brick of the
provenance substrate** (see
[provenance-slate.md](../slates/platform/provenance-slate.md)); its immediate
consumer is Make's weekly **draw** (see [influence.md](./influence.md) § The
labor stock), which credits a content path's authors — and a law clause's
bound code's authors — for the play that touched them.

Authorship as a ledger (not a `createdByPlayerId` field) is deliberate. A
mutable field is **not an authority** (the author owns the `data` blob and
could overwrite it), is **re-stampable** on every save, and is
**audit-gapped**. The ledger answers all three: append-only, one row per
authoring act, `authorOf` *derives* the original author.

## The ledger

- **`AuthoringEvent`** (`lib/standing/AuthoringEvent.ts`, `authoring_events`)
  — one append-only row per authoring act: `path` (the authored template
  path), `author` (the authenticated author's durable **identity path**,
  `/platform/agent/Avatar/<playerId>` for a player), `kind` (`'save'`, open
  vocab), `at`/`realAt`, and `agent` when the act came through an access
  token (*§ The agent mark*). Indexed on `path` (derive
  authorship of a path) and `author` (a creator's body of work). Nothing is
  ever overwritten.
- **`ProvenanceApi`** (`api/provenance.ts`) → **`ProvenanceLogic`**
  (`platform/idea/api/ProvenanceLogic.ts`, `/platform/idea/api/provenance`):
  - `recordAuthoring({ path, … })` — append one row (the author is NOT a
    parameter; see below).
  - `authorOf(path): string | null` — the **earliest** row's author (the
    original author; a later save by a different player never changes it).
    The contributor-set / team split is the deferred enrichment behind this
    derivation seam.
  - `eventsFor(path)` — the raw per-path log reader.

## The author is context-derived, never passed

`recordAuthoring` takes **no `author` parameter** — it cannot be passed, so
it cannot be a value a caller asserts. The author is resolved from the
dispatched execution context via **`ExecutionContextApi.getActingAuthor()`**,
which is **transport-agnostic** and reads only frames the framework itself
stamps:

- **in-world (command) path** — the command-frame stack's giver, but only on
  a **non-forced, single-consistent-giver** chain. A forced dispatch
  (`CommandApi.forceCommand`) or a cross-actor cascade (A's command
  triggering B) **fails closed** → `null`. This is "look at the giver *and*
  the stack around it" — the bare top giver is not trusted alone.
- **REST / CMS path** — no command frame, so the acting principal is whatever
  a transport boundary stamped via **`ExecutionContextApi.tagActingAuthor()`**
  — a frame-**metadata** tag, **decoupled from the frame's security
  `target`**, so a REST boundary names its author without disturbing what
  downstream `@CallSecurity` gates resolve as the caller.

`getActingAuthor` returns the principal (a `Stuff`) or `null`;
`ProvenanceLogic` keys the row on its **`getIdentityPath()`** — otherwise no
row.

⚠ **Until the MCP build the key was `getTemplatePath()`**, and every player's
body is cloned from one row (`/platform/agent/PrimaryAvatar`), so every
player wrote the **same** author. Every reader already expected an identity
(`DiagnosticLogic.clear` and its `mine` filter, `onlineAuthor`,
`ChattelLogic`, and the since-retired `CreditRouting`), so all four were quietly wrong. The switch
fixed them; rows written before it were wiped with `authoring_events` at
deploy. The author is never read from
the author-controlled `data` blob.

## The centralized, gated writer

`ProvenanceApi.recordAuthoring` is the **single** writer of provenance, gated
**`FromTemplate('/platform/idea/api/template')`** — its sole legitimate caller is the
`TemplateLogic` save singleton (a registered Stuff, so its caller frame
resolves to its template path, not a module id). Every authoring transport —
the in-world authoring verbs (`edit`, …) and the REST CMS — funnels through
`TemplateApi.saveTemplate`, which appends one row after the save commits; no
other code may write a row. The author is resolved **DB-free first**
(`getActingAuthor` is an execution-context read), so a non-authoring save (no
acting avatar, forced, system) is a pure no-op — it never touches
persistence.

The operator-trust residue (a developer forging rows) is the *same*
irreducible boundary as `renown_events`, answered by tamper-evidence +
transparency + exit later — it meets the existing bar, doesn't lower it.

### Cross-worktree CMS contract

The REST CMS (build-2 `cms-editor`) reaches authorship through
`TemplateApi.saveTemplate`, so it is covered automatically. Its `runRoot`
boundary (`CmsSession.runAsSessionPlayer`) **does** call
`ExecutionContextApi.tagActingAuthor(actor)` (`backend/CmsSession.ts`), so
`getActingAuthor` resolves the session's in-world Avatar and CMS authoring
writes are attributed today — **not** "safely unattributed until then"
(that earlier note was stale). The same `getActingAuthor` seam is what the
wizard-authority **code-field gate** reads to identify the CMS author (see
[access.md § The code-trust lockdown](./access.md)); a context with no
derivable actor still yields `null` → no row, never *misattribution*.

## The agent mark

A row says **how the act arrived** (the MCP build, D4). An act made through a
personal access token carries `agent: { token, id }` — the token's name and
its id (the sha256 of the secret, never the secret); an act made by a hand
carries none. The author is the same person either way. Like the author, the
mark is never a parameter: `ProvenanceLogic` reads
`ExecutionContextApi.getActingAgent()`, the mark a `backend/` boundary planted
on the root, carried by every continuation. See
[access-tokens.md](./access-tokens.md).

⚖ Only this record carries the mark in this build (owner, 2026-12-13); other
ledgers stamp `actId` and can read it later.

### Source writes are recorded

A code write through the source tree records a row too (it did not before),
keyed on the sandbox display path (`/server/src/mud/world/…/Foo.ts`). It is
recorded in `SourceTreeLogic.write`, the source tree's one write, so the CMS,
the Studio and the in-game verbs all reach it, and the Studio no longer
records a second row of its own. The writers today are `TemplateLogic`,
`DocumentLogic`, `SourceTreeLogic` and `eval`'s singleton path.

## `sharesOf` — who draw credits for a path (standing plan D30)

`CreditRouting` is retired (standing W1). Draw (the week's Make, per
player-bucket — [influence.md](./influence.md) § The labor stock) asks
**`ProvenanceApi.sharesOf(path): CreditShare[]`** — `CreditShare` is
`{ holder, weight, commit? }`, `holder` a durable identity, shares read in
proportion to their weights (`commit` — the projection's commit, on a share
that came from git; a receipt's card names it):

- a test world's staged set (`ProvenanceApi.stageSharesForTest`, `@TestOnly`,
  memory only; a wire drive reaches it through `POST /auth/test-shares`), else
- a path under `/home/` or `/studio/` is **unreleased** and credits nobody (a studio is a home for a group — owner,
  2026-12-17; work published out of one earns at the released path it lives at), else
- ⭐ **a pack row: git's** — each identity's surviving lines in the row, from
  the projection below, else
- the path's author of record (`authorOf`, through the memo below) at weight
  1, else `[]`.

The path is the exact path an act touched (a place's, a thing's template
path, a text's) — no zone walk. Ungated: authorship is public.

### Authorship from git (standing plan D28–D30)

**`pnpm gen:authorship`** (`packages/server/scripts/gen-authorship.ts`)
blames every pack's rows, and the documents filed by their whole address, at HEAD —
`git blame -M -C -w --porcelain` (moves, copies and whitespace do not move
credit) — and writes the uncommitted
`packages/server/.generated/authorship.json`:
`{commit, rows: {<templatePath>: [{id, lines}]}, bindings: {…}}` — `bindings`
is the law probe's: each `@law` binding's span blamed (`-M -w`), with its
clause test's verdict from `law-verification.json`. Shares are **surviving lines, unweighted**; deletion
earns nothing. A blob-keyed cache beside it re-blames only changed files.
`--pack <id>` prints one pack's rows and who wrote them, and writes no
projection. It runs at every update of the dev box (`deploy/dev/update.sh`)
and, for an image (no `.git` in it), in CI's `authorship` job before
`docker build` ([deployment.md](../deployment.md)).

Three corrections (D29):

- A commit whose message carries a **`Mechanical: <what>`** trailer is
  ignored, and so is every commit in the committed **`.git-blame-ignore-revs`**
  (a light census of history before the trailer: path renames, the content
  sweep). Blame passes their lines through to whoever wrote them before.
- The credited identity is the commit **author**. An author listed in
  **`tools/authorship/agents.txt`** hands the commit to its human
  `Co-Authored-By` trailers in equal parts; with none, its lines credit
  nobody.
- An **in-game commit** (`GitLogic`'s `<playerId>@saxonberg.local`) credits
  that player — so an act made through an access token credits the
  character, as this record does (the agent mark stays on the authoring
  row, never on the share).

**`AuthorshipProjection`** (`/platform/idea/catalogue/AuthorshipProjection`)
reads the file **once**, on the first `sharesOf` — a new projection arrives
with the restart that follows every update. Absent or malformed: no git
shares, and one `warning` in `errors` naming the fix. `ProvenanceLogic` turns
each identity into a holder: an in-game commit's player; else the Compact
character of the account whose **GitLab link** (purpose `contribution`)
holds the email as a **verified** address; else **`git:<email>`** — an
unlinked author. Two identities that resolve to one holder are summed.

⭐ **An unlinked author's share is held, never redistributed** (D11): the
week's close writes it a `draw` line held by `git:<email>` with
`outcome: 'unlinked'`, its `parts`, and **no units** (its act is keyed by a
digest, so it names no email). `standing --held` lists it — *held for an
unlinked author* — once an account links that email (the account's held
identities include `git:<email>` for every verified email of its
contribution links). Linking is **not claimable backward**: the line stays
unit-less; the next week's draw credits the linked character.

### `bindingsOf` — who wrote the code a clause runs (standing W8)

**`ProvenanceApi.bindingsOf(clause): ClauseBinding[]`** (ungated) — one entry
per `@law` binding of a clause of law: its key (`<clause>#<member>`), the
`<Class>.<member>`, its `coverage`, whether a passing clause test ran it at
its current code and test (`verified`, `verifiedAt`, `test`), and its
`shares`, resolved exactly as a row's (`gitSharesOf`). Not folded into
`sharesOf`: a clause is not a path, and the code draw (Standing Act A.3)
needs the verdict beside the shares — an unverified binding earns nothing.
The `@law` decorator, the gate that notes a binding and `lint:laws`:
[influence.md](./influence.md) § The probe.

## Deferred (the rest of the provenance substrate)

Field-level shares for content authored in the game (a pack row's git
shares are the multi-author case that shipped); recency weighting and a
creator's floor (metering-slate); the ownership hierarchy and the dependency-DAG credit graph; the
git-in-runtime VCS; the explicit `release` action + team sandbox. See
[provenance-slate.md](../slates/platform/provenance-slate.md).

## `authorOf` is remembered (db-performance, 2026-11)

(Written for the retired producer tap, which asked on every command; today
the week's draw and `sharesOf`'s fallback ask.)
`ProvenanceLogic` remembers path → author: the answer is the earliest
row, so it moves only when a path gets its first row — written by the same
logic, which drops the entry. Bypassed inside a sandbox circle (a circle
reads its own marked rows).

## History

- **Standing — Make and Play** (MR !890, `86db7d5e61..5aa4de33a3`):
  `CreditRouting` retired for `ProvenanceApi.sharesOf`; authorship of pack
  rows read from git (`gen:authorship`, `AuthorshipProjection`, the
  `Mechanical:` trailer, `agents.txt`); `git:<email>` holders and the held
  draw; `bindingsOf` for code bound to law.
