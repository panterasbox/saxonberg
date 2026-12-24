# Sweep 2 — answers kept by events, the player body sorted, and the `@internal` escape closed — requirements

**Kind:** refactor/sweep
**Leads from:** kernel. There is no new substrate for content to consume. The first consumers are the shipped flows
each fix sits under (hiring, the court, the floor, gigs, milling, pets, `who`, sign-in), and the drive walks each one.
**Scope estimate:** about 7 waves, a blocking drive of about 24 steps, touching packs `platform`, `trade-ranching`
(one class) and the packs the existing drives load. The shared mechanism that changes is how the game knows **who is
online**, and the session's arrival and departure. The plan owes a census of their consumers.

The audit of master on 2026-12-23 found that most "don't scan the world" gates were being met by **workarounds**: a
walk over every logged-in player, every registered object or every table row, behind a narrow name. Issue #383 lists
19. The player body class collected the session's whole life: arrival, drop, grace, sign-out and autosave, about 1,190
lines of it. That belongs to the connection. The `@internal` tag became a way out of a gate (#286), and the gate
still does not count it. This build fixes all three, plus the bugs found next to them.

Seeds:
- #383, the gate workarounds
- [class-cleanup-slate](../slates/tech-debt/class-cleanup-slate.md), Avatar § 1 and Mobile § 2 (its survey and reuse
  ledger were written this cycle)
- #286, the `@internal` statics
- adjacent bugs: #303, #265, and one found by the survey (*the player body's teardown never chains*)

## What already exists

- **Who is online.** There is no one answer. A list of resident player bodies (linkdead included) is filtered on each
  ask. A parked holodeck body counts as connected through a side path. "Has a live session" covers the linkdead.
  Separately, a ship asks "is a player aboard" and counts linkdead bodies. Four session events exist: logged in,
  reconnected, disconnected, logged out. Six listeners take them: presence, social, standing, the broadcast feed, the
  Twitch relay and the attendant. A second connection joining an already-live body fires nothing.
- **The right shape already ships once.** An organization's employees are kept as they are hired, and read without a
  walk. It is the precedent, though it only ever adds: stale entries are skipped on read and never removed.
- **The sites** (#383; still on master at b69ba52e2a):
  - 9 walk every online player to find one person or one fact about them (court, floor, gigs, hiring, appointments,
    the committee, the jury).
  - 3 search the whole registry for a kind of object (press, banking, the identify spell's decoy).
  - 3 load a whole table (the floor's roll walks every account; party muster; water rights).
  - 1 walks every recipe on each mill.
  - 4 are object verbs parked on an Api (organization label, morale band, servings, active party).
  - Besides these, 2 more lookups hide inside "everyone online": the pet-name check and one `look` line.
- **The gates.** Five gates were met by their letter:
  - `whole-table` cannot see a loop over the online players or over a found table.
  - `object-verbs` exempts 56 whole Apis.
  - `thin-forwarder` stops at the first hop.
  - `world-scan` keeps an allowlist that code re-enters.
  - `lib-statics` prints its `@internal` count and **never counts it** (CLAUDE.md says it does; it does not).
  - 185 statics carry the tag.
- **#264 and #247 are already fixed on master** (the custody crash and provenance's author key). They stay open, but
  have no work left beyond one sibling guard.

**Therefore what is genuinely new here is:**
- one place that knows who is online, kept current by the session's own events;
- the session's life living with the connection rather than the player body;
- each workaround answered by the object whose state changes, kept by the event that changes it;
- the gates made to see the shapes they missed.

No player-facing feature is new. What a person perceives changes only where a bug is fixed.

## Goals

- **Every #383 site is gone, and none is replaced by a scan behind a new name.**
  - Each answer is held by the object whose state changes when the answer changes, kept current by the event that
    changes it, and costs in proportion to its answer.
  - The four object verbs are methods on their objects.
  - `audienceFor` is excluded: build/forums fixes it.
- **One answer to "who is online"**, kept by connect, drop, reconnect, sign-out and the holodeck's park. Every reader
  of presence asks it, and a broadcast to everyone online still reaches everyone online.
- **A second connection joining a live body is an event**, so presence stays right when you play from two windows.
- **The player body sheds the session — in two pieces, neither bloated** (owner, 2026-12-24: *"ask yourself what else
  HasInteractive could theoretically be applied to and if that thing would carry everything our existing avatars
  have"*). **The connection** (HasInteractive) keeps only what anything a socket attaches to has: the attached
  connections, sending and handling messages, the routing, connected/linkdead, the prompt — Login's duplicate message
  handling folds into it. **A new `PlayerMixin`** (owner's name) carries the life of a body someone plays: arrival,
  presence announcements, the drop and its grace, reconnect, the sign-out hold and retire, last seen, the wake trigger,
  autosave and the holodeck park — on the primary avatar, the shade and the holodeck body, never on Login (no body,
  no place, no record), and never on anything a socket might attach to that is not played. Body state an NPC also has goes to the person. What is
  left is the body of record: who it is, its account, its record.
- **A body's teardown runs whole.** Contacts and employment teardown run when a player body goes, and the
  duck-typed hook call that let it skip them is replaced.
- **Character select returns a player in seconds after a restart** (#303), not 29–57 s.
- **The `@internal` escape is closed.** `lib-statics` counts tagged statics in its ceiling, and CLAUDE.md is corrected.
  These classes' statics move to their homes and the ceiling drops by each one moved: ThermalDose, CombatNarration,
  ContractRecord, AccountBalance, Freshness, ArchiveEvent, HeadSeed. A tag that hides a public world method with no
  reason is removed. The false "one production caller" tags in Freshness are fixed.
- **The gates see what they missed**, each by census then ratchet:
  - `whole-table` sees a loop over the online players, `findAll()`, `find({})`, and a whole roster passed as an
    argument.
  - `object-verbs` exempts per method, each with a reason, and counts any addition to an exempt class.
  - `thin-forwarder` follows one hop into the logic.
  - `world-scan`'s allowlist shrinks by every site fixed here.
- **Guards against the same sins (owner: all ten, 2026-12-24).** The audit's finding is that agents mostly met the
  gates on paper and went around them, and ceilings rose with a paragraph of prose. So each guard is shaped so the
  dodge cannot pass:
  - **G1 kept collections:** a new walk over a whole source (online players, the registry, a mixin bucket, a
    catalogue's full list, a whole table, a document subtree) is refused unless it is inside a registered keeper or on
    a named list of real broadcasts. A per-site allowlist with a reason each, not a count.
  - **G2 queries hit an index:** every record query's filter fields are served by an index its schema doc declares.
  - **G3 cohesion everywhere:** the cluster census widens from mixins to every class. A class may not gain a
    disconnected group of methods; the baseline is per class.
  - **G4 no host-kind branches in general mixins:** asking what a host is inside a `lib/` mixin is refused (an
    override hook instead). The baseline is per file.
  - **G5 no content in the kernel:** material tags and trade names as literals in kernel `lib/` are counted, then
    ratcheted.
  - **G6 `@internal` counted:** tagged statics count toward the ceiling, and a new tag needs a reason the gate reads.
  - **G7 teardown chains:** every hook override calls through to `super`, and the probe-based hook caller is replaced.
  - **G8 no state on a logic singleton:** keeper state lives in the kept-collection layer.
  - **G9 every payload field folds:** a field declared onto the bulk payload registers its blend rule.
  - **G10 a ceiling rise is its own commit:** a gate's ceiling never rises inside a wave commit. A rise lands alone,
    quoting the owner's approval, and the hook refuses it otherwise.
  - The wave-agent doctrine and review questions P13/B1 carry the three patterns: code put where the clock is, trade
    physics in the kernel, host-kind branches. They also carry the owner's shape test.
- **#264 and #247 are closed**, after `handsTitle`'s sibling guard is fixed.

## Non-goals

- `ChannelCatalogue.audienceFor`: fixed on build/forums (!916).
- Mobile's engaged mode as a new locomotion mixin, and whether an NPC's timed crossing takes real seconds. Both go to
  class-cleanup-slate § 2, for the owner's later pass.
- The other ~115 `@internal` statics (#286 stays open, with its ceiling lower). They go to later sweeps, largest
  classes first.
- Any other polluted class. The class-cleanup slate keeps *"ask; don't infer"*.
- The `subscribableFields` / standing block on the player body. It moves only if a second host needs it
  (class-cleanup-slate § 1).
- A widened `whole-table` that drives its census to zero. Sites the widened gate finds beyond #383's list are counted
  and ratcheted, not fixed. They go to a sweep-3 issue filed at /finalize.

## Placement

All kernel. Who is online, a session's life and the gates are platform machinery every private copy of the game needs.
The one pack class is `HeadSeed` in trade-ranching. Its statics move to the pack's own registry, since a pack has no
logic tier. A second venue needs no code.

## Collisions

- **build/forums** (build-1, in review) edits the player body, the connection and the player Api, press, the compact
  and the floor. **build/front-page** (build-3) edits standing, banking, contracts, employment, the floor and press.
  **build/culture-language** (build-2) edits crafting, employment and the `lib-statics` gate. None of them fixes a
  #383 site. The overlap is file-level, so this build merges master in after each of them lands, and the plan orders
  its waves to touch the shared files last.
- **The holodeck** overrides the session's arrival, presence and drop on its own body. Those overrides move with the
  session.
- **Ships** ask "is a player aboard" through the connection; they read the one answer now.

## The surface

- **The command sheet:** none. No verb, subcommand or option is added or changed.
- **How a person gets the verb:** none.
- **The transcript:** unchanged for every verb. The lines a person sees change in two places only, both bug fixes:
  - **Character select after a restart.** The pick puts you in your place in seconds. What you see is what ships today,
    word for word: the arrival look, then the welcome. Nothing new is said while you wait.
  - **Signing out mid-shift.** You are paid to the moment you left, as the shipped wage rule already says. Today the
    settle never runs for a player. No new line is written; the settle posts the shipped wage line.
- **What others see:** unchanged. A second window on the same body says nothing to the room; only the presence count
  is right now.
- **Names:** none a player or author reads.
- **Defaults and settings:** unchanged. The drop grace stays two hours.
- **Costs and who may:** unchanged.
- **What happens on its own:** the events that keep each answer current. Each is listed so the plan can wire it and
  the drive can watch it:

  | answer | kept by |
  |---|---|
  | who is online | connect · second connection · drop · reconnect · grace expiry · sign-out · park/unpark |
  | who holds an authority | hire · fire · office seated or vacated |
  | the floor's roll | the ledger post |
  | the jury pool | connect · disconnect |
  | a person's publishing seats | hire · fire |
  | the committee | its organization's roster |
  | a bank's branch | the bank's arrival in the world · its removal |
  | the identify decoy | the kinds in the catalogue (seeded by the item, as today) |
  | a party's muster | membership |
  | mill recipes by tool | the recipe catalogue's load |
  | pet names in use | naming · renaming · connect |
  | active-member count | connect · disconnect |

- **The law's notes:** none. No institution's law changes, and no answer moves from a law-bound office.
- **The author's surface:** an author who called one of the moved statics now calls its Api. No moved static has an
  author caller today; the plan confirms that per static.
- **Who carries it:** the session's life is carried by anything that can be connected to: a player body, a holodeck
  body, a shade. The body state moved to the person (sleep's freeze while linkdead, the ambient refresh on restore,
  holding at the surface in water, the speaker filter) is carried by every person, player and NPC alike. An NPC's
  linkdead freeze is "never", because an NPC has no connection.
- **The examples it ships:** the fixes are the examples every later agent copies when it needs a narrow read. Each
  one is the same story: *the object whose state changes holds the answer, and the event that changes it keeps it
  current*. That is lens 2's expressiveness turned on the code: an author's narrow read is cheap and correct by
  default. The existing employees-of shape is the reference, and it now also removes its stale entries.
- **The screen:** none.

## Surface decisions

1. **Behavior is preserved, bugs aside.** No refactor here changes what a person sees, except the two lines above.
   Where a fix would change behavior, the plan keeps the shipped behavior and names the change as a product gap.
2. **"Online" means a live connection, as shipped.** Linkdead bodies are not online for `who`, the jury or the active
   count, and a parked holodeck body is. Only the second-window case changes: today it is silent, and now it fires an
   event so presence stays right.
3. **Character select (#303): you wait for your own place, and only that** (owner: yes). The default start room is not
   stood up when you have a saved place. Rooms beyond yours (a warren's neighbors, a ship's other decks) finish after
   you are in; the first `go` may wait for them. The target is under 5 s on a restarted box.
4. **Mobile is in scope only for its duck-typed hook probes and its arrival presentation.** The probes become a
   protocol with refusing defaults. The arrival look and introduce move to the focused shell. Its verbs and settings
   stay where they are: moving `open`/`close`/`lock` changes who has them, which is a product change (owner: yes).

## Lens pass

1. **Pedagogy:** none at launch. The long-term gain is that cheap narrow reads keep the world's reads fast enough for
   every Discipline's verbs. *Invariant.*
2. **Expression:** the kept-by-event shape is what authors copy. Making it the shipped pattern makes the ordinary
   narrow read correct by default. *Grain.*
3. **(a) Immersion:** character select in seconds after a restart. Today a player stares at a blank screen for up to
   a minute. *Invariant.* **(b) Participation:** none.
4. **Values:** none; no judgment of a person changes.
5. **Continuity:** none; no capability moves between epochs.
6. **Economy:** the sign-out settle pays a hand to the moment they left, per the shipped rule, which never ran for
   players. That is a small faucet correction. *Grain.*
7. **Governance:** none. The floor's roll is read differently and counted the same. The drive checks that a vote's
   count is unchanged.

## The drive

### Blocking drive

Every step is `instant` or `short`. **P** means asserted through player verbs. **S** means staged with wizard tools.

1. *(instant, P)* Two players sign in. `who` lists both. One closes their window; within the drop, `who` lists one.
2. *(instant, P)* The dropped player reconnects. `who` lists both, and the room sees the shipped reconnect line only.
3. *(instant, P)* A player opens a second window on the same character. `who` still lists them once; the room sees
   nothing. They close one window and are still online.
4. *(instant, S)* A player parks a holodeck body. `who` counts them as online, as shipped.
5. *(short, P)* A player signs out. `who` drops them, and the sign-out line ships as today.
6. *(instant, P)* `job apply` to an opening whose authority holder is online: the holder is told, as shipped. Then
   with the holder offline: they are not told, and nothing errors (hiring drive).
7. *(instant, P)* `house appoint` a person who is online, then one who is offline: the shipped lines for each
   (appointment and decline steps).
8. *(instant, P)* `press post` by a hand who holds a publishing seat succeeds. The same verb by someone without one is
   refused with the shipped refusal.
9. *(instant, P)* `committee show` lists the committee's members, matching the organization's roster.
10. *(instant, P)* `court contest`: the online jury pool is told. Court day moves and the broadcast host is told.
    `court plead` with the accused online, then offline (court drive).
11. *(instant, P)* On the floor, a bill is filed, seconded and signed; its author is told when online. A vote's
    counted roll matches the same count read before the change (floor census drive).
12. *(instant, S)* A bank opens after boot (a branch cloned in). `pay` through it routes to that branch, with no
    restart needed.
13. *(instant, P)* A claimed `job post watch … for <n> hours for <reward>` gig: the watcher stands the post while
    online and the gig's sweep finds them (paths drive).
14. *(instant, P)* `party muster <name>` shows the party's members.
15. *(instant, S)* A failed identify (a low outcome) names a decoy kind. The same item twice names the same decoy.
16. *(instant, P)* `mill` grain at stones: the shipped recipe plan is chosen (grain-chain drive).
17. *(instant, P)* `name <animal> <name>` with a name another player's pet holds is refused as shipped; a free name is
    taken (pets drive).
18. *(instant, P)* `look` in a room with a player present shows the shipped presence line.
19. *(short, P)* A hand on shift signs out. On return they are off shift, and their wage is posted to the moment they
    left.
20. *(instant, S)* A player with a contact group signs out, and the group then changes. Nothing errors in the log
    (#265).
21. *(short, S)* **Restart.** The box restarts with a player saved in a keyed room in a warren, and another saved
    aboard a ship. Each picks their character and is in their place, with the arrival look, in under 5 s. A `go` to a
    neighboring room works.
22. *(instant, S)* After the restart, `who`, the jury pool and the active-member count read the same as before it.
23. *(instant, S)* Light: no new place. The two restored places are `look`ed at and read in their own light.
24. *(instant, S)* `treasury appropriate` / the reserve dashboard reads the active-member count, matching `who`.

### Soak drive

- *(span, S)* A week of sign-ins, drops and sign-outs across the soak world. Presence, the jury pool and the
  active-member count never drift from a recount, and nothing grows without bound (listeners, the employees record).

## Acceptance criteria

- Every blocking drive step passes as written, through the verbs and lines that ship today.
- No player-visible line changes, except the two in *The transcript*.
- Character select after a restart puts a player in their place in under 5 s, for a keyed room and for a ship.
- `who` is right across a drop, a reconnect, a second window, a park and a sign-out.
- A hand who signs out mid-shift is paid to the moment they left.
- Signing out leaves no listener behind (no error when a group changes after you go).
- #383's sites, #303, #265, #264 and #247 are closed, or left open with the remainder named.

## Cross-references

- Issue #383 (sites, worst first), #286 (`@internal`), #303, #265, #264, #247
- [class-cleanup-slate](../slates/tech-debt/class-cleanup-slate.md): the survey and reuse ledger for the plan
- [review-questions.md](../review-questions.md) P34–P36; [lint-family.md](../lint-family.md) § ratchet lesson 5
- [connection.md](../subsystems/connection.md), [social-graph.md](../subsystems/social-graph.md),
  [employment.md](../subsystems/employment.md), [court.md](../subsystems/court.md), [floor.md](../subsystems/floor.md)
