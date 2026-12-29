# Sweep 2 — the foundation: answers kept, the player body sorted, and guards — requirements

**Kind:** refactor/sweep
**Leads from:** kernel. There is no new player feature. The first consumers are the shipped flows each fix sits
under (sign-in, `who`, `look`, hiring, the court, the floor, gigs, pay, forums, the stream, teleport, milling, pets),
and the drive walks each one.
**Scope estimate:** about 12 waves; a blocking drive of about 40 steps; packs `platform` and `trade-ranching` plus the
packs the existing drives load. The shared mechanisms that change are **how a tracked answer is maintained** (a new layer
every scan site moves onto), **who is online**, and **the session's arrival and departure**. The plan owes a consumer
census of each.

This is the first of four sweeps in [platform-shape-slate](../slates/tech-debt/platform-shape-slate.md) (§ 3). The
owner wants all four. This one lays the foundation and the guards, so nothing the later three fix can grow while it
waits.

The owner, 2026-12-24: *"if there's collections of stuff or data structures we iterate over a bunch of stuff whenever
they're needed … we should just be tracking such collections as objects are created and destroyed or mutated and
everything needs to report to some caching layer that's maintaining these collections."*

Seeds: the slate's §§ 2–4 and the four audits in `docs/audits/` (2026-12-24); issues #383, #286, #285, #303, #265;
[class-cleanup-slate](../slates/tech-debt/class-cleanup-slate.md) (Avatar § 1, Mobile § 2).

## What already exists

- **Kept by construction:** only the object registry's own indexes (by id, by path, by composed mixin). They are
  closed to extension. About ten other trackers wire their own hooks; several are filled once and never refreshed.
- **145 narrow answers are built by scanning: 34 hot, 63 warm** (scan census). Online players is the commonest source
  (an online list rebuilt per ask, a quadratic `who`); then "rooms someone is in" rebuilt three times per tick;
  deadline sweeps over every schedule; recipe matching over every recipe; the account map walked on every payment; and
  the database's missing indexes and "current X by replaying every X".
- **Five caches never refresh:** perception's modality caches; shadow changes are never announced (a disguise never
  updates a description someone is watching); the grid and drainage caches; the online-player maps on a logic
  singleton; and nothing listens for an object's creation.
- **The player body** holds the session's whole life (~1,190 lines), body state an NPC also has (~175), and shell
  members (~135). Its teardown never chains, so a player's contact and employment teardown never run (#265; the
  settle for a body retired while on shift — the drop's own settle already runs).
- **Gates were met on paper:** whole-table sees only an immediate narrowing; world-scan's allowlist is re-entered;
  object-verbs exempts 56 whole Apis; thin-forwarder stops at one hop; lib-statics never counts `@internal` (185
  statics); mixin-clusters is a global count whose rises were approved in prose.

**Therefore what is genuinely new here is:**
- the tracked-collection layer every scan reports to;
- one answer to who is online;
- the session split into the socket and the played body;
- the ten guards.

What a person perceives changes only where a bug is fixed (*The transcript*).

## Goals

- **The tracked-collection layer.** A tracker declares the collection it keeps (a set of live objects matching a rule, an
  index by key, a count, the next deadline). It is maintained as objects are created, destroyed, moved and changed.
  It honors the four constraints the survey found:
  - **Call security:** a slice of the world is gated, like a registry read.
  - **Hot reload:** tracker state is not on a logic singleton, and a reload rebuilds or keeps it.
  - **Eviction is not death:** an unloaded member is not a gone one.
  - **Every change reaches it:** a tracker hears the changes its rule reads, whichever path made them.
- **Every hot scan is answered by a tracker** (the census's 34 and #383's 19, `audienceFor` excepted: build/forums has
  it), and so is every warm one a shared tracker fixes for free. Each answer costs in proportion to the answer.
- **The shared trackers:**
  - who is online, and character → live body;
  - occupied rooms (residency, fire, weather);
  - schedules by deadline, host, tag and scope (the world clock);
  - recipes by capability and input;
  - accounts by id and owner;
  - leased points and on-air hosts;
  - card and reaction expiry.
