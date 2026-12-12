# Audience-shaped writes — requirements

**Kind:** refactor/sweep (performance), with two corrections a player can see.
**Leads from:** kernel. The first consumer is the live world: the first live bench measured it (`ops/bench/2026-12-12.md`),
and this build's exit is the same bench, run again.
**Scope estimate:** about 4 waves, a 7-step blocking drive, the platform pack's renown setting; one shared mechanism
changes (what a heard line writes), so the plan censuses its readers.

The first live bench (30 people in the lounge for 45 minutes) found that **74 % of the database's round trips and most
of its growth scale with how many people hear a line, not with what anyone does.** Every heard line wrote one renown
row and made one group lookup, listener by listener, and stored one recall copy per listener. That decides when the
world needs a paid tier. The owner, 2026-12-11: *"software solutions should be in the mix too … even if we start paying
for stuff, we need to be efficient."* Flex was decided and then deferred until after this build. Seeded by
[db-performance-slate § 8](../slates/tech-debt/db-performance-slate.md); the reuse ledger is that slate's
§ *Reuse ledger for the plan (audience-shaped writes)*.

## What this is

Three things happen today when a person hears a line someone else said:
- **Reception renown:** the speaker earns a small amount of standing for being heard, counted once per listener per
  window (renown.md § `reception`).
- **Group scope:** that standing is meant to count *within the groups the two share* (a party, a guild) as well as
  realm-wide and in the place.
- **Recall:** the listener keeps their own copy of the line, up to 2,000 lines, searchable by word with `recall`
  (record-layer.md).

This build keeps what each of these *means* to a player, fixes two places where the meaning was broken, and makes
each one cost what an utterance costs rather than what an audience costs.

## What already exists

- Reception renown, with its per-pair window (`renown.receptionWindowS`, 300 *game* seconds: about 25 real seconds
  at the default clock, though its comment says "5 min"), log saturation at recompute, and the planned
  "eigenvector" upgrade that needs to know *who* heard (renown.md).
- The group scope of renown: never worked. Its lookup compares the wrong kind of id and always comes back empty,
  so every reception records "no groups", and the lookup is a wasted database read per listener.
- The groups a person belongs to are already held in memory for their contacts.
- Recall: per-player frames, batched writes once a second, a 2,000-line window, word search, owner-only reads by
  construction, and a moderator's removal reaching every listener's copy.
- `standing` shows a person their renown, including by scope.
- The bench (`tools/bench`) and its live run's report; db-performance-slate § 1–7 (earlier hot-path work).

Therefore what is genuinely new here is:
- reception counted once per listener per **game day**;
- group renown that **works**;
- recall's storage made **lean**, with nothing changed for the player;
- the bench's routes fixed so the same bench can measure before and after.

## Goals

- **The audience-sized round trips are gone** (owner, 2026-12-12, *"check the cause instead"*): on the lounge bench no
  group lookup reaches the database and renown writes number at most one per line said; the round-trip ratio is
  printed beside the baseline. (The −60 % share was set from the 30-player live bench, where those operations were
  74 % of round trips; on the 10-player bench they are 51 %, so a share target measured the bench's shape, not the
  build.)
- **Growth per player-hour falls by at least 40 %** on the same bench (owner, 2026-12-11, after the plan measured
  it: renown 20 %, recall's search index ~27 %, heard lines ~23 %, a player's own output ~29 %; the planned work
  reaches about −46 %).
- **Reaching someone new means once per listener per game day.**
- **Renown within a group works:** people who share a party or guild earn standing within it from being heard by
  each other.
- **Recall keeps what players rely on:** the same 2,000 lines, owner-only, a moderator's removal reaching every
  copy, and search that matches **every word as a substring** (owner, 2026-12-11).

## Non-goals

