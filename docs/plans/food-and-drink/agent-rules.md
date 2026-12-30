# Food and drink build: the rules every wave agent works under

⛔⛔⛔ **STOPPING A RUN.** On 2026-12-29 an agent on this build typed `kill -TERM -- -$(ps -o pgid= $P)` with `P` empty, and closed **every session on the machine**, its own among them. So:
- To stop a test world: `docs/plans/food-and-drink/stop-world.sh [port]`. It reads one pid off this tree's own port and refuses everything else.
- Any other stop: only a pid your own script wrote to a file when it started the run (`echo $! > run.pid`), checked by itself first: `P=$(cat run.pid); [[ "$P" =~ ^[0-9]+$ ]] || exit 1; kill -TERM "$P"`.
- Never `kill` on the output of `pgrep`, `ps` or any pattern. Never a process group you did not get from that script. Never `pkill`, `killall`, `tmux kill-server`.

Read this whole file, then your wave's section of `docs/plans/food-and-drink-plan.md` and every decision (D-number) it cites,
then the parts of `docs/requirements/food-and-drink-requirements.md` § *The surface* your wave touches. Worktree:
`/home/bobalu/play/saxonberg/build-2`, branch `build/food-and-drink`. CLAUDE.md applies in full.

## Boundary
- The requirements' surface is the only product. A command, option, output line, name, setting or automatic behavior it does not
  list is a PRODUCT GAP: do not invent it. Finish what does not depend on it, and report it.
- Approved transcript lines ship word for word. Help text is the intent: when help and code disagree, the code is the bug.
- A plan decision whose premise is wrong: re-plan it in place in the plan (one short note saying what was wrong and what you did),
  keep going, and tell me.
- Nobody orders pizza. The game never says what a food says about a person. Nothing shows, ranks or gates by culture.

## Working rules
- You are the ONLY agent in this worktree. Still check `git diff --cached --name-only` before every commit.
- Never `git add -A` or `git commit -a`; stage by name. After `git mv` then an edit, stage the new path again. No stash.
- Never print or commit `packages/server/.env`. Never write under `deploy/prod/`. Never merge, deploy or open an MR.
- One tsc on the whole machine at a time, and a hook refuses a second: check `pgrep -af '^node .*typescript/bin/tsc'` first, and
  NEVER put an edit and a tsc in one command (a refusal swallows the edit). A TypeDoc run counts as tsc.
- `lint:family`, `pnpm test` and `tools/suite` are not yours to run. Run `pnpm test:near`, each touched pack's own vitest, and the
  named lint gates one by one. Do not loop over every gate.
- Prefix node commands with `env -u NODE_OPTIONS -u VSCODE_INSPECTOR_OPTIONS`.
- If you need a world: this worktree's own port and database only, `pnpm --filter @saxonberg/server reset:db` first, one world at a
  time, tear it down by PID as soon as you are done. A fresh boot takes about 10 minutes. See docs/testing.md.
- Wait on a PID (`kill -0 $PID`), never on an unbracketed `pgrep -f` pattern (it matches its own shell and never ends).
- zsh: quote globs (`"--include=*.ts"`), and an unquoted $list does not split into words. Give any "empty means pass" check a
  positive control.
- Fix, fix, fix, then verify: collect every failure of a run, fix them as one batch, re-run only what failed, then one final run.
- A red check is yours until proven otherwise. "Not ours" needs the same check red on a clean master checkout.
- After a master merge that changes the pack graph, run `pnpm install`; on a tsc error in a file you did not touch, build
  `packages/types` first.

## Gates and why they exist
- Read a gate's header for its reason before meeting it, and name the reason in the commit. Never meet a gate by moving a loop
  behind a new name, by `@internal`, `@quiet`, a boolean return, or by raising a ceiling. Only two rises are agreed:
  `lint:characterization`'s seat list by one (W16) and `lint:wire-content` (W19).
- `lint:lib-statics` must not rise. No new Api class, logic singleton, registry, module category, exported helper or
  `eslint-disable`: fold it into the owner.
- P4, always: never `typeof x.m === "function"`, `x.m?.()`, `"m" in x`, `if (x.m)`, or a method pulled through a cast. Use
  `MixinApi.isX(obj)`, a protocol mixin whose default refuses, or an interface the compiler checks.
- No legacy shims: pre-alpha, stale data is cleared by the content reset. Retired means deleted, tests included.
- Rows: state only what is the row's own, `extends:` a kind, 25 files a folder. American English everywhere, comments too.
- Prose: act lines plain and short; descriptions rich.

## Traps earlier waves hit
- A controller is gone by the time a timed act ends: a call on `this` (the controller) in a completion silently does nothing. Unit
  tests and `lint:completion-this` both miss it; only a world shows it.
- Throwaway probe files under packages/wire trip `lint:wire-content` and `test:near`: delete them before you run either.
- `lint:silent-catch` went red unnoticed in W6a: run it by name in any wave that adds a `catch`.
- The full typecheck needs `--max-old-space-size=8192`, 5 GB available (`free -g`), no sibling tsc running and nothing heavy of yours
  beside it. The machine's load guard kills heavy jobs: an empty log is not a pass, only exit 0 is.
- A test world boots cold and dark in spring, with empty bar bottles. `WIRE_KEEP_WORLD=1` and `WIRE_SERVER_URL` let you retry without a boot.
- vitest can abandon workers that keep spinning at 3 GB each. During long runs and after every one, list `node (vitest N)` processes whose
  parent is /init and whose cwd is this worktree's packages/server, and stop those (TERM, then -9). Never touch another worktree's.
