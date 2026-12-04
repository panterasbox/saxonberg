# Durable record — requirements

**Kind:** infra
**Leads from:** kernel. First consumers: the player identities and standing that already ship, and build 0b's
capital ledger (the capital faucet, go-live § 8), whose first live mint waits on this build.
**Scope estimate:** about 4 waves, a 12-step blocking drive, platform pack plus the box's deployment. ⚠ **A shared
mechanism changes:** the nightly reset stops wiping the durable set, so the plan carries a census of its consumers.

Before the platform mints beta capital standing, the record of who people are and what standing they have accrued has
to survive a lost database. Today nothing does. The live world runs on a free Atlas M0, which has no backups. No export
tooling exists anywhere. Every collection that makes up a person is wiped by the nightly reset by design. This build
makes that minimum **durable** and puts it in the hands of an office that answers for it, the **Archivist**,
independent the way the central bank is. Design and rulings: [record-integrity-slate § The
Archivist](../slates/platform/record-integrity-slate.md). Reuse ledger: same slate, *Reuse ledger for the plan*.

## What already exists

- **The Record as a concept.** Art. VII of the draft constitution is the archive: operated by the executive, its
  integrity independent of its operator, *replicated*. Art. I §6 names its keeper, here the **Archivist**. measurement.md A2: the ledgers
  are append-only. record-integrity-slate designs tamper-evidence (unbuilt).
- **The nightly reset.** Every collection states a reset rule, `wipe` or `keep`. A warden arms the reset from three
  settings that the Prime Minister alone may change (`config`). Every identity and standing collection says `wipe`.
- **Identity.** An account, its Google, Twitch and Kick logins, and its characters, one of which is the account's
  Compact character. A character has no row of its own: its body record holds its name, species, pronouns, inventory
  and apps. Login tokens are encrypted under a deployment key.
- **Standing.** Renown, participation (consumer), labor (Make) and conviction, each kept as append-only events with a
  cache rebuilt from them. Capital standing does not exist yet; build 0b creates it, and giving-slate already rules its
  ledger keep-on-reset.
- **Offices.** Eleven seats, the founder holding each by default. The central bank's independence (separation-of-powers
  § 7g) is the pattern this office follows. `reserve` is the shape of an institution's verb: a dashboard, and recorded
  acts.
- **Nothing** exports, encrypts, copies off-box or restores a database. live-instance-testing-slate § 8 asked for a
  rehearsed restore and kept any copy on the box; this build sends an encrypted copy off-box too, by the owner's ruling.

Therefore what is genuinely new here is: a **durable set** that no reset touches, a **nightly encrypted export** of
only that set to two places, a **restore** that repairs a loss and a **drill** that proves it, and the **Archivist**, whose every act is an entry anyone can read.

## Goals

- A person's account, logins, characters and accrued standing survive the nightly reset, a restart and a lost database.
- Each night an encrypted copy of exactly that set lands in a private GitLab repo (a restore point for every night) and
  on the box.
- After a total loss, the durable set is restored, the world rebuilds from git, and a player logs back in to their own
  character with their standing intact.
- The Archivist answers for all of this, and every export, drill, restore and reset arming is an entry any
  member can read.
- Build 0b's capital ledger is durable from its first entry, with no further work.

## Non-goals

- **Tamper-evidence:** hash chaining, anchoring, the verifier → record-integrity-slate (the rest of it).
- **Backing up anything else:** the world, places, goods, money balances, the press, moderation's record → nowhere,
  deliberately. Content rebuilds from git, and the owner limited the set. ⚠ Money is **not** in the set: zorkmids are
  in-world state and reset with the world. Standing is what endures.
- **A paid database tier or managed backups** → nowhere, deliberately (the owner: pay nothing).
- **Elections and no-confidence to remove the Archivist** → the deferred governance build, where they arrive for every seat.
- **Restoring an individual player's record on request** → nowhere. A restore repairs a loss; it is not a service.
- **A wider durable set** — a character's settings, aliases, contacts, calendar, installed apps, chronicle → a later
  extension of this build's rule (a collection joins by stating it); not now, by the owner's minimum.

## Placement

