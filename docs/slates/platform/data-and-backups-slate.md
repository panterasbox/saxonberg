# Data, backups and capacity — what we keep, how we protect it, and what it costs

> **Status: PARTIAL** — § 2 (the archive, the two shares, the Archivist, offices as rows that cite law, the jury by
> tenure, `/ops`) shipped in MR !799; § 6's tooling (the bench, the budget, `archive copy`, the bench sign-in) in the
> data-capacity build (MR !817); the rest is designed or a direction.
> **Left:** the live steps of § 5b (the live bench → the tier, the first drill on the box, the budget); integrity —
> chained ledgers, published heads (§ 4); carry-over at the first fresh start (§ 3); the federated Record and the public
> git mirror (§ 8); `restore --into` for a future tier move (§ 5b).
> **Size:** a build (each of §§ 3, 4, 8)
> **Maturity:** § 2 BUILT · 2026-12-06 (the archive build, MR !799: the nightly copy of everything, the two key shares, the
> Archivist, offices as rows that cite law, the jury by tenure, `/ops` — docs/subsystems/archive.md, governance.md). Still
> open: integrity (§ 4), carry-over (§ 3), the federated Record and the public git mirror (§ 8). The drill's cadence is ruled (monthly, and after every re-key; 2026-12-10).
> **Go-live:** ⭐⭐ a **must-have** for go-live (the owner, 2026-12-05). It gates build 0b's first live mint
> ([go-live-slate § 8](./go-live-slate.md)).
> **Supersedes:** the *durable record* design in record-integrity-slate § The Archivist (the durable set, the reduced
> character records, the Archivist arming the reset). The Archivist office itself stands.

## Why this exists

MR !778 tried to keep players' identities and standing safe across the nightly wipe. It got the data model wrong:

- It welded **backups** to the **nightly wipe**. One warden ran both, a `durable` reset verb meant both *survives the
  wipe* and *is copied*, and the Archivist armed the reset.
- It kept **slices** of collections. Character records were reduced to a hand-written field list
  (`AVATAR_DURABLE_FIELDS`) and the copy was narrowed to match. That is the consistency problem the owner put his finger
  on: keep part of a ledger and you must keep everything it references, transitively.
- It treated "the Record" (the constitution's tamper-evident archive) as the same thing as a backup.

The owner, stopping the review: *"there's just so much here that we should have talked about but never did."* This doc
is that conversation, written down.

## Rulings (the owner, 2026-12-05)

1. **The archive and the nightly wipe are separate systems.** *"They run independently of each other and even if it's
   stupid running both at once on the same data I don't want one system having to peek into the other to figure out
   what it needs to do."*
2. **The nightly wipe is temporary and wipes everything.** *"The only purpose of that wipe right now really is to keep
   people away … poking inside for a single session to see what it's about is fine right now but I don't want anyone
   actually trying to do any long term engagement."* It goes away with the livestream, where long-term engagement is the
   point.
3. **Standing must survive a fresh start.** *"I want to be able to wipe everything else and start fresh but not rob
   people of their capital or labor they've put in (we'd probably reset consumer either way). We might do this a few
   times, or never. When we go 1.0 we'll want to start fresh including standing so that's a total wipe with some
   limited rollover."* The terms are not decided now.
4. **No splitting a player's data to make backups easier.** *"You're splitting player data into two different documents
   just to make backups easier? That's totally backwards design."*
5. **The backup system must grow to every kind of backup**: tamper-evident ledgers, state recreation, DBA-style
   mirrors, *"and anything else I haven't thought of."*
6. **Capacity and hosting are a must-have for go-live**, sequenced with the backups (§ 6).
7. **The Archivist office stands**: *"we still need all the Archivist office shit, none of that's changed."*
8. **Atlas operates the database** (§ 5a): *"I feel safer with Atlas."* We stay portable, and the Record's integrity is
   ours by construction, never by trusting Atlas.
9. **The federated Record is a direction worth designing** (§ 8): *"I also wouldn't mind exploring some concept of
   federalizing backups beyond just the Compact's copies … a personalized 'keep your data safe' service that can be p2p
   or however you want to do it would be interesting."*
10. **The collections get revisited** (§ 9): *"some of this means going back into collections we've had a long time and
    maybe rethinking some things."*

## 1. The shape of the data

Every collection has one of five shapes. The shape decides its backup, whether it can be tamper-evident, and what a
fresh start does to it.

| shape | what it is | backup | tamper-evident? | a fresh start |
|---|---|---|---|---|
| **Ledger** | append-only; the history *is* the truth | copy the rows | **yes**: a hash chain per ledger, its head published | close it; open the next with opening entries (§ 3) |
| **Fold** | derived from a ledger | **none**: refold | checkable against its ledger | refolds from the new ledger |
| **State** | mutable current documents, last write wins | point-in-time copy | **no**, not in itself: only through the ledgered act that changed it | wiped, or carried by a stated rule (§ 3) |
| **Content** | its canonical copy is in git | git | git's history | reinstalled from git |
| **Ephemeral** | operational | none | none | wiped |

**A first pass at the table, from the schema docs' names.** It is to be checked collection by collection in
requirements; `?` marks a real question.

- **Ledger:** `bank_ledger`, `renown_events`, `consumer_events`, `producer_events`, `chronicles`,
  `moderation_events`, `accountability_events`, `authoring_events`, `disposition_events`, `contract_events`,
  `chattel_events`, `parcel_events`, `forum_events`, `transcripts`?, `court_cases`?, `ballots`?
