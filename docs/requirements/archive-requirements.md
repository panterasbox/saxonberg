# The archive — requirements

**Kind:** infra, plus a refactor sweep of the office substrate.
**Leads from:** kernel. **First consumers:** the live database itself (every collection, copied nightly), and the
Archivist's seat, the first office filled under the new vacancy rule.
**Scope estimate:** about 7 waves · 14 blocking-drive steps · platform pack (plus the box tool and deploy config).
Two shared mechanisms change: who holds an office (the founder default is retired everywhere) and who sits on a jury.
The plan owes a census of both.

The polity's record is its territory (constitution Art. VI; papers/record.md). This build gives it a safety copy: every
night at 04:00, one full copy of everything, encrypted, kept on the box and off it, write-once. A statute office, **the
Archivist**, keeps the copies and half of the key. **The PM** holds the other half and is the only one who restores, so
no one opens, restores or erases the record alone (VI.5). Everyone can read what the archive has done. The same build
retires the **founder default** from every office: the founder holds the PM's seat, and that is the only rule that
touches the founder. And it gives every pen outside the game a place in the title tree, **`/ops`**, so the
accounts that run the platform are held by offices on the record like everything else.

Seeded by [data-and-backups-slate](../slates/platform/data-and-backups-slate.md) §§ 2 (with every ruling of
2026-12-06), 6, 7 and its *Reuse ledger for the plan*; MR !778 (closed, salvaged). Constitutional frame: the law
pack's Art. VI and the Offices Act (MR !789).

## What already exists

- **!778's archive** (closed, on `build/durable-record`): an encrypted copy format, a nightly copy, `archive` /
  `archive log`, a box tool with `restore` and `drill`, the Archivist seat, runbooks. It copied a hand-picked slice,
  welded itself to the nightly wipe, held one key, and armed the reset. The format, the log, the views, the box tool and
  the seat are salvaged; the slice, the wipe coupling, the single key and `archive reset` are not.
- **Offices** (`office`, `office assign/vacate`): eleven seats. Today one founder credential appoints every one, a
  vacated seat "reverts to the founder", `office` shows "(by default — the founder)", and the front page says "Acting
  Prime Minister". Nothing announces an appointment.
- **The jury pool** today is "is the founder". The Court Act (MR !789) says it is tenure, with the jury tenure in its
  Schedule, and that line is marked uncodified, waiting on this build.
- **Title, extents, readers** (privacy-holes, !792): a holder sets who reads a branch; title moves by `title transfer`
  on a chain of title.
- **The nightly wipe** (`ResetWarden`), separate and temporary; nothing here touches it.
- **Off the box:** no bucket exists, and the box holds no AWS credentials. Secrets live in SSM Parameter Store.

**Therefore what is genuinely new here is:**
- copying **everything**, nightly at 04:00, on its own hour, to the box and to **S3 with Object Lock**;
- the copy key **split in two, PM and Archivist**, with the shares kept by their holders outside the game, and the box
  tool's ceremonies over them (make, drill, restore, re-split, re-key);
- the Archivist as a **statute office the PM appoints**, custody only, never restoring;
- offices without a founder default: **executive seats** the PM appoints (vacant → duties with the PM), **elected
  seats** nobody appoints (vacant → no duties), and an office changing hands **announced world-wide**;
- the jury pool by **account-days tenure**, the threshold starting at the oldest account's age;
- the **`/ops` tree**: every pen outside the game as a titled document, the archive's three built here.

## Goals

- Every night a full, encrypted, write-once copy of the whole database exists off the box, and the newest 14 on it.
- No one can open a copy alone: opening one takes the PM's share and the Archivist's.
- A restore brings back what was lost and overwrites nothing; it is the PM's act, on the record. **After a total loss,
  a restore brings back the whole world as of the last copy**: accounts, characters, standing, bank accounts, homes,
  every record (at most a day of play lost). Standing is restored, not reconstructed: its ledgers are in the copy.
- Anyone can read what the archive has done: copies, drills, restores, re-keys, who holds a share, and any gap between
  who holds a share by title and who really holds it.
- No office is held "by default" by a person. The founder holds the PM's seat; every other seat is filled by its
  appointing authority or left vacant, and a vacancy means what the seat's kind says.
- An office changing hands is news everyone hears.
- The jury is whoever has the tenure, and at first that is only the oldest account.
- Every pen outside the game can be named, titled to an office, and read only by its holder.

## Non-goals