Platform (kernel), with deployment tooling for the box. The Record is how the world works whether or not anyone plays,
so it is not a pack. A second durable kind of record (the court's docket, say) joins the set by stating it in its
collection's own rule; no code.

## Collisions

- **The nightly reset** keeps running and keeps wiping everything outside the set.
- **The Prime Minister** loses the reset switch to the Archivist. The reset settings move from `config` to `archive`.
- **The founder default:** the Archivist seat falls to the founder until it is filled, like every executive seat.
- **build-4's court** adds kept collections (the docket, polls, ballots). They are kept, and outside the durable set.
- **live-instance-testing-slate § 8** ("never pushed anywhere") is reversed for the encrypted copy.
- **"Nothing is ever migrated."** It still holds for everything else. The durable set is the first data that is never
  dropped.

## The surface

### The command sheet

| command | what it does |
|---|---|
| `archive` | The Record's dashboard, readable by anyone. The Archivist (who holds the seat). The last export (when, size, fingerprint, both copies landed or not). The last drill (when, passed or failed). The reset (off, dry-run or armed, and when it next runs). The Archivist's last few acts. |
| `archive log` | Every act on the Record, newest first: exports, drills, restores, reset changes, each with who and why. |
| `archive reset <off\|dry-run\|enforce> "<reason>" [--at <hour>]` | **Archivist only.** Arms or disarms the nightly reset, and optionally sets its hour (default 04:00). The reason is also the notice the front door shows. The reset never touches the durable set, whatever its mode. |
| `office` (unchanged verb) | Lists the new seat, the Archivist, with its default holder. |

`config` no longer accepts the reset settings. The export, the drill and the restore run on the box, not in the game:
the export on its own each night, immediately before the reset at the reset's hour (whether or not the reset is armed), the drill and the restore by whoever holds the keys (the Archivist; while the seat is
the founder's, the founder). Each one writes its entry to the Record, which `archive` and `archive log` show.

The command doctrine: **one view, one word** (`archive`); an institution's act is a **subcommand of its noun**
(`archive reset`, like `reserve set`); `help archive` predicts it all.

### How a person gets the verb

`archive` is **innate**: every person may read the Record, as every member may verify (Art. VII §2). `archive reset`
works only for the Archivist. Anyone else gets the refusal below. Nothing is installed or held.

### The transcript

Anyone, on the live world:

```
> archive
The Record · kept by the Archivist (the founder, by default)
  Last copy: 04:00 today · 412 identities, 1,240 standing entries · 1.8 MB · fingerprint 9f3c…a71e
             landed in the archive repo and on the box.
  Last drill: Sunday · restored into a scratch world and read back · passed.
  The nightly reset: armed (enforce) · next at 04:00 · never touches identities or standing.
  Recent acts: the copy of 04:00 today · the drill of Sunday · the reset armed, Saturday ("the demo world resets nightly")
```

```
> archive log
The Record's log, newest first:
  today 04:00    copy        412 identities, 1,240 standing entries · 9f3c…a71e · both places
  Sun 05:12      drill       passed · the founder · "the monthly drill"
  Sat 18:40      reset       armed (enforce) · the founder · "the demo world resets nightly"
  ...
```

A failure is shown, not hidden:

```
> archive
...
  Last copy: 04:00 today · FAILED: the archive repo refused the push. Landed on the box only.
```

Someone who isn't the Archivist:

```
> archive reset off "testing"
Only the Archivist may arm or disarm the nightly reset.
```

A reason is required:

```
> archive reset enforce
Say why: archive reset enforce "<reason>".
```

`config world.reset.mode enforce` now answers: `The nightly reset is the Archivist's: archive reset.`

After a restore, the log reads `restore · <what was restored> · <who> · "<the cause>"`, and the dashboard's recent acts
lead with it until the next copy.

The other states, worded the same way:

```
  Last copy: none yet.
  Last copy: 04:00 today (late: the server was down at the hour) · …
  Last copy: 04:00 today · FAILED: <the reason>. <where it landed, if anywhere>
  Copies: not configured on this server.
  Last drill: none yet.
  Last drill: Sunday (5 days ago) · FAILED: <the reason>.
  The nightly reset: off.
  The nightly reset: dry-run · next at 04:00 · reports what it would wipe, wipes nothing.
```

The front door's line about the reset becomes: *"Your characters and their standing are kept; everything else — what
you carried, what you built — starts over."* followed by the Archivist's posted reason.

A player whose world was restored after a loss logs in as usual: their character, with its name and species, and their
standing are as they were at the last copy, and they arrive dressed, with a phone and an Arrival Note, like any
newcomer. Everything else about the world is fresh.

### What others see

Nothing broadcast. The Record is read on request: `archive` and `archive log` show the same to everyone. No act is
announced to a room or a channel.

### Names

| name | where it is read |
|---|---|
| **the Record** | the institution: everything kept, and what `archive` shows |
| **`archive`** | the verb, Art. VII's word for the institution |
| **the Archivist** | the office, Art. I §6's word |
| **copy** | the nightly export, in the log (not "backup" or "dump") |
| **drill** | the restore rehearsal |
| **restore** | putting back records lost or damaged |
| **the durable set** | author-facing only: identities and standing |
| **the archive repo** | the private GitLab repository holding the copies |

### Defaults and settings

- **The durable set:** accounts, their logins, their characters' records (what char-gen chose: name, species, pronouns
  and the like, not what they carry, wear or have set up), the Compact character choice, every standing ledger
  (including build 0b's capital ledger from its first entry), **who holds each office** (an office its own act would
  empty is no office, and the legislature rebuilds from its seats), and **the world clock** (so a restored character's
  age is right).