- **Fold:** `renown`, `consumer`, `producer`, `bank_accounts` (balances), `bank_supply`, `location_graph`.
- **State:** `users`, `account_links` (was the three profile collections, until build/standing !890), `holder_snapshots`, `office_holders`,
  `parcels`, `groups`, `positions`, `contracts`, `chattel`, `app_settings`, `world_state`, `beliefs`, `hires`,
  `account_addresses`, `votes`?, forum boards/subjects/entries?
- **Content:** pack-installed rows in `content` and `documents`, `pack_installs`, `blueprints`?, `wiki`?
- **Ephemeral:** `player_frames`, `diagnostics`.

⭐ **Content is classified by ROW, not by collection.** A row whose canonical copy is in git is content. The installer
already marks pack rows with a `sourcePack` stamp. A row edited live through the shell or the CMS and **not written
back** is **state**, and is backed up as state until it is written back. No general write-back exists today (the owner:
*"that's okay because we're not making live content edits but in the future we might — the shell lets you do any of
it"*), and nothing in this design depends on one. When write-back exists, those rows move to content and the backup
design is unchanged.

⭐ **Declared, not listed.** Each schema doc states its collection's shape beside `reset:` and `sandbox:`. The backup,
the integrity check and the reset each read the declaration. There is no hand-maintained list anywhere, and a new
collection cannot ship without a shape (the generated tables are total, as the reset table is today).

## 2. Backups: copy everything, every time

**Decided: everything.** Selectivity saves cents and costs consistency. A full copy is one moment, nothing in it
dangles, nothing needs declaring, and adding a collection needs no change.

### What it costs (measured 2026-12-04/05, read-only)

- **An empty world is about 12–14 MB.** About 10 MB of that is static content and pack data, already in git.
- **The world's own churn is negligible.** The demo database has run seven weeks, never wiped, with one player. Its NPC
  economy added about 130 rows a day (about 30 KB/day).
- **Player data comes in two kinds:**
  - **Bounded:** a character's snapshot is 15–30 KB, and recall frames are capped at 2,000 per player (about 0.6 MB).
  - **Growing:** append-only ledger rows at 200–350 B each. **Estimated at 20–100 KB per active player-hour, not yet
    measured.** § 5's bench measures it.

| players | play | data growth | the free tier (512 MB incl. indexes) fills in | then |
|---|---|---|---|---|
| 20 | 1 h/day | ~1 MB/day, ~0.4 GB/yr | ~8–10 months | Flex: 5 GB, about $8–30/mo |
| 100 | 1 h/day | ~5 MB/day, ~1.8 GB/yr | ~2 months | Flex lasts ~2½ years |
| 500 | 2 h/day | ~50 MB/day, ~18 GB/yr | weeks | a dedicated cluster (M10+), the first real database bill |

**Backups on top:** a compressed copy is about a fifth of the data.

- **On the box:** the newest 14, free; even a 5 GB database is about 14 GB against a 60 GB disk.
- **Off the box:**
  - in **object storage** (S3-class), 30 copies of a 5 GB database is about $0.70/month standard, about $0.12 in an
    archive tier;
  - in the **GitLab repo**, viable only while small: an encrypted copy can't be compressed or deduplicated by git, and a
    repo holds about 10 GB.
- **Open:** off-box storage, a few cents a month in object storage or weekly copies in the free repo. Money, so it's
  the owner's call.

### What the copy is (salvaged from !778)

- **Format:** canonical EJSON, gzipped, then encrypted with **age** to a public key the box holds. The private key stays
  with the Archivist, off the box.
- **Digest and fingerprint:** a digest sealed inside for the drill, and a fingerprint over the encrypted file that
  anyone can check without the key.
- **Restore:** inserts only what is missing and never overwrites.
- **Drill:** restores into a scratch database and reads it back against the sealed digest.
- **Retention:** keep the newest N on the box; off-box per the open item above.
- **Log:** every copy, drill and restore is an act on the archive's log (`archive_events`), read by anyone with `archive`
  and `archive log`.
- **Two defects the !778 drive found** must land regardless:
  - the copy kept `_id` as the string `PersistApi.find` returns, so a restored account could not be found;
  - the nightly wipe left banking's in-memory balances stale, so after any wipe the treasury could not pay a newcomer's
    Arrival Note. That is a bug in the wipe, independent of backups.

### The Archivist and the key (the owner, 2026-12-06)

The constitution (law pack, MR !789: VI.2, VI.5) sets the frame. The record is *"kept in more hands than one, and no one
may alter or erase it alone"*; integrity rests on construction, never on a keeper. The office lives in statute
(docs/compact/governance/draft-constitution.md; docs/compact/papers/record.md).

- **The Archivist is a statute office** (the Archive statute), **appointed by the PM**. Custody only: it keeps the
  copies and its share of the key, makes the nightly copy, runs the drills and publishes `archive log`. It never
  authors and **never restores**. A restore is an executive act, on the record.
- **Two hands, both prescribed by law: the PM and the Archivist.** No other holder exists; there is no "operator"
  office. *"Theres the PM via the constitution and now the Archivist via statute but tahts it."*
- **The copy key is split in two, PM and Archivist**, and opening a copy takes both shares. So every restore has two
  hands: the PM acts, with the Archivist's share.
- **The two seats are held by different people** once the Archivist seat is filled; the PM may not also hold it.
- **A vacant seat's duties rest with its appointing authority.** While the Archivist seat is vacant, the PM holds its
  duties and its share. `archive log` shows the seat as **vacant** and both shares with one office, in plain sight,
  until the PM appoints. Appointing moves the share; the copies, the key and the code don't change.
- ⭐⭐ **The founder is the PM, and that is the only rule that touches the founder.** No founder default, interim or
  carve-out anywhere. The owner: *"I dont want you writing in anything for the founder. the foudner is the PM that's
  the only rule the founder should touch anywhere."* (Standing earned in the houses comes later, on terms with the
  legislature.)