- **The database's narrow reads use an index or a kept record:**
  - users by character, chattel, chattel events, ballots by voter, contracts' owed notices, chronicles by place,
    accountability by party, location-graph rows by template;
  - the seat holder, live bills, open cases, waiting hires and open store claims become kept state;
  - the watch-gig sweep reads only watch gigs;
  - the CMS and `ls` read one folder level;
  - parcels by grantee.
- **The five never-refreshed caches refresh** on the events that change them.
- **One answer to "who is online"**, kept by connect, drop, reconnect, grace expiry, sign-out and
  the holodeck's park. A broadcast to everyone online still reaches everyone online.
- **The player body sheds the session, in two pieces** (owner: *"ask yourself what else HasInteractive could
  theoretically be applied to"*):
  - **The connection** keeps only what anything a socket attaches to has: attached connections, sending and handling
    messages, routing, connected/linkdead, the prompt. Login's duplicate message handling folds in.
  - **`PlayerMixin`** (owner's name) carries a played body's life: arrival, presence announcements, the drop and its
    grace, reconnect, the sign-out hold and retire, last seen, the wake trigger, autosave and the park. It goes on the
    primary avatar, the shade and the holodeck body, never on Login.
  - Body state an NPC also has goes to the person. Shell members go to the shell mixins.
- **A teardown runs whole:** every hook override chains, and the probe-based hook caller is replaced.
- **Mobile:** its duck-typed hook probes become a protocol with **allowing** defaults (the shipped `canExit`/`beforeTraverse` recipe; a destination that does
  not speak the protocol is a typed error, never a silent skip), and the arrival look and introduce move to the
  focused shell.
- **Character select puts you in your place in under 5 s after a restart** (#303). You wait for your own place only
  (owner: yes).
- **The `@internal` escape closes:** lib-statics counts tagged statics. The seven largest classes' statics move home
  (ThermalDose, CombatNarration, ContractRecord, AccountBalance, Freshness, ArchiveEvent, HeadSeed). Unreasoned tags on
  public world methods go, and CLAUDE.md is corrected.
- **The ten guards** (owner: all ten), each at today's baseline, so the work of sweeps 3–5 cannot grow:
  - **G1 tracked collections:** a per-site allowlist with reasons; the census's M1–M3 rules.
  - **G2 queries hit an index:** D1–D5 against the schema docs.
  - **G3 cohesion in every class:** a baseline per class.
  - **G4 no host-kind branches in general mixins:** a baseline per file.
  - **G5 no content literals in kernel `lib/`.**
  - **G6 `@internal` counted, with a reason.**
  - **G7 teardown chains.**
  - **G8 no state on a logic singleton.**
  - **G9 payload fields fold:** counted only until sweep-4 builds the blend hook.
  - **G10 a ceiling rise is its own commit**, quoting the owner.
  - The wave-agent doctrine and review questions P13/B1 carry the four patterns and the owner's shape test.
- **The bugs on this ground are fixed:**
  - #303, slow character select after a restart;
  - #265, the contacts listener;
  - #158, re-login on one boot errors;
  - #131, the first command after entering can be dropped;
  - #64, a message sent to a destroyed body at entry;
  - #48, a guest's gear spills on logout;
  - #68, slow "Connecting…";
  - #392, a dismissed hand's card re-deals every tick;
  - #319, a late ranked vote is weighed by the wrong roll;
  - #191, the works reference goes stale;
  - #156, the pet's eviction veto has the wrong shape;
  - #190, the harness has no sign-out;
  - #373, a content fault turns sign-in into a 500;
  - #264's sibling guard.
- **The red drives this build runs are green:** #371 organism-sleep, #379 floor and sleep step 17, #376
  field-population steps 7 and 10, #161 pets. #376's cause sits in Growing/Soil (sweep-4 ground): fixed at its cause
  with no code moved; if the fix needs the split, the build stops and says so.

## Non-goals

Each names its destination.

- Credit, broadcast, mortality, assembly, routing and map, spawning, DocumentLogic's writers, StandingLogic's wording,
  estates, street lighting → **sweep-3** (platform-shape-slate § 3).
- Vitals, Thermal, Atmospheric, Bulkable and the blend hook (G9's switch-on), Burner, Respiration, Growing, Soil,
  Metabolic, Creature's fronted stocks, trade physics to packs; #314/#345/#363, #217, #389, #305 → **sweep-4**.
- The 63 warm scans no shared tracker covers; the frozen cohesion splits and host-kind branches; the rest of
  `@internal` (#286); drifted headers; Mobile's engaged mode and verbs → **sweep-5**.
- `ChannelCatalogue.audienceFor` → build/forums (!916).
- Ledger snapshots for boot replay → sweep-5 (boot-only cost).
- The shapes no rule can catch (wrapper indirection, a set passed in, an await per element, a cross-function
  quadratic, low-selectivity indexes) → review questions P34–P36, deliberately not a gate.

## Placement

All kernel, except HeadSeed's statics (trade-ranching's own registry). A private copy of the game needs every piece:
the layer, presence, the session, the guards. A second venue needs no code.

## Collisions

- **build/forums** (build-1, in review) edits the player body, the connection, the player Api, press, the compact and
  the floor. **build/front-page** (build-3) edits standing, banking, contracts, employment, the floor and press.
  **build/culture-language** (build-2) edits crafting, employment and the lib-statics gate.
- None of them fixes a site here; the overlap is file-level. This build merges master in after each lands, and the
  plan orders its waves so the shared files come last.
- The holodeck's own overrides of arrival, presence and drop move with the session. Ships' "is a player aboard" reads
  the one online answer.

## The surface

- **The command sheet:** none. No verb, subcommand or option changes.
- **How a person gets the verb:** none.
- **The transcript.** Every line is as it ships, except where a bug is fixed:
  - **Character select after a restart:** you are in your place in seconds, with the shipped arrival look and welcome.
  - **A guest's gear on logout (#48)** is kept, as a player's is, instead of spilling on the floor.
  - **The first command after entering (#131)** runs instead of being dropped.
  - **Re-login on the same boot (#158)** enters the game instead of erroring.
  - **A content fault at sign-in (#373)** gives the shipped refusal for that room, not a server error.
  - **A disguise or other shadow change** updates the description and card of anyone watching, which today stay stale.
  - **A late-closing ranked vote (#319)** is counted by the roll as it stood at the close.
- **What others see:** unchanged. A second window says nothing to the room.
- **Names:** `PlayerMixin` (an author reads it in the docs). No name a player reads changes.
- **Defaults and settings:** unchanged. The drop grace stays two hours.
- **Costs and who may:** unchanged.
- **What happens on its own:** each tracker and the events that keep it (the plan wires them; the drive watches them):

  | tracked answer | kept current by |
  |---|---|
  | who is online · character → live body | connect · drop · reconnect · grace expiry · sign-out · park/unpark |
  | occupied rooms | a body's move in or out · connect · disconnect |
  | schedules by deadline / host / tag / scope | schedule · cancel · fire · host rebased |
  | recipes by capability and input | the recipe catalogue's load and change |
  | accounts by id and owner | account open · close · owner change |
  | who holds an authority · publishing seats · the committee | hire · fire · office seated or vacated |
  | the floor's roll | the standing ledger post |
  | the seat holder | the seat filled or vacated |
  | live bills · open cases · waiting hires · open claims | the record's state written |
  | a bank's branch | the bank's arrival in the world · its removal |
  | parties by member | membership |
  | on-air hosts · leased points | stream phase · lease taken or dropped |
  | expiring cards and reactions | opened · touched · expired |
  | the modality caches · grid · drainage | the rows they read, written |
  | descriptions under a shadow | shadow attached or detached |

- **The law's notes:** none. No institution's law changes. The floor counts by the same rule; the kept roll is read,
  not replayed.
- **The author's surface:** `PlayerMixin` and the tracked-collection layer are what authors meet. A tracker is declared,
  never hand-wired. A moved `@internal` static is called through its Api (no author caller exists today; the plan
  confirms per static).
- **Who carries it:**
  - the session's life: anything played (player, shade, holodeck body);
  - the socket half: anything connected (Login too);
  - the body state moved to the person: every person, player and NPC alike;
  - an NPC's linkdead freeze: "never".
- **The examples it ships:** every tracker is the example later agents copy, and each tells one story: *the object
  whose state changes holds the answer, and the event that changes it keeps it current.* The guards make the
  alternative fail at commit.
- **The screen:** none.

## Surface decisions

1. **Behavior is preserved, bugs aside.** Where a refactor would change what a person sees beyond the lines above, the
   plan keeps the shipped behavior and raises it as a product gap.
2. **"Online" means a live connection, as shipped.** A linkdead body is not online; a parked holodeck body is. A second
   window is counted once and fires no new event (owner: strike it; no listener needs it — P17).
3. **Character select waits for your own place only** (owner). Neighbouring rooms and other decks finish after; the
   first `go` may wait. The target is under 5 s.
4. **Mobile's scope here:** the hook probes and the arrival presentation only (owner). Its verbs stay.
5. **History is not pruned.** Spent receipts, lapsed bills and closed cases are the record, and the court's reversal
   rates read them. "Current X" gets kept state instead. *(Lens 7.)*
6. **`recall`'s fallback stays, capped at 50 results** (owner). Dropping it would change what `recall` finds. *(Lens 3a.)*
7. **Pet names keep the shipped rule** (owner): `name` refuses a connected player's name, read from the online set.
   No pet-name tracker; refusing another pet's name is the naming slate's.
8. **The soak's recount is a test-harness route**, not a verb (owner). The command sheet stays empty.

## Lens pass

1. **Pedagogy:** none at launch. Long term, cheap narrow reads keep every Discipline's verbs fast as the world grows.
   *Invariant.*
2. **Expression:** the declared tracker is what authors copy; the ordinary narrow read becomes correct by default.
   *Grain.*
3. **(a) Immersion:** sign-in in seconds after a restart; a disguise seen to change; the first command never dropped.
   *Invariant.* **(b) Participation:** none.
4. **Values:** none.
5. **Continuity:** none.
6. **Economy:** none. The wage settle already runs at the drop; the destroy-path settle is a regression guard.
7. **Governance:** #319 counts a late vote by the roll at its close, which is the law's own reading. History kept
   (decision 5). *Invariant.*

## The drive

**P** means asserted through player verbs; **S** means staged with wizard tools. Every step is `instant` or `short`.

### Blocking drive

**Presence and the session**
1. *(P)* Two players sign in; `who` lists both. One closes their window; `who` lists one.
2. *(P)* The dropped player reconnects; `who` lists both. The room sees only the shipped reconnect line.
3. *(P)* A second window on the same character: `who` lists them once and the room sees nothing. Closing one window
   leaves them online.
4. *(S)* A parked holodeck body counts as online.
5. *(P)* Sign-out: `who` drops them, with the shipped sign-out line.
6. *(P)* Sign out and back in on the same boot (#158). They enter normally.
7. *(P)* The first command typed the moment you enter runs (#131).
8. *(P)* A guest signs out holding gear; on return the gear is kept (#48).
9. *(S)* A player with a contact group signs out, then the group changes. Nothing errors (#265).
10. *(short, P)* A hand on shift signs out. On return they are off shift, and their wage is posted to the moment they
    left — as today, now also when the body is retired while on shift.
11. *(S)* Ten players online: `who` answers at once (no quadratic).

**Hiring, the court, the floor, gigs**
12. *(P)* `job apply` with the authority holder online, then offline: told, then not told, and no error.
13. *(P)* `house appoint` an online person, then an offline one; `house decline`.
14. *(S)* A dismissed hand's house card is not dealt again on the next tick (#392).
15. *(P)* `press post` with a publishing seat succeeds; without one it gets the shipped refusal.
16. *(P)* `committee show` matches the organization's roster.
17. *(P)* `court contest` tells the online jury pool. Court day moves and the broadcast host is told. `court plead`
    with the accused online, then offline.
18. *(P)* On the floor: a bill filed, seconded and signed; the author is told when online. A vote's counted roll
    matches a recount.
19. *(S)* A seat-holder authority check after an election returns the new holder (kept, not replayed).
20. *(S)* A ranked vote that closes, then is read late, counts by the roll at its close (#319).
21. *(P)* A claimed watch gig: the watcher stands the post; the 30 s sweep finds it.

**Money, goods, places**
22. *(P)* `pay` a person, `bank` and `buy`. The balances are as shipped.
23. *(S)* A bank opened after boot routes `pay` through its branch, with no restart.
24. *(P)* `mill` grain at stones picks the shipped plan; an unnamed build matches its recipe.
25. *(P)* `name <animal> <name>`: a connected player's name is refused as shipped; a free name is taken.
26. *(P)* `party muster <name>` lists the members.
27. *(S)* A failed identify names a decoy kind. The same item twice names the same decoy.
28. *(P)* A titled good is destroyed, and its title clears.
29. *(P)* `rent` a unit and `let` it. The holder's units read right.
30. *(P)* A teleport within your extent works as shipped.

**Reading the world**
31. *(P)* `look` in a room with a player present shows the shipped presence line, with the on-air marker when someone
    is broadcasting.
32. *(S)* A player disguises themselves; another player's description of them, and their card, update.
33. *(P)* `chronicle` of an institution, and `look` at a donation window, read as shipped.
34. *(P)* In the CMS and with `ls`, a folder lists its children. A wiki search works. `recall` finds a forum post.
35. *(P)* `mod queue` and `mod log` page as shipped.
36. *(S)* A content row is saved; the map and routing still find the room.
37. *(S)* A forum board with objections: the argument lens counts them.

**Restart and light**
38. *(short, S)* **Restart.** A player saved in a keyed warren room, and another saved aboard a ship, each pick their
    character and are in their place with the arrival look in under 5 s. A `go` to a neighbor works.
39. *(S)* After the restart, `who`, the jury pool, the active-member count and the floor's roll read as before it.
40. *(S)* Light: no new place. The two restored places are `look`ed at in their own light.

**The red drives on this ground** run green: hiring, court, floor census, floor.dirty, paths, grain-chain, pets,
field-population (steps 7, 10), organism-sleep (8, 11, 17) and sleep (17).

### Soak drive

- *(span, S)* A week of sign-ins, drops, sign-outs, hires, schedules and weather across the soak world. Every tracker
  matches a recount at the end, and nothing grows without bound (listeners, the employees record, schedules, cards).

## Acceptance criteria

- Every blocking drive step passes, through the verbs and lines that ship today.
- No player-visible line changes, except those in *The transcript*.
- Character select after a restart: under 5 s, for a keyed room and for a ship.
- `who` is right across a drop, a reconnect, a second window, a park and a sign-out, and stays instant with ten online.
- A hand signing out mid-shift is paid to the moment they left, by the drop and by the destroy path.
- A disguise updates what watchers see.
- Each listed bug is closed. #383's sites and the census's hot sites are gone, or named with their sweep.
- Each guard refuses a new instance of its sin. A commit that raises a ceiling alongside other changes is refused.

## Cross-references

- [platform-shape-slate](../slates/tech-debt/platform-shape-slate.md) — the findings, the sequence, the guards
- `docs/audits/2026-12-24-*` — scan census, header test, cohesion census, bug triage
- [class-cleanup-slate](../slates/tech-debt/class-cleanup-slate.md) — the Avatar and Mobile survey; reuse ledger
- Issues #383, #286, #285, #303, #265, #158, #131, #64, #48, #68, #392, #319, #191, #156, #190, #373, #371, #379,
  #376, #161
- [review-questions.md](../review-questions.md) P13, P34–P36; [lint-family.md](../lint-family.md) § ratchet lesson 5