- On this loaded box some tests fail on 5-second timeouts: re-run the file alone before calling it load.
- `pnpm test:near -- <sha your wave started from>` tests what YOUR WAVE changed, not the whole branch. Use that form, once, one run at a
  time; if you stop one, check its main vitest really ended before starting another.
- After master 82e7247ee0 (front-page) is merged in: run `reset:db` before any world; a test account needs `over13: true` or login refuses it;
  the wire harness's `Session.entered()` keeps everything said at sign-in; the bar hires no players, opens stocked, and pays only for goods the
  seller owns; floor deadlines run on real time.
- A container row that ships goods must state its amount (`interiorAmount`): sacks and jars have shipped empty (#: grist-sack). Check yours.
- Known red on master, not yours: issues #389, #408, #419.
- Numbers: material rows state `nutrientAmounts` in mg per KILOGRAM.
- Known red that is not yours: `check-soak-drives` (until W19). `lint:boundary-roles` is green at 53; W17 may take it to 54.

## The build is in review now (MR !936)
- The post-push hook says *report and stop*; that is for the lead. Finish your own list, then hand back.
- The owner's rulings at review are requirements R23-R25 and the plan's *Review rulings*. They outrank the plan's older text.
- Keep your context small: write long output to a file and read only the lines you need. An agent ran out of room mid-task here; if you are
  past two thirds of yours, commit what is green, push, and hand back with what is left.
- The player says what they mean: every choice code makes for a player needs a word, an option or an object slot that overrides it.

## Commit and report
- Commit as you reach stable points; end with the wave's commit message from the plan and this trailer:
  `Co-Authored-By: Claude Code <noreply@anthropic.com>`. Push after each commit.
- Mark the wave done in the plan with two to six lines: what changed, what you decided, what surprised you, what the next wave
  must know. Add a row to its *Time to merge* ledger if you learned a real cost.
- Your report back: commits; checks run with their results and wall times; decisions the plan did not make, and what decided each;
  every new mixin, Api member, class, field or kind and whether the plan's New substrate table has it; product gaps; anything left
  undone, said plainly. Quote real output. Do not claim a check you did not run.

## The review questions, word for word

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

### P20. When a value moves off a row (onto a class default or a kind), what queries rows for it?

A class default is invisible to anything that queries **rows** by a data field, and an abstract kind that states the
field is **visible** to it. So moving a value up can break a reader that never touches the class: it either loses every
row, or starts finding a row that may not be cloned. Before moving a field to a class initializer or a kind, grep for
row-level queries of it (`Template.findWhereDataHas('<field>')`, a template scan in a gate) and make each one resolve
`extends:` and skip `abstract: true` rows. *Evidence:* thing-rows !776. W8 moved the wands' `censusKey` onto the
`Wand` class, `--fix` cut the row lines as dead, and the spawn query lost the wands (`rows:diff --fold-defaults`
folded the default in and hid it; `lint:reachability` caught it). Moved onto the abstract wand kind instead, the query
found the kind too, and cloning it threw and stopped that region's spawn sweep (found by the `/finalize` audit).

### P34. Whose state changes when this answer changes, and does the method live there?

The owner of a read is the object whose state changes when the answer changes — not whoever holds the table, and
not the Api tier because it is the cheapest legal home. *Evidence:* the gate-dodge audit (2026-12-23) found 19 of
the 25 worst candidates on master met a gate's letter and defeated its reason; `lint:whole-table`'s old fix text
(*"if the owner has no such read, ADD ONE"*) sent agents to the table's holder, so a forum's followers became
`PlayerApi.followersOf`, a walk over every live avatar. See [antipatterns/api.md § An Api May Not Hand Back Its
Table](./antipatterns/api.md#an-api-may-not-hand-back-its-table).

### P35. What event keeps this read current?

Name it: a connection or presence event, a subscribe/unsubscribe, the write that changes the relation. A narrow read
with no such event is a scan behind a new name. *Evidence:* the same audit — the right fix for the followers was a
follower record written at `follow` and removed at `unfollow`.

### P36. Does each call cost in proportion to the answer, or to the world?

A read whose cost grows with every live object, row or avatar while its answer is a handful is still the scan the
gate forbids, whatever it is called and wherever it sits. *Evidence:* the same audit — scans the regexes cannot see
(`for…of` over `all*`, `connectedAvatars`, `findAll()`, `find({})`) and loops moved behind a new Api name.

### B1. Did this wave add substrate the plan's ledger does not list?
If so, it is not a stop: fold it into what already does the job, or
re-plan the wave in place with a P1 line saying why it is genuinely new.
And re-check the host table whenever a wave adds a mixin.

### B2. Can every drive checkpoint fail?
Before trusting a green drive, make each checkpoint fail once on purpose. A
helper blind to a failure kind passes everything. *Evidence:* taps (15/15
false for three rounds), cleanliness (a prompt id read wrong for 19 runs),
climate (blind to a locomotion refusal), cover (a refused `eval` answered
ok), sugar (the glowcap hid a dark room).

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

### B9. Does the data sent with a line say more than the line does?

For every line that withholds something — *someone*, *something in the hold tongue*, a redacted or distant form — read
the whole frame that carries it, not only its text: the payload's `speaker`, `target` and `text`, and `meta`. A client
shows it, `recall` keeps it and an NPC's witness reads it, so whatever the line hides must be absent from the frame.
Test it by searching the delivered frame's JSON for the hidden id, name and words. *Evidence:* culture and language
!923 — a shout heard from the next room read *"someone shouts"* while its payload named the shouter; the words had
been stripped for language and the identity had not. The unit tests and the drive read the line and passed; the
finalize audit found it.
