# Author diagnostics

The **author-diagnostics** subsystem is the feedback surface for people
authoring content: it surfaces errors in the content they wrote —
compile-time TypeScript errors, runtime throws in a brain / script /
controller, and (for the Prime Minister) the raw server console — in a searchable
store read from both the in-game shell and the CMS.

The problem it solves: a content author working through the CMS browser
surface or the shell had **no feedback path** for errors in their own
content. A runtime throw in an NPC brain dead-ended at `console.warn` on
the server terminal (invisible to a browser-connected author); a command
that blew up reached the player as a generic *"Command execution failed"*
with the real error swallowed; ambient TypeScript type errors only
appeared in CI. This subsystem closes that gap.

Seeded by the author-diagnostics slate, requirements, and plan (all
retired at merge — this doc is the live reference; see git history at the
commit range in *History* below).

## Shape at a glance

Three producers → one store → two-audience delivery → two readers.

```
PRODUCERS                        STORE                READERS
runRootGuarded ─┐                                  ┌─ errors verb (shell)
console tap ────┼──record──► diagnostics ◄─────────┤
typecheck ──────┘            (Mongo, TTL)          └─ CMS panel (REST poll)

DELIVERY (on each live structured write, by the write itself)
  author ← ProvenanceApi.authorOf → online Avatar → MudlogApi.error
  (giver's surface on the command path is the existing controller-error note)
```

The store is the source of truth; delivery (the author push) is a
best-effort side-effect — a missed push never loses the row.

## The store

`DiagnosticApi` (`mud/api/diagnostics.ts`) is the gated forwarding shell
over the hot-reloadable `DiagnosticLogic` singleton at
`/platform/idea/api/diagnostics`. The store is the `diagnostics` Mongo collection,
accessed through the raw `getCollection` surface (plain-scalar rows carry
no marshalled value-objects, so there is no `Document` subclass — the
`HotReloadApi` convention). Each row is a `DiagnosticDoc`
(`@saxonberg/types`): `source` (`runtime` | `compile` | `console`),
`severity`, `channel`, `path`, `author`, `versionId`, `code`, `line`,
`col`, `message`, `stack`, `ref`, `ts`, `expiresAt`.

Four indexes (in `PersistenceManager.createIndexes`): `{channel, ts}`
(tail-by-channel), `{author, ts}` (the "my content" read), `{path,
versionId}` (the compile supersede), and the **first-of-kind TTL**
`{expiresAt}` with `expireAfterSeconds: 0` (Mongo evicts each row at its
`expiresAt` — free rotation, default 7 days, no cron).

Two write paths:

- **`record(RuntimeDiagnostic)`** — one runtime row, always appended,
  always live (its author, or keeper, is told).
- **`recordDiagnostics(path, versionId, diags, {live})`** — a compile
  batch that **supersedes**: it fully replaces the file's prior compile
  rows, so a fixed file (empty `diags`) clears. `live` gates the push
  (cold-start batches pass `false`).

### The channel taxonomy

`lib/diagnostics/DiagnosticChannel` is the pure value-object that maps an
absolute path to a channel (first match wins): a `/zones/<zone>/` segment
or the lounge tree → `zone.<zone>`; `/lib/<subsystem>/` → `lib.<subsystem>`;
`/platform/idea/cmd/` or `/platform/cmd/` → `command`; `/api/` → `api`; else → `global`.
It also owns `expandSubscription` (resolving the synthetic `$cwd`) and
`matches` (the `*` / `lib.*` prefix / exact grammar). Pure and
unit-tested; `DiagnosticApi` re-exports the three on its face.

## Producer 1 — the runtime execution-context guard

`ExecutionContextApi.runRootGuarded(target, method, fn, policy)` is a
**sibling** of `runRoot`, not a change to it — `runRoot` stays a hot
no-catch primitive so framework-internal roots pay nothing. The guard
awaits `fn`, and on a throw/rejection records a runtime diagnostic
(channel + author derived from the `target`'s content path, via a
**dynamic import** of `DiagnosticApi` to avoid the bootstrap-Api load
cycle) and applies a **per-caller policy**:

- `'absorb'` — swallow, return `undefined` (the command inbound path).
- `'rethrow'` — record and re-throw (the REST bridge, so `sendCmsError`
  still maps the status).
- `'swallow'` — record and return without re-throwing (scheduled /
  background work — a timer tick has no caller to rethrow to).

