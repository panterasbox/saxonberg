# The review questions — asked before review, not at it

The owner's MR reviews keep opening with the same questions, and the answers
keep turning up the same defects. Asked at review, each one is a rewrite;
asked at requirements or plan time, it is a sentence. This file is the list,
with the evidence that put each one here and **the phase that must ask it**.

⭐ **How the skills use it.** `/requirements` asks the R questions (⭐ R6–R9 moved here from the plan on 2026-11-30 —
they are product), `/plan`
(and the `planner` agent) answers every P question in the plan, `/build`
checks every B question at each wave and at the drive, and `/finalize`
verifies all of them. A question answered *"not applicable"* says why in one
line. A question nobody asked is the defect class it names, arriving later.

Evidence was gathered on 2026-11-02 from the retired plans' review B-lists
(ceramics, river, paint) and the owner's recorded corrections, across the
builds named in each entry.

---

## R — requirements

### R1. What IS the thing, before how it is made?
Before the trade's process: what the thing is, what it does, where it sits
in the supply chain, how it scales (one vs many), its material qualities,
and what other systems it touches — **in every epoch** (lens 5 first, not
last). *Paper, 2026-11-02:* the first draft went from the slate straight to
rags and the press; the owner: *"we need to step way back. I don't even know
what paper is in this game."* The step back found the build's real subject
(paper as the presentation of a Document) and halved its new substrate.

