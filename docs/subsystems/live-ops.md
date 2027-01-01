# Live ops

One box follows master. A merge the engine can reload goes live in place, with no click and nobody
disconnected; a merge it cannot reload waits for the Prime Minister's `reboot`. Every planned stop, the box's
own included, runs an in-game countdown, a shutdown save that finishes, and a plain page while the world is
down, and every player comes back where they stood. The game shows the version it runs, so a bug report can
name it. Built by MR !904 (go-live build list item 2); the design's history is
[releases-slate](../slates/platform/releases-slate.md) § 0–5, and what the build left open is that slate's
*Left by the live-ops build*.

| piece | where |
|---|---|
| the version | `lib/update/BuildVersion.ts`; `AppApi.version()` |
| the ledger | `lib/update/UpdateEvent.ts`, collection `update_events` (`src/schema/update_events.yaml`) |
| the reboot | `AppApi` (state) → `platform/idea/api/AppLogic.ts` (the countdown, the zero); `Backend.requestStop` → `Server.stop` |
| the verbs | `update` · `reboot [in\|at\|cancel]` (`platform/idea/cmd/system/update/`, `…/reboot/`; views in the platform pack, `category: system`); lines under `reasons/update/` and `reasons/reboot/` |
| following | `backend/MasterFollower.ts`; `lib/update/DeployNeed.ts`, `lib/update/ImportGraph.ts`; `GitApi.upstream/advanceTo/rewindTo`; `HotReloadApi.reloadSet` |
| the state push | `platform/idea/source/BuildSource.ts` (`session:build`) |
| the page while down | `services/MaintenanceListener.ts`; `Server`'s page from zero; Caddy's `handle_errors` |
| sessions | `sessions` collection (`connect-mongo`), see [connection.md](./connection.md) |
| the box | `deploy/dev/` (`saxonberg.service`, `prepare.sh`, `update.sh`, `run-server.sh`, `Caddyfile`) — [deployment.md](../deployment.md) |

## The version

**Saxonberg 2026.51 · alpha**: the year and ISO week of the **running build's commit**, told in Pacific time
(the one zone the surface names — a reader derives the week from the dates the game prints), with the phase
(`version.phase`, default `alpha`) beside it. It is the platform's version line; whether a deployment's
version should carry its game's name (`game.name`) instead is parked for the owner. `BuildVersion` is a value
object with four forms of one wording:

| form | reads | where |
|---|---|---|
| `label()` | *Saxonberg 2026.51 · alpha* | `update`'s first line, `help`'s first line, the front page footer, the status bar's tooltip, the phone's pull-down, *The world is back.* |
| `short()` | *2026.51 · alpha* | the status bar's right end |
| `stamp()` | *2026.51+4c758d6* | a ledger row, a log line |
| `tag()` | *2026.51.N* | the Friday release's tag and the self-host image's tag; `N` is the week's boots less one. Only the notes print it |

⭐ **The version is read, never stamped.** `MasterFollower.build()` reads `HEAD`'s sha and committer date
through `GitApi.head()` at boot and after every advance, and hands it to `AppApi.recordVersion` (the boot's
and the follower's system roots only). With no checkout — the Docker image — it reads the image's stamp
(`SAXONBERG_BUILD_SHA` / `SAXONBERG_BUILD_AT`). With neither it is the **null build**
(`BuildVersion.NONE`): every form is empty and every surface omits the line, never a made-up one.
`AppApi.version()` re-reads `version.phase` at each call, so a `config` takes at once. `BuildVersion.client`
is the client bundle the box serves (`CLIENT_DIST/build.json`), read at every build read.

It reaches people through `connection-established.build` and `BuildSource` (below), `/auth/status`'s `build`
and `tag` (the front page; `tools/release-notes` and `deploy/tag-release.sh` read the tag), the stream
overlay's card (`StreamBuild`, built by `BuildVersion.toStreamBuild()`), and `update`.

## The ledger — `update_events`

The box's own record, appended and never edited (`reset: keep`, sandbox `refuse`, nothing in the fiction
reads it). Every row carries `at`, the running build's `sha` and its `version` stamp; a field of another kind
is **absent**, never empty.