- **Integrity: chained ledgers, published heads, verification** → data-and-backups § 4, its own build.
- **Carry-over (close the books, reopen)**: wiping the world but keeping players, their standing and perhaps their bank
  accounts → data-and-backups § 3, **built when the owner calls the first fresh start** (*"wait until we actually want
  a fresh start"*), its terms decided then. Not a partial restore: carry-over writes new opening entries, computed
  from the full copy taken just before the fresh start.
- **The federated Record: public witnesses, personal vaults, signed receipts**, including the **public git mirror of
  the public record** (the owner: *"git mirror later"*) → data-and-backups § 8, after go-live.
- **The ops office** (*"I'm gonna want an ops guy sooner than later"*) → when it's needed; this build lets `/ops` be
  transferred to one by `title transfer`.
- **The other `/ops` pens** (GitLab, AWS root and shell, Atlas, DNS, OAuth and streaming apps, the repo's files
  outside `/src`) → content, authored as rows later; no code.
- **Reconciling `/ops` against GitLab's and AWS's real member lists** → a later build, when we trust it.
- **The drill's cadence** → decided later (*"we'll figure it out"*); the drill runs on demand here.
- **Elections and their certification** (seating the PM and the Speakers by the Clerk of the Courts) →
  separation-of-powers-slate. This build only stops anyone appointing to an elected seat.
- **The Archive statute's text and the Offices Act Schedule's Archivist line** → the law pack (MR !789), written by
  the master session from this build's rulings; the build follows the rulings, not the merge.
- **The nightly wipe** → unchanged; temporary; never read by the archive and never reads it.
- **The banking re-warm after the wipe** (a wipe bug !778 found) → carried here as a separate fix.

## Placement

Kernel and the platform pack. The record, offices, the jury and title are kernel subsystems; the Archivist's seat,
the reason rows, the views and the `/ops` documents are the platform pack's. The box tool and its runbooks live with
the server's scripts and the deployment doc. **A second instance needs no code**: another server gets its own archive
from its own config, and another external pen is a row under `/ops`.

## Collisions

- **Every office and its holder.** Every seat's line in `office` changes; the PM is the only seat a person holds by
  rule. Today's seat-holders (anyone seated by `office assign`) keep their seats.
- **Everything that asks "does this person hold office X"**: the governor's `reserve`, the minister's `treasury`, the
  PM's `config`, the High Constable's moderation, seat-gated settings, publishing. A vacant executive seat's acts now
  pass for the PM (as they passed for the founder); a vacant Speaker's pass for no one.
- **The court**: the jury pool changes from "the founder" to tenure, with the same single juror at launch.
- **The front page**: "Acting Prime Minister" goes.
- **Help texts** that say "the founder" (`office`, `reserve`, `treasury`, `house`, the press, the guild and show rows).
- **The nightly wipe**: runs at its own hour; the copy is independent of it.
- **The box**: gains write-only AWS credentials and the archive's public key in its config; the drill's scratch
  database counts toward the cluster's collection cap.

## The surface

### The command sheet

| command | what it does |
|---|---|
| `archive` | anyone: the archive at a glance — who keeps it, the key and who holds its shares (and any gap), the last copy, what is kept, the last drill, the last restore |
| `archive log` | anyone: what the archive has done, newest first — copies, drills, restores, re-keys, re-splits |
| `office` | anyone: every office, its holder, or *vacant* and what that means for the seat's kind |
| `office assign <name> <office>` | the PM: seats a person in an executive office |
| `office vacate <office>` | the PM: empties an executive office; its duties return to the PM |
| `config court.juryTenure <days>` | sets the jury tenure, a Schedule parameter (the PM's `config` until the legislature sits) |

**The box tool** (run on the box by whoever holds the shares; outside the game):

| command | what it does |
|---|---|
| `archive keygen` | makes the key and splits it in two, writing each share to a file for its holder; puts the public key in the box's config |
| `archive drill --shares <pm> <archivist>` | opens the newest copy into a scratch database, checks it against its sealed digest, drops it |
| `archive restore "<cause>" --shares <pm> <archivist> [--from <copy>]` | with the world stopped, restores what is missing from a copy; never overwrites |
| `archive resplit --shares <pm> <archivist>` | splits the key afresh, after an appointment |
| `archive rekey "<reason>"` | makes a new key and split, after a dismissal or a lost share; copies from tonight use it |

Doctrine: one view, one word (`archive`, `office`); `log`, `assign`, `vacate` are subcommands of their nouns.

### How a person gets the verb

`archive` and `office` are **innate**: every person has them, anywhere, as they have `office` today. `office assign`
and `vacate` are the PM's, through the PM's seat. `config court.juryTenure` is the PM's `config` (the Schedule's
setting; the legislature's when it sits). The box tool is not a verb: it runs only on the box, for whoever can reach
the box's shell, and it opens nothing without both shares. The shares are the real gate.

### The transcript

Anyone, before an Archivist is appointed:

```
> archive
The archive · kept by the Archivist (vacant — duties with the Prime Minister)
Key: split in two · the Prime Minister holds both shares while the Archivist's seat is vacant
Last copy: 04:00 today · 58 collections · 14.2 MB · fingerprint 9f3c…a71e · on the box and in off-box storage
Kept: the newest 14 on the box, 30 days off the box
Last drill: 2 Dec · passed · both shares (Prime Minister, Archivist's share held by the Prime Minister)
Last restore: never

> archive log
today  04:00  copy     58 collections · 14.2 MB · 9f3c…a71e · box + off-box
5 Dec  04:00  copy     58 collections · 14.1 MB · 2b77…0c19 · box + off-box
2 Dec  21:14  drill    passed · opened 2 Dec 04:00's copy · the Prime Minister and the Archivist's share (vacant)
1 Dec  18:02  re-key   the key was made and split · the Prime Minister, the Archivist's share (vacant)
```

States of the copy line:

```
Last copy: FAILED at 04:00 today — off-box storage refused it; kept on the box
Last copy: 04:12 today (late: the server was down at the hour) · …
Copies are not configured on this server.
```

Offices:

```
> office
Government offices:
  Prime Minister [executive/constituted] — Bob
  Speaker of the Capital House [legislative/constituted] — vacant
  Speaker of the Labor House [legislative/constituted] — vacant
  Speaker of the Consumer House [legislative/constituted] — vacant
  Central Bank Governor [executive/established] — vacant · duties with the Prime Minister
  Archivist [executive/statute] — vacant · duties with the Prime Minister
  …

> office assign Wren archivist
Wren is now the Archivist, appointed by the Prime Minister.

> office assign Wren speaker-capital
The Speaker of the Capital House is elected, not appointed.

> office vacate archivist
The Archivist's seat is vacant; its duties return to the Prime Minister.
```

Anyone but the PM:

```
> office assign Wren archivist
Only the Prime Minister seats that office.
```

Everyone online, when an office changes hands (the press ticker):

```
The Prime Minister appointed Wren as Archivist.
The Archivist's seat is vacant.
```

After the appointment, before the key is re-split:

```
Key: split in two · the Archivist's share is Wren's by title, but the key has not been re-split since Wren was appointed — the Prime Minister still holds both
```

After `archive resplit`:

```
Key: split in two · the Prime Minister and the Archivist (Wren) each hold one
…
today  15:40  re-split  Wren took the Archivist's share
```

The `/ops` documents:

```
> ls /ops/archive
/ops/archive/bucket
/ops/archive/share-archivist
/ops/archive/share-pm

> cat /ops/archive/share-archivist          (Wren, the Archivist)
path:  /ops/archive/share-archivist
The Archivist's half of the archive key. Held by: the Archivist (Wren).
Unlocks: opening any copy, with the Prime Minister's share.
Kept: by the holder, in a password manager and on a USB key — never here, never on the box.

> cat /ops/archive/share-archivist          (anyone else)
You hold no title over /ops/archive/share-archivist, and it is not public.
```

The box tool:

```
$ archive keygen
Made the archive key and split it in two.
  Prime Minister's share:  written to ./pm.share — keep it on your USB key and in your password manager
  Archivist's share:       written to ./archivist.share — the Archivist's seat is vacant, so this is the Prime Minister's to keep
The public key is in the box's config. Logged: re-key.

$ archive drill --shares pm.share archivist.share
Opened 6 Dec 04:00's copy into a scratch database · 58 collections · digest matches · scratch dropped.
Drill passed. Logged.

$ archive drill --shares pm.share
Opening a copy takes both shares.

$ archive restore "the 6 Dec outage lost the ledger" --shares pm.share archivist.share
The world must be stopped first.
$ archive restore "the 6 Dec outage lost the ledger" --shares pm.share archivist.share
Restored from 6 Dec 04:00's copy: 1,204 rows added, 0 overwritten. Logged.

$ archive resplit --shares pm.share archivist.share
Split the key afresh. The Archivist's new share: ./archivist.share — hand it to Wren. Logged: re-split.

$ archive rekey "Wren's share was lost"
Made a new key and split it in two. Copies from tonight use it; older copies keep the old key. Logged: re-key.
```

The jury:

```
> config court.juryTenure 30
court.juryTenure is now 30 days: a member whose account is at least 30 days old may sit on a jury.
```

### What others see

The press ticker's line for an office changing hands, to everyone online. Nothing else: a copy, drill or restore is
read in `archive log`, not announced.

### Names

**the archive**, **the Archivist**, **a copy**, **a drill**, **a restore**, **a share**, **the key**, **re-split**,
**re-key**, **off-box storage**; **vacant**, **duties with the Prime Minister**, **elected, not appointed**; **jury
tenure**; **`/ops`** (the platform's operations: every pen outside the game).

### Defaults and settings

- The copy runs nightly at **04:00** (a setting of its own, independent of the wipe's).
- Kept: the newest **14** on the box; **30 days** in off-box storage (Object Lock retention).
- `court.juryTenure`: **unset**, which means *as old as the oldest account*. Set, it is a number of days.
- The drill runs on demand.
- **While the nightly wipe runs, accounts and seats are wiped with everything else** (the owner, 2026-12-06: *"yeah
  accept it, the wipe is temporary anyway"*): "the oldest account" is whoever signed in first that day, and an
  appointed Archivist is unseated nightly (the gap line says so each morning). The PM's seat is held by rule and the
  shares live off the game, so neither is touched. Nothing here changes the wipe.
- A server with no archive key configured says so and makes no copies.

### Costs and who may

- **Anyone** reads `archive`, `archive log` and `office`.
- **The PM** seats and empties executive offices, holds the PM's share and, while the Archivist's seat is vacant, the
  Archivist's too; restores; sets `court.juryTenure` until the legislature sits.
- **The Archivist** holds one share, makes the copies (the box does it nightly), runs drills, never restores.
- **No one** appoints to an elected seat.
- **Off-box storage** costs cents a month.
- **Opening any copy takes both shares.** A restore adds only what is missing.

### What happens on its own

- **The nightly copy**, at 04:00, and a late copy at boot if the server was down at the hour.
- **The gap line** appears on its own when a share's title moves (an appointment, a dismissal) and clears when the box
  tool's re-split or re-key lands.
- **An office changing hands is announced** on the ticker.

### The author's surface

An external pen is authored as a document under `/ops`: what it unlocks, the office that holds it, where its secret
lives, and what checks it. Never the secret.

### Who carries it

None: no state of a body or a person. Offices, shares and copies belong to seats and to the polity.

### The screen

None beyond the front page losing "Acting".

## Surface decisions

All decided with the owner on 2026-12-06 and recorded, with his words, in data-and-backups-slate § 2:

- **Two hands, both prescribed by law: the PM and the Archivist.** No "operator". The key splits 2-of-2; the Archivist
  is a statute office the PM appoints, custody only, never restoring; the seats are held by different people once the
  Archivist's is filled.
- **The founder is the PM, and that is the only rule that touches the founder.** No founder default anywhere; fixed in
  every office in this build.
- **A vacancy follows the seat's kind**: executive seats' duties rest with the PM; elected seats have none. Seating an
  elected office is certifying its vote (later).
- **The jury is account-days tenure**, the threshold starting at the oldest account's age, lowered by the legislature.
- **An office changing hands goes out world-wide** (the global event bus and the ticker).
- **Shares live only with their holders** (a password manager and a USB key), never in the database, on the box or in
  AWS; the game knows which seat holds a share, never the share.
- **Copies go to S3 with Object Lock**; the public key in SSM; a public git mirror of the public record later.
- **The PM restores**; an ops office later, named by statute.
- **`archive` and `archive log` are everyone's**; the copy runs at 04:00.
- **Every pen outside the game is an extent under `/ops`**, titled to the PM's seat; the archive's three documents are
  built here, the rest later as content.
- **The game shows the gap** between a share's title and the real re-split.
- **Losing a share re-keys that night**, with an immediate fresh copy.

## Lens pass

- **1 Pedagogy.** A working lesson in separation of duties: the one who keeps the copies never restores from them, and
  no one opens the record alone. Anyone can read the evidence in `archive log`.
- **2 Expression.** Another pen outside the game is a row under `/ops`; another server gets its own archive from its
  config; no code either way.
- **3a/3b Immersion and participation.** The archive belongs to the Compact layer, not the fiction. Participation: a
  player can hold the Archivist's seat and a real half of the key, which is a real pen, not theater.
- **4 Values.** Decided: the founder holds no office but the PM's; a single keeper is unconstitutional; transparency
  covers the interval when one person holds both shares.
- **5 Continuity.** The copy is of everything, so any future collection is covered with no change; the key and its
  shares survive an Archivist's change of hands by a re-split.
- **6 Economy.** Cents a month off the box; no in-game money moves.
- **7 Governance.** The criterion for who may restore is the law (the PM, plus the Archivist's share); for who judges,
  tenure; appeal is the court's; the Archive statute is ordinary statute (VI.5 is the entrenched part).

## The drive

### Blocking drive

On a fresh test world with off-box storage stood in locally. People: **P** (the oldest account, holds the PM's seat),
**W** (Wren), **B**.

1. **instant · player.** Anyone's `office` lists every seat; executive seats read *vacant · duties with the Prime
   Minister*, the three Speakers *vacant*; no line mentions a founder or "by default". The front page has no "Acting".
2. **staged.** The box tool's `archive keygen` writes two shares and logs a re-key. `archive` shows the key split, the
   PM holding both shares, the Archivist's seat vacant.
3. **staged.** The nightly copy runs (harness night). `archive` shows the last copy with its size, fingerprint and
   both places; `archive log` has a copy line; the copy is present on the box and in off-box storage, and off-box
   storage refuses to delete or overwrite it.
4. **staged.** `archive drill` with both shares passes and logs; with one share it is refused with *"Opening a copy
   takes both shares."*
5. **instant · player.** B tries `office assign W archivist`: refused, *"Only the Prime Minister seats that office."*
   P tries `office assign W speaker-capital`: refused, *"…is elected, not appointed."*
6. **instant · player.** P: `office assign W archivist`. P sees the seating line; W and B each see the ticker line.
   `office` shows W as Archivist. `archive` shows the gap line (title moved, not re-split).
7. **instant · player.** W can `cat /ops/archive/share-archivist`; B is refused with the documents line; `ls /ops/archive`
   lists the three documents for anyone.
8. **staged.** `archive resplit` with both shares: the gap line clears; the log has the re-split; `archive` shows the PM
   and W each holding one.
9. **instant · player.** P: `office vacate archivist`. Everyone sees the ticker line; `office` shows the seat vacant with
   duties with the PM; `archive` shows the gap again until `archive rekey`, which clears it and logs a re-key.
10. **staged.** A copy that off-box storage refuses: `archive` shows the FAILED line and the copy is on the box. A night
    the server was down: the late copy at boot reads *(late…)*.
11. **staged.** Restore: stop the world, delete a slice of rows (staged loss), `archive restore` with the world up is
    refused; stopped, with both shares, it adds what was missing and overwrites nothing; restart; the lost data reads
    back by player verbs; the log has the restore with its cause.
12. **instant · staged.** The jury: a case is filed; only P (the oldest account) is in the pool; B is not. P sets
    `config court.juryTenure 0`; B is now in the pool.
13. **staged.** The nightly wipe runs: the archive's log, the copies and the share titles are untouched, and the copy
    hour is unaffected.
14. **restart.** Restart the world: `office`, `archive`, `archive log`, the `/ops` titles and the gap state read back
    the same.

### Soak drive

- **span.** Thirty nights of copies: the 31st-oldest leaves off-box storage when its retention ends, the box keeps the
  newest 14, and no copy is ever altered.

## Acceptance criteria

- Every night a full copy of the whole database exists in off-box storage and on the box, and off-box storage refuses
  to delete or alter it within its retention.
- No copy can be opened with one share; with both, a drill passes and a restore adds only what is missing.
- Only the PM restores, with the Archivist's share; every copy, drill, restore, re-key and re-split is on `archive
  log`, which anyone can read and which never shows a share or a copy's contents.
- `archive` always tells the truth about the key: who holds each share, and any gap between title and the real split.
- No office anywhere is held "by default" by a person; the founder holds the PM's seat by rule and nothing else.
- Executive seats are appointed and emptied only by the PM; a vacant one's duties are the PM's; elected seats cannot be
  appointed and a vacant one has no duties.
- An office changing hands is announced to everyone online.
- The jury pool is the members whose account age meets the jury tenure; until it is set, only the oldest account.
- The archive's pens exist under `/ops`, titled to their offices, readable only by their holders.
- The nightly wipe and the archive never touch each other.
- After a restart, all of the above holds.

## Cross-references

- [data-and-backups-slate](../slates/platform/data-and-backups-slate.md) §§ 2, 6, 7, 8 and *Reuse ledger for the plan*
- MR !778 (closed; `build/durable-record`): its requirements, plan and `docs/subsystems/archive.md`
- Law pack, MR !789: constitution Art. VI; the Offices Act; the Court Act § 1.1 and Schedule S.1; the Access Act 0.4;
  docs/compact/papers/record.md
- governance.md, employment.md (the appointing authority), court.md, access.md, document-store.md, parcel.md,
  deployment.md