### R2. What is already doing this job — shipped, or in flight?
The **reuse ledger**: every concept the build needs, against what already
does it — shipped subsystems **and the sibling builds in flight** (`git
worktree list`; read each branch's requirements and plan). Product-level
conclusions go in *What already exists*; the ledger itself, which may name
mixins and classes, goes in the **slate** (a requirements doc may not name
code). It ends with the short list of what is genuinely new.
*Evidence:* ceramics !437 (*"the review kept finding this MR re-modeling
something the engine already modeled"* — 20 overlaps in one survey), paint
!513 (*"no new mixins"*), cleanliness !380, scan-sweep !362, climate !360,
location-graph !335; paper found harbors' register book and water supply's
rights on the flats only because the owner asked.
⭐ **Search by the concept, not the feature's word.** The thing already doing the job is often named for a different
use: list the concept's synonyms and grep each (a poll is a *vote*: vote · ballot · position · tally · conviction).
*Evidence:* court !774 built a poll store beside the shipped conviction engine's `positions`, the same per-voter,
per-question record under a legislative name; review found it (*"I just want one solution for everything"*).
⭐ **Answer the in-flight half with evidence, not a sentence** (2026-12-13): for every sibling branch, grep its
requirements and plan for the build's nouns (`git grep -il '<noun>' origin/<branch> -- docs/requirements docs/plans`)
and paste the hits, or the empty result, into *What already exists*. *Evidence:* launch world !861 and alpha places
!870 built the same Market Street pack, booth and trade-only counters in parallel from the evening of 12-11. The
requirements skipped the in-flight half, and the owner caught the overlap at review.

### R3. Would this make sense if the trade did not exist?
If yes, it is a cross-cutting capability, and it gets its own build — never
solved inside a trade build. *Evidence:* taps W4 (offline automation in a
build about tapping trees), paint (capabilities as mixins). A new systemic
field is the symptom: look upstream.

### R4. Does the drive reboot the world?
Tests build state and never reload it. Every drive that persists anything
has a step that **restarts the world and reads it back**. *Evidence:* rubber
(worn goods came back carried), underwater (goods duplicated), cleanliness
(players woke in the lounge), repair (a part's name wiped), sugar (a sealed
vessel's `open` broke restore).

### R5. Can a person see it?
Every new place in the drive is visited and `look`ed at in its own light, at
night as well as day if anyone goes there at night. *Evidence:* the sugar
house, the colorman's shop and the ropewalk were pitch dark; ceramics read
*"something"* after dark.

---

### R6. *(was P8)* Names
A class is named for its composition, never a mixin's word; the common word
wins a collision and the niche row is renamed; one verb per act; the
collision ladder before first-come. *Evidence:* `NamedField` (*"terrible name
… we have a Named mixin"*), the painter / bow line, `SeaRoom` / `RiverBed`.

⭐ **A new word in a vocabulary the owner has set is a question for the owner, even when only authors will read it.** The
narrative words are beat · trope · thread · arc · quest; the same goes for any other closed set of terms. P16 does not
catch this, because it asks what a *player* perceives. *Evidence:* religion !945 called a trope's story a `situation`
and gave it a kind, a value, a catalogue and a folder. The owner met the word at review (*"we've only ever talked about
plot beats, character, setting, tropes, arcs, and quests. so what the fuck is a situation"*); it was one trope with
several endings, and all of it was undone.

⭐ **P9–P14 were added 2026-11-16 from one review** (size and carrying,
MR !576). It shipped every one of these defects, and each broke doctrine the
owner had already set. Ask each of them of **every** item on the plan's
new-substrate list, and of every wave's additions, *before* code. The answer
goes in the plan.

### R7. *(was P9)* Could a player predict it from the command def and `help`?
The command def is the view and the help page. If a command does something
its def and `help` don't say (moves a thing, swaps hands, chooses for you),
it is wrong, however convenient. A convenience is the player's to express:
options, the arg types, an explicit verb they already know, or a script or
alias. Never a dispatcher flag. *Evidence:* the `readies:` view field (the
dispatcher put the held thing away and drew the tool before the controller
ran); "homes" (a hidden per-item memory the player had to track to predict
`remove`); `inventory` duplicating `query`'s display options. All three were
retired. *Gated by `lint:view-keys`*: every key a view, a subcommand, an arg
or an option may carry is pinned by name with what it does; a new key fails
until it is added in a reviewed change. Owner: *"the whole point of the command def is it's supposed to be
the one document that, if you get your head around it, you can predict
everything a command will do … if you're making help worse you're really
doing something wrong."*

### R8. *(was P14)* Does it move, retarget or decide on its own, invisibly?
A primitive never lies (`move` to X ends in X, or every onward step is
itself a true move). Selection happens only among things that are truly
alike: ask when the choices differ in a way the world cares about. There
is no "main" or default unless the author can see the reason for it.
Delay is never a cost outside a budgeted clock (combat's beats). *Evidence:*
`move(item, body)` silently became `move(item, bag)`; "fridge then freezer"
as an invented main chamber; "closed is never a tier" erasing authored
closures.

### R9. *(was P15)* Is this fork really a choice to impose, or an option the player can pass?
When a design lands on "should the verb do X or Y?", the answer is almost
never to pick one for the player. The command definition is expressive
enough to carry several intents: give the verb an **option** (`give … --lend`,
`--keep-title`) and impose **nothing**. The only question left for the owner
is **which behavior is the default** — ask that one, never "X or Y?".
*Evidence (the owner, 2026-11-28):* *"over and over again you give me these
choices where I don't even understand why you're forcing a choice in the
first place … USE COMMAND LINE OPTIONS!!! … the only thing you could ask me
about is what should be the default."* (The tropes plan asked whether `give`
should pass title; the answer is an option.)

---


### R10. What does the law already say about every institution this build touches?

Before the surface is written, read the law for each institution, office or body the build touches — the law pack's
instruments, merged **and in flight** — and list in the requirements every note it marks **owed to the code**
(`state: uncodified`, "owed to the code"). Each is either built here or named as a non-goal with its destination.
*Evidence:* archive !799. The Offices Act and the Moderators' Guild charter, on the unmerged law branch, both said the
Guild Master and the Show Owner leave the office list and head their own bodies; the requirements did not read them,
the plan folded both into the Compact's list, and the vacancy rule made the Prime Minister carry the guild's duties —
caught in review.

### R11. Where was each number the premise rests on measured?

For every measured number a build exists to fix or rests its scope on (a latency, a rate, a size, a cost), say
**where it was measured** and whether that is where the product runs — the live box, a worktree world on the dev
machine, CI — and confirm it there first if it is not. A number from the wrong place is a premise, not a fact.
*Evidence:* data-capacity !817. The slate carried "~100 ms a round trip from the box to Atlas" and built a database
move on it; the drives that measured it ran on the dev machine, and W0 found the box and the cluster already in the
same region — the move was dropped ("drill, not move").

⭐ **And a target carries its shape.** A target set from a measurement (−60 % of round trips) names the shape it was
measured on (30 players, ~29 listeners a line), and the drive that checks it either runs that shape or states the
removable ceiling on its own. A share of a total depends on the shape; the cause (the operation gone, the write per
line, not per listener) does not, so prefer asserting the cause. *Evidence:* audience-writes !868. The target came
from the 30-player live bench, where the audience-sized operations were 74 % of round trips; the drive's 10-player
bench had them at 51 %, so −60 % was out of reach whatever the build did. The plan's W0 ceiling check caught it and
the owner moved the check to the cause.
### R12. When a rule says *the system makes sure of X*, who in the world would make sure of X?

Before a requirement makes the code enforce an outcome on people (*a stall never holds a frozen body*, *nobody may
camp the restroom*), ask who in real life sees to it — the premises' keeper with a key, the authorities called in,
the person themself choosing — and build their tools first; automate only what nobody in the world would do (lens 3b:
the economy has a hole shaped like that role). A rule the code enforces on its own is the hack, however general its
shape looks. *Evidence:* sanitation !918. Requirements decided *a dropped occupant walks out of the stall*; the build
made `Vacating`, a kernel protocol, to eject a netdead body. The owner, in review: *"whoever manages the premises
unlocks the door and either uses force or calls the authorities … it's the worst kind of hack because its dressed up
as a real pattern we should follow"* — deleted, and the keeper's key, the constabulary and the player's own on-drop
choice went to the bathroom slate.

### R13. Does a surface that lists the world read what anyone has posted, or only the one place that ships today?

For every page, card, board or summary that shows *the economy*, *the jobs*, *the offices*, *the calendar*, say what
it reads and what puts a thing on it. It should show whatever anyone has posted, in the posting's own terms, with no
line that names or assumes the one house, item or wage the launch content happens to have. Then describe it twice:
with nothing posted, and with fifty houses posting. ⚠ A thin launch world makes the special case look like the design.
*Evidence:* front page !927. Requirements drew *Play* as "Dave's Bar is buying supplies", read from the bar's own
board. The owner, at the first look: *"this page is supposed to be built for our economy not some bespoke thing based
on the very very small ammount of content we're launching the alpha with"* — three review rounds turned it into goods
and gigs from any house.

### R14. Does any rule here let the thing we are fixing live on under a new name?
Read every *will not change*, *stays as it is* and *goes here for now* in the requirements against the reason for the
build, and count what each one covers. A holding place, an exemption or a compatibility name that takes in a large share
of the problem is the problem, moved. Either the build does that part, or the owner is told the number before agreeing.
*Evidence:* pack folders !961. *"No address changes"* was written to keep the move safe, so 1,471 files on ground their
pack did not own went into a new folder called `elsewhere/`. The build was finished and at its sweep before the owner saw
it: putting things where they belong was the whole point. Emptying the folder moved 1,117 addresses and took a second audit.

## P — plan

### P1. Every new mixin, Api, class, hook, registry and document kind cites the ledger
For each: the R2 ledger row it reuses or generalizes, **or** the words
*genuinely new* and what was searched to establish it. A hook with one
implementer and an Api with one concept in it are not new substrate; they
are a method in the wrong place. *Evidence:* as R2; *"what else would
possibly go in it?"* (cleanliness); a hook needs more than one implementer
(!335); promote at the third consumer, never invent it.
⭐ **And when the build GENERALIZES something, is the specific one gone?**
A general substrate that leaves the old one's surface standing beside it is
two of the thing, not one. *Evidence:* navigation-server !595 built the one
subscription protocol and its `SubscriptionApi`, and left
`MqlSubscriptionApi` (own logic singleton, bespoke pokes — and a sibling
build added a third meanwhile) beside it —
*"now there's multiple subscription apis. we only need one for
everything"*. See [antipatterns.md § An Api per implementer of a
protocol](./antipatterns.md#an-api-per-implementer-of-a-protocol).
⭐ **A one-per-X family is not a precedent.** Before a new piece joins one, ask whether the family should be one
thing. *Evidence:* capital faucet !822 planned `CapitalApi` as "reuse the shape" of `ConsumerApi`/`ProducerApi` —
three heads over one concept (*"standing is standing"*); review folded all four into `StandingApi`. Missed because
the question was asked of the new piece, never of the siblings it copied (plan skill C2).
⭐ **When the plan finds what already does the job and turns it down, that is the owner's question before `/build`**: name
the shipped thing, say what the new one adds and what reusing it would cost, and ask. A paragraph arguing for the
divergence is not an answer. *Evidence:* inbox !946. The plan named the record layer, which already keeps every line a
player is sent, and argued itself into a `LogMixin` with a store of its own; the owner was asked only where to host it. In
review: *"whats the difference between LoggedMixin and just SensorMixin"*. The mixin went, and `log` reads the stored lines.

⭐ **A field, a type or a flag in a command definition is substrate too, and so is a new meaning for one that is there.**
Every view may state it from then on, so it is the owner's question before it is built, with its users counted: one user
is a method in the wrong place, and a second meaning is a new thing under an old name. An approved line of player syntax
does not approve the field that parses it. *Evidence:* food and drink !936. `measures:` was added to every definition so
that `season` could take *3 pinches of salt* (`3 salt` already worked), and `multiple`, a repeated option, was made to
mean a list of names on an argument. The plan listed neither; the owner found both in the file list at the end (*"you
created a new data type"*). One was cut, the other became a type with a name of its own, `object-list`.

### P2. Host placement: does every host on it *mean* it?
The shipped test — *a guard that re-narrows the host set means the host is
wrong* — catches guards. It does not catch the other form: **an honest
default that answers "no" on most hosts.** Ask instead: of everything that
composes this host, how many will ever answer yes? *Evidence:* river !464
(every pool answering "no current", every ship carrying a firebox; *"this
build kept widening a general base"*), paint (the outside on every
`Structure` — *"the Waponi Woo PEAK could be painted"*), ceramics (flaws on
`Tangible`; `dip` afforded on every good), scan-sweep (`SiteMixin` on every
location).

⭐ **And its mirror: a value IDENTICAL on every host.** Hold everything
else fixed and vary the host — if the value never changes, it is a fact
about something else, copied onto each one. *Evidence:* navigation-server
(`flee` on every way's verdict — a fight is the viewer's, not the way's;
*"why is this a property of the exit?"*). See
[antipatterns.md § A fact about one thing, stamped onto everything it
touches](./antipatterns.md).

⚠ **Authored DATA is not a capability.** The quiet-no test is for something that *answers* — a
capability, a verdict, an affordance. A field an author writes, empty until someone writes it, belongs
on the host whose sentence it fits even when most rows leave it empty; inventing a new mixin to hold it
on the few that use it today is P1 failing (a new thing doing an old host's job). *Evidence:* images
!903 — the plan rejected a portrait's marks on `Visible` because the field would be empty on most rows,
and built `PortrayedMixin` on `Cast`/`KeptAnimal`; the owner: *"why do we need a new mixin dont we
already have Visible?"* — folded into `Visible` (the marks) and `Creature` (who is drawn as itself).

⛔ **An accepted "no" is the owner's to accept, never the plan's.** A plan that
names the quiet-no risk and writes *"accepted"* has answered P2 by asserting
it. Put it on the `/plan` once-over's list of what needs the owner's eye, with
the share of hosts that answers yes. *Evidence:* moderation go-live !755 put
`moderationGrants()` on `EmployedMixin` — every Character, two seats ever
answering yes — with *"quiet-no risk accepted"* in its host table; the owner:
*"moderationGrants() on Employed is a little weird. how many jobs do you expect
to grant moderation?"* The read moved to `ModerationLogic`.

⛔⛔ **A P2 flag the owner has not answered blocks `/build`** (2026-12-07). Writing
*"for the owner's eye, not accepted"* in the host table is not an answer: the
once-over must put the question to the owner, and the build does not start until
they rule. ⭐ **And when the capability is opt-in — an app you install, a tool
you carry, a seat you hold — its state lives on THAT object, never the body.** A
person who never opts in must hold nothing of it: no field, no method, no
predicate answering "no". The body never names one app; it tells its line
something happened and the line's apps hear it. *Evidence:* broadcast !791 put
`BroadcastMixin` + `BroadcastRecordMixin` on every Avatar (~40 members, twelve
fields) for one streamer; the plan flagged it "for the owner's eye, not
accepted" and the build ran anyway. The owner, in review: *"I hate that we keep
piling mixins onto avatar for basically one player: me"* — then, after the move
left `rearmRodney()` in `PrimaryAvatar`: *"why avatar should have anything to do
with rodney"*. The stream moved onto the per-person Rodney app, and the line
raises generic app hooks.

⭐ **Answer with a count, for every new mixin** (2026-12-28). Beside each new mixin in the plan's *Surface, by kind*,
write three things: how many classes or rows compose it, how many of those will ever use it, and the nearest existing
mixin with the reason the two cannot be one. *"It fits the host"* is an argument, not an answer. *Evidence:* wearables
!933 put `HoovedMixin` on every creature for the few that have hooves, and gave timers and alarms a mixin each; the
owner: *"wow so many new mixins … do they all earn their keep?"* Hooves folded into `FootingMixin`, timers and alarms
into one `RemindingMixin`.

### P3. Refuse, skip or throw — never silent
For every path that can fail: the world says no → a refusal; a read finds
nothing → a skip; code asked the impossible → a typed throw, checked first.
No swallowed error, no quiet default. *Evidence:* ceramics (*"maybe we should
actually have a policy instead of giving up and telling no one"*; *"no quiet
losses"*), storage (the applier silently dropped fields), rubber (`wear` was
dead), river (`hailRangeM?.()` always fell back to 100).

### P4. No duck typing across packs
A pack imports only the packs it declares; anything else is a kernel
protocol. `?.()` on a name nobody defines, or a structural cast, is the
defect. *Evidence:* river W16 (~50 sites; *"I hate hate hate duck typing"*),
ceramics, !335.

### P5. The mixin decides; the controller is dumb
One decision, in one place, on the model. A controller that gates what the
mixin also gates, or decides what the mixin should, is two places to be
wrong. *Evidence:* climate, cleanliness (*"never gonna be able to find this
stuff"*), ceramics (`DipController` deciding).

### P6. Persistence is chosen per piece of content
Staged or live is a row's choice, with a named purpose; no class persists
everything it hosts. An identity key must survive a restart; a bare `Map`
field is not persistent. *Evidence:* cover (`PersistentLocation` copied from
Hinkley rows), paint (`persistsWhenStaged`), scan-sweep (`container:`).

⭐ **For every new persisted field, say four things** (power-utility, 2026-12): **which collection** it lands in;
**that collection's reset rule** (`reset:` in `packages/server/src/schema/<collection>.yaml` — kept or wiped); **whether it depends on a collection
with a different rule** (state in a kept collection that mirrors or owes against a wiped one goes stale the first
night); and **the share of rows it is empty on** (a field written as `''` on every row for one kind's sake is noise
— derive it, or store it only where it exists). *Evidence:* MR !773 shipped a payee memo on every ledger leg, a
contract `memo` duplicating `origin`, and an arrears flag and a carried credit in `power-ledger` documents (kept)
that mirrored `contracts` and `bank_ledger` (wiped); the owner caught it in review (*"I wanna make sure we're not
just putting noise in the db or mixing data concerns"*).

### P7. Load on use — never search, never boot
Follow authored references; a question that needs a reverse search means
the reference points the wrong way. A roster nothing warms is fixed by
loading on use, not by a boot entry. *Evidence:* the scan sweep cut boot
entries 128 → 83.

### P8. → moved to **R6** (2026-11-30)

A product question — what a person types, reads or sees happen — so it is asked at requirements, not here
([process-profile](./process-profile.md)). The planner holds the boundary instead: P16.

### P9. → moved to **R7** (2026-11-30)

A product question — what a person types, reads or sees happen — so it is asked at requirements, not here
([process-profile](./process-profile.md)). The planner holds the boundary instead: P16.

### P10. Is new metadata a Document?
A vocabulary or table that nothing writes and that is read by name or path
is a **document** with a value class over it (`Placement` is the precedent),
never a new `Idea` class with rows. *Evidence:* `Form` shipped as a
`SingletonMixin(Idea)` with five rows, right after the documents build had
converted that pattern away. It cost a `lint:boundary-roles` rise and a
load-on-use workaround. *Gated by `lint:data-ideas`*: a census of the `Idea`
classes whose bodies are data only (fields, accessors, pure computation — no
hook, Api call, await or timer); a new one fails, and each one counted today
is a candidate for a document conversion.

### P11. Does any caller branch on what the destination is, to decide how to call a primitive?
`if (isX(dest)) dest.special(item) else Api.primitive(item, dest)` means the
primitive is incomplete. The destination decides, *inside* the primitive
(`arrivalFor` in `move`). A caller never needs a rolodex of interfaces to
stage a state. *Evidence:* the `isCarrying ? receive/directMove : move` port
idiom at ~70 sites, then again at 14; `lint:carry-moves` now holds it at 0.

### P12. Is this a new name for something an existing call already does?
No synonyms for a primitive (`deliver`, `receive*`, `directMove`,
`routeMove`). One call, and its behavior honestly decided by who owns it. If
the only difference is "it can refuse", that is not a new verb. *Evidence:*
four synonyms for `move` were proposed and withdrawn in one review.

### P13. Does the concept belong on the mixin whose doc says what it is?
⭐ **`Avatar` is the last place to look, never the first** (paths !905, owner: *"getHomePath is also something
that only applies to authors"*). Every player composes the shell mixins, so a member that only players have still has
a concept: authoring, home and workspace go on `AuthorMixin`/`WorkspaceMixin`; what only a connection can mean goes on
`HasInteractive`; a state of the body or the person goes on `Character`/`Creature`. *"Only players have it"* says who
carries it, not what it is.
Read the host mixin's header sentence. If the new members aren't about that
sentence, they go elsewhere. A census split (`lint:mixin-clusters`) is
evidence of two concepts in one mixin, not a ceiling to raise. *Evidence:*
geometry added to `Tangible` (*"made of materials"*), then moved to
`Containable`, where the clusters gate split it, and finally to
`ShapedMixin`. Also a 35-member `Carrying` that answered every adjacent
mixin's question.
⭐ **A precedent on the wrong host is not a reason to add to it.** Check the
header sentence, never the neighbors: master's `SoulMixin` already held
`introduceSelf`, so the species build put `introduceOther`, the channel
introduction and `point` beside it — and the owner moved all of it to
`AcquaintanceMixin` in review (*"Soul is emotes only"*, !889). ⭐ And the same
test for a method on the ROOT class: a member added to `Stuff` answers for
every item in the game, so P2's honest-default test applies — `Stuff.rungFor`
answered `null` on every chair and coin and moved to `OrganismMixin` (*"do you
really intend to put this logic on every item in the game?"*, !889).
⭐ **A helper only one command calls is that command's private method**, however general it sounds. *Evidence:*
`wordsNaming`, what a reader would type to name a thing, was put on `CommandGiver` for `read` alone (*"um, just put it in
read get it out of command giver"*, !945).

### P14. → moved to **R8** (2026-11-30)

A product question — what a person types, reads or sees happen — so it is asked at requirements, not here
([process-profile](./process-profile.md)). The planner holds the boundary instead: P16.

### P15. → moved to **R9** (2026-11-30)

A product question — what a person types, reads or sees happen — so it is asked at requirements, not here
([process-profile](./process-profile.md)). The planner holds the boundary instead: P16.

### P16. Does the plan introduce anything a person perceives that the requirements' surface does not list?

List every perceivable thing the plan adds — a command, an option, an output line, a name, a setting, a default,
something that happens on its own — and diff it against the requirements' **surface** (R6–R9 and the command sheet).
**Anything not there is a product gap: return it to the owner; never decide it.** A plan has no *For the owner*
section of product choices. *Evidence:* ~15 builds' plans carried "owner calls" — the planner had found product forks
([process-profile](./process-profile.md), class 1).

### P17. Does each new event or broadcast have a narrower audience than every listener?

A global event (`EventApi.emit`) reaches whoever subscribes, and a send to every connection reaches everyone. For each
new one, name **who listens** and **who could hold the thing it is about**. If a narrower audience exists (the frame's
holders, a channel's tuned viewers, a room's occupants, the object itself as a witness), deliver to that. An event is
earned only at a real boundary (the mudlib telling `backend/`), and then it is OWNED by what produced the thing and
scoped as the thing was. *Evidence:* moderation go-live !755 emitted `Events.LineRetracted` for game lines overlays
never showed, sent the swap to every connected screen, and had moderation emit what the relay owned; the owner: *"a
lot of times you reach for global events when something more local would work."* Earlier: the NPC-behavior build's
*witness pattern over global events*.
⭐ **Justifying the boundary is not the answer; finding the existing channel is.** Before a new event, look for one
already scoped to the listener (an event keyed to its target, as `StreamShowChanged` is keyed to one streamer) or a
call on the one object whose state moved, and route through it. *Evidence:* court !774's plan justified three new
events as "the mud→backend boundary"; two were removed in review because the court and the poll could ask the host's
body to re-publish its show over the existing per-streamer event (*"anytime you add global events I question it"*).

### P18. Is a value deleted for "equaling the code's default" really the default, or the row's own fact?

A refactor that deletes a content line because the class initializer has the same value assumes the initializer is
the source and the row the copy. Often it is the reverse: the class default was copied FROM the reference row. Check
each kind before deleting: a **non-zero number** is usually a calibration the row owns (a strain's genetics, a deposit's
water table, a zone's cell size); a **template path** is an edge the content graph must see; a **cast placeholder**
(`'kg' as U`) is not a default at all; and a value a **constructor or `onCreate` sets** is not the initializer's.
Deleting any of them ties the row to code that may later change, silently. *Evidence:* agent-rows !757 first derived
defaults from every literal initializer and cut the valley-gold silkworm's `meanShellMg`, Ferrow's `waterTable: -45`,
the `kg` marshaller row's `unit` and a trap kit's `trapTemplate` — found by the tests that read them and the finalize
audit; `lint:row-repeats` now excludes all four kinds.

### P19. When a new piece copies a precedent's shape, does the precedent's reason for that shape hold here?

Copying the nearest pattern is right (consistency beats cleverness), but a shape was chosen for a reason, and a
copy without the reason can be a split that buys nothing. For each piece shaped "like X", name the reason X has that
shape and show it holds here; if it doesn't, the copy is an extra object, a pointer field and a lookup. *Evidence:* the
Exchange build !742 copied the TPA's split into a `Business` plus a works object. The TPA's nodes really are separate
things placed in the world; the Exchange's works were its own state, so the works object held one field pointing back
at the Business, and review merged them. The owner: *"why not just one object for all of it?"*

### P20. When a value moves off a row (onto a class default or a kind), what queries rows for it?

A class default is invisible to anything that queries **rows** by a data field, and an abstract kind that states the
field is **visible** to it. So moving a value up can break a reader that never touches the class: it either loses every
row, or starts finding a row that may not be cloned. Before moving a field to a class initializer or a kind, grep for
row-level queries of it (`Template.findWhereDataHas('<field>')`, a template scan in a gate) and make each one resolve
`extends:` and skip `abstract: true` rows. *Evidence:* thing-rows !776. W8 moved the wands' `censusKey` onto the
`Wand` class, `--fix` cut the row lines as dead, and the spawn query lost the wands (`rows:diff --fold-defaults`
folded the default in and hid it; `lint:reachability` caught it). Moved onto the abstract wand kind instead, the query
found the kind too, and cloning it threw and stopped that region's spawn sweep (found by the `/finalize` audit).

### P21. Does one class gain a cluster of members for one concern?

A concern with its own state, its own clock and its own rules is a **mixin**, even when it has one host. "No new mixin"
is not a saving when the alternative hides a subsystem inside a composition class. P13 doesn't catch this: every
member passes the host's sentence ("a living body"), and only the cluster says it is a subsystem. Count it: if a wave
puts a dozen-plus members and a persisted field or two for one concern onto `Creature`, `Character`, `NPC` or any
class that is mostly a stack of mixins, plan the mixin. `ThermalRegulationMixin` is the shape. *Evidence:* organism
sleep !768. The plan put about 500 lines of sleep regulation (22 members and 2 persisted fields: integration, the rule,
bouts, bedding down, an alarm) on `Creature` and listed "no new mixin" as a virtue. The owner, in review: *"we try to
put complexity in mixins so whats going on"*. It moved to `SleepRegulationMixin` as a pure move.

### P22. Does anything here keep old stored data loadable after a rename, move or retirement?

Pre-alpha keeps **no legacy shims**: no alias table from an old class path to a new one, no read-back of a retired field
name, no migration code. A rename just renames, and stale stored data is cleared by a **data reset**, not by code.
`holder_snapshots` wipes nightly. Check the collection's `reset:` in `packages/server/src/schema/<collection>.yaml`
before claiming a wipe: `content` is `keep`, so a stale `content` row is cleared by **resetting `content` at deploy**,
noted on the MR. *Evidence:* idea-rows !785. The plan made `RETIRED_CLASS_PATHS` (old → new zone class paths in the
class resolver) "genuinely new" substrate, and the build built it. The owner, in review: *"it's a pre-alpha app what why
do we have any legacy code"*. It was deleted. The `/finalize` audit then found that the deletion's own reasoning
("wiped nightly") was false for `content`, and the owner ruled a content reset at deploy.

### P23. When a rule exempts a subtree, can whoever holds an ancestor change the rule above it?

A carve-out that protects a subtree (a home is its member's alone, a venue's `records/`, a sealed branch) holds only if
nothing above it can re-govern it. List who holds each **ancestor** of the protected subtree, then ask two things.
Can that holder set the rule at the ancestor, so it inherits down? Can a setting filed at the ancestor govern the
subtree anyway, through inheritance, an allow list or a stale row? Both must answer no, at the setter and again at the
read. *Evidence:* privacy-holes !792. The plan made a home "its member's alone": the `/home` root's holder (the
executive) reads nothing inside one. But `title readers /home public` was accepted, and the nearest setting above
`/home/<key>` opened every home that had none of its own. Found only by the `/finalize` audit, after a green build.

### P24. Is a new write path the narrowest write that does the job?

For every new way to write stored state, especially one that writes a record whose host is not loaded, name three
things. **What it changes:** one entry, not a whole field or map. **When it reads what it changes:** inside the same
write queue as every other writer of that record. **Who may call it, and on whose record:** a `where` clause tied to
the caller's own scope, not a mixin gate alone. A general door (`storeField(scope, mixin, field, value)`) is the
wrong shape even with one caller. Its gate admits every class that composes the mixin, and its arguments are free.
*Evidence:* mind !790. The plan approved `PersistableApi.storeField` as `storedField`'s "write twin". The `/finalize`
audit found that any mind body could write any field of any player's record. It also replaced the whole `reserves` map
from a read outside the queue, so a concurrent save could be overwritten with stale values. It became
`storeReserveLevel`: one entry's level, changed inside the queue, callable only by a shade on its own person's
equanimity.
⭐ *Again:* MCP !886. The plan said the token's *last used* stamp changes one field inside the write funnel; the build
read the record and rewrote its whole data, outside any queue. A stamp racing a revocation could write the record back
without `revokedAt`, and the token worked again. **A stamp that rewrites the whole record can undo a concurrent write —
stamp one field, or serialize every writer of that record.**

### P25. Is the build adding an entry to a code table of things a person, a body or a law creates in the world?

A table in code — a constant array of offices, institutions, seats, a closed list of who may hold what — makes the pen
for creating one of those things the kernel's, whoever the world says creates them. If a law creates it, a body
founds it or a person authors it, it is **content rows**: one row per thing, each citing where it comes from (the
provision, the charter, the author), read on use through one door. A table is right only for a vocabulary the engine
itself defines (a `BoundaryRole`, a branch of the tree). And a row about a body the polity does not run (a private
guild, a company) belongs with that body, not in the polity's list. *Evidence:* archive !799. The plan extended
`OFFICE_APPARATUS` with the Archivist because it was "authored code already"; the owner: *"that's exactly the kind of
centralized list we hate."* Offices became `office` rows citing the law that creates each, and the Guild Master and the
Show Owner left the Compact's list for their own bodies.

⭐ **And answer it with a real second instance, not an argument.** Name one other thing that would use this (a guild
beside the Compact, a second city beside Terminus) and show it needs no code: only rows. *"It is the engine's own
vocabulary"* is the excuse to test, not the answer. *Evidence:* floor !857. The plan kept the Compact's three houses
in a code table (`HOUSES`) and called them "the engine's own vocabulary"; at review the owner asked what a guild that
runs its own government would get from it — nothing — and the legislature was rebuilt as bodies, documents at paths
that declare their houses as data (a day of rework).

⭐ **The same mistake without a table: a general class that names one feature's subject.** If the law, the ledger or
any class many features share has to learn a feature's own word to work, the feature should **declare** it and the
general class only store it. The test: could a pack add the next one with no kernel change? *Evidence:* wearables !933
wrote footwear into `Law.ts`; the owner: *"just editing a singular Law.ts for footwear probably is wrong in the long
term."* Whatever judges a house rule now declares a `NormSubject`, and the law does not know what a shoe is.

### P26. When a build moves files, does the plan list the tests that build those paths from pieces?

A move's proof greps every old path as a whole literal. A test that builds the path from pieces cannot be found that
way: `join(root, "thing", "crop", "flax-sheaf.yaml")`, a category prefix plus a verb, a flat `readdir` of a folder that
later splits. So the plan's citer census lists **two** sets: the literal citers, and the tests that compose a path under
a folder the build moves (grep for the folder's segment names, not the full path). Each gets read through the shared
reader or a catalogue lookup by word, or is rewritten in the wave that moves its folder. *Evidence:* row-folders !802.
Every move wave broke such tests, about 60 files in all, and they surfaced only in `test:near` and the final suite
(3 packages red). The census-and-ratchet lint for them is #234.

### P27. For an input from outside (a payment, a platform event, a webhook), where does integration end and our own bookkeeping begin?

Integration — which channel it came on, what the platform's money and fees are, how to word it — belongs to the
intake that reads the outside service. Bookkeeping — what the thing earns or changes in the world — belongs to the
subsystem that keeps the record, and it should receive an already-valued, platform-neutral input. A subsystem that
prices a platform's money or knows a platform's products is integration on the wrong host. *Evidence:* capital faucet
!822 valued gifts inside the standing code; the owner: *"if it's a lot of wiring for donos and stream events then it's
not about capital at all, it's about backend integration with payment systems"* — the valuation moved to the stream
intake, which hands `StandingApi.recordGift` a valued gift.

### P28. When a rule narrows how a state is reached, what else produces that state?
*"Dying only while X"*, *"fails only when Y"*: a rule that adds a condition to a
state lists **every producer** of the state, not only the one the build is
about, and says what each producer does now. The plan's consumer census asks
who *reads* a mechanism; this asks who *makes* the state. *Evidence:* one-clock
!881 made bleeding out need a bleeding wound; a burn's weep also drains blood,
and a body wept to empty could no longer die. Only the /finalize audit found it.

### P29. When a substrate becomes something anyone with the pen can author, what can it reach that was the Compact's?

Making a thing data — a document a player may write at a path they hold — hands its whole reach to every titleholder.
List everything it touches that only the Compact's own rows reached before: offices and their seating, the realm's
broadcasts (the crawl, world-wide events), the law tree, standing, money. Fence each one in the act that uses it (the
office names the body that fills it; only the Compact's bodies speak on the crawl; a body enacts only into its own
laws), and re-check it **at the act**, not only when the document is saved. And every field the act reads from a
document the actor can edit (a draft, their own declaration) is re-checked at the act — never trusted because it was
valid when written. *Evidence:* floor !857, the `/finalize` audit. Once a body was a document anyone could write in
their home, a home-made body could seat itself into the Speaker's office, send forged lines to the stream's crawl and
fire the world-wide office event; and a bill's `amends`, read from the author's editable draft, leaked any private
document through the diff and could record an enactment that never landed.
⭐ **Fence every door that can REPLACE the record, not only the doors that create or delete it** (paths !905, the
`/finalize` audit). The kept transport fenced filing and deleting to each kind's keeper, and a plain `save` over the
same path still replaced a kept hire, bill or local law, because the save checked only the kind it was writing. A
court document anyone could save let an accused file their own case into it. List the write doors: create, save,
overwrite, move, delete.

### P30. Is anything meant for one connection sent to the body instead?

A body may have several connections at once: two browser tabs, a game tab and an agent's MCP connection. A line sent
to the body goes to every one of them. Anything meant only for the connection that asked — a secret shown once, a
one-time code, a reply that must not reach an agent — is sent to that connection (the command context's interactive),
never to the body, and never to a connection an access token opened. *Evidence:* MCP !886. `token issue` told its
secret to the body, so an agent's open MCP connection received the new token's secret, and `run` would hand it to the
model: a `read`-only token could watch a broader token being minted. The `/finalize` audit found it; the plan had
tagged the line `record:never`, which keeps it out of the record layer and nowhere else.

### P31. A field that names a person — caption or attribution?

Any field that records who did something must say which it is. **A caption** is words a label prints
(*Bobalu Smallberries, Prime Minister*): display only, safe to keep as words. **Attribution** is the
account an act is credited to, and it lives where accounts are kept — the authorship ledger (or the
record keyed by `getIdentityPath()`), never a name, which is not unique. ⛔ And never store an identity
nothing reads: it looks like attribution, so a later reader trusts it over the real record. Shipped
content cannot name a player at all (a player id exists only on the box that made the character).
*Evidence:* images !903 — an image record kept its commissioner and each hanging's approver by name, then
by an identity path no code read; the owner: *"if you need to reference an actual player then you need
to use the player id"* … *"what is this field supposed to be doing for us?"* — it became a caption, and
attribution stayed with the authoring event.

### P32. What does a restart lose?

A build that restarts, reloads or replaces the running server lists **everything held only in process
memory** — login sessions, timers, caches, queues, registries filled at boot — and says, for each, what
survives and how a person meets the loss. *Evidence:* live ops !904 — the whole reboot procedure was
built, driven 21/21, and only the browser walk found that a reboot signed every player out:
`express-session` kept sessions in memory, and the wire drive's sessions logged in again by themselves.

### P33. Is a private record written private?

Readers are set in the **same write** that creates the record, never in a second step after it. In between, the record
inherits its folder's readers, which may be public, and if the second step throws it stays readable for good.
*Evidence:* paths !905, the `/finalize` audit. Court cases, hires and members-only gigs were filed and then made
private, so each one was readable by anyone for a moment, accused or applicant name included. The kept transport now
takes the readers and sets them inside the folder's write turn.

⭐ **The interface-shape test** (the owner, sweep-2, 2026-12-24): *"the interface has 11 methods that go together and 1
that obviously does not … or 6 methods for one thing and 6 for another."* Say the class's header sentence, then list
what the new member reads and changes **on this object**. Nothing? Then it is not this object's, however convenient it
was to reach. `lint:mixin-clusters` asks it of every class now, one line each in `cohesion-baseline.txt`.

⛔ **Four ways a concept lands on the wrong class** (the platform-shape audits; each shipped many times):

1. **Code goes where the clock is.** A beat, a sweep or a reconcile already runs on some class, so the next thing that
   needs time is added there. The clock is a service (`ScheduleApi`, `reconcile<X>`); the thing that changes is the owner.
2. **Trade physics on a kernel mixin.** One trade's rule is written into the general matter or vessel mixin, naming its
   tag or its path, and a second pack wanting it needs a kernel edit. A capability of the material, or a mixin of the
   pack's, says it (`lint:kernel-content`).
3. **A branch on the host's kind instead of a hook.** `if (isMold(this))` inside the general mixin. The host answers
   by overriding, or its own mixin answers a hook with an honest default (`lint:host-branches`).
4. **A subsystem with no Logic of its own lands in its neighbor.** Combat's or crafting's logic grows a second subject
   because that one had a file. A second subject is a second home: say so in the plan's host table, and carve it.

### P34. Whose state changes when this answer changes, and does the method live there?

The owner of a read is the object whose state changes when the answer changes — not whoever holds the table, and
not the Api tier because it is the cheapest legal home. *Evidence:* the gate-dodge audit (2026-12-23) found 19 of
the 25 worst candidates on master met a gate's letter and defeated its reason; `lint:whole-table`'s old fix text
(*"if the owner has no such read, ADD ONE"*) sent agents to the table's holder, so a forum's followers became
`PlayerApi.followersOf`, a walk over every live avatar. See [antipatterns/api.md § An Api May Not Hand Back Its
Table](./antipatterns/api.md#an-api-may-not-hand-back-its-table).
⭐ The same question places **state and turns**, not only reads: logic after logic grew its own queue to put writes to one
record in order, and a logic is rebuilt on reload, so two queues could stand at once. The record's turn is the
record's (`Document.amend`), and the turn of a path that several records lie under is the store's (`DocumentApi.keptTurns`).

### P35. What event keeps this read current?

Name it: a connection or presence event, a subscribe/unsubscribe, the write that changes the relation. A narrow read
with no such event is a scan behind a new name. *Evidence:* the same audit — the right fix for the followers was a
follower record written at `follow` and removed at `unfollow`.
⭐ Name every writer, not only the obvious one: a tracker is only as current as the writer nobody listed. `lint:set-scans` checks that each writer of a field a derived tracker reads reports itself (`TrackedApi.touch`).

### P36. Does each call cost in proportion to the answer, or to the world?

A read whose cost grows with every live object, row or avatar while its answer is a handful is still the scan the
gate forbids, whatever it is called and wherever it sits. *Evidence:* the same audit — scans the regexes cannot see
(`for…of` over `all*`, `connectedAvatars`, `findAll()`, `find({})`) and loops moved behind a new Api name.
⭐ When the word typed already names the record, read that record: `group soul` listed every committee to find the one at
`/compact/committees/soul` (sweep-2 W11). And ask it of the reader's own copy too: a walk of one person's forty things
on every line they type is still forty.

### P37. For anything a premises or its holder says, did you check house rules and the title claim first?

What a place's operator expects (an upkeep standard, staff washing, quiet hours) is a **house rule** — a provision in
the holder's `law` document — and what a premises *has or cites* (where its water comes from, where its waste goes,
where you go to relieve yourself) is a fact on its **parcel claim**, inherited down the parent parcels. Neither is a
new field on `Location`, `SpatialZone` or `Exit`. The reuse ledger misses this because it searches by subsystem name:
search **law** and **parcel** for the concept's words too. *Evidence:* sanitation !918. Norms and the restroom answer
were authored on every place, zone and exit (P2, twice in one build); review moved norms to house rules (`norm:`,
`enforcement: norm`) and amenities to the claim (`amenities:` / `amenitiesAt:`, `ParcelApi.amenityOf`).

### P38. When a row names somebody else's thing, who holds it, and where are they asked?

A row's fields are typed by whoever wrote the row. For every new or widened field that names a **path, group, account,
person or amount**, say in the plan's *Fields* table: who may write such a row, who holds the thing it names, and the
line of code that asks. "The row says so" is no answer. Three shapes that are: the thing must lie under the row's own
path; the row must be one a pack ships; the act asks the holder. Ask it of the **reads** as well as the writes, and of
every other door to the same record. *Evidence:* hotfix !939. Several fields were safe while only packs wrote rows, and
nobody asked again when players could write them too; the first fix closed the writes and left the read open.

### P39. For anything told to a person, what if they are not simply standing there, awake and in plain sight?

For every line, notice, card or stored entry the build sends or keeps for somebody, answer each case in the plan: **inside
a circle** · **the sender or the reader under a hood** · **asleep, dead or a shade** · **signed out, or dropped and inside
the window** · **connected only by an agent's token** · **on a second window** · **on the air**. Say what each person is told,
what is kept, and what it gives away. The **drive** covers each case that applies, with a real circle and a real hood: a
unit test that mocks `activeBodyFor` to null, or never veils anybody, proves nothing about them. *Evidence:* inbox !946. While
one person was in a circle, a live security alert reached nobody online; stored messages and replies named hooded senders.
The unit tests and the whole drive were green; two audits found them.

### P40. For a sweep that renames or moves many things: what becomes the same, and which tests are about the old form?
A mechanical change passes the compiler and still changes what the code does. Before running it, the plan lists:
- **what merges**: two names, keys or paths that are different today and equal afterwards. A script can compute it from the
  map. The compiler sees only two names in one scope; a table with the same key twice, a list that says a word twice, and an
  inner name that now hides an outer one pass in silence;
- **which tests are about the old form**: a test that a misspelling is refused, or that a similar word does not match. After
  the change it still passes, or fails, about nothing;
- **both ends of every contract** the script edits separately: a view's option key and its `field:`, a setting key and its
  row, a list of allowed paths and the files.

*Evidence:* the American spelling sweep (!957). Two constants, one in each spelling of *armor*, became one; a color table
listed `gray` twice; a door test whose point was refusing the misspelled key began offering the right one; `fire`'s option
key and its field were renamed differently, with every type check green; and a test that a longer word does not wake a
sleeper by name went on passing after the name inside it had changed.

⭐ **And search for the spellings the tool cannot see, before the suite does:** a path that is percent-encoded
(`%2Fstuff%2F…`) or escaped in a regular expression; a folder's name joined on in code (`join(PACK, 'src')`); a sorted
list whose order the new names change; a package file that says something the move made false. *Evidence:* pack folders
!961. The move tool rewrote every whole path and its own check for leftovers was clean; 13 tests still held the old
folder, address or order, and only the full suite found them, 94 minutes later. Eight of them read as if a pack's code
could import the database: the test put its file in the old folder, where the guard rightly does not look.

### P41. For anything an NPC picks up, uses or gives away, what if it belongs to a player?

A player can leave a thing of theirs anywhere they can walk. For every duty that takes up, uses, sells, clears or hands
out goods, say in the plan what it does with one that is somebody's: leave it, use it, or see that it goes back. Then
follow the title into what is **made** of it, because a dish takes its owner from its ingredients. And read the duties of
one NPC, and of one place, **against each other**: what one sets out, another may tidy away. A test hands each duty a
player's thing. *Evidence:* food and drink !936. Of a player's tomatoes Stew baked that player's pizza. His cook's duty set
it out in the lounge, his cleaner's duty took it for lost property, and he brought it back, announcing it each time, for
ever. An audit had already stopped him giving away a pizza a player left in his kitchen, and nobody asked about the
ingredients; the drive met it by accident, on the last morning.

## B — build

### B1. Did this wave add substrate the plan's ledger does not list?
If so, it is not a stop: fold it into what already does the job, or
re-plan the wave in place with a P1 line saying why it is genuinely new.
And re-check the host table whenever a wave adds a mixin.
⭐ **Before adding a queue, a cache, an index or a lock, ask whether one owner for that need already exists**: the tracked
layer (`TrackedApi`), the record's own turn (`Document.amend`), a kept path's turns (`DocumentApi.keptTurns`), an index the
schema doc declares. *Evidence:* sweep-2 W11 found three new write queues on logic singletons, merged from master. Two
were a need an owner already had or should have had (a record's turn, a home's), and the third took the place of a board's
queue the store could keep.

### B2. Can every drive checkpoint fail?
Before trusting a green drive, make each checkpoint fail once on purpose. A
helper blind to a failure kind passes everything. *Evidence:* taps (15/15
false for three rounds), cleanliness (a prompt id read wrong for 19 runs),
climate (blind to a locomotion refusal), cover (a refused `eval` answered
ok), sugar (the glowcap hid a dark room).

⭐ **And is every required step really driven, by a test that types its command?** When a step is mapped to a drive
(this build's file or an older one), name the **test** that types the step's command and asserts its result, and read
that test — never map a step to a file by its subject. Every older drive the map relies on runs on this branch
**during the build**, not first at /finalize. *Evidence:* front page !927. Step 9 asked that `chat` post from a new
player's phone and was mapped to `aether-devices`, which only ever types `dm` and had never been run on the branch;
both came out in the last hour of /finalize, along with a step in that file that could not pass on master (#419).

⭐ **And does a refused staging command fail the step?** A setup command that was refused has set nothing up, and the step
goes on to test luck. See [testing.md § A staging command that was refused](./testing.md#a-staging-command-that-was-refused-fails-the-step).

### B3. Walk it in a browser — once, at code-complete, not first at /finalize
The wire drive proves the flow; the browser walk proves a person can use it.
It runs once, beside the blocking drive at code-complete — never per review
round — and /finalize verifies it ran.
The walk is `e2e/tests/<feature>-walk.spec.ts` (precedents: cordage, energy,
ground, paint). *Evidence:* the walk found what the wire drive missed in
eleven builds — maritime (*"swimming drowned you"*), river (8, walked only
when the owner asked at /finalize), ceramics (8), climate, cover, storage,
rubber, silk, sugar, cordage, underwater (*"we just wasted 4 hours"*).

### B4. Did a rename reach the content?
A renamed key, value or class is grepped across `packages/content` before
the wave commits; every recipe output that should compose `Crafted` does.
*Evidence:* ceramics (`fused` → `set` left 11 rows invalid), river
(`alternateNames` dead in 79 rows), paint (a mill output without `Crafted`).

### B5. Did an approved line ship word for word?

Every line in the requirements' transcript ships **exactly as written**. Changing one — dropping it,
merging it into another, or rewording it because the new words read better or say more — is a product
gap (P16), returned to the owner, never decided in the wave. ⚠ "Improving" an approved line does not
feel like inventing one, which is why it slips past the boundary. *Evidence:* live ops !904 — one wave
dropped `update`'s three approved summary lines as redundant, and a merge agent switched the version
line to the game's configured name; both were reverted to the approved words.

### B6. Did this wave add a Public read, or a read reachable without signing in?

For every Api static gated `Public` (stated or by fallback) and every route a guest or an anonymous visitor reaches,
name **what it returns to a reader who may not read it**. The answer must be decided at the server's gated funnel,
before anything leaves it — never trimmed later in a controller, a route or the client (owner ruling, cms 2026-12-21:
*"patch security holes to a level such that working around them is always flagrant"*). The plan checks the reads it
names; a read a wave adds mid-build is checked here. *Evidence:* cms !917 — the plan's table covered every planned
read, then W5 added `WikiApi.composersOf` as `Public` for the composers index; it returned every template row path,
players' `/home/<id>/…` rows included, to any script and, through the stub pages, to anonymous readers of the public
wiki. Only the `/finalize` audit found it.

⭐ **A door that trusts a command trusts every method of it.** `FromModule('…/ReadController')` admits any call made from
that class, and only `execute` is gated on a controller: a TypeScript `private` helper is Public at runtime, and any
authored code may call it. So for each door that names a command, list the command's methods that lead to it, or that
call one that does, and gate each `SelfOnly`. Test it by calling the **helpers** as foreign code while the right person is
acting, not only the door. *Evidence:* religion !945. The Books app answered only `books`, `read` and `chronicle`, while
their person was acting; five helpers in `read` and two in `chronicle` would have asked it for anybody. The first audit
and the drive both called the app's own doors and passed; the audit at `/finalize` read one step further.

### B7. Did this wave meet a gate's letter while defeating its reason?

Ask **P34–P36** of every read the wave added or moved to satisfy a gate, and read the gate's header for WHY before
meeting it. A loop behind a new name, an exemption-shaped reshape (`@quiet`, `@nothing`, a boolean return,
`@internal`) or a ceiling rise without the owner is the defect, however the count moved. A local name for `this`, a
cast, an `Impl` one call away and a list inside the gate's own script are the same dodge, and the gates read through
them since sweep-2; [lint-family § The sweep-2 gates](./lint-family.md) says what each one still cannot see. `/finalize`'s audit asks
the same.
⭐ **So is changing a method's arguments until the gate stops counting it.** Ask what the old argument tied together. *Evidence:*
inbox !946: `SecurityApi.atReceiver(receiver, …)` became `atReceiver(scope, …)` to pass `lint:object-verbs`. The receiver was what
tied the scope to the body, so a caller could then hand in any scope at all. The answer was the receiver back and one line on the
gate's list, quoting the owner.

### B8. Did a person look at every screen, with realistic content, before the MR opened?

The walk proves a screen **works**; it does not prove it **reads**. For client work, seed realistic content (several
people with full names, long and short bodies, every state the build adds), screenshot every state at a wide window,
a laptop and a phone, and judge each in writing as a first-time player: where does one item end and the next begin,
can I tell who is who, are controls big enough and grouped, is the type in proportion, does every unlabeled control
say what it does. Fix, re-screenshot, repeat. *Evidence:* forums !916 — the owner's first look found names that
explained nothing, unlabeled buttons, a wall of statutes in the list, dead space and posts that ran together; three
visual-pass rounds followed (*"you need to be running more posts with different bodies and click around … I dont
want to have to ditch back into claude design for this"*).

⭐ **Realistic means a running game, not a fresh one.** A reset world has nobody signed in, no office filled and
nothing posted, so blocks that hide when empty are simply missing. Before the owner looks: fill the seats the screen
names, post a notice, put orders and jobs on the boards — and show the fresh world as a second state, labeled.
*Evidence:* front page !927. The owner's first look was a freshly reset world: *"there's no mention of the acting PM
anywhere on this page … there's no release notes anywhere"*. Both blocks were built, and hidden.

### B9. Does the data sent with a line say more than the line does?

For every line that withholds something — *someone*, *something in the hold tongue*, a redacted or distant form — read
the whole frame that carries it, not only its text: the payload's `speaker`, `target` and `text`, and `meta`. A client
shows it, `recall` keeps it and an NPC's witness reads it, so whatever the line hides must be absent from the frame.
Test it by searching the delivered frame's JSON for the hidden id, name and words. *Evidence:* culture and language
!923 — a shout heard from the next room read *"someone shouts"* while its payload named the shouter; the words had
been stripped for language and the identity had not. The unit tests and the drive read the line and passed; the
finalize audit found it.