- **Arming the nightly wipe on live** → a separate owner decision (owner, 2026-12-11: *"leave it off; separate
  call"*).
- **Moving to Flex** → after this build, if the bench still says so (ops/bench/2026-12-12.md).
- **The 8.4 s server-loop stall** → db-performance-slate § 7 (the scale envelope); profile it separately.
- **The TPA terminal's burst capacity** (ten riders in 2.5 minutes drain it) → fast-travel-slate, as a go-live
  question: *can the network carry a stream night's arrivals?*
- **The eigenvector renown upgrade** → renown.md's future list. This build keeps *who heard* recorded, so the
  upgrade stays possible.
- **Other per-act write paths** (documents, transcripts, contracts) → db-performance-slate § 3–4.
- **Storing a heard line once with its listener list** → db-performance-slate § 8, held (owner, 2026-12-11: the
  growth target restated to −40 %; that rewrite would clear recall history at deploy and still land at the line).

## Placement

Kernel: renown, groups and recall are platform subsystems, and every copy of the game pays this cost, so a private
copy wants it too. The one content change is the platform pack's renown setting (the window, in the game's own
terms). The bench's route fixes are tooling (`packages/wire` fixtures).

## Collisions

- **Everyone who talks anywhere:** every `say`, `emote`, `whisper`, `shout` and chat line goes through this.
- **`standing` and the profile card:** their wording is unchanged; the realm-wide renown behind them moves, as
  fewer receptions count. No reader shows the group scope.
- **Moderation's retraction:** a removed line must still vanish from every listener's recall.
- **The record layer's nightly reset policy:** unchanged; the wipe stays unarmed on live.
- **The lounge warren:** a crowded lounge puts arrivals in copies of itself. Whether every copy has a way to Dave's
  Bar is checked here; if some don't, that's a finding for the lounge's slate, not fixed here.
- **build-1's `build/floor`** touches recall's forum corpus, not the frame writer. No collision, but a merge to watch.

## The surface

**The command sheet:** none. No verb, subcommand or option is added or changed.

**How a person gets the verb:** n/a.

**The transcript.** Nothing a person types or reads changes wording. `standing` shows renown as one realm-wide
sentence (*"The Compact regards you well."*), and the profile card shows a band. Both stay as they are; only the
numbers behind them move (fewer receptions count). **No reader shows renown by group today** (`standing`, the profile
card and the play-stock roll-up all read realm-wide), so the group fix makes the data true for a future reader and
changes nothing anyone sees now.