| kind | written by | fields |
|---|---|---|
| `boot` | `AppBootstrap.run`, at *world open* | `tookMs` (process start → open), `crash` (the newest row before it was not a `stop`), and the boot report's four lists: `indexesDropped` (`<collection>.<name>`), `titlesRegranted` (`<pack>: <extent>`), `rowsLeftOut` (`<pack>: <path> — held by …`), `installErrors` (`<pack>: <step> — <error>`) |
| `stop` | `AppBootstrap.shutdown` | `saved`, `saveMs` (the shutdown capture), `planned`, `reason`, `by`. A planned stop's `at` is its **zero** |
| `apply` | `MasterFollower`, once per merge and outcome | `iid`, `title`, `need`, `cause` (`table:<kind>` for the table's kinds), `outcome` (applied · waiting · held · failed), `reloaded` or `reaches`, `held` (`<pack>:<path>, …` or the dirty file), `kept`, `error` |

Its readers: `update` (the PM's lists), the countdown's estimate, `.N`, and `tools/release-notes` (the week's
reboots, each crash named, how each merge reached the world). The boot report is also printed as one log
block after *world open*. A boot that is not preceded by a `stop` is a **crash**; every stop writes one, an
unarmed one with `planned: false`, so a harness stop never reads as a crash.

⭐ **Only those three write it** (#366). `UpdateEventsHook` (`platform/idea/hooks/`) sits on the collection's
save and delete and admits a write made at the process edge (the boot row) or directly under a `boot`, `stop`
or `update` root; a write from inside any other frame — a controller, a brain, a script, a pack's `source/` — or
under another system's root is a `SecurityError`. It reads *where* the write was made because the writers are
backend code with no module id, and `@CallSecurity` is inert on a `Document`. A hooked collection also refuses
the batch forms — `saveMany` and `deleteMany` — before anything is sent, so no write goes around the hook.

## The reboot

`reboot` is the shutdown procedure for **every** planned stop: the PM's, a deploy's, a service stop, a machine
reboot. Only a crash skips it.

**Scheduling.** `reboot in <duration>` · `reboot at <time>` (today, Pacific, no rollover — a past time is
*That time has passed.*) · `reboot at quiet` (the next `reboot.quietHour`, default 5 a.m. Pacific, chosen to
clear the nightly copy) · `reboot cancel`. Bare `reboot` and `update` read the schedule for anyone, guests
included. Both verbs come from the **authoring surface** (`AuthorMixin`'s list, beside `git` and `config`),
which every player character carries. The **seat is the write's**: `AppLogic` reads the acting author and
refuses `reboot-not-pm` unless they hold `prime-minister` (`setSetting`'s shape) — the views carry no
validator, and no `agents:` key, so an agent acting for the PM may schedule. Refusals, each a reason row:
*A reboot needs at least a minute.* · *A reboot can be at most a week away.* · *That time has passed.* ·
*No reboot is scheduled.* · *Only the Prime Minister schedules a reboot.*

**A second reboot replaces the first**: the old marks are cancelled, the new ones armed, and every connection
is told *The reboot moves to 5:00 a.m. Pacific — the floor opens.*

**The countdown.** Marks at 10, 5 and 1 minutes through `ScheduleApi` (real time; `schedule` chains a delay
past the 2³¹−1 ms timer limit). It announces at T−10, or at once with the time left when scheduled sooner; the
first line carries the reason, later marks do not. The PM's own connections get their command's answer
instead of the broadcast. `reboot cancel` (*The reboot is called off.*) is told only to those who were told it
was coming. The lines go through `MudlogApi.fatal`, a log line at the level nobody can turn down, to whoever each
connection stands for (a body, a guest, a sign-in screen), once: they pass it to every window of theirs, so two tabs
get one line each, a token's MCP connection included, and a sleeper hears it. So they are also in `log`, and in the
scrollback of whoever comes back. They are said to everybody, so they show on the air. Someone who logs in during a countdown is told at once, at the end of `PlayerMixin.enter`.

**The last minute.** `SchedulerRegistry.start` asks `AppApi.scheduledReboot()`: with a reboot under a minute
away, an act that cannot finish before zero — a sustained one, or a durative one with more real time to run
than is left — tells its actor *The world reboots in 40 seconds; this will stop when it does.* (the row
`reboot-act-stops`), and starts anyway.

**Zero**, once, in this order:

1. `AppApi.closeWorld()`; an inbound command is answered with the closing line and not run
   (`backend/inbound/command.ts`); the WebSocket upgrade is closed before the session is read, and a sign-in
   under `/auth/` gets the maintenance page.
2. `SchedulerApi.cancelForRestart()` ends every engagement **whose actor has a live connection** with the
   `restart` abort reason, so each act says its own abort line. Nothing else is told: a thing's re-armed
   engagement (a craft's `Voyage`) and an NPC's beat are left as a stop leaves them, because an abort would
   clear what re-arms them ([activity.md](./activity.md)).
3. The closing line to every connection — *The world reboots now. Where you stand and what you carry are kept.
   Back in about 4 minutes.* — and `BuildSource` is poked with `rebooting`.
4. `Backend.requestStop()` runs `Server.stop` **under a root of its own** (inside `AppLogic`'s frames the
   clock's `SystemRoot` gate refused it): the maintenance state is written; `AppBootstrap.shutdown` runs the
   world clock's save, the record flush, the play flush and the shutdown capture **with sockets still open**
   (a connected body is captured as it stands), then the `stop` row; then the sockets, the HTTP server, the
   exit. ⚠ `Server.closeHttp` bounds the HTTP close: requests under way get three seconds, then every
   connection left is cut. A plain close waits forever on a connection that never sent a request, which a
   browser opens ahead of need; it held test worlds up after their save was done. Whether it can happen on
   the box, where Caddy stands between the browsers and the game, is not known.

**The estimate** is the last planned reboot's measured span, zero to world open: a planned `stop` row's `at`
and the `boot` after it (`at + tookMs`). With none measured the lines omit *Back in about…* rather than state a
constant.

**The box's stop.** SIGTERM enters the same sequence through `AppApi.planStop` (gated `NetworkBoundary`).
**Armed** (`SAXONBERG_PLANNED_STOP=1`, the box's unit) it reads `<var>/stop-request.json` (`inMs`, `reason` —
written by `update.sh --in`), else counts down **ten minutes**; with nobody connected there is nobody to warn
and zero comes at once. **Unarmed** (a local world, the wire harness, `tsx watch`, CI, Docker by default)
SIGTERM — and SIGINT always — is zero at once, `planned: false`. It is idempotent: at zero every further
signal is ignored, and a countdown already running that ends sooner stands. ⭐ **While the box's stop counts
down, a reboot can only come sooner**: `reboot cancel` and a later `reboot in|at` are refused (*The box is
restarting; the reboot can only come sooner.*), because the process exits at its zero whatever is scheduled. A
request further off than a week is clamped to a week.

**Coming back.** The box's unit restarts the server (`Restart=always`), `prepare.sh` brings the checkout to
master first (so a reboot **is** the deploy of everything waiting), and the boot holds the world clock at its
restored instant until the world opens ([time.md](./time.md)) — the clock stands still through the whole
reboot. Every player is where they stood with what they carried: the capture is the persistence spine's
([persistence.md](./persistence.md)). **Sessions persist** in the `sessions` collection, so each client's
existing cookie reconnects to the new process ([connection.md](./connection.md)).

⭐ **Nobody is let in until the places have stood.** The boot's roster pass brings the houses up, and each is
restored one good at a time (424 at the bar, 720 at the greengrocer's); a person let in meanwhile waited for the
place they woke in, 21 seconds of it. So before the clock resumes and the world opens, `AppBootstrap` waits for
every singleton still being stood up, and for what those go on to bring up (`StuffApi.settled`): what is under way
is what is waited for, and no place is named. It ends when nothing has been under way for half a second. At most two
minutes (`PLACES_LIMIT_MS`): then the doors open anyway, the log names what was late, and `errors` tells whoever
keeps it; that place goes on standing up, and who goes there waits for it. To everybody outside it is a longer boot:
the maintenance page, `booting` on `/healthz`, and, after a planned stop, the client's three-second retry, which
never gives up (after a crash its backoff still ends at *Reconnect* in a minute and a half). The boot row's `tookMs` includes it, so the next *Back in about…* does too. Nothing reads a long boot as a failed one:
`update.sh` allows ten minutes and only reports, the unit restarts only a process that ended, and the follower's
rollback is about a live reload, never a boot.

**The maintenance page.** `MaintenanceListener` holds the port from process start until `Server` listens,
answering every request `503` with the page and `/healthz` with `{ world: 'booting' }`, and refusing socket
upgrades; from zero `Server` answers the same page and `/healthz` `503 { world: 'stopping' }`. Both render from
`<var>/maintenance.json` (`since`, `estimateMs`, `phase`); the same page is written as a static
`<var>/maintenance.html` for Caddy to serve between the two processes. `<var>` is `$SAXONBERG_ROOT/var`, else
the checkout's (gitignored). The page is one sentence and the version coming back, refreshes itself, and past
**twice** the estimate reads *Saxonberg is taking longer than usual to come back.* with no estimate —
computed in the browser from `since` + `estimateMs`, so the static file says it too. At world open the
state is spent: the page is rewritten with no estimate and the JSON removed, so a later crash never shows the
last reboot's *Back in about…*.

## `update`

Reads only. For anyone: the version line (*Saxonberg 2026.51 · alpha — build 4c758d6, live since Sat 19 Dec
18:02.*) and the schedule line. **The Prime Minister** also reads the follower's lists — `AppApi.updateStatus()`
includes `follow` for the seat alone, decided in `AppLogic`, never in the controller. Every line is a row
under `reasons/update/`, in this order:

- the three summaries, each only when it names a merge: *Live since the last reboot: …* · *New things only
  (live; standing objects keep the old code until a reboot): …* · *Waiting for a reboot: …*;
- *The box can't follow master: <why>.* (an unarmed box reads *it is not set to follow one*);
- *Applied at the last reboot: …*;
- per merge applied live: *Live: !893 lamps — 14 files reloaded; new things get it, standing ones at the next
  reboot.* (a live merge drops the clause; nothing to reload is *Live: !870 the notes.*);
- *Content: !889 applied; 2 rows held — edited live (pack status trade-glass).* while rows are held;
- *Waiting: !880 failed to load — the old code is still running.* ·
  *Waiting: <file> has a live edit on the box; master's version is held until it is published or dropped.*;
- *Needs a reboot: !894 containers — <why>*, the why by cause: *reaches N files* · *changes the server's core*
  (the reach check, an Api, the backend, boot wiring, and anything the table does not name) · *keeps state a live
  copy would split* · *a new pack* · *a pack's manifest* · *a schema change* · *a new dependency* · *changes how
  the server is built* · *the server needs fresh memory* · *the build asks for one: <reason>*;
- *Waiting behind !857: !890 trade glass.*;
- *Client: the build for !889 failed — players keep the old client.* (below);
- *Waiting: !891 deletes the old tumbler row; 3 are in people's keeping* while a delete waits.

A merge is named as `!<iid> <title>` from its merge commit's message, or by short sha and subject when no MR
carried it.

## The follower

`MasterFollower` lives in `backend/`, where integration with the outside ends: git's remote and the bundle
store on one side, classified merges on the other. `MasterFollower.get().boot()` is one line in
`AppBootstrap.run` after the boot row; it is **inert unless `SAXONBERG_FOLLOW` names a ref** (`origin/master`
in the box's unit; a local ref is read as it stands, with no fetch). A local world, a wire world and the
Docker image never follow. Each look (every 5 minutes; an env override for drives) runs under its own
`update` system root — the only root `GitApi.upstream/advanceTo/rewindTo` and `HotReloadApi.reloadSet`
admit, and one world code can neither plant nor borrow.

**A look**: `GitApi.upstream()` fetches and reads the first-parent merges ahead of `HEAD` and the dirty set
(staged ∪ unstaged ∪ untracked). Then, **for each merge in order**:

1. classify it (`DeployNeed`, over an `ImportGraph` of the **merge's own tree** — `HEAD`'s scan with the
   merge's changed source overlaid from git, so a new `let`, a new `instanceof` or a raise in the merge itself
   counts). *restart* or *reset* → it waits, and **every merge behind it waits behind it**;
2. a file it changes, **or any file its reload set would re-evaluate**, has a live edit on the box → held;
3. it changes the client and its bundle cannot be fetched yet → it waits (below);
4. `GitApi.advanceTo(merge)` (fast-forward), then apply: `HotReloadApi.reloadSet(set)` all or nothing; each
   logic singleton in the set re-found (its `/platform/idea/api/<feature>` destructed if resident) and the hook
   manifest reloaded once if a hook is in it; `PackApi.sync` for each pack whose rows or documents changed, and
   only those; the client bundle swapped in; the version re-read and `BuildSource` poked; an `apply` row.

**Rollback.** A reload that throws leaves the registry untouched, so the old code still runs. The follower
`GitApi.rewindTo(previous)` (`git reset --keep`, which refuses to touch a dirty file), writes a `failed` row
with the error, and looks no further until the ref moves or the world reboots. If the rewind itself fails —
disk and running code disagree, the worst state the box can be in — it stops following until a reboot and
says so in the journal. Disk and memory agree at every other step, which is what makes the next reload honest.
The follower never type-checks: a type error that still evaluates goes live, as at a cold boot under `tsx`
(the MR's `build` job is the type gate).

**At zero** the look in flight finishes — its row lands before the stop settles — and nothing after it applies.

⭐ **The reference rides beside the merges** (cms W3). After each look's merges the follower asks the package
registry for the newest `reference` version (CI's `build-reference`, built with the Friday release — keyed
`<UTC commit date>-<short sha>`, so the greatest key is the newest commit and a manual run on an older commit
cannot replace it). If it differs from the one served (`reference.json`'s `key`) it fetches, verifies, unpacks
(`author-surface.json`, `authorable-fields.json`, `reference.json` — the stamp last) and calls
`HelpApi.reproject()` (gated `SystemRootOf('update')`), so `help` answers from the new reference with no reboot.
One fetch per look; it never holds a merge; a version that cannot be had is logged once. A server that serves no
client (a local or wire world) follows no reference; the follow harness points drives at an empty reference store
of their own. `DeployNeed` is unchanged — the reference is keyed by the release, not by merges — and may lag
master by up to a week.

### What a merge needs — `DeployNeed`

A merge's need is **derived from the files it changed**: each reads as one of six words — **live** ·
**new things only** · **content** · **client** · **restart** · **reset** — and the merge needs the highest. The
table is CODE, not a document: it is the engine's statement of what it can reload, and a row an author could
edit would let content lower a need. Tried in this order:

| path | need |
|---|---|
| what the box never runs: `docs/**`, `*.md`, `e2e/**`, `packages/wire/**`, `packages/rodney/**`, `packages/mcp/**`, `tools/**`, `deploy/**`, `.gitlab-ci.yml`, `Dockerfile`, `.dockerignore`, `.claude/**`, `.githooks/**`, `__tests__/**`, a pack's `wire/**`, `packages/server/scripts/**`, `vitest*.config.*`, `typedoc.json`, `.env.example`, lint/format/spelling config, `LICENSE` | live, nothing to apply |
| a pack's `pack.yaml` | restart — *a pack's manifest*; added or removed, *a new pack* |
| any `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | restart — *a new dependency* |
| a pack's `content/`, `documents/` and `elsewhere/` | content, that pack |
| `packages/client/**` | client |
| `packages/types/**` | client, and restart — the server imports it |
| `packages/server/src/schema/**` | restart — *a schema change* |
| `src/backend/**`, `src/services/**`, `src/index.ts`, `src/preload.js`, `src/mud/api/**` | restart — *the server's core* |
| any other source under `src/mud/**` or a pack's `source/**` | by its reload set (below) |
| any `tsconfig*.json` | restart — *how the server is built* |
| anything else | restart — fail closed |

When one merge has several table kinds, the line names the first of pack · manifest · schema · dependency ·
build · core.

**The reload set** is the merge's changed source files and every file that imports them, transitively — the
union over the merge, the bound on the union. It qualifies when, each check stopping at the first it fails
(and that check is the cause):

1. **`size`** — at most `DeployNeed.DEPENDENT_LIMIT` (**40**) dependents: the engine's statement of what it has
   been tested to reload, a constant, not a setting, moved down only without the owner;
2. **`reach`** — no file of it is an Api, backend, services or boot-wiring file (the entry, the loader, the
   branch files whose module scope registers the tree);
3. **`state`** — no file of it holds module state a second copy would split (a module-level `let`, a
   written module-level or `static` collection or object), and no export of it is an `instanceof` target
   anywhere in the scanned source (a standing object would stop matching the new class; `Error`/`Refusal`
   subclasses are exempt). The scan is deliberately crude and closed: a file it cannot read as stateless is
   stateful, and a logic file is read like any other, except a module `let` read only through a memo guard
   (`if (x) return x`, `x ??=`), which re-finds.

A qualifying set is **live** when it holds only controllers, brains, logic singletons and hooks — each found
again at its next use — and **new things only** when it holds any class, mixin or value class: new objects
get the new code, standing ones keep the old until a reboot.

**Memory** is the sixth cause. Every reload keeps its generation's modules for the life of the process (Node's
module map; ≈1.8 MB per 40-file generation, a typical set ≈0.4 MB, never returned). The follower hands the
classifier the heap held since the first look after a cold boot; past `DeployNeed.MEMORY_LIMIT_MB` (**256**
on the 2 GB box, an engineering constant re-set from the soak's readings) a merge that would reload reads as
restart, cause `memory`.

**A build raises its need** with `deploy/needs/<branch-slug>.yaml` in its MR — `need:` one of the six words,
`why:` one line. The follower reads it from the merge's diff and combines it by highest, so lowering is
impossible by construction; `reset` is never derived, only raised. A file the follower cannot read raises to
restart; `lint:deploy-needs` refuses one before it merges. `tools/release-notes --remove-needs` deletes the
week's raises in the worktree that commits the notes.

### Dependent reload

`HotReloadApi.reloadSet(paths)` reloads a file with its importers so the importers are composed from the
**new** code — a single-file `reload` re-evaluates against the module cache and keeps the old imports. It
writes the set's list for one generation, imports each file as `<url>?hmr=G`, and the loader hook's
`resolve` re-points every import inside the set to the generation's copy while every import leaving the set
lands on the standing module, so shared state stays shared. It commits all or nothing. The full mechanism,
`ImportGraph` and `isCurrent` are [hot-reload.md](./hot-reload.md)'s. `testharness reload-set <path>` does the
same in a test world; authors have no verb for it.

### Merges in order, holds, the client

- **In order, never passing a waiting merge.** One that needs a reboot, one held on a dirty file, one that
  failed and one waiting for its bundle each hold every merge behind it (*Waiting behind !<iid>: …*). A content
  merge whose delete waits on kept instances does **not** hold the merges behind it — the merge applied; only
  its delete waits.
- **A live edit is never overwritten** (following master cannot be the thing that breaks live authoring): a
  merge is held while any file it changes or its set would re-evaluate is dirty on the box, and `update` names
  the file; the hold clears when the edit is published or dropped.
- **The client bundle** is CI's, a generic package keyed by commit: `client/<sha>/client-dist.tgz` with a
  `build.json` (`sha`, `at`), downloaded anonymously (the project is public). The key for any checkout is
  `git log --first-parent -1 --format=%H -- packages/client packages/types`. The follower fetches it
  **before** advancing, lists it before unpacking (a link, a device, an absolute path or a `..` is refused —
  the merge then reads as waiting for it), unpacks to `dist.incoming`, and after the code is live swaps
  `dist` → `dist.previous`, `dist.incoming` → `dist`, carrying the old bundle's hashed `assets/` over (never
  overwriting) so an open page can still load its next chunk. `express.static` reads per request, so the swap
  needs no restart. A box with no `CLIENT_DIST` (a local or wire world) fetches nothing. ⭐ **A missing bundle
  waits silently** at first — CI's `build-client` takes about ten minutes — and the merges behind it read
  *Waiting behind*; once it has been missing for `DeployNeed.BUNDLE_PATIENCE_MIN` (**30** minutes of looks),
  the PM's `update` says *Client: the build for !889 failed — players keep the old client.*

## Packs: deleted versus kept

A content merge syncs **that pack only** ([content-packs.md](./content-packs.md)). Two rules keep a deploy from
destroying anything:

- **A row edited live is never overwritten**: a row changed both live and in the pack stays as it is live and
  opens a conflict (`both-changed`, `deleted-vs-edited`, `wiki-cas`); the follower counts the new ones and the
  PM's `update` prints *Content: … rows held* while they are held.
- ⭐ **A sync never destroys what somebody keeps.** For a domain row the pack dropped, live instances are split
  by `isKept()` (a host that keeps, else its container), and `PersistableApi.recordsCiting(paths)` counts the
  records of unloaded hosts whose captured contents name the row (a paged pass over `holder_snapshots`, run
  only when a plan deletes rows). Any kept instance → conflict **`deleted-vs-kept`** with the count: the row
  and its baseline stay, the kept instances stay, unkept live instances go. `pack status` prints *…: N in
  somebody's keeping*; the conflict clears itself on the sync that finds nobody keeping it.
  `pack resolve … --take-pack` is the deliberate content reset and deletes regardless. ⚠ `isKept()` is wider
  than *a person's*: a prop in a kept venue room is kept, so such a delete waits for a resolve.

A deploy never drops member state (owner ruling 2): a build that would lose it carries its own migration, or
raises to `reset` and waits for a deliberate wipe announced at least seven days ahead. The boot also heals
what a fresh world would not reach: it drops every index no schema doc declares (never `_id_`) and names
each, re-grants a pack title held by a former pack group that nobody bought (a `grant` the chain of title
shows), and names every row a sold title left out — a left-out row that an installed row extends fails that
pack's install with both paths ([content-packs.md](./content-packs.md), [parcel.md](./parcel.md)).

## The client's reboot mode

`BuildSource` — the seventh subscription source ([subscription.md](./subscription.md)) — carries one
`BuildState` to every session, opened silently by the server at session entry: the build, the client bundle the
box serves, the scheduled reboot, and from zero `rebooting` with `since` and the measured `estimateMs`. The
countdown is the client's arithmetic on `reboot.at`; nothing pokes per second. The client half is
[client-shell.md § A reboot says it is a reboot](./client-shell.md):

- reboot mode is entered **only** on the server's announcement (a close while `rebooting` is set); it retries
  every 3 s and never gives up, and every surface says *Rebooting — back in about 4 minutes* (never
  *Reconnecting…*), past twice the estimate *Saxonberg is taking longer than usual to come back.*; a blip
  or a crash keeps the ordinary backoff;
- a failed attempt after zero asks `/auth/status`: a world that answers *not signed in* ends reboot mode at the
  signed-out front door instead of retrying forever;
- the first connection after prints *The world is back. Saxonberg 2026.51 · alpha.* — or, when the box serves a
  client build other than the page's own, the page refreshes itself first;
- outside a reboot a newer client is offered once per served build: *A newer Saxonberg is ready — refresh when
  convenient.* Never forced;
- the version on the status bar's right end (*Reboot in 5 min* in the same spot during a countdown), the
  phone's pull-down and a top banner, the front page footer, and `help`'s first line; the front door says *Your
  characters and what they own are kept.* unless a nightly wipe is armed.

## The box, the unit, Caddy, CI, Docker

All operational detail is [deployment.md § The box follows master](../deployment.md), § CI's jobs and the
first-deploy runbook; in short:

- **The unit** (`deploy/dev/saxonberg.service`) runs node itself as the main process (`run-server.sh` → `exec
  node --import tsx src/preload.js` — a `pnpm` or `tsx` CLI parent forwards SIGTERM and exits, which is why
  no December 2026 stop had saved), `KillMode=mixed`, `SAXONBERG_PLANNED_STOP=1`,
  `SAXONBERG_FOLLOW=origin/master`, `TimeoutStopSec=1800` (the countdown, the save and room),
  `Restart=always`, `TimeoutStartSec=900`. `ExecStartPre=prepare.sh` fast-forwards, installs, builds the types,
  fetches the bundle and the newest reference (step 6, the shared `fetch_package`) and runs `gen:authorship`;
  a failed fast-forward or fetch boots what is there and says so. A `systemctl stop` stays stopped.
- **`update.sh [--in <d>] [--reason …]`** is the reboot from a shell: the request file, `systemctl restart`,
  then `/healthz` until `world: open` for ten minutes, else exit non-zero with the journal's tail.
- **Caddy**'s `handle_errors` (502/503/504) serves `var/maintenance.html`.
- **CI** never deploys: `build-client` on a master push touching client or types, `tag-release` on the Friday
  schedule (tags the commit the live box reports), `build-reference` on the same schedule (or ▶ on master;
  `tag-release` skips it), `build-image` on a release tag, `write-env` by hand
  (effective at the next reboot). The **Docker image** is the self-hoster's (`deploy/prod/`); our box never
  runs it, and it never follows.

## The kill switch

Delete the `SAXONBERG_FOLLOW` line from the unit, `systemctl daemon-reload`, and reboot (in game or
`update.sh`): the box then boots its checkout as it stands and never moves it. The follower's own bounds: it
only fast-forwards or `reset --keep`s, stops at the first merge that fails to load, and writes every act to
`update_events`.

## Pitfalls

- ⚠ **One worktree, one database.** A follow drive's world must run in the worktree's own database
  (`reset:db` first); a second database per probe or worktree breaks the rule every lane depends on
  ([deployment.md § The Mongo environment policy](../deployment.md)).
- ⚠ **A follow drive detaches the worktree.** The wire harness (`packages/wire/src/harness/follow.ts`)
  `git switch --detach`es, follows a local ref `refs/drive/follow`, and stages each merge with a temporary index
  and `git commit-tree`, so the working tree moves only when the **server** advances it; teardown switches
  back. A crashed drive leaves the worktree detached on a drive commit — `git switch <branch>` recovers (the
  harness prints it). And while it runs, nothing else may touch the worktree: a sibling that switched it back to
  its branch mid-drive would have had the follower move the **branch**.
- ⚠ **New code meeting old standing objects.** After a dependent reload a standing object keeps the old class;
  new code that calls a method the old class lacks, or reads a field it never set, throws at that use — on a
  registry or catalogue singleton, at every use until the reboot. Nothing detects it; the mitigation is the
  *new things only* line and the PM's reboot. The `state` check exists so a second copy of module state (a
  split registry) does not happen, but it is a heuristic: a miss shows as two things each believing it is the
  only one, and the kill switch stops all following.
- ⚠ **Reload memory is never returned** (above). It is why memory is a reboot cause, and why a long run of
  live merges ends in *the server needs fresh memory*.
- ⚠ **Vitest runs no loader hook**, so no in-suite unit test can exercise re-pointing; those tests spawn `tsx`
  on a fixture tree (`api/__tests__/hot-reload.set.test.ts`).
- ⚠ **A host shutdown waits out the countdown**: with anyone connected an armed SIGTERM counts ten minutes
  before it saves, and a hypervisor may not wait. Reboot with `--in 1m` first, then stop the host.