- ⭐ **This removes the shipped founder default from every office** (owner: *"yes fix the founder default
  everywhere"*). Today governance.md says *"a vacated seat reverts to the founder"*, and the appointing-authority check
  (employment.md) passes the founder for every `office` principal. Both become the general rule: **the founder holds
  the PM's seat; every other vacant seat's duties rest with its appointing authority.** This lands in the archive build
  and is a shared mechanism, so the plan owes a census of every office check and every reader of "the founder default".

### Where things are kept, and losing a share (the owner, 2026-12-06)

- **Shares live only with the seat-holders**, never in the database (every copy would hold its own key), never on the
  box, never in AWS (one account would hold both shares and the copies: one hand). Each holder keeps two copies of
  their own share, in a password manager and on a **USB key** (the owner: *"id probably opt for the usb key"*). The game
  knows which seat holds a share, never the share.
- **Restore happens outside the game**, at the box tool salvaged from !778, because the server may be down. Both
  holders supply their shares; the act lands on `archive log` when the world is back.
- **The public key** (encryption needs only that) lives in SSM Parameter Store with the box's other config.
- **The copies:** S3 with **Object Lock** in compliance mode (write-once; nobody, the account's root included, deletes
  or overwrites a copy inside its retention), the box holding write-only credentials. **Decided: S3** (the owner,
  2026-12-06: *"yeah s3 for the copies, git mirror later"*). Retention: 30 days of nightly copies in S3, the newest 14
  on the box. Git's diffs can't apply to encrypted copies; the owner's interest in *"a git history with diffs"* goes to
  § 8's first public witness: a public git mirror of the public record.
- **Appointing an Archivist re-splits the key** at the box tool (the PM's two shares recombined, split afresh), a
  ceremony the appointment triggers. **Dismissing one re-keys**: new pair, new split, copies from the next night on
  the new key; old copies stay behind the old shares, the PM's among them.
- **Losing a share:**
  - one of a holder's two copies → no archive event; make a new copy from the other;
  - a holder's share entirely → reported, and the archive **re-keys that night** with an immediate fresh copy; copies
    under the old key can never be opened again; logged;
  - a share stolen or exposed → the same re-key (the other share is still required, so nothing opens meanwhile).
  - The one bad case is a lost share *and* a lost database before the fresh copy lands; re-keying copies at once
    keeps that window short.
- **The drill is a ceremony with both shares**: the PM and the Archivist open the latest copy into a scratch database
  and check it against its sealed digest. One act proves the copies, the shares and that both holders still have
  them; logged. *Open: the cadence* (the owner: *"I dunno about monthly but its a good idea. we'll figure it out"*).
- **Who restores: the PM**, with the Archivist's share as the second hand (the owner: *"the PM is fine for now"*).
  **An ops office comes later**, when it's needed (*"I'm gonna want an ops guy sooner than later to own this stuff"*);
  its kind is undecided (at the PM's pleasure, or bound to the legislature like a cabinet post). The recommendation on
  file: whoever may restore is **named by the Archive statute** (governance.md's line: an office is a position some law
  points at; staff is one nothing points at), because a restore alters the record, which is the pen itself. Whether
  the legislature confirms the appointment is a separate dial for later.
- **The jury pool is tenure, never "the founder"** (Court Act 1.1; the owner: *"it has nothing to do with being a
  founder, it has to do with tenure"*). Tenure is **account days**: the time since the account was created, so it
  survives the nightly wipe and a fresh character doesn't reset it. **The jury tenure (`court.juryTenure`, Court Act
  S.1) starts as "as old as the oldest account"**, which grows with that account, so no one else can reach it; player
  #1 is the only juror by the rule itself (*"no one can be as old as my character is … that's what makes the founder
  the only juror"*). **The legislature lowers it to a number of days when it's ready**, probably step by step.
- **Offices are of two kinds, and a vacancy means different things** (the owner, 2026-12-06):
  - **Executive offices** (the Governor, the ministers, the Registrar, the High Constable, the Archivist, …): the PM
    appoints, and a vacant seat's duties rest with the PM. *"the rest is executive offices so defaulting that to the
    PM is fine."*
  - **Elected seats** (the three Speakers): no one appoints them, and **a vacant Speaker's seat has no duties to
    fill**, not the PM's. *"the speaker of the capital house has no duties to fill … until there's capital and then
    we can elect a speaker."* `office assign` cannot seat one.
  - **Seating an elected office is certifying its vote**, by the Clerk of the Courts (or a high-court judge, if one is
    ever made): the PM's seat, and probably the Speakers' unless a chamber appoints its own clerk. The owner on who
    seats the Clerk: *"the PM i guess. creates some bad incentives possibly I dunno"*. Elections and certification are
    a later build (separation-of-powers-slate); this build only stops anyone appointing to an elected seat.
  - **An office changing hands is announced far and wide**: seating or vacating an office goes out on the world-wide
    event bus, so the press ticker (and anything else that listens) tells everyone, e.g. *"The Prime Minister
    appointed Wren as Archivist."* The owner: *"this is something I actually dont mind using our global Event Api for
    … this is something that should go out far and wide."* (A deliberate exception to local observers.)
- **`archive` and `archive log` are read by everyone** (the owner, 2026-12-06), and the nightly copy runs at **04:00**,
  on its own setting, independent of the wipe. In game they are read-only; every act on the key or the copies happens
  at the box tool.
- ⭐⭐ **Every pen outside the game is an extent: the `/ops` tree** (the owner, 2026-12-06: *"if package.json has a
  representation on our own parcel taxonomy as its own extent then we can treat it like anything else … we can fake it
  for the purposes of accountability and division of labor"*; *"build the model here, rest later as content"*).
  - A new written-down root, `/ops`, **titled to the PM's seat**. Each pen outside the game is a document under it: the
    repo's files outside `/src` (`/ops/repo/…`), the accounts (`/ops/gitlab/…`, `/ops/aws/…`, `/ops/atlas/…`, DNS, the
    OAuth and streaming apps), and the archive's own: **`/ops/archive/bucket`, `/ops/archive/share-pm`,
    `/ops/archive/share-archivist`**.
  - **Holding the pen is holding title**: handing ops to an office later is a `title transfer`, on the chain of title;
    `title readers` keeps them private to the holder.
  - **The document is the official claim, never the secret**: what the pen unlocks, which office holds it, where the
    secret actually lives, and what checks it. The real grant still happens out of band (the GitLab or AWS console),
    so record and reality can drift; keeping them matched is the holder's duty, on the record, until a later reconcile
    reads GitLab's and AWS's own member lists.
  - **This build** builds the model as far as the archive needs (the root, its title, the archive's three documents).
    The other accounts and the repo files come later **as content**, rows in that tree with no new code.
- **The game shows the gap between title and the real share** (the owner: *"yeah show the gap"*). Appointing an
  Archivist moves the share's title at once, but the real share moves only at `archive resplit`; until then `archive`
  says the key has not been re-split since the appointment and the PM still holds both. The same after a dismissal or
  a lost share until `archive rekey`. Shown to everyone; nothing is blocked.
- **The drill runs on demand** in this build; its cadence is decided later (the owner: *"we'll figure it out"*).

## 3. A fresh start with carry-over: close the books, open new ones

The owner's *"wipe everything else but don't rob people of their capital or labor"*, and later the 1.0 *"total wipe with
some limited rollover"*, are one operation with different terms. **It is not a backup, and it is not the nightly
wipe.**

1. Take a full backup. It is the permanent, untouched record of the epoch that is ending.
2. From it, compute each person's standing **at that moment**: capital, labor, and consumer if the terms keep it.
3. Start the new world empty, and open each standing ledger with **one opening entry per person**, e.g. *"carried over
   from the first epoch: labor X, capital Y"*, under the terms stated for this start (a cap, a rate, consumer reset).
4. Carry identity by a rule stated for that start: which accounts, and what of a character (name, species…). It is a
   one-time decision recorded with the start, never a permanent schema rule.

Nothing dangles, the new world is genuinely fresh, and the old epoch stays whole in its backup. **Open:** the terms of
each start, decided when one is called; whether the carry-over is a box tool like restore, or an Archivist act.

## 4. Integrity: the Record is the ledgers, chained

The owner first pictured *the Record* as one blockchain. The useful version is **per ledger**: each append-only
collection's rows carry a hash of the row before, and the heads are published somewhere no single operator controls.
That makes any edit or deletion detectable. It applies to **ledger-shaped collections only**, and it needs **one uniform
plan across the codebase** (the owner: *"we should have a real plan for doing that uniformly"*). It is its own build,
separate from backups. [record-integrity-slate](./record-integrity-slate.md) holds the design space.

**The constitution.** Art. I §6 and Art. VII already describe the Record abstractly: *"the archive records all
governance … tamper-evident (hash-chained, signed, externally anchored, and replicated)"*. That is the ledger shape, and
naming collections would be wrong. **Proposed** (open for the owner), one invariant that makes *"not every collection"*
safe:

> *Any state the polity relies on is derivable from the record — the act that set it is recorded.*

- Who holds a seat, whose title a parcel is, and a standing figure are all trustworthy **because the act behind them is
  in a ledger**. A mutable table never needs chaining itself; it needs to be re-derivable.
- Some state the polity relies on is **not derivable yet**: a seat handoff writes `office_holders` directly, for
  example. Those are gaps in the record, listed by the requirements' audit.
- Standing weighs votes, so its ledgers are governance and belong to the Record.
- **A chained ledger cannot be wiped honestly.** It can only be closed, with its head recorded, and a new one opened.
  That is § 3's close-and-reopen, which is why the fresh start is built that way.

## 5. Capacity and hosting

### What is known (db-performance build, 2026-11-19; [db-performance-slate](../tech-debt/db-performance-slate.md))

- About **5.6 database round trips per command**.
- About **100 ms per round trip** from the box to Atlas (finds 80–160 ms; the slowest document reads around 550 ms).
- An **idle world** runs about 6–7 commands a second (NPC brains, payroll, scoring), about 35–40 ops/second.
- With **30 bot players acting at once**, connections still waited at a pool of 24.

### ⭐ Measured overnight, 2026-12-05 (the db-performance drive, traced)

**The 30-player crowd** (step 3, in the testbed hall, bank and shop: appointed, paid, banking, consigning, reading their
standing):

- **330 commands made 2,005 database round trips, 6.1 per command.** That matches the 5.6 measured in November.
- **Connections waited 78 times** (143 s of waiting in total), with **246 waiting at the peak**, at a pool of 24.
- **Response times at the 95th percentile:**
  - `look` 15.6 s
  - getting paid 4.3 s
  - `say` 0.6 s

  ⚠ Taken on a box that was not quiet (load average 4–8 from sibling worktrees, so the quiet-box precheck failed). The
  timings are pessimistic; the counts are not.
- **The top operations:**

  | operation | count |
  |---|---|
  | `find documents` | 323 |
  | `find transcripts` | 166 |
  | `save documents` | 154 |
  | `find moderation_events` | 93 |
  | `find holder_snapshots` | 90 |
  | `findById users`, `findById google_profiles`, `find court_cases` | 90 each |
  | `saveMany player_frames` | 87 |

  Documents, transcripts (competence bands, 0.5 a command) and the per-login account and moderation reads lead.
- **Simple commands** (step 5): 10 commands made 13 ops and spent about 70 ms each in the database.

**Two findings that matter beyond capacity:**

- ⚠⚠ **The loaded world did not stop cleanly** (step 6). Its shutdown save ran past 30 s, and it was killed with no
  shutdown report. Under load, a stop can lose what was not yet saved. This is a data-loss risk, on the same footing as
  backups.
- ⚠ **Character records grew 3.2 MB with no new rows** in the first run: existing `holder_snapshots` rows were rewritten
  larger as the world was used. Nobody has measured what is accumulating inside them.

**What it means:** at ~6 round trips a command, 30 active players already saturate a 24-connection pool against a
~100 ms database. The free tier's 100 ops/second would be the next wall. The levers in order (the database next to the
box, then caching documents, transcripts and the per-login reads) are confirmed by where the round trips go.

**Still not measured:** KB per player-hour on go-live content (the drive stages 200 past players, so its row growth is
not organic). That needs the bar and market, not the testbed.

### Atlas's limits

- **Free tier:** 100 ops/second (reads and writes together; past it, requests queue with one-second cooldowns), 512 MB,
  and 10 GB in and 10 GB out per week.
- **Flex:** 500 ops/second, 5 GB, about $8–30/month; thin backups (no on-demand snapshots).
- **Dedicated (M10 and up):** no ops throttle, provider backups, a real monthly bill.

**Estimated ceilings at today's ratios:** a player averages a command every 5–10 seconds, about 1 op/second.

- **Free tier: about 30–60 concurrently active players.** That wall comes long before storage.
- **Flex: about 400.**

### The levers, in order

1. **Put the database next to the box.** Same AWS region, about 1–2 ms a round trip. Most of the waiting goes, at no
   cost. It's a deployment move.
2. **Cache hot reads.** The measured hot callers are `documents`, `beliefs` and transcripts. The pattern is built:
   warmed mirrors serve standing and balances, and the live world is itself an in-memory cache.
3. **Batch the writes that can wait.** Recall frames already buffer and flush once a second, and saves batch. Chronicle,
   transcript and authoring appends could too. ⚠ **Money stays synchronous**: the bank ledger's single write path is
   what keeps conservation true. Which ledgers may write behind is a per-ledger decision, read from § 1's shape.
4. **Debounce the rest.** Characters and places already persist at sign-out, at the idle sweep and at shutdown. What
   remains per act is the NPC economy's (a consignment writes a ledger row, a title and a placement per item).
5. **Retention of ephemeral growth** (transcripts, chain-of-title) if the database gets tight. That's a decision about
   what the world keeps, not about backups.

### Hosting options (decided after the bench)

| option | latency | ops ceiling | backups | cost |
|---|---|---|---|---|
| **Atlas free, moved to the box's region** | ~1–2 ms | 100/s | ours only | $0 |
| **Atlas Flex, same region** | ~1–2 ms | 500/s | thin; ours needed | ~$8–30/mo |
| **Atlas dedicated (M10+)** | ~1–2 ms | CPU-bound | the provider's, plus ours | a real bill |
| **Self-hosted Mongo on the box** | sub-ms | the box's CPU and disk | **ours are the only ones** | $0 extra, but the box's RAM and disk become the database's, and one disk is a single point of loss |

**Self-hosting makes backups the only safety net.** That is why hosting is decided before the backups ship (§ 6).

### 5a. Three questions, decided (2026-12-05)

The hosting conversation separated into three questions.

**A. Who holds the Record? Always us, by construction.** *"The record is reality"* (the manifesto) is why the Record
cannot depend on anyone's goodwill: not Atlas's, and not the founder's. The constitution already says how: integrity by
**construction, not custody**. That means chained ledgers, published heads, the Archivist's own copies, and a drill
anyone can watch. Built that way, the database's operator is just another party nobody has to trust. An edit is
detectable whoever made it. The other direction holds too: to a member, *the founder self-hosting* is still a single
operator to trust, so self-hosting does not make the Record more trustworthy. Tamper-evidence and independent copies do.

⚠ **Backups are ours on any host.** Atlas's free tier has **no backups**, Flex has thin ones, and provider-run backups
start at the dedicated tier (M10). So no host takes this responsibility away from us.

**B. Who operates the live database? Atlas.** The owner: *"I feel safer with Atlas."* The reasons are the owner's:

- **Security** is professional work: authentication, TLS, firewalling, patching, encryption at rest, monitoring. A
  database left open to the internet is among the most common real breaches.
- **Ours is a community of amateurs.** *"Some things are best left to professionals."*

The conditions:

- **Stay portable.** Plain MongoDB through the driver. **No Atlas-only feature in the core** (Atlas Search, triggers,
  the data API), so the database can move with one dump and restore whenever we, or the legislature, decide. This is
  what answers *"what if the legislature wants a feature Atlas doesn't support?"*: everything the legislature could ask
  of the Record (chains, anchoring, copies, retention, verification) lives in our code, on any host.
- **The database moves into the box's AWS region** (~1–2 ms a round trip instead of ~100 ms).
- **The tier follows the bench:** free, then Flex (~$8–30/mo), then dedicated if the numbers demand it.

On a liability shield (the owner, deferring incorporation until he knows what he is setting up): Atlas reduces the
*surface*, but obligations about personal data (answering a request to see or delete it) attach to whoever runs the
service, company or not. A conversation for someone qualified, before incorporating. Not a build item.

**C. Where does dev run? Support both.** A connection string decides. CI's e2e already runs a local `mongo:7`. Dev must
match prod's **MongoDB version and feature set** (portability guarantees it), not prod's host.

- **Upsides of local Mongo per worktree:** no 500-collection cluster cap (the cap that caused the 2026-08-25 incident),
  faster test worlds, working offline.
- **Cost:** memory on the dev machine, which already limits the suite. Each worktree chooses.

### The bench, before deciding anything

Run the existing bot-crowd harness (`packages/wire/src/harness/crowd.ts`) through the lounge, the bar and the market
for a measured hour, on the go-live content. Capture **KB per player-hour**, **ops per player-second**, and **the
concurrent players at which each wall arrives** (ops cap, pool, latency, storage). This replaces every estimate above,
and becomes a standing budget in the soak lane: db-performance-slate § 7's *scale envelope*, measured, enforced and
loud.

### 5b. What the data-capacity build found and left (2026-12-10, MR !817)

- ⭐ **The database is already next to the box.** The Lightsail box (us-west-2a) and the Atlas M0 cluster are both in
  **us-west-2**. The ~100 ms a round trip in § 5 was measured by drives **on the dev machine** (about 43 ms TCP from
  there), not from the box. Lever 1 was already pulled. The owner ruled **"drill, not move"**: hosting is a tier
  decision only, read from the live bench.
- **Built:** `tools/bench` (the report: KB a player-hour, ops a player-second, the walls), `tools/bench --budget` (the
  weekly soak check, a 20 % limit), `archive copy`, and the bench sign-in (test login alone, in production, for at
  most 3 h). The runbooks are in [deployment.md](../../deployment.md) § *The bench, the first drill and the budget*.
- ⭐ **A fresh arrival cannot trade.** No account or money, a phone bound to them, and an empty bar in a restaged
  world. The owner ruled *stage them on live*: the Prime Minister stocks the bar and funds the market's bots for the
  bench hour. This is go-live content to look at: a new player has nothing to spend. Dave's Bar also keeps no tab;
  drinks are set down unpaid.
- **Left, live (the owner present):** deploy; the live bench (its report decides the tier); the first drill on the box
  (gates build 0b's first live mint). **Left, the lane:** its first weekly bench's report becomes the budget (owner,
  2026-12-10: like with like — the live bench is a different shape in a different world).
- **Left, design held for a tier move — `restore --into`** (not built; the plan's D5): `archive restore "<cause>"
  --shares <pm> <archivist> --into <file>`, where the file's first line is the target's connection string (mode 0600,
  never on the command line). It never connects to `MONGODB_URI`, still refuses while the world answers, and needs
  an **empty** target database; the 490-collection rule applies to the target cluster. It batch-inserts as `drill`
  does, reads the target back and compares the sealed digest, then logs `restore` and `drill` in the **target's**
  `archive_events`. A mismatch logs a failed drill and exits 1. The move was to be: announce → stop → `archive copy`
  → `restore --into` (the drill) → point SSM at the new cluster, deploy → start.

## 6. Sequencing for go-live

| order | build | why here |
|---|---|---|
| 1 | **The bench** (measure) | every later choice turns on its numbers; small |
| 2 | **Hosting**: Atlas, moved into the box's region; portability made a rule | decided (§ 5a); the move removes most of the latency, and the tier follows the bench |
| 3 | **The archive**: full nightly copies, the Archivist, `archive` / `archive log`, restore and drill, the runbooks | salvaged from !778; protects everything, standing included |
| — | **Build 0b's first live mint** | gated on 2 and 3, and on a passed drill (go-live § 8) |
| later | **Integrity**: ledger chains, published heads, the constitution's invariant, the derivability audit | its own uniform plan (§ 4) |
| later | **Carry-over**: close and reopen | built when the first fresh start is called (§ 3) |
| later | **The federated Record**: public witnesses, personal vaults, signed receipts | on top of integrity (§ 8) |
| with the builds above | **Collections revisited** (§ 9) | each item lands with the build that needs it |
| — | **The nightly wipe** | unchanged; temporary; ends with the livestream (ruling 2) |

**Each schema doc's shape declaration (§ 1)** lands with whichever of builds 3 or "integrity" comes first. Build 3 can
ship without it, because a full copy needs no declaration.

## 7. What happens to MR !778

**Salvage** (carried to build 3 on a fresh branch, by cherry-pick):

- the Archivist seat;
- `archive_events` and `ArchiveEvent`;
- `archive` / `archive log`, with the dashboard's words computed by the model;
- the encrypted copy format (`RecordCopy`, including the `_id` fix);
- the box tool's restore and drill, and the harness helpers;
- the runbooks in deployment.md, and the copy's warden (on its own hour, independent of the wipe).

**Lands on its own** (a wipe bug, not a backup feature): the banking re-warm after the nightly wipe.

**Dropped:**

- the `durable` reset verb;
- `AVATAR_DURABLE_FIELDS` and the record reduction (`projectRecords`, `reduceRecords`, `shed`);
- the shed-arrival machinery on `PrimaryAvatar`, and the issuance move out of char-gen;
- `archive reset` and the Archivist's tier over the reset settings;
- the front door's new sentence.

**Then !778 is closed.** A half-done strip of it was set aside as a patch, not committed. Its requirements and plan
docs are retired with it; this slate replaces them as the design of record.

## 8. The federated Record — a direction for after go-live

*"The record is reality"* is safest when the Record lives in many hands, not one. The direction has three rings, each
with a different privacy cost.

1. **The Compact's copies.** The Archivist's encrypted copies of everything (§ 2): private, complete, institutional.
2. **Public witnesses.** ⭐ The first one is a **public git repo mirroring the public record**, with real diffs over time
   (the owner, 2026-12-06: *"git mirror later"*). Anyone may mirror the **public** parts of the Record: the ledgers public by law (office acts,
   standing, the court's record, the moderation log's public read), plus every ledger's chain head. There is no privacy
   cost, since it is already public. The value is that the Record survives, and can be checked, in hands the Compact
   does not control.
3. **Personal vaults.** Opt-in, per member. A member keeps a copy of **their own** record (identity, standing, their
   chronicle, their transcripts), encrypted to their own key, wherever they choose: their machine, their cloud, peer to
   peer. Each person sets the trade between privacy and security (the owner: *"some users may want to opt into more
   security at the cost of privacy"*):
   - keep it alone (most private, least redundant);
   - let other members hold the encrypted vault (more redundant; the cost is metadata, who holds what);
   - publish more of your record, so the witnesses carry it (most redundant, least private).

⭐ **Signed receipts are what make a personal copy count.** The Record signs each ledger entry, or each chain head. A
member holding the signature can prove an entry existed and was never altered, even if the Compact's copy is lost or
edited.

- After a total loss, **standing can be rebuilt from its members**: each presents their receipts, and the restore accepts
  what verifies. *The record survives in the people it records.*
- Receipts are the same machinery as § 4's chains and heads, seen from a member's side. So this direction makes the
  integrity build foundational.

**Hard parts, recorded now:**

- **The signing key.** Who holds it, how it rotates, what a leak does. An Archivist-held key fits the independence
  ruling.
- **Erasure versus permanence.** A request to be forgotten pulls against immutable chains and copies held by witnesses.
  The usual answer: chains hold only hashes, and personal data lives only where it can be erased.
- **Nothing private may reach a witness.** That needs the public/private line **declared per field and enforced** (§ 9).

## 9. Collections to revisit

This design sends us back into collections that have been around a long time (the owner: *"maybe rethinking some
things"*). The list for requirements to work through:

1. **Every collection states its shape** (§ 1) in its schema doc, with the generated table total. The `?` rows of § 1
   are decided one by one.
2. **Public and private, declared per field.** ⭐ For the **document tree** this arrives in build 1 (privacy holes):
   readers are a title holder's setting, per folder, inherited (privacy-holes requirements, 2026-12-05). What follows
   is the rest, the non-document data. What a witness may mirror and what a vault holds. Today privacy lives in
   prose and in each Api's read path: "transcripts are private unless presented", the moderation log's public read
   omitting the person. Federation needs it as data the copy can enforce.
3. **Derivability gaps** (§ 4's invariant). State the polity relies on that no ledgered act explains: a seat handoff
   writing `office_holders` directly, title and parcel changes, settings that are political dials. Each needs its act
   recorded, or the invariant is not true.
4. **Ledgers the nightly wipe empties** (`bank_ledger`, `chronicles`, the standing logs). That is fine while the wipe
   lasts. But a chained ledger can only be **closed and reopened**, so chaining and the wipe meet here. The wipe is
   temporary (ruling 2), so this ordering decides itself when chaining is built.
5. **Folds kept as if they were records** (`renown`, `consumer`, `producer`, the balances). Treat them as rebuilt
   caches: never backed up, verified by refolding. Check each one really can be rebuilt from its ledger alone.
6. **Which ledgers may write behind** (§ 5 lever 3). Money never does. The rest is a per-ledger decision.
7. **Content edited live** (§ 1). Rows with no `sourcePack` stamp are state until write-back exists.
8. **Retention of what grows** (§ 5 lever 5): transcripts, chain-of-title. Decided against the bench's numbers.

## Reuse ledger for the plan (the archive build, 2026-12-06)

Every concept the archive build needs, what already does it, and whether the build reuses or generalizes it. Survey of
`origin/build/durable-record` (MR !778, closed) and master, 2026-12-06.

| concept | already doing it | this build |
|---|---|---|
| the encrypted copy (EJSON, gzip, age, sealed digest, fingerprint, `_id` restore fix) | `RecordCopy.ts` on !778 | **reuse**, generalized from the durable set to every collection |
| the nightly copy warden | `ArchiveWarden.ts` on !778 (replaced `ResetWarden`, copied before the wipe) | **reuse, re-cast**: its own hour (04:00), independent of the wipe; `ResetWarden` stays the wipe's |
| the archive's log | `archive_events` + `ArchiveEvent` on !778 | **reuse**, minus `byDefault` and the reset kind; plus re-key, re-split, the off-box landing |
| `archive` / `archive log` | `archive.yaml` + controllers on !778 (innate via `CitizenMixin`, beside `office`) | **reuse**, re-worded (no reset line, no founder); the dashboard words computed by the model |
| the box tool (`restore`, `drill`) | `scripts/archive.ts` on !778 (single private key file) | **generalize**: two shares; add `keygen`, `resplit`, `rekey` |
| the harness night | `testharness archive-night` on !778 | **reuse** |
| the Archivist seat | `OFFICE_APPARATUS` entry on !778 (`Office.ts`, founder-established) | **reuse, re-cast**: statute origin, appointed by the PM |
| office holders, the roster, `office assign/vacate` | `OfficeRegistry` (`holderOf`'s founder fallback), `requiresFoundingAuthority`, the three `Office*Controller`s | **generalize**: a per-office appointing authority, a real vacant state (executive → duties with the PM; elected → no duties), the PM seats |
| the founder default everywhere | ~25–30 code sites (`holdsOffice` readers, `inJuryPool`, `isFounderDefault`, `publicFaceOfOffice.acting`, the front page's "Acting"), ~10 help texts | **retired**; one rule (the founder holds the PM's seat) |
| the jury pool | `CompactApi.inJuryPool` (= is the founder) | **replaced**: account-days tenure ≥ `court.juryTenure` (unset → the oldest account's age) |
| a world-wide announcement | `EventApi` (global bus) + the press ticker | **reuse** — one new event for an office changing hands |
| title, extents, readers, chain of title | `ParcelRegistry`, `title transfer`, `title readers` (privacy-holes !792) | **reuse** for the `/ops` root and its documents |
| a document kind for a pen | the document store's kinds | **new kind**, or an existing one; the plan decides |
| off-box storage | nothing (no bucket, the box holds no AWS credentials) | **genuinely new**: S3 with Object Lock, write-only credentials on the box |
| the banking re-warm after the wipe | `BankingApi.rewarm` on !778 (D27) | **carried** as the separate wipe fix |

## Reuse ledger for the plan (the bench and hosting, 2026-12-09)

| the build needs | already does it | reuse or generalize |
|---|---|---|
| a crowd of ordinary players | `packages/wire/src/harness/crowd.ts` (thirty players, `/healthz` loop sampling), `crowd.soak.wire.test.ts` | **generalize**: a route through named go-live venues instead of the plaza |
| counting database operations | the db-performance drive's trace (2026-12-05: ops by collection and verb, pool waits) | **reuse** its counter; the report adds per-player and per-hour ratios |
| storage growth | the archive's per-collection copy sizes; collection stats | **reuse** |
| the move | `archive restore` (inserts missing rows, refuses while the world answers), `archive drill` (digests) | **reuse**; the plan decides whether `restore` needs an "into another cluster" target or the runbook swaps the URI |
| the runbook home | `/ops` (archive build) | **reuse** |
| the weekly budget run | the soak lane, `.soak/load.log`, the cost table in `.soak/catches.md`, soak issues | **reuse**; one scheduled entry |
| quiet-hour scheduling | the orchestrator ([orchestration.md](../../orchestration.md)) | **reuse** |

## Open questions for the owner

1. **The constitution:** add the invariant *"any state the polity relies on is derivable from the record"* to Art. VII?
2. **Off-box backups:** a few cents a month in object storage, or weekly copies in the free repo?
3. **The shape table:** confirm the `?` rows in requirements (transcripts, court cases, ballots and votes, forum
   documents, blueprints, wiki).
4. ~~**Hosting**~~ — **decided: Atlas**, portable, in the box's region (§ 5a). The tier follows the bench.
5. **Carry-over terms:** not now. Recorded so the first fresh start does not have to rediscover the shape.
6. **The federated Record** (§ 8): the signing key's holder, and how vaults are offered. After go-live.
7. **Held gifts and "every wipe"** (raised by the broadcast build, 2026-12-05). giving-slate § Claims rules that
   build 0b's unclaimed held gifts *"never expire, and survive every wipe"*, keyed on the giver's platform identity.
   Ruling 2 here says the nightly wipe wipes everything. The likely reconciliation: "every wipe" means a **fresh start**,
   where held gifts are one more thing the carry-over carries (§ 3). The temporary nightly wipe takes them like
   everything else. **Not yet ruled.**