`recall`, matching every word as a substring (owner, 2026-12-11; today's fallback made the rule):
```
> recall lantern
  (2 lines you heard)
  today 19:04  Wren says, "Bring the lantern down to the bar."
  today 18:51  Remy says to you, "Lantern's behind the stool."
> recall lant           → finds the same two (a word may be part of a longer one)
> recall wren lantern   → only the 19:04 line (every word must be there)
> recall lanterns       → nothing ("lanterns" is not in either line)
```
*(Today a search is stemmed and matches any word, so `recall lanterns` found "lantern" and `recall wren lantern`
found both lines.)*

**What others see:** nothing different.

**Names:** none new. *Reaching someone new*, *reception* and *group renown* are as renown.md names them.

**Defaults and settings:**
- `renown.receptionWindowS` becomes one game day (86,400 game seconds). The setting's comment says so in game
  terms, not "5 min".
- The recall window stays at 2,000 lines.

**Costs and who may:** none.

**What happens on its own:** the same as today. Hearing a line still earns the speaker reception standing; it is
just counted and stored once per utterance.

**The law's notes:** none. Renown is a measurement (measurement.md layer 1), and no office or body is touched.

**The author's surface:** the window is one setting row in the platform pack.

**Who carries it:** every person who speaks and every person who hears: players, Cast and Extras alike, as today.
Animals and constructs don't earn reception, as today.

**The examples it ships:** none. This build changes no consumer.

**The screen:** none.

## Surface decisions

- ⚖ **Reaching someone new is once per listener per game day** (owner, 2026-12-11). Hearing the same speaker again
  inside a game day doesn't count again. *Lens 4: a value with no derivable answer, decided; the game clock, never
  real time.*
- ⚖ **Group renown is fixed, not dropped** (owner, 2026-12-11). Groups come from what the game already holds in
  memory, with no database read per line. No reader shows a group scope today, so the fix is data-true and silent
  until a reader (a guild's or a party's standings) is built; that reader is not in this build.
- ⚖ **Recall is stored leaner** (owner, 2026-12-11). The 2,000-line window, owner-only reads and moderation's reach
  all stay. ⚖ **Search matches every word as a substring** (owner, 2026-12-11), so the word-search index can go.
- ⚖ **Growth target −40 %, not −60 %** (owner, 2026-12-11, on the plan's measurement).
- ⚖ **Round trips: the cause, not a share** (owner, 2026-12-12): the bench shows the per-listener lookups and writes
  gone; the ratio is printed, since its share depends on how many hear each line.
- ⚖ **The nightly wipe stays a separate call** (owner, 2026-12-11).
- **Who heard is still recorded** (lens 5): the eigenvector upgrade needs it.

## Lens pass

- **1 Pedagogy.** Renown stays derivable from what happened: who heard whom, when. The fix makes the group scope true.
- **2 Creative expression.** Unchanged; nobody authors anything new.
- **3a Immersion.** None lost: recall reads the same. **3b Participation:** reception rewards widening your audience,
  which is what *reaching someone new* was always meant to mean.
- **4 Values.** The day-long window is a decided value (owner).
- **5 Continuity.** Recall and renown survive a restart unchanged; the measure is a before-and-after bench.
- **6 Economy.** Direct: the database tier's bill. Measured, not estimated.
- **7 Governance.** None.

## The drive

### Blocking drive

On this worktree's own world, every step `instant` or `short`.

1. **The before number** (`short`, staged): the lounge bench, 10 people for 10 minutes, on master's code; record ops
   a player-second and KB a player-hour.
2. **Reception, once per day** (`short`, staged): A says five lines to B and C; A's renown record holds 2 receptions,
   not 10, each naming who heard. After a game day (a clock jump) A says one more, and it counts again.
3. **Group renown** (`short`, staged): A and B form a party; B hears A; A's renown within the party's scope is above
   zero (read staged; no player surface shows it). Players with no shared group record none.
4. **Recall** (`instant`, player): B recalls A's line by part of a word, and by two of its words together; C, who
   wasn't there, recalls nothing of it.
5. **Retraction** (`instant`, staged): a moderator removes A's line; neither B nor any other listener can recall it.
6. **Restart** (`instant`, staged): restart the world; B's recall and A's `standing` read back the same.
7. **The after number** (`short`, staged): the same bench, same shape, on this build's code. Round trips per
   player-second are printed beside step 1's; no group lookup reaches the database and renown writes number at most
   one per line said (owner, 2026-12-12); growth per player-hour at least 40 % lower.

### Soak drive

None. No span step.

### After merge (with the owner's deploy word)

The live bench again (the lounge, 30 people for 45 minutes, as on 2026-12-11), recorded under `ops/bench/`, to
compare with the first.

## Acceptance criteria

- On the lounge bench, no group lookup reaches the database, renown writes number at most one per line said, and
  growth per player-hour is at least 40 % lower than before, with the same shape in the same world (owner,
  2026-12-12).
- A speaker's reception counts each listener at most once per game day.
- A reception between people in a shared party or guild counts toward renown in that group's scope (read staged).
- A player recalls exactly what they heard, matching every searched word as a substring, and nothing a moderator
  removed.
- Renown and recall read back the same after a restart.

## Cross-references

- [db-performance-slate § 8](../slates/tech-debt/db-performance-slate.md) (seed, evidence, reuse ledger)
- [ops/bench/2026-12-12.md](../../ops/bench/2026-12-12.md) (the first live bench)
- [renown.md](../subsystems/renown.md) § `reception`, [record-layer.md](../subsystems/record-layer.md),
  [grouping.md](../subsystems/grouping.md), [measurement.md](../measurement.md)