- **The first arrival after a reset or a restore is a first arrival:** the starting outfit, the phone and the Arrival
  Note, as a new character gets. Settings, aliases, contacts, the calendar and installed apps reset with the world.
- **The copy and the reset run nightly at the same hour**, the copy first: 04:00 server time by default, changed with
  `archive reset … --at <hour>`. The hour is the grain. A night the server was down at that hour is copied late at the
  next boot, and its entry says *late*.
- **The drill runs before the first live mint, then at least monthly.** `archive` shows the days since the last drill
  passed.
- **The box keeps the last 14 nightly copies.** The repo keeps every one (its history is the restore points).
- **The reset defaults to off** until the Archivist arms it.

### Costs and who may

- Free. No tier, no paid service.
- **Anyone** may read `archive` and `archive log`.
- **The Archivist** may arm or disarm the reset, run the drill and restore. A restore is permitted only to repair a loss
  and never to undo a legitimate act. It never overwrites a newer valid record, and its cause is published.
- **Who can read a copy:** whoever holds the copy's key and the login-token key, which today is the founder alone.
  `archive` says so in the Archivist's line.
- ⚠ **The real pen:** whoever holds the database and AWS credentials can do all of this regardless of the office. Today
  that is the founder. `help archive` states it.

### What happens on its own

- **The nightly copy:** encrypted, written to the box and pushed to the archive repo, with its entry on the Record. A
  failure is an entry too, and `archive` shows it.
- **The nightly reset**, when armed, wipes everything outside the durable set, as it does today.

### The author's surface

A collection joins the durable set by stating it in its own reset rule. Nothing else. Build 0b's capital ledger is the
first to do so.

### The screen

None. `archive` is text.

## Surface decisions

**Decided at the plan's return (2026-12-04, by lens):** one hour for the copy and the reset (lens 2); the reset's
reason is the front door's notice (lens 7); the first arrival after a reset is a first arrival (lens 1); only the
char-gen picks endure on a character (the owner's minimum); office holders and the world clock join the set (lens 7,
lens 1); a missed night is copied late, never skipped silently (P3).
Two readings of the plan's, accepted by lens: the front door prints its reset line only while the reset is
`enforce` (lens 3a: say nothing starts over when nothing does); a late boot makes the missed **copy** only, never a
missed reset (lens 7: a late reset would wipe a world mid-session; the copy is the safety, the reset optional).

All recorded with their deciding lens in record-integrity-slate § The Archivist (rulings 1–8). Also decided
here:

- **Money is not durable** (lens 2; the owner's set). Zorkmids are world state and reset with the world; standing
  endures. A balance does not survive a restore.
- **The verb is `archive`**, after Art. VII, with the institution's acts as its subcommands (the `reserve` shape).
  `record` would read as "to record", and `recall` is the per-player history.
- **The export, drill and restore are box tools, not in-game verbs** (lens 7). A restore after a total loss has to run
  before the world stands, so it can't depend on the world. Every one of them still writes its act to the Record under
  the actor's name.
- **The reset settings leave `config`** (ruling 3: the Prime Minister's control over the Record is exactly what
  independence removes).

## Lens pass

- **1 Pedagogy.** The Record teaches what institutional memory is: who keeps it, who may change it, and how anyone
  checks. The dashboard shows a failure plainly.
- **2 Expression.** Authors add a durable record by stating it in their collection's rule, with no code. Everything
  else rebuilds from git.
- **3a/3b Immersion and participation.** The Archivist is a real seat a player can one day hold, with a duty the polity
  can watch. The office is honest that today it is a proxy.
- **4 Values.** What endures is a person and their standing, not their purse. A restore repairs and never rewrites. The
  copy is private because it is about people. What members verify is the acts.
- **5 Continuity.** It is the same Record in every epoch, and a later tamper-evident Record answers the same commands.
- **6 Economy.** Free. No money moves. Capital standing becomes safe to mint.
- **7 Governance.** It answers to the records rule and is independent like the central bank. Its removal follows the
  Governor's, and the deferred governance build brings elections. Every act is on the Record, and the real pen is
  stated.

## The drive

### Blocking drive

On a fresh test world, unless marked.

1. **instant · player.** A new player arrives, makes a character, and makes it their Compact character.
2. **instant · staged.** Give the character standing by a staged act (a renown event), and a capital standing entry if
   build 0b has landed, else a staged standing event. `score` shows it.
3. **instant · player.** `archive`: the Archivist line names the founder by default, and nothing has been copied yet.
   `office` lists the Archivist.
4. **short · staged.** Jump past 04:00. `archive`: last copy today, its counts (one more identity), a fingerprint, and
   both places landed. The copy file exists on the box and in the archive repo, and it is not readable without the
   key.
5. **instant · player.** A non-Archivist runs `archive reset enforce "x"` and is refused. `config world.reset.mode
   enforce` is refused with the pointer to `archive`.
6. **instant · staged.** As the Archivist: `archive reset enforce "the demo world resets nightly"`. `archive log` shows the
   act with who and why.
7. **short · staged.** Jump past the reset's hour. The world is fresh (the character's carried goods and any money are
   gone), but the player logs in to the same character with the same name and species, still their Compact character,
   with the same standing.
8. **staged.** Make the copy's push fail (the repo unreachable). Jump past 04:00. `archive` shows the failure, and the
   box copy landed.
9. **staged.** Run the drill. `archive`: the drill passed. `archive log`: the drill entry.
10. **staged.** Total loss: drop the world's database entirely. Restore the durable set from the last copy, then boot.
    The world rebuilds from git. The player logs in to their character with their standing, and `archive log` leads
    with the restore entry and its cause.
11. **restart.** Reboot. The player's identity, standing, the Archivist's log and the reset mode read back the same.
12. **instant · player.** On the live world: `archive` reads truthfully: the real last copy, the real drill and the real
    reset state.

### Soak drive

1. **span.** Thirty nights: thirty copies in the archive repo's history, the box holding the last fourteen, each one an
   entry. A monthly drill passes, and any night's failure is shown.

## Acceptance criteria

- A player's account, logins, characters, Compact character and standing are the same after the nightly reset, a
  restart and a restore from a total loss.
- Each night an encrypted copy of just that set lands in the archive repo and on the box, and anyone can see that it
  did, or that it failed.
- A restore from the last copy brings the player back to their own character with their standing, in a world rebuilt
  from git.
- Only the Archivist can arm or disarm the nightly reset, with a reason, and anyone can read that they did.
- The copy cannot be read without its key, and `archive` says who holds the keys.
- Build 0b's capital ledger is durable from its first entry.
- It costs nothing.

## Cross-references

- [record-integrity-slate](../slates/platform/record-integrity-slate.md) § The Archivist (rulings), and
  its tamper-evidence design (later).
- [go-live-slate](../slates/platform/go-live-slate.md) § 8; [giving-slate](../slates/society/giving-slate.md)
  (the ledger keep-on-reset).
- [separation-of-powers-slate](../slates/society/separation-of-powers-slate.md) § 7g (central-bank independence).
- [record-layer.md](../subsystems/record-layer.md) § The nightly reset; [governance.md](../subsystems/governance.md);
  [deployment.md](../deployment.md); [live-instance-testing-slate](../slates/tech-debt/live-instance-testing-slate.md)
  § 8.
- The draft constitution, Art. I §6 and Art. VII.
