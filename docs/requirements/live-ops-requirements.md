# Live ops — requirements

> **Status:** the owner's rulings are in (2026-12-16, *Owner rulings* at the end); the surface is for the owner's
> read before `/plan`. Forks the lenses decide are decided and name the limb.

**Kind:** infra
**Leads from:** kernel. The first consumers are the live box's next deploys — everything merged since the last deploy
(the floor !857, the launch-world fold, alpha places !870, the one clock !881, the MCP !886) owes the live database
something — and the first weekly notes (the week the build merges) are the first content.
**Seed maturity:** [releases-slate](../slates/platform/releases-slate.md) is **designed** (2026-12-11, § 0–5
decided, none of it built). [go-live-slate § The build list](../slates/platform/go-live-slate.md), item 2 (*live ops*), is a
one-line scope. Issues #197, #46, #47, #255 and #281 are written, with causes.
**Scope estimate:** about 6 waves, 20 blocking-drive steps, the platform pack and the client, plus the box's deploy
tooling. One shared mechanism changes (the boot and install path: indexes and title drift), so the plan owes a
census of who boots it.

Go-live build list item 2. The alpha runs on one box that **follows master** (releases-slate § 1). A merge reaches the box
and goes live in place when the engine can reload it. When it cannot, the world **reboots** through an in-game shutdown procedure: a countdown
every player sees, a shutdown save that finishes, a plain page while the box is down, and every player back where
they stood. The game shows which version it runs, so a bug report can name it. Each Friday the week's changes are
published in the game as a release, and every line carries its lineage: the merge, the issue, the law, the bill. The
week also taught two things. A deploy owes the live database things that nothing records as data (content resets,
stale indexes), and a stale unique index took the live world down (#281). This build makes those owings explicit and
heals them at boot.

## What already exists

- **Hot reload, in the game.** `reload` (author) swaps a template's code in place and type-checks it. Verbs, rules
  and logic re-resolve on their next use, while an object that already exists keeps the code it was made with until
  it is made again ([hot-reload.md](../subsystems/hot-reload.md)).
- **The deploy today** is a manual CI job (`deploy-dev`). The runner builds the client, and the box fast-forwards,
  installs and **restarts**, which kicks every player. It stamps the build's commit and time, and today only the
  stream overlay's card reads that stamp ([deployment.md § Build + deploy](../deployment.md)).
- **The shutdown save** captures every persistable host, connected bodies included since db-performance W4. It
  writes in bounded batches and logs `shutdown captured <n> … in <ms>`. On a loaded test world it now takes about
  300 s, past the harness's grace (#197) ([persistence.md](../subsystems/persistence.md)).
- **The client's reconnect machine**: a linkdead body is held, the client retries with backoff, and a successful
  reconnect is seamless ([client-shell.md § Connection loss](../subsystems/client-shell.md)).
- **`press`**, including `--kind changelog`. The **Compact press office** publishes it, and the executive appoints
  that office. Releases survive the nightly reset and show in the front page's press room
  ([press.md](../subsystems/press.md)).
- **`pack sync`** reconciles a pack's rows into a live world. **`config`** is already a PM-only verb, so a PM-only
  system verb has a precedent.
- **`archive copy` / `archive log`** ([archive.md](../subsystems/archive.md)).
- **deployment.md § Before a deploy** (written 2026-12-11): owed content resets and stale indexes, read by hand from
  MR descriptions. In pre-alpha the reset is the whole database.
- **The Bugs forum subject** and the promise that a reporter hears *"fixed in 2027.6"*
  ([bug-tracking.md § 3](../bug-tracking.md)).
- **The one clock** (!881, merged): the world clock **stands still while the server is down**, and its drive has a
  restart step that reads that.
- **The MCP** (!886, merged): an agent acts through a logged-in character; a reboot disconnects its game connection
  like any other, and the program reopens it once on its next tool call.

**Therefore what is genuinely new here is:** the box following master by itself; a **deploy need** on every merge
(live · new things only · content · client · restart · reset), **derived from the files it changed** and raised (never
lowered) by the build, that the box acts on; the `update` verb (read the version and what is waiting), the `reboot` verb (the in-game shutdown procedure every planned stop goes through, the box's own included);
the countdown, the maintenance page and the self-refreshing client; the version shown in the
client, on the front page and in `help`; the Friday notes draft with lineage; and four repairs: boot
drops undeclared indexes (#281), install never skips rows silently (#46), the deploy fails loudly when the world does
not come up (#47), and two archive copies never share a name (#255).

## Goals

- A merge that can go live without a restart **is** live on the box within minutes. No player is disconnected and
  nobody clicks anything.
- A merge that needs a restart **waits** until the PM schedules a reboot, and a player can see that it is waiting.
- A reboot is announced in the game, never cuts off a save, and brings every player back where they stood with what
  they held, with the world clock where it stopped.
- Everyone can read the running version in the game, on the front page and in the client. A bug report carries it
  without the reporter typing it.
- Every Friday the week's changes are published in the game as a release from the Compact press office, and every
  line cites its merge and, where they exist, its issue, law, bill and case.
- A deploy never leaves the live database in a state a fresh world would not reach. Undeclared indexes are dropped
  and named. Rows are never skipped silently. A world that does not come up fails the deploy and shows why.
- What a merge needs is **derived from the files it changed**, so the "read every MR's deploy note" step is no
  longer done by memory; a build may raise the need, never lower it.

## Non-goals

- **Resuming a durative act across a reboot.** An act in progress at the reboot stops as any interruption stops it. →
  releases-slate, as a new open item added at `/finalize`.
- **A restart without downtime** (two boxes, a staging server, hand-off) → releases-slate § 0, the destination,
  *"a much later world."*
- **The immutable prod box** → retired by releases-slate § 1; the `deploy-prod` job retires with it (ruling 5).
  deployment.md's two-instance section is rewritten at `/finalize`.
- **The box tracking an `authoring` branch for live edits** → deployment.md § In-runtime VCS, its own coordinated
  migration. This build only guarantees that following master never clobbers a live edit (see *Surface decisions*).
- **Crediting each contribution at the act** → the server's authoring record (publication-slate § 2); the MCP has no
  reporting half.
- **Pack semantic versions** → publication-slate § 5.5.
- **A version stamp on Bugs posts** → the forums and chat build (go-live build list #8), which creates the Bugs
  subject; until then the version shows in the status bar, `help` and the front page (the owner, 2026-12-16).
- **Replying "fixed in" on Bugs threads** → the orchestrator's triage (bug-tracking § 3). It reads the notes this
  build publishes.
- **A general tool that migrates player state across a schema change** → data-and-backups-slate (*carry-over*),
  — member state never drops at a deploy (ruling 2); a build that would lose it carries its own migration.
- **Making the shutdown save faster** beyond "it always finishes and reports its time" → db-performance-slate. #197
  stays open as the trend.

## Placement

**Kernel, platform pack.** Any private copy of the game needs to update without kicking players, show its version
and heal its indexes, so this passes the step-0 test. The `update` verb's view belongs in the platform pack's
`system` category, beside `config`. The weekly notes are content published under the Compact press office, which is
the `compact` tree's and already exists. The box's deploy tooling lives with the deploy scripts, and CI's pipeline changes with it (rulings 4–5). A second instance
needs no code, only its own phase label and quiet hour.

## Collisions

- **Everything merged since the last deploy** (the floor, the launch-world fold, alpha places, the one clock, the MCP)
  owes the live database a reset or more. It deploys the old way (deployment.md § Before a deploy) unless this build
  lands first; this build's first deploy reads every need recorded since.
- **The one clock (merged):** the reboot *is* the clock standing still. This build must not add a second notion of
  downtime, so its restart step and the one clock's read the same thing.
- **The MCP (merged):** a token's game connection closes at a reboot like any other; the countdown reaches it as lines
  its `run` returns.
- **`reload` and live edits on the box.** An author's edit in the box's working tree and master's version of the same
  file can disagree. Following master must never overwrite the edit (lens 2, below).
- **The nightly copy and the nightly wipe** run at fixed hours. The quiet-hour reboot must not land on either, and the
  wipe ends with this build's first deploy (ruling 3).
- **The Saturday show.** A reboot during a broadcast is the PM's call. Nothing blocks it, and the countdown says what
  is coming.
- **The stream overlay's build card** already reads the build stamp. It moves to the same version wording as
  everything else.

## The surface

### The command sheet

| syntax | who | what |
|---|---|---|
| `update` | everyone, guests included | the running version, when it went live, and any scheduled reboot; the PM also sees what is live, what is new-things-only and what is waiting |
| `reboot` | everyone, guests included | the scheduled reboot, if any: when, and why |
| `reboot in <duration> [--reason <text>]` | the PM | schedule a reboot; the duration names its unit (`10m`, `1h`) and the minimum is `1m` |
| `reboot at <time> [--reason <text>]` | the PM | schedule a reboot at a clock time (Pacific), or `at quiet` for the quiet hour |
| `reboot cancel` | the PM | call off the scheduled reboot |

Two views, one word each. **`reboot` is the shutdown procedure for every planned stop** — an update, box maintenance,
a restart to make a *new things only* fix take everywhere — named by the owner (2026-12-16). **`update`** reads the
version and what is waiting; it schedules nothing. There is no `version` verb: `update`, `help` and the client
already answer it.

### How a person gets the verb

From the **authoring surface**, beside `git` and `config` (owner, 2026-12-18: *"reboot and update are part of the authoring surface that's where they should come from"*) — every player character carries it. Reading needs nothing. Scheduling and cancelling a reboot ride the **Prime Minister's seat**, the same gate
`config` uses, under Constitution IV.5 (*the executive maintains the means…*). Anyone else who tries is refused
(below).

### The shutdown procedure

⭐ The owner, 2026-12-16: *"a shutdown procedure that can run within the game that prepares players for a reboot so no
one is surprised when their connection drops."*

1. **Every planned stop goes through it.** The PM starts it in the game with `reboot`. The box's deploy, and a service
   stop or a machine reboot on the box, start the same countdown and wait for it to finish — nothing on the box
   stops the server without it. Only a crash skips it, and the week's notes say one happened (IV.7).
2. **Warnings at 10, 5 and 1 minutes**, in the scroll and the status bar, with the reason. A reboot scheduled sooner
   than 10 minutes starts at its first mark.
3. **Someone who logs in during a countdown** is told at once when the world reboots.
4. **In the last minute, starting a long act warns** that it will stop at the reboot, with the seconds left; the act
   still starts if the person goes ahead.
5. **At zero**, the closing line reaches every connection **before** its socket closes. An act still running stops
   with its own line. Then the save runs to completion and reports its count and time.
6. **While the world is down**, the client says it is rebooting, with the estimate, never *"Reconnecting…"*, and a
   browser loading the site sees the maintenance page.
7. **Coming back**, every player is where they stood with what they carried, the world clock where it stopped, and
   the client reconnects and refreshes by itself.

### The transcript

*All lines are proposals.*

```
> update
Saxonberg 2026.51 · alpha — build 4c758d6, live since Sat 19 Dec 18:02.
No reboot is scheduled.
```

The PM, with work waiting:

```
> update
Saxonberg 2026.51 · alpha — build 4c758d6, live since Sat 19 Dec 18:02.
Live since the last reboot: !868 audience writes, !874 restrooms.
New things only (live; standing objects keep the old code until a reboot): !889 lamps.
Content: !889 applied; 2 rows held — edited live (pack status trade-glass).
Waiting for a reboot: !857 the floor — needs a restart and a content reset.
Waiting: !891 deletes the old tumbler row; 3 are in people's keeping — needs a migration or a content reset.
No reboot is scheduled.

> reboot in 10m --reason "the floor opens"
The world reboots in 10 minutes. The last reboot took 4 minutes.

> reboot
The world reboots in 9 minutes — the floor opens.
```

A second reboot replaces the first, and every player sees it move:

```
> reboot at quiet
The reboot moves to 5:00 a.m. Pacific — the floor opens.
```

The PM's refusals:

```
> reboot in 30s
A reboot needs at least a minute.
> reboot at 3:00
That time has passed.
> reboot cancel
No reboot is scheduled.
```

The PM's `update`, in the states the box can be in:

```
Live: !893 lamps — 14 files reloaded; new lamps get it, standing ones at the next reboot.
Needs a reboot: !894 containers — reaches 380 files.
Needs a reboot: !895 banking — changes the server's core.
Needs a reboot: !896 weather — keeps state a live copy would split.
Needs a reboot: !897 — a new pack.
Needs a reboot: !898 — the build asks for one: <its reason>.
Waiting behind !857: !890 trade glass.
Client: the build for !889 failed — players keep the old client.
The box can't follow master: <why>.
Applied at the last reboot: !857 the floor.
```

A non-PM:

```
> reboot in 10m
Only the Prime Minister schedules a reboot.
```

Every connected player, in the scroll and in the status bar:

```
The world reboots in 10 minutes — the floor opens.
The world reboots in 5 minutes.
The world reboots in 1 minute.
The world reboots now. Where you stand and what you carry are kept. Back in about 4 minutes.
```

Someone logging in during the countdown, after the usual arrival:

```
The world reboots in 6 minutes — the floor opens.
```

Starting a long act in the last minute (it still starts):

```
> fell oak
The world reboots in 40 seconds; this will stop when it does.
You set the axe to the oak.
```

An act in progress at the reboot stops through the reason line it already has (*"Your stitching stops."*).

While the world is down, the client's banner reads *"Rebooting — back in about 4 minutes"* instead of
*"Reconnecting…"*. If the world has not come back within its bound, the banner and the maintenance page say *"Saxonberg is
taking longer than usual to come back."*, with no estimate. When the world returns:

```
The world is back. Saxonberg 2026.51 · alpha.
```

Cancelled: `The reboot is called off.` The failure cases:

```
> update
…
Waiting: !880 failed to load — the old code is still running. (see the box's log)
Waiting: src/…/Bar.ts has a live edit on the box; master's version is held until it is published or dropped.
```

### What others see

- The countdown lines and the resume line, as above, on every connected client. Nobody sees a line for a hot reload:
  it changes behavior and the version, and the Friday notes tell the story (lens 3a: the fiction is not interrupted
  for what does not interrupt it).
- **The maintenance page**, for anyone loading the site while the box is down: *"Saxonberg is rebooting.
  Back in about 4 minutes."* It refreshes itself.
- **A newer client** after a hot reload gets a notice once: *"A newer Saxonberg is ready — refresh when convenient."*
  It is never forced (teach once, never nag). After a reboot the client refreshes itself, because the player was
  already waiting.
- **The weekly notes** in the press room and on the front page (the example below).

### Names

**Saxonberg 2026.51 · alpha**: the year and ISO week of the **build that is running**, with the phase beside it
(releases-slate § 2). **build 4c758d6** is the commit. **2026.51.N** is the Friday release's tag and the
self-host image's tag. `.N`, the count of reboots in a week, appears only in the
notes. **update**, **reboot**, **the quiet hour**. The deploy needs, which the PM reads in `update`:
**live** · **new things only** · **content** · **client** · **restart** · **reset**.

### Defaults and settings

- Countdown marks at 10, 5 and 1 minutes. A reboot scheduled sooner than 10 minutes starts at its first mark.
- **The quiet hour** is a setting (`reboot.quietHour`), default 5 a.m. Pacific, chosen to clear the nightly copy and the wipe.
- The box looks for new merges every 5 minutes.
- **The phase label** (`alpha`) is a setting (`version.phase`).
- **A countdown the box starts** (a service stop, a machine reboot, the deploy) runs **10 minutes** unless it names
  a shorter one.
- The "back in about" estimate is **the last reboot's measured time**, never a constant (lens 4: never promise what
  you have not measured).
- With nothing scheduled, a **restart** or **reset** need is never applied by itself; **live**, **new things only** and
  **content** apply as they land (ruling 1).

### Costs and who may

- Reading the version: free, for everyone.
- Scheduling a reboot: the PM. Its cost is the downtime, which the countdown states.
- **A client change costs CI minutes**, because the box never builds the client (deployment.md); only a merge that
  touches the client or its shared types pays them (ruling 4). A server or content change costs nothing on the runner:
  the box pulls it itself (ruling 1). The Friday image costs one CI build a week (ruling 5).
- A merge's deploy need: **derived** from its changed files by the table in *Surface decisions*. The build may raise it
  in the MR (*restart: the reserve's counters move*), never lower it.
- Publishing the notes: whoever holds the Compact press office's publishing position. The PM appoints it and may
  hold it.

### What happens on its own

- **The box follows master.** It looks every 5 minutes and derives each new merge's need from its files. *live* and
  *new things only* are applied in place; *content* is reconciled into the live world; *client* is built in CI and served
  (ruling 4); *restart* and *reset* wait for the PM's `reboot`. A merge whose code fails to load leaves the old code running and is reported in
  `update`. No click and no CI minutes for what applies live (ruling 1).
- **The client builds itself when it changed** (ruling 4). A merge to master that touches the client or its shared
  types has its bundle built in CI automatically; the box picks it up and serves it, and a connected player gets
  *"A newer Saxonberg is ready — refresh when convenient."* once. No other merge spends a CI minute on the client.
- **Each Friday's release is tagged** with its version (`2026.51.N`), and CI publishes a **Docker image** of it — the
  way to run a private copy of the game (ruling 5). Our box never runs the image; it follows master from its
  checkout.
- **CI no longer deploys.** The validation jobs (lint, tests, wire, build, pages, e2e) are unchanged. The SSH
  deploy that fast-forwarded the box and restarted it is gone; a config change (the `.env` rendered from SSM) is a
  manual CI job that writes the file, and it takes effect at the next reboot.
- **A file the table does not classify reads as *restart*.** The safe reading wins, so an unknown kind of change
  costs a reboot and never an outage.
- **Boot drops every index nothing declares** (never `_id`) and names each one in the boot report (#281).
- **Install never skips a row silently.** A pack title held by a former pack holder, and by no person or organization
  of the realm, is the pack's, and it is re-granted. A title held by a person or organization is a sale, and the
  install reports which rows it left and why. A row left out that an installed row extends is an install error that
  names both rows (#46).
- **The deploy waits for the world to answer** (about 10 minutes, the length of a cold boot). If it does not answer,
  the deploy fails and shows the boot's tail (#47).
- **A crash restart** has no countdown. The machine restarts the server and players come back from their last save.
  That is the executive's emergency power (IV.7), and the week's notes say it happened.
- **The archive's copies never share a name**, and a hand-made copy never pushes a nightly copy off the box (#255).

### Who carries it

The reboot is the whole world standing still, so every body carries it alike: player, Cast, Extra, animal and
construct. Nothing advances during it, crises included, because the one clock stops (one-clock). No kind is left
out.

### The law's notes

- **Constitution IV.1, IV.3, IV.5**: the executive carries out the law by code, and the PM leads it and maintains the
  means. `update` cites IV.5 and needs no new statute.
- **IV.7 (emergency)**: a crash restart, or a security fix pushed without the countdown, is an emergency act. The
  notes record it.
- **Record Act Art. 3**: *"the nightly reset ends when the durable record lands"*. The archive landed (!799). Owed:
  the lapse lands with this build's first deploy (ruling 3).
- **Owed to the law** (ruling 2): a provision that a deploy never drops member state, and that a deliberate wipe is
  announced at least 7 days ahead by a release. Today no provision authorizes a *deploy* to drop member state; Art.
  3 covers only the nightly reset.

### The author's surface

The need is derived; the build's author only **raises** it, when the files undersell the change (a content row whose
new meaning needs a reset), as one of the six words plus a line saying why. The plan decides where it lives. This
replaces the free-text *"deploy needs a content reset"* notes.

### The examples it ships

**The first weekly notes**, for the week the build merges, published live. They are the reference every later week
copies, so each line is written as content: what a player would notice, in plain words, then its lineage. Lens 3b
decided this: the notes are where a member sees *a bill became this change*. Illustration only:

```
Saxonberg 2026.52 — the week's changes            The Compact Press · Fri 25 Dec
• The world reboots after an in-game countdown, and you come back where you were.
    (!9xx · Constitution IV.5 · fixes #197, #47)
• The floor sits: bills, each house's count, the Speaker elections.
    (!857 · Votes Act art. 4)
```

### The screen

- **Status bar, right end:** `2026.51 · alpha`. The tooltip reads *"Saxonberg 2026.51 · alpha — build 4c758d6, 19
  Dec."* During a countdown the same spot reads *"Reboot in 5 min"*.
- **The phone** (no status bar): the version line in the pull-down menu; a countdown as a banner across the top.
- **Front page footer:** the same line.
- **`help`'s first line:** the same line.
- **The maintenance page:** one sentence, the estimate and the version coming back. No art.

## Surface decisions

- **Follow master, never overwrite a live edit.** If a file has an unpublished live edit on the box, master's
  version of that file waits, and `update` names it. **Lens 2** (the bespoke case without breaking) decided this:
  live authoring is the destination (releases-slate § 0), and following master cannot be the thing that breaks it.
- **The version is the running build's week, not today's.** A box that has not updated says so. **Lens 1**
  decided this: the version must be something a reader can derive (the commit's week), or bug reports lie.
- **No hot reload is announced in the scroll.** **Lens 3a** decided this, and the notes carry the story.
- **The client refreshes itself after a reboot and only offers to after a hot reload.** **Lens 3a** decided this. A
  reboot has already interrupted the player, and a hot reload should not.
- **The need is derived from the files a merge changed** (ruling 1, the owner, 2026-12-16):

  | what changed | need |
  |---|---|
  | a command's controller, a brain, an Api's logic, a hook | **live** — takes effect on next use |
  | a class or mixin | **new things only** — applied live with every file that imports it (dependent reload): objects made from now on get it, standing ones at the next restart. Only while the importers are few (about 40 files or fewer) and reach no Api, backend or boot file; otherwise **restart** |
  | content rows (places, things, views, reasons, help, wiki) | **content** — reconciled into the live world |
  | the client | **client** — a CI build, then *"A newer Saxonberg is ready"* |
  | an Api's surface, the server's routes, socket or auth, boot wiring, a new pack or dependency, a schema or index | **restart** |
  | a pack's rows | **content** — `pack sync` of that pack only |
  | a pack's own code (`src/`) | as kernel code: **live** or **new things only** |
  | a pack's manifest (`requires`, `boot`, `maintainers`), a new or removed pack, a dependency | **restart** |
  | anything the table does not name | **restart** (fail closed, lens 4) |

  The merge's need is the highest of its files'. A build may raise it, never lower it.
- **Packs ride the same machinery** (the owner, 2026-12-16: *"write it in as described"*):
  - a pack's rows apply by syncing **that pack only**; changed rows reach their live instances, new rows appear;
  - **a row edited live is never overwritten.** When both the live row and the pack's file changed, the live row is
    kept and a conflict opens; the PM's `update` lists it (*"content: !889 applied; 2 rows held — edited live (pack
    status trade-glass)"*);
  - ⭐ **a deploy never destroys what a person holds or keeps** (ruling 2). Instances of a row the pack deleted that are
    in a person's keeping — carried, at home, in their premises — stay, and the merge waits for its migration or a
    content reset; instances in nobody's keeping go as today;
  - **the nightly re-grant of pack titles ends with the wipe** (ruling 3): groups and titles persist, and a pack's
    claims are re-granted at boot only when they changed (the title fix, #46, lands there).
- **New things only applies live — and is a reason the PM may reboot.** *"apply live but we also may use this as a
  reason to restart depending on what's changing"* (the owner). `update` lists those merges apart, saying standing
  objects keep the old code, so the PM can see when a reboot would make a fix take everywhere.
- **Title drift: no person deprived means no sale.** **Lens 7**: title protects a holder, and a former pack holder
  is nobody's property.

## Lens pass

1. **Pedagogy.** No Discipline is exercised. The notes' lineage is the teachable part: a member can follow a
   provision to the code that carries it out (IV.1's public citation, made visible weekly).
2. **Creative expression.** In the ordinary case, an author merges and it goes live with no code and no click. In the
   bespoke case, a live edit on the box is never clobbered. Personalization: n/a.
3. **Immersion and participation.** 3a: the reboot is plain and out of fiction, it never pretends to be weather, and
   the world truly stands still. 3b: the notes let a player's report become a cited fix, which is
   the SDLC-as-democracy loop the owner named.
4. **Values.** What a deploy may destroy has no derivable answer, so the owner ruled it (rulings 2 and 3). The estimate is
   always measured, and the default fails closed.
5. **Continuity.** Versions by date survive every phase (alpha → beta → Ratification), and `update` answers the same
   in every one.
6. **Economy.** It consumes CI minutes and downtime, and the owner pays; live applies cost nothing on the runner (ruling 1). It produces nothing
   minted. A reboot counts no play, which is correct.
7. **Governance.** It judges no person. The PM's power to reboot comes from IV.5, and an emergency restart comes from
   IV.7 and is recorded in the notes. Entrenchment: grain (tier C). The countdown marks and the quiet hour are
   settings.

## The drive

### Blocking drive

On a local world unless marked. "Two clients" means two players connected, one of them seated as PM.

1. `update` as a player: the version line, *No reboot is scheduled.* — `instant` · player
2. The status bar, the phone's pull-down, the front page footer and `help` show the same version. —
   `instant` · player
3. `reboot in 10m` as the non-PM is refused with the line above. — `instant` · player
4. The PM runs `reboot in 2m --reason "test"`. Both clients get the countdown lines and the status bar counts; a
   third player who logs in during it is told at once; bare `reboot` shows it. —
   `short` · player
5. `reboot cancel`: both clients see *called off*. Nothing reboots. — `instant` · player
6. ⭐ **Restart.** Player B is holding a handed item, standing in the bar, mid-act. The PM runs `reboot in 1m`. In its last minute, A starts a long act and is warned it will stop. At zero
   the act stops with its line, the save runs to completion, and its report names the count and time. A browser
   loading the site sees the maintenance page. The world comes back, both clients reconnect on their own, B is in the
   bar holding the item, `analyze time` reads where it stopped, and `update` shows *live since* now. —
   `short` · staged
6b. **A stop from the box:** the deploy needing a restart, and a service stop on the box, each start the same in-game
    countdown (both clients see the warnings), and the server stays up until it reaches zero. — `short` · staged
7. **Hot reload:** a reloadable change (a verb's wording) lands on the followed branch. Within 5 minutes it is live,
   neither client dropped, and the version's commit changed. — `short` · staged
8. A change the build raises to *restart* (a content row it says needs one) lands. It is not applied, and the PM's
   `update` lists it as waiting. — `instant` · staged
9. A change stated *content* (a row's description) lands. It reconciles live, and `look` reads the new words. —
   `short` · staged
9b. A change to the client lands on master: CI builds the bundle by itself, the box serves it within its next
    look, both clients get the *refresh when convenient* line once, and a refresh shows the new client. A merge
    that does not touch the client builds nothing. — `short` · staged
9c. **Packs:** a pack row changes on master and only that pack syncs; the row's live instance reads the new
    words. A row an author edited live meanwhile is held, and the PM's `update` names it. A row the pack deletes,
    with one instance in B's hands: B keeps it, the merge is listed as waiting, and an instance in an unowned room is
    gone. — `short` · staged
10. A change to an Api's surface lands with nothing stated: its need is derived as *restart* and it waits. A class
    change lands: it is live for new objects, and the PM's `update` lists it under *new things only*. — `instant` · staged
11. A change that fails to load lands. The old code runs, the world stays up, and `update` reports it. — `instant` ·
    staged
12. A live edit on the box, then master changes the same file. The edit stands, and `update` names the held file. —
    `instant` · staged
13. A stale unique index is added by hand, then restart. The boot drops it and names it, and every pack installs. —
    `short` · staged
14. A pack's title is moved to a former holder, then restart. The title is re-granted and no row is skipped. Moved to
    a player instead: the boot report names the rows left out. — `short` · staged
15. A world that cannot boot: the deploy fails within its bound and shows the boot's tail. — `short` · staged
16. `archive copy` twice in one minute: `archive log` shows two copies, neither overwritten, and the nightly copies
    still kept. — `instant` · player (as the Archivist)
17. **The notes:** the Friday draft for the week lists every merge with its lineage. The press officer posts it with
    `press post … --as /compact/press --kind changelog`. It shows in the press room and on the front page. — `instant`
    · player

Light: no new place, so n/a. Restart: step 6.

### Soak drive

1. **A week on the box following master.** Every merge is either applied live or listed as waiting, and none is lost
   or applied twice. — `span`
2. **The save trend:** each reboot's shutdown time is recorded, and it never exceeds the grace (#197's watch). —
   `span`
3. **Friday:** the notes publish, each line citing its merge. The release is tagged and
   its Docker image is published; `docker compose up` with `deploy/prod/` brings up a world. — `span`

## Acceptance criteria

- A player connected through a week of merges is never disconnected except by a reboot they were warned of 10
  minutes ahead, or by a recorded crash.
- Nothing on the box stops the server without the in-game countdown, except a crash; a player sees the closing line
  before their connection drops.
- After every reboot, each connected player is where they stood with what they carried, and nobody is missing a
  handed item.
- The countdown's estimate is within a factor of two of the reboot it announces.
- Anyone can read the running version without signing in (front page).
- `update` names every merge since the last reboot as live or waiting, and nothing is in neither list.
- After a deploy, the live database's indexes are exactly those a fresh world builds. Each dropped index is in the
  boot report.
- No install leaves a row out without naming it. A world that does not come up fails its deploy visibly.
- Two archive copies never share a name.
- No deploy destroys a thing a person holds or keeps, and no deploy overwrites a row someone edited live; both are
  listed where the PM reads them.
- A merge that does not touch the client spends no CI minutes on it; one that does reaches players without anyone
  starting a job. Every Friday release has a Docker image under its tag.
- A release for the week is in the press room every Friday, each line citing its merge.

## Owner rulings (2026-12-16)

1. **Who starts a deploy:** the box pulls master itself and applies what goes live (live, new things only, content)
   with no click and no CI minutes; restarts wait for the PM's `reboot` (client builds: ruling 4). The need is **derived from
   the files a merge changed** (the table in *Surface decisions*), and a build may raise it, never lower it. A class
   or mixin change applies live for new things, *"but we also may use this as a reason to restart depending on what's
   changing."*
2. **Member state:** from the first January stream, a deploy may reconcile or reset content but **never member
   state**. A build that would lose it carries its own migration, or waits. A deliberate wipe is announced by a
   release at least 7 days ahead, under a new Record Act provision (owed to the law).
3. **The nightly wipe** ends with this build's first deploy: it is disarmed on the box and the front door's copy
   changes in the same change, citing Record Act Art. 3's lapse.
4. **The client build** runs in CI automatically, only on merges that touch the client or its shared types; the box
   picks the bundle up, and players get the *refresh when convenient* notice.
5. **Docker:** no prod box is planned, so `deploy-prod` retires. Each Friday's release is tagged and CI publishes a
   Docker image for anyone running a private copy; `deploy/prod/` stays as that self-hoster's compose example.
6. **Dependent reload, bounded** (2026-12-16). A class or mixin change reloads every file that imports it, so new
   objects get the new code and standing ones keep the old until remade — while the importers are few (about 40
   files or fewer) and reach no Api, backend or boot file; otherwise it needs a reboot. `update` says which.
7. **Merges apply in order**: a merge waiting for a reboot holds every merge behind it, and `update` names them.
8. **The surface gaps the plan found**, taken as recommended: a box-started countdown runs 10 minutes; a second
   reboot replaces the first; an agent may schedule a reboot (an office act); the `update` lines above; *"taking
   longer than usual"*; the phone's pull-down and banner; the setting keys `reboot.quietHour` and `version.phase`;
   the front door says *"Your characters and what they own are kept."*; no law text ships (the provision is owed
   to the law, its own conversation). The Bugs stamp moves to the forums build.
9. **Why a merge needs a reboot** (G11, the owner: *"yes use those lines"*): *reaches N files* · *changes the server's
   core* (an Api, the backend or boot wiring) · *keeps state a live copy would split* · the change's kind (*a new
   pack*, *a schema change*, *a new dependency*, *a pack's manifest*) · *the build asks for one: <its reason>*.

10. **Memory is a reason too** (2026-12-16, the owner: *"the main thing is keeping the game stable and usable, so if
   memory needs a reboot then reboot. it really depends"*). Live reloads keep their old code in memory until the next
   reboot; when what they hold passes a limit set from the box's memory, the next merge that would reload waits for a
   reboot instead: *"Needs a reboot: !902 — the server needs fresh memory."*

11. **A change to how the server is built** (2026-12-16, after W6): files the box never runs (`packages/mcp/**`, the
   `Dockerfile`, a pack's test config) are *nothing to apply*; a file that changes how the server compiles or starts
   (`tsconfig*.json` and their like) needs a reboot: *"Needs a reboot: !905 — changes how the server is built."*
12. **`update`'s summary lines stay as approved** (2026-12-16): *Live since the last reboot: …* · *New things only (live;
   standing objects keep the old code until a reboot): …* · *Waiting for a reboot: …* read first; the PM's per-merge
   lines follow them, and a per-merge line says *new things get it* (the code cannot know the noun from an MR title).

13. **The weekly notes** (2026-12-17, after W8): published as the **Office of the PM**, so they reach the front page
   and the press room both; **drafted on the box itself**, which reads the deploy ledger and names each crash —
   nothing new becomes public. Ratchets confirmed: `lint:subcommand-words` 61→62 (`reboot cancel`),
   `lint:reason-rows` 961→962 (`deleted-vs-kept`).

14. **`reboot` and `update` come from the authoring surface** (2026-12-18, review of !904), with `git` and `config`,
   not as innate verbs of the body.

15. **At /finalize (2026-12-18):** sessions survive a reboot (`connect-mongo`, a `sessions` collection); the version
   and the reboot lines say **Saxonberg** (the platform). While a box-started stop counts down, a reboot can only come
   sooner: *"The box is restarting; the reboot can only come sooner."* A reboot is at most a week ahead: *"A reboot can
   be at most a week away."*

## Cross-references

- Seeds: [releases-slate](../slates/platform/releases-slate.md) § 0–5;
  [go-live-slate § The build list](../slates/platform/go-live-slate.md) item 2; issues #197, #46, #47, #255, #281.
- [deployment.md](../deployment.md) § Build + deploy, § Before a deploy, § Runtime shape;
  [hot-reload.md](../subsystems/hot-reload.md); [persistence.md](../subsystems/persistence.md) (the shutdown capture);
  [client-shell.md](../subsystems/client-shell.md) (reconnect); [press.md](../subsystems/press.md);
  [record-layer.md § The nightly reset](../subsystems/record-layer.md); [archive.md](../subsystems/archive.md);
  [bug-tracking.md § 3](../bug-tracking.md); [publication-slate](../slates/platform/publication-slate.md) § 2, § 5.
- Merged since the draft: the one clock !881 (the clock stands still while down), the floor !857, the launch-world
  fold, alpha places !870, the MCP !886 — each owing the live database something.