The three adopters:

- **Command path** — a two-seam design, because controller throws are
  **already absorbed** inside `CommandGiver.executeCommand` into
  `controller-error` notes (the giver's real-error surface) before they
  reach `runRoot`. So the substantive capture is `DiagnosticApi.record`
  at the three controller-error emission sites (path
  `/platform/idea/cmd/<controller>`), via a swallowing fire-and-forget helper;
  the `runRootGuarded('absorb')` at `backend/inbound/command.ts` catches
  only **residual framework escapes** and retires the generic *"Command
  execution failed"* socket frame. The note stays the giver's surface —
  there is **no** duplicate `MudlogApi.error` to the giver.
- **Scheduled work** — `ScheduleApi.planRun` and the `SchedulerRegistry`
  emission root use `'swallow'`. (This also fixed a latent bug: a sync
  throw under the old `runRoot` killed `fireFixedDelay`'s reschedule.)
- **REST** — `CmsSession.runAsSessionPlayer` uses `'rethrow'`.

## Producer 2 — the console tap

`backend/ConsoleTap.ts` is a backend singleton installed as the **first
statement in `main()`** (so the boot baseline is captured). It wraps
`console.log/info/warn/error` into a bounded in-memory ring and **passes
through** to the original console (terminal output unchanged). The ring is
**raw and unattributed** — engine internals, third-party chatter — and is
**readable by the Prime Minister only** (via `DiagnosticApi.rawTail` /
`errors raw`) — a privacy rule, not code trust: the ring carries other
players' command lines. It
writes only to the ring, never the `diagnostics` collection; instrumented
seams keep their `console.warn` for terminal visibility, so they appear in
the ring too (an accepted overlap — the ring is a terminal mirror; the
store is the curated view).

## Producer 3 — the per-file type-check

tsx strips types and never checks them, so a module can reload cleanly
and no longer type-check. `DiagnosticApi.typecheck(file, { live })`
closes that gap for **one file at a time, out of process**:

- `DiagnosticLogic` spawns `backend/typecheck-child.mjs`, a plain `node`
  child with no tsx and no inherited `NODE_OPTIONS`. The child builds a
  TypeScript program **rooted at that file** over the server
  `tsconfig.json`, reports the file's syntactic and semantic diagnostics
  as one JSON line, and exits.
- The import closure is parsed and bound, but only the file itself is
  checked. A typical kernel or pack module takes ~3 s and ~300 MB, a
  leaf ~1 s, and the memory goes back to the OS when the child exits.
  The world's event loop never waits on it.
- ⚠ **It answers "does X type-check", not "did X break its importers".**
  A changed signature surfaces in its callers when they are checked, at
  `pnpm build`, or in CI.
- Results go through the supersede write (`recordDiagnostics`): a
  recheck replaces the file's compile rows, and a clean file clears them.
- Checks run **one at a time** on the logic singleton's queue, because a
  burst of saves must not become a burst of processes.
- It refuses anything that is not a `.ts` source inside the kernel's
  `src/` or a pack's `src/`.
- It runs in **every environment, prod included**. Prod runs from
  TypeScript source too (`hot-reload.md`), and the image installs the dev
  dependencies (tsx is the runtime), so `typescript` is present. A reload
  on a live box therefore briefly costs one ~300 MB child; the watcher
  this replaced was never started there at all.

**Who calls it.** The check is explicit at the author-facing sites.
⚠ It never listens to `Events.ModuleReloaded`: pack install, the
scheduler and the clone path reload modules programmatically, one per
file, and would each spawn a check.

| Site | Behavior |
|---|---|
| `reload <target>` | Swaps the module in, then checks it in the background and tells the giver the verdict when it lands (`live: false`, since the verb reports itself). |
| `reload --no-check` | Swaps only. |
| `reload --strict` | Checks FIRST and refuses to swap code with type errors in. |
| `typecheck <target>` | Checks without swapping. Same target resolution as `reload` (`TypecheckController` extends `ReloadController`). |
| CMS and Studio source saves | Fire a background check with `live: true`. The author push carries the verdict, and the CMS panel reads the store. |

**History: the watcher it replaced (2026-10-21).** Until then
`backend/CompileWatcher.ts` ran a `tsc --watch` builder program over all
3,561 server and pack files, started at boot in every non-production
world.
- Measured on a fresh world, it was ~2.35 GB of live heap and a ~60 s
  synchronous first check, against ~190 MB for the whole booted world.
  Every `pnpm dev` and every wire drive paid it.
- Removing it took an idle dev world from ~3.3 GB to ~600 MB RSS.
- It also had a silent defect: it awaited between affected files while
  the host's own `afterProgramCreate` drained the rest, so only the first
  file of each check (`lib.d.ts` on a cold start) was ever recorded.

## Delivery — the author push

The write itself pushes, never an event (the inbox build: an open event with
one listener was a way for anybody's code to write into somebody's log). For
each live row it resolves the content's author via `ProvenanceApi.authorOf(path)` (which
returns a `templatePath`), looks up the **online** Avatar
(`StuffApi.findByTemplatePath`), and if present pushes a `MudlogApi.error`
frame. Offline author → store-only (they see it via `errors list --mine`
or the CMS panel). Store-is-truth, push-is-courtesy. The **giver** on the
command path is served by the existing `controller-error` note, not by
this push.

### ⭐ A content error goes to the row's title holder (failure-model, 2026-11)

A `ContentError` (a recipe naming a band that is not one, forced past the
installer) is recorded with `channel: 'content-error'` and `path` = the ROW.
Its `author` is left null — the reader is not whoever last edited it — and
the push goes to whoever holds **title** over the row's path
(`ParcelApi.ownerOf` → a player, a group's online members, an
organization's committee). `list` already shows a row only to a holder of
an extent over its path, so the maintainer reads it in `errors` and an
unrelated wizard does not: no new gate, no `isWizard`. The player who met
it reads only the `content-error` row's sentence. Runtime rows from
`CommandApi.reportFailure` (a bug at a guarded root) carry the exception's
message and stack.

### ⭐ The person it broke for has a reference (the inbox build, D18)

`CommandApi.reportFailure` mints a four-character reference for a person whose
command broke: it is on the diagnostic (`ref`), after the sentence they read
(*Reference 7QF2.*), and on the `error` line in their session log
([messaging.md § MudlogApi](./messaging.md)). They are told once: the log
keeps its line and prints none, since the sentence has just said so. What went
wrong is under that line only for somebody `errors` would show the row to
(`DiagnosticApi.shownToReader`, the listing's own rule); to anybody else the
reference is all there is, in the line and in the frame. `errors` prints the
reference on its row, and `errors --ref 7QF2` finds the row a player quotes, by the
same rule. The search has no index: the rows are few and expire by themselves.

### ⭐ A refused claim goes to the lying code's keeper (call-security pass)

`channel: 'call-security'` rides the same title route as `content-error`
(one routing set, `TITLE_ROUTED`): `AccessApi.requireActor` refused a claim
that was not who is acting, or the compulsion gate refused a body being
driven, and `path` is the code that did it
(`ExecutionContextApi.getActingCodePath()` — a replaced controller's row,
a brain's NPC). Its title holder reads *"<act>: <actor> claimed to act for
<claimed>"* in `errors`; the player reads only the refusal's row.

## Gating

Server-authoritative on the **context-derived** actor
(`ExecutionContextApi.getActingAuthor`, the CMS anti-spoof property —
never a passed value):

| Op | Gate |
|---|---|
| `list` (structured) | **per row** — the within-your-extent pattern: a row is yours to read when its `path` is under an extent you hold (`AccessApi.heldExtents`), or its channel is `pack.<id>` and you maintain that pack (`PackApi.maintainersOf` — a member of the maintainers group, or staff/head of the maintaining organization); `compile` rows (no path) are open to any signed-in avatar — they are a read of source, and reading source is open (the wizard-axis cleanup, 2026-11-05; spoilers in code are wizard-axis-cleanup-slate W4). `mine` bypasses the filter (the author is the context actor) |
| `rawTail` (console ring) | the Prime Minister — `CompactApi.holdsOffice(actor, 'prime-minister')`, refusal reason `pm-only` (enforced by `DiagnosticLogic.rawTail`). Privacy, not code trust: the ring carries other players' command lines |
| `clear(path)` | title over the path (`AccessApi.canAtPath(subject, 'write-document', path)`), or the provenance author of the path — else `-1`. Clearing deletes rows, so it keeps a gate; deleting a diagnostic is not authoring code |
| producer writes | the `DiagnosticApi` facade → `DiagnosticLogic` `FromModule` gate |

There is **no author tier** (content-packs wave 3; [access.md](./access.md)):
The `errors` controllers have no door of its own — the verb is afforded to every
avatar, and a nobody's `errors` is simply an empty list, not an error.
A `null` (unattributable) context fails every read closed (`list` → `[]`).

**Pack channels route to maintainers.** A diagnostic on channel
`pack.<id>` (an install failure, a manifest error) is pushed to the
pack's maintainers — the maintainers group's online members, or an
organization's staff and head — and, when the pack is **unstaffed**, to
the executive (`/compact/executive/organization/prime-minister`'s committee). Anything else routes
to the row's provenance author, as before.

**Where a runtime throw lands.** A throw with a *local* handler is caught
there first: an NPC brain throw is caught by `BehavedMixin` (which
`console.warn`s it), so it surfaces in the **console ring** (`errors raw`),
not the structured store. The structured runtime guard captures throws that
reach a guarded `runRoot` uncaught — command-controller throws (via the
`CommandGiver` seam) and other unguarded background work.

## Reader A — the `errors` verb

`content/platform/cmd/system/errors.yaml` + `Errors{List,Raw,Clear}Controller` (category `system`,
AuthorMixin-afforded, no validator; the per-op gates above).
Subcommands: `list` (default) —
`--channel` / `--severity` / `--source` / `--mine` / `--ref` / `--limit` filters and
a greedy `path` prefix arg; `raw` — the Prime Minister's console ring
(`--grep`); `clear <path>`. Live tailing is the mudlog author-push plus
the per-author `compile.subscribe` List setting on `AuthorMixin` (default
`['$cwd', 'global']`; mutation awaits a future `errors subscribe`
subcommand — the `settings set` list-type gap).

## Reader B — the CMS panel

`GET /api/cms/diagnostics` (on `CmsRoutes`) binds 1:1 through the
`CmsSession.runAsSessionPlayer` attribution bridge to `DiagnosticApi.list`
— **no new authorization surface**. ⚠ The client `CmsDiagnosticsPanel`
exists but is **mounted nowhere** — `CmsSurface` and its tabs are gone
(the CMS, git and studio are cards in the one feed), and no card registers
the panel (verified 2026-09; the `errors` verb is the live reader). When it
is re-homed it **polls** the route on an interval, defaulting to the spoof-safe `mine`
lens (author resolved server-side) with an "all" toggle. A `cms-delta` WS
push channel is the reserved upgrade.

## Deferrals

- Promoting raw `console.error` into the structured store (v1 keeps the
  ring strictly raw; structured coverage is the runRoot guard).
- Syntactic compile diagnostics; compile-watcher crash-restart backoff;
  the ring-size / poll-cadence AppSettings; the `cms-delta` WS.
- The `errors subscribe` subcommand (the `compile.subscribe` schema ships
  now; mutation awaits List-type `settings set`).
- ESLint diagnostics (the `source`/channel/store shape extends without API
  changes).

## History

Built as `feature/author-diagnostics` (commit range `3c7d1c6f..HEAD`).
Three shifts from the plan/requirements were load-bearing:

- **The command "chokepoint" is not `runRoot`.** The plan assumed a single
  `runRootGuarded` at the command boundary would catch authored throws; the
  code review found controller throws are already absorbed into
  `controller-error` notes *inside* `CommandGiver` first. So command capture
  became the **two-seam** design (record at the note sites; the `command.ts`
  guard only catches residual escapes + retires the generic frame).
- **The reader gate widened from author-tier to author-or-wizard** —
  and then the author tier itself went (content-packs wave 3). Driving
  the feature live showed a wizard (who edits engine source/TS — exactly
  who needs compile diagnostics) was locked out by `requiresAuthor`; the
  verb dropped the validator. Wave 3 replaced "author or wizard" with the
  per-row extent filter above: `compile` rows stayed on the wizard axis,
  everything else is read by whoever holds the row's path. The wizard-axis
  cleanup (2026-11-05) then opened `compile` rows to everyone, moved
  `errors raw` to the Prime Minister (privacy) and `clear` to title.
- **The `errors` verb renders plain escaped text, not an MML list.** The
  nested `Mml.unorderedList`/`compose` round-trip through `fromMarkup`
  dropped the list body (only the count rendered); switched to a plain
  escaped multi-line block.
