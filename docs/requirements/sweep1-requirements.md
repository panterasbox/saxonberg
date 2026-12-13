# Sweep 1 — requirements (DRAFT for the owner's review)

> **DRAFT, 2026-12-13.** Docs only. Nothing here is agreed. The owner decides the scope. Evidence was re-checked
> against **origin/master `4c758d66ad`** (unchanged since both triages ran) and GitLab's open list this morning
> (**124 open**; #305–#313 are new).

**Kind:** refactor/sweep
**Leads from:** kernel. There is no new substrate, so no first consumer is owed. Every fix is proven by a drive
that already exists, or by a step added to one.

**Scope estimate:** about **62 issues in the build** across five clusters (P, A, B, C, E), plus **13 soak re-checks**
(F) run by the soak lane. That is **6 waves**, one verification cycle, and a blocking drive of about **24 steps** plus
**~25 named wire files** re-run on fresh local-Mongo worlds (a cold boot is ~4 min now, so about 3–4 hours of world
time with `dirtiesWorld` batching), Playwright's arrival, chargen and idea-rows walks, and **one** full suite at
code-complete. Packs touched: the platform pack, saxonberg-lounge, trade-hospitality, wire, e2e and tools. **A shared
mechanism changes:** the NPC brain gains a refusal back-off (#62), and every NPC runs it, so the plan owes a consumer
census for it.

**Recommended cut if that is too big (~58 issues, but 1½–2 days less work):** keep P, B, C and E whole. From A, keep
the cheap drive fixes. Send the three large items to sweep 2 or to the launch walk (go-live queue item 9): **#141**
(55 `me:i` sites), **#268's controller-liquidity baseline audit** (78 diffs, each audited), and **#190** (the harness
`signOut`). Also drop the two tooling extras, #287 and #301's census. The issue count barely moves; the time does.

One build, dozens of fixes, **led by performance**, because slowness taxes every other lane: every drive, walk, bench
and soak run pays for it. Seeds: build-4's 123-issue triage (12-13, re-checked), soak's sweep triage
(`.soak/sweep-triage.md`, 12-11) and the SWEEP POOL lines in `.soak/backlog.md`.

## What already exists

- **The boot is already mostly fixed.** `tools/mongo-local` (!876, ca388af5ff) cut a cold wire boot from **16m15s on
  Atlas to 4m13s** on local `mongo:7`, and the pack install from ~7½ min to 44 s (docs/testing.md § *Remeasured
  2026-12-12*). Two things are left:
  - The estuary **greywater shore readings**, five of them at **~22–40 s each** on every boot. !861 moves them into
    `test-fixtures`, so every wire boot still pays for them.
  - CPU spread thin across tsx loading (~30 s), call-security (~20 s) and field meta (~6 s). testing.md already calls
    that "its own build".
- **Audience-shaped writes** (!868) cut round trips by 52 % and growth by 48 %. The live bench (12-12) still saw an
  **8.4 s event-loop stall** (ops/bench/2026-12-12.md).
- **The security fix is written.** #263/#86/#87 is MR **!880** (`fix/chat-markup-passthrough`, 3 files): unverified,
  and **210 commits behind master**.
- **#311 is fixed on `build/alpha-places`** (03fefcb2d6). Master is still live with the crash.
- **#280's content half is on master** (!867: every bar seat names its station). The **lint** half is not.
- **Seven issues closed 12-13 with evidence:** #269 and #292 (fixed), #256, #246, #245 and #209 (duplicates), #63
  (stale).

**Therefore what is genuinely new here is:** no new verbs, places or systems. The build makes ~60 shipped behaviors
honest again, makes a slow world answer in time, and adds four gates so four of the bug classes cannot recur.

## Goals

- A loaded world answers a `look` in bounded time, and the fire soak's clamp and retort steps finish inside their
  timeouts.
- A cold wire boot spends no single step over a few seconds on a shore reading.
- Player-typed markup can never reach another player as markup (!880 lands).
- Logging in, out and back in, a guest leaving, and a restart never cost a player gear or a 500.
- The game's own words stop betraying it: *"From the across"*, a sack keyworded *bottle*, *"Owned by a human"* on your
  own good, an implant listed as carried.
- NPCs stop retrying a refused command every beat.
- Every drive named below is green, or red only for a reason filed as a new issue.
- Four bug classes are gated: mixin member-name collisions (#311), work after destruct (`[inert]`), a missing soak
  drive (#284), and `@internal` lib statics (#285).

## Non-goals

| out | destination |
|---|---|
| **Money:** #312, #270–#279, #191, #193, #229, #260, #266 (standing ledger), and the treasury half of the old #63 | **The money audit**, build-2's next build (go-live queue item 2; money-integrity-slate passes 2–3) |
| #46, #47, #197's fix, #255 (see Q2) | **Live ops**, go-live queue item 4 |
| #211 (a world grows to 9 GB) | data-capacity / `tech-debt/memory-or-mongo-slate.md`, on the launch path |
| The boot's remaining CPU (tsx, call-security, field meta) | its own build (docs/testing.md § boot cost) |
| #303, #283 (fixed on !861); #300, #305 (eternal-city, on !861's branch); #290 (tracker) | **!861** and its follow-ons |
| #306–#310 (one-clock follow-ons) | build-2's one-clock build |
| #223 (eval vm escape) | an isolated-vm build (roadmap.md only; no slate yet) |
| #107 (single-sense verbs) | `engine/senses-slate.md` |
| #217 (a vessel warms the solid it holds) | `engine/thermal-slate.md`: a new coupling, not a regression |
| #261 (age gate), #56 (Arrival Note wording) | the front-door build (go-live queue item 5) |
| #61's greeting half | the bar-cast build (bar-cast-slate § Greetings, decided) |
| #82 (lounge content, 5 items) | the lounge/Market Street content build |
| #254, #295 item 1 (seat-to-seat cover) | a small kernel build (`Position` seat covers) |
| #286 (186 statics moved home) | `tech-debt/value-object-statics-slate.md`, after #285 |
| #301's migration (mobiles moved raw) | tech-debt. Only its census and ratchet are in E |
| #247 (provenance keyed on lineage) | go-live queue: labor attribution, after launch |
| #226 ("founder" names in harness and deploy) | "later" (owner); it touches deploy SSM, so it goes with live ops |
| #227, #228 (law vs code) | owner rulings, then their own builds |
| #65 (Twitch/Kick credentials) | owner, live box |
| #68, #131 (connection; live-only, no repro) | the launch walk |
| #302 (recall keeps a removed line) | owner ruling (audience-writes, deferred) |
| #44 (the gym benches contradict) | Q5; the `test:gym` job, not this build |

## Placement

Kernel (platform), the saxonberg-lounge and trade-hospitality rows, `packages/wire`, `e2e/`, and
`packages/server/scripts` plus `tools/`. No new pack and no new namespace. A second instance needs no code: these are
fixes.

## Collisions — in-flight MRs

⚠ **Anything an in-flight MR fixes comes out of this build.** The sweep starts **after !861 merges**: it touches 136
wire files and moves the placeholder content into `test-fixtures`.

| MR | state | what it takes from the pool, or where it overlaps |
|---|---|---|
| **!861** launch-world fold (build-3) | open, /finalize | **fixes #303, #283** (out). Owns #300 and #305. Rewrites 136 wire files, incl. hiring, presentation, climate-and-water, controller-liquidity, tropes, agent-taxonomy, moderation-go-live and organism-biology, so **all of A waits for it**. Touches `Login` (#64), `Contacts` (#265), `PersistableLogic` (#158), `TestHarnessLogic` (#259) and `Avatar` (#48): rebase over it, no fix on it |
| **!870** alpha-places (build-4) | open, after !861 | **carries #311's fix** (Q1). Touches `LookController` (a bare look inside a vessel; collides with #142 item 3 and #216), `job.yaml` (#221), `EmploymentLogic` (#313), `Citizen` (#311) and `hiring.dirty` (#215; the regex is still wrong there, at :748) |
| **!857** floor (build-1) | open, review | **waives court.dirty 7/16/17**, which go to A. Touches presentation.wire's anonymity steps (part of #268), the lib-statics ceiling (#285), `PersistenceManager` (#281), `CommandLogic` (#221's binder), `CommandGiver` (#64) and `Citizen` (#311) |
| **!880** chat markup (#263/#86/#87) | open, 210 behind, unverified | **rides this build's cycle** (catch-up, MML tests, `test:near`) unless the owner sends it ahead as a hotfix (Q1) |

## Clusters

Status means still real on master `4c758d66ad`; *UNCONF* means a run must settle it first. Evidence is a file:line
on master.

### P — Performance (leads)

| issue | what a person sees / what breaks | status · evidence | verified by |
|---|---|---|---|
| **#268 (boot part) + #127** | Every wire world, drive and soak run waits on a slow boot. Atlas: 16 min; local: ~4 min, of which **five greywater shore readings take 22–40 s each** | REAL: `ShoreMixin: reading '/stuff/idea/WaterExpanse/greywater' … took 22572 ms` (×5, .soak/server-00612225b-*.log); `lib/place/Shore.ts:425`; still in test-fixtures on !861 | a timed cold boot on local Mongo; no shore reading over ~1 s |
| **#297** | The fire soak: the clamp and retort steps time out at **300 s**; `look retort`, `look at the gasometer` and `fill bladder from gasometer` get **no answer in 30 s** | UNCONF at master (filed at 00612225b, ~412 commits back): **profile one clamp step at master first**. The log shows ~20 NPCs re-issuing `drink from copper` every beat while unconscious or dead, the #62 shape | fire.soak re-run: clamp/retort inside timeout; every look under the agreed budget (Q10) |
| **#62** | NPCs retry a refused command forever. Noise, and load on every beat | REAL: no refusal back-off (`lib/behavior/Behaved.ts`; `delves.ts:101-124` retries each beat) | a brain test (a refused act backs off); the refusal-line count in a soak world's log falls |
| **#197** (measure only) | A loaded world's shutdown save took ~300 s, over the 240 s grace | UNCONF: the 12-12 fire log shows `shutdown captured 152 persistable host(s) in 15733 ms` | re-measure once on local Mongo **and** on Atlas; any fix goes to live ops |
| live bench 8.4 s loop stall | A player's command waits up to 8 s on a busy world | measured, ops/bench/2026-12-12.md | the same profile as #297; this is a target, not a promise |

### A — Wire and e2e hygiene (test code; lands after !861)

| issue | what breaks | status · evidence | verified by |
|---|---|---|---|
| **#304** + court.dirty 7/16/17 | The teach-once *"Not kept: … lies somewhere that does not keep…"* line lands in a drive's read, so placement step 1 and court 7/17 read it instead of their answer; court 16 has a case-3 line mismatch | REAL (drive's own `put`): `ChattelLogic.ts:266`; `placement.wire:43,62`; .soak/b1-master/court.log | placement.wire step 1; court.dirty 7/16/17 |
| #215 | The hiring balance regex misses hundredths | REAL: `hiring.dirty.wire.test.ts:741` (and :748 on !870) | hiring.dirty step 15 |
| #236 | agent-taxonomy expects bare `true`; eval prints `Name: value` | REAL: `EvalController.ts:224` | agent-taxonomy.soak |
| #239 | `house appoint` on a stranger who was never introduced → no-target | REAL: `HouseAppointController.ts:66-71` | moderation-go-live.soak |
| #240 | One bed in the testbed hall; S1's sleeper keeps it | REAL: `sleep.soak.dirty:66-81` | sleep.soak |
| #243 | The license-lapse step reads the old `program` output | REAL (drift): `the-exchange.soak.wire:62,70` (if a renewal charges an empty account → money audit) | the-exchange.soak |
| #259 | The archive's 31-night retention drifts with wall time | REAL: `TestHarnessLogic.ts:504`, `ArchiveStore.ts:205` | archive.soak |
| #165, #222 | Dead doc links; a false boot comment | REAL: `organism-biology.dirty:3,429`; `runner/boot.ts:169-170` | read |
| #235 | Playwright clicks the removed chargen *next* | REAL: `arrival.spec.ts:154,161,168`, `chargen.spec.ts:134-163`, `idea-rows-walk.spec.ts:121` | the three Playwright walks |
| #176 | stream-arrival step 7; afterAll leaves the PM seat held, so later founder drives go red | REAL item 2: `stream-arrival.wire:120-122`; item 1 is Q6 | stream-arrival, then wizard-axis in the same run |
| #268 (drive part) | presentation: `look "bar"` prompts and the unanswered prompt cascades 7 steps; climate-and-water: the pass reads blocked on day 0; controller-liquidity: 78 baseline diffs | REAL: `presentation.wire:77`; `controller-liquidity.baseline.json`. **Audit each diff; never re-record wholesale** | the three files, after !861 |
| harness fail-fast | An unanswered prompt or an unasserted setup line silently poisons later steps (#180 #188 #237 #238 #243, soak triage risk 5) | REAL (class) | a seeded prompt fails its own step, not the next seven |
| *#141 (cut candidate)* | 55 sites read `me:i` top level for goods now in pockets | REAL: e.g. `assembly.dirty:361`, `carcass-chain.dirty:278` | per-file census |
| *#190 (cut candidate)* | No harness `signOut` / `awaitEngagement`, so drives sleep blind (and #160 item 1, #179) | REAL (missing) | sleep.dirty and hiring.dirty use it |
| #161 (remainder) | Six files' red steps, now on test-fixtures | partly FIXED (`a76e386ffe`); rest UNCONF | re-run each alone; close, then refile what is real |

### B — Text, chat and presentation

| issue | what a person sees | status · evidence | verified by |
|---|---|---|---|
| **#263, #86, #87** (= !880) | ⛔ Player-typed markup reaches other players as markup; `say hi *there*` prints asterisks | REAL on master: `api/mml/markdown.ts:386-394`; fix 69e2a764e9 | the MML markdown tests; `say` with `*x*` and a tag, seen by a second player |
| #181 | A directed emote by name misses a contact in another room (dm works) | REAL: `lib/social/EmoteGrammar.ts:150` defaults to the retired `'online'` | aether-devices.dirty step 4 flipped from `it.fails` |
| #184 | `dm <name>` binds nobody in the room | UNCONF (likely dashed test handles only); `dm.yaml:33` | a two-character probe: an ordinary and a dashed name |
| #201 | *"From the across, a faint bell."* | REAL: `AudienceGather.ts:136,142` → `Scene.ts:458` | staged: a bell across an `across` exit |
| #200 | Every sack and can keywords as *bottle*, so its click (`look bottle`) is dead | REAL: `platform/thing/Package.ts:49-50` | click a sack, a can and a jar |
| #98 | *"a pair of rubber boots (1) / (2)"*: which one is where? | REAL: `PromptLogic.ts:281-294` | two matching goods → the prompt names where each is |
| #73 | An installed implant is listed under *Worn*; *"4 5-zorkmid pieces"* | REAL: `QueryController.ts:282-291` (the coin wording is presentation, not money) | inventory with an implant |
| #142 item 3 | *"Owned by a human"* on your own good | REAL: `LookController.ts:762-770` (collides with !870) | `look` at your own good |
| #220 | `help react` shows `react ;smile`, which cannot be typed | REAL: `react.yaml:16,23` | type the help's example |
| #221 | `job post watch <place> for 6 hours for 10` never binds | REAL: `CommandLogic.ts:3697-3703`; `job.yaml:77` | a binder test + typing it |
| #108 | Prose claims runtime state (*"ranked with bottles"*, *"never far from its screen"*) | REAL: trade-hospitality `back-bar.yaml:10`, `house-tablet.yaml:11`; lounge `house-tablet.yaml:11` | look at each |
| #161 (check rack) | The lounge's weapons-check rack never appears | REAL: `check-rack.yaml` seats itself, but no place's `props:` ever stands it | look in the lounge by the bar doorway |
| #216 | A very-dim room lists nobody, though `look <name>` sees them | REAL: `LookController.ts:235-248`; wording is Q3 | a very-dim room with a sleeper present |
| #60 | *"You're shivering."* in a warm bar, with no cause or remedy | UNCONF since the clo fixes: `ThermalRegulation.ts:1589` | a fresh character in the lounge and bar |
| #61 (ambient half) | NPC chatter repeats without end | REAL: `random-chatter.ts:32`, `idles.ts:43`, plain `Math.random` | a no-repeat window in a brain test |
| #224 items 3–4 | Five reason rows print a raw `<word>`; a privacy refusal reports as `parse` | REAL: the 5 rows (`calendar-no-holder.yaml:6`, …); item 4 UNCONF | a reason-row lint renders every row |
| #58 (half 1) | `~` and `$HOME` are `/` | REAL: `lib/shell/Workspace.ts:162,213,339`; the short handle is Q8 | `cd ~` lands in your home |

### C — Persistence and lifecycle

| issue | what breaks | status · evidence | verified by |
|---|---|---|---|
| **#311** | ⛔ A player going unconscious **crashes the server** | REAL on master: `lib/governance/Citizen.ts:155` `releaseHeld` shadows the carrier's. **May already be fixed** (03fefcb2d6 on !870); Q1 | the alpha-places drive step 14; the no-shared-member test |
| **#158** | Re-login on one boot → **500** | REAL (runtime UNCONF): `PersistableLogic.ts:1055,1078` `admitWhile` vs `Creature.ts:800-806` | log out and in on one boot carrying a bag with something in it |
| **#48** | A guest's logout spills its outfit and implant on the floor | REAL: `PrimaryAvatar.ts:223` (`!isGuest`) → `lib/spatial/Container.ts:903,912` | a bystander sees nothing on the floor |
| **#313** | A boot race: two night-registrars, and the boot crashed once | REAL (seen once): the roster fetch (~`EmploymentLogic.ts:2370`) vs the ward's `cast:` (collides with !870) | ten cold boots, no duplicate |
| #156 | Bonded animals are **never** evicted (a residency leak) | REAL: `lib/husbandry/Bonded.ts:919-925` returns a boolean; the sweep reads `.ok` | staged: a cold bonded animal evicts |
| #157 | Object-form `cast:` entries are never re-seeded in kept rooms | REAL: `lib/persistence/Persistable.ts:437` | a kept room with `{template, as}` cast, restarted |
| #264, #265, #64 | Work after destruct: crashes and `[inert]` lines (`teachKept`, the contacts listener, `onEnvelope` at login) | #264 REAL (`ChattelLogic.ts:256`); #265 likely FIXED (`96de41c2f6`: confirm in one log, close); #64 UNCONF | + the `[inert]` census gate (E); a soak log with zero of these |
| #281 | Boot never drops an index the schema no longer declares (it took the live world down 12-11) | REAL: `backend/PersistenceManager.ts:1731-1749` | boot over a DB carrying a stale unique index |
| #255 + #230 item 2 | Two archive copies in one minute overwrite the box copy | REAL: `ArchiveStore.ts:159` (no `wx`) vs `:186`; **Q2** (live ops claims it) | two copies in one minute → two files |
| #230 item 3 | An office announcement that fails throws *after* the seat is written | REAL: `CompactLogic.ts:348-381` | a failing ticker row leaves the seat and the record consistent |
| #142 items 1–2 | NPC restock `get`s with full hands; get and equip can't see into bags | REAL: `restocks.ts:248,562`; `GetController.ts:132`; `EquipControllerBase.ts:793,834` | get and equip from a worn bag |
| #160 item 3 | Packed things are missing after a restart | UNCONF | restart with a held pack's contents |
| #99 | `goto` can't reach a room nobody has loaded | REAL: `GotoController.ts:53-58` | wizard `goto` an unloaded path |
| #207 | `fit felling-axe` → went-wrong (no trade Disciplines in the catalogue) | REAL (cause UNCONF): `DisciplineCatalogue.ts:136-176` | thing-rows step 11 without its tolerance |
| #219 | `go out` of a circle errors at the sandbox boundary | REAL: `NavigationLogic.ts:426-428` | mind drive's circle step via `go out` |
| #206 | A stale snapshot drops the *Messages* app (a `floor` app) | UNCONF: `lib/augmentation/HasLine.ts:338-362` | moderation-go-live step 3 on a reset world |
| #195 | Two simultaneous filings both pass the one-per-ad check | REAL: `schema/hires.yaml:53-60` (no unique index; not money) | two parallel `job apply` |

### E — Tooling, lint and ops

| issue | what breaks | status · evidence | verified by |
|---|---|---|---|
| #285 | `lint:lib-statics` doesn't count `@internal` statics, so the ratchet leaks (the doctrine in CLAUDE.md) | REAL: `scripts/check-lib-statics.ts:37-38,191-192` (the ceiling collides with !857) | the gate counts them; a seeded `@internal` static fails |
| #284 | An MR can name a soak drive that doesn't exist | REAL: no gate | a seeded missing file fails |
| #280 (lint) | A rostered seat that fulfills can omit its station (the content is fixed on master) | REAL: no clause in `check-openings.ts` | a seeded slot fails |
| #148 | pack-roots reads `class X extends` inside comments | REAL: `scripts/pack-roots.ts:280` (+4 copies) | comment prose in a fixture |
| #262 | guard-merge prompts on every merge from a detached worktree | REAL: `tools/hooks/guard-merge:19,34` | a manual run, detached |
| #282 | archive keygen prints the **production** SSM path on the dev box | REAL: `scripts/archive.ts:274`; `deploy/materialize-env.sh:15` | keygen on dev prints the dev path |
| #287 | Illustration: a retired model, house style hard-coded | REAL: `src/tools/illustrate.ts:33-34,156` | a dry run |
| #301 (census only) | Mobiles moved with raw `move` (*never move a body*) | REAL: `ModerationLogic.ts:1272`, `Avatar.ts:748`, `WaterPlace.ts:621`, `CombatLogic.ts:3850` | a ratchet at today's count |
| new: mixin member collisions | #311's class: two mixins on one host share a method name | — | the gate fails on the old `releaseHeld` |
| new: `[inert]` census | #64/#264/#265's class | — | a count gated as a ceiling |

### F — Soak re-checks (the soak lane, after !861; no code unless real)

#299, #298, #296, #294, #293, #252, #250, #238, #237, #188, #180, #179, and #291 (likely fixed by !826; confirm and
close). Many ran on folded placeholder content at 00612225b. Each is re-run once on master after !861. A real defect
joins this build if it fits a cluster, and is refiled otherwise. #293 and #296's slow plough, sow and graze steps feed
P's profile.

## The surface

- **Command sheet:** none added. The changed syntax: `job post watch … for <n> hours for <reward>` binds (#221), and
  react's help shows a typeable form (#220).
- **How a person gets a verb:** unchanged.
- **Transcript** (fixes the owner should see before plan):
  - #201: `From across the water, a faint bell.` (the exit's direction phrase, never its key)
  - #98: `Which boots? 1) the rubber boots you are wearing  2) the rubber boots on the counter`
  - #73: inventory gains an **Installed:** heading (the implant moves there)
  - #216: a very-dim room lists `someone` / `a shape` (wording is Q3)
  - #142: your own good reads `── Yours.` (or no ownership line; plan's choice inside the owner's words)
  - #263: `say hi *there* <b>x</b>` → *there* in emphasis, `<b>x</b>` shown literally to everyone
- **What others see:** a guest's logout leaves the room's floor unchanged (#48); NPC chatter stops repeating (#61);
  a refused NPC stops repeating its refused line (#62).
- **Names:** none new.
- **Defaults and settings:** `~` is your home, not `/` (#58 half 1).
- **Costs and who may:** none.
- **What happens on its own:** an NPC backs off after a refusal (#62); boot drops undeclared indexes (#281); bonded
  animals evict like anything else (#156).
- **The law's notes:** none (#230 item 3 keeps the office record consistent; no law changes).
- **The author's surface:** object-form `cast:` re-seeds (#157); `goto` reaches any path (#99); four new gates.
- **Who carries it:** n/a. **Examples it ships:** none. **The screen:** none.

## Surface decisions

Decided here by lens; the owner may overturn any of them.

- **#201: the direction phrase, not the key.** Lens 3a: the fiction cannot name its own plumbing.
- **#304 / court 7/17: the teach line stays; the drives read past it.** Teach-once is product. Whether a teach line
  should ever *replace* a command's answer rather than follow it is **Q4**.
- **#268 controller-liquidity: audit diff by diff.** Lens 1: a re-record would bless any real regression hidden in the
  78 diffs (fewer cordwood; a smelt finding no fuel).

## Needs the owner (questions, not decided)

| # | question | waits on it |
|---|---|---|
| Q1 | #311: hotfix 03fefcb2d6 to master now (one cycle), or ride !870? And !880: hotfix ahead, or ride this build? | #311, #263/#86/#87 |
| Q2 | #255: this sweep, or live ops (go-live item 4 names it)? | #255, #230 item 2 |
| Q3 | At very-dim, what does a present person read as: *someone*, *a shape*, or something else? | #216 |
| Q4 | May a teach-once line take a command's answer slot, or must it always follow the answer? | #304, court.dirty 7/17 |
| Q5 | Feinter vs turtle, untrained: "A" or "draw"? | #44 (out of the build either way) |
| Q6 | Does the broadcast desk afford `rodney back` from one exit away (the drive), or only beside it (the code)? | #176 item 1 |
| Q7 | Keep *next-door verbs come from agents only*? Should the testbed greeter fend? | #289, #288 |
| Q8 | A player's short, typeable CLI handle for `~` | #58 half 2 |
| Q9 | Mind: retune equanimity's recovery, or stage the drive more often? | #252 |
| Q10 | The performance bar for *done*: proposed, no step at the 300 s timeout and a `look` answered within **2 s** on a loaded soak world | #297, P |
| Q11 | Scope: the whole (~62) or the cut (~58, the three large A items and two E extras out)? | everything |

## Lens pass (short — a sweep)

1. **Pedagogy:** #201 and #73 make the world readable again; nothing new is taught.
2. **Creative expression:** #157 (object-form cast) and #99 (`goto`) unblock authors; the four gates keep the author
   surface honest.
3. **3a immersion:** the B cluster is all here (*the across*, *bottle*, *a human*, a spilled guest). **3b
   participation:** none.
4. **Values:** #263, ⛔: a player's words can never forge the game's voice. #48: a guest leaving never litters
   another player's room.
5. **Continuity:** none.
6. **Economy:** excluded by design (the money audit).
7. **Governance:** #230 item 3 (a seat written with no announcement); #176 and #239 keep office drives honest.

## The drive

### Blocking drive

Fresh local-Mongo world, player verbs unless tagged `staged`. Each step is `instant` or `short`.

1. `instant` · `staged`: cold boot, timed. No shore reading over ~1 s (P).
2. `instant`: log in as a **guest**, look at yourself, log out. A second player in the room sees no clothes or
   implant on the floor (#48).
3. `instant`: log in carrying a bag with something in it, log out, log back in **on the same boot**. No error; the
   bag and its contents are intact (#158).
4. `short`: **restart the world**, log in. The bag, its contents and a packed pack's contents are all there (#158,
   #160 item 3, #157 via a kept room's cast).
5. `instant`: be knocked unconscious. The server stays up (#311).
6. `instant`: `say hi *there* <b>x</b>`. A second player sees emphasis and a literal tag (#263).
7. `instant`: a directed emote by name to a contact in another room arrives; `dm <name>` binds in the same room (#181,
   #184).
8. `instant` · `staged`: a bell rings across water. The line names a direction (#201).
9. `instant`: click a sack's name; it looks at the sack (#200).
10. `instant`: `get boots` with two pairs → the prompt says where each is (#98).
11. `instant`: `inventory` with an implant → under **Installed** (#73).
12. `instant`: `look` at your own good. No *Owned by a human* (#142).
13. `instant`: with full hands, `get` from and `equip` out of a worn bag works (#142).
14. `instant`: type `help react`'s example; type `job post watch <place> for 6 hours for 10` (#220, #221).
15. `instant` · `staged`: a very-dim room with a sleeper present lists them (#216).
16. `instant`: in the lounge, the weapons-check rack stands by the bar doorway; `look` at the back-bar and the house
    tablet (#161, #108).
17. `instant`: a fresh character in the lounge and Dave's Bar is not shivering (#60).
18. `instant` · `staged`: wizard `goto` an unloaded room; `fit felling-axe`; enter a circle and `go out` (#99, #207,
    #219).
19. `short` · `staged`: a bonded animal left cold is evicted (#156).
20. `short`: watch an NPC refused once; the refused line does not repeat every beat (#62, #61).
21. `instant` · `staged`: boot over a DB with a stale unique index; the boot drops it and stands (#281).
22. `instant` · `staged`: two archive copies in one minute leave two files (#255, if in scope).
23. `short` · `staged`: the fire soak's clamp and retort, staged: each answers inside the timeout, and each `look`
    inside Q10's bar (#297).
24. `instant`: `cd ~` lands in your home (#58).

**Plus, re-run green (or red only with a filed reason)**, after !861: placement, court.dirty, hiring.dirty,
stream-arrival + wizard-axis, presentation, climate-and-water, controller-liquidity, aether-devices.dirty,
moderation-go-live.dirty, thing-rows.dirty, idea-rows.dirty, mind (circle step), the five soak files A fixes
(agent-taxonomy, moderation-go-live, sleep, the-exchange, archive), and Playwright's arrival, chargen and idea-rows.
Ten cold boots with no duplicate cast (#313).

### Soak drive

F's 13 re-checks; fire.soak, field-population.soak and cover.soak for P's slow steps; and #197's shutdown save,
measured on local Mongo and on Atlas. All on the soak lane after merge (F's re-checks start after !861).

## Acceptance criteria

- A player knocked unconscious does not take the server down.
- A same-boot re-login, a restart and a guest's logout leave every player's gear where it was, and nothing on the
  floor.
- No player-typed markup reaches another player as markup.
- Every line listed in *Transcript* reads as written there; none of *the across*, *bottle*, *Owned by a human*, or an
  implant listed as worn.
- NPCs do not repeat a refused command or an ambient line every beat.
- A cold wire boot on local Mongo spends no step over ~1 s on a shore reading; the fire soak has no 300 s step, and a
  `look` answers within Q10's bar.
- Every drive listed under the blocking drive is green, or red only for a reason filed as a new issue.
- The lounge shows its weapons-check rack.
- The four new gates fail on a seeded case and pass on the tree.

## Cross-references

- `.soak/build4-triage/` (issue texts), `.soak/sweep-triage.md`, `.soak/backlog.md` § SWEEP POOL
- `docs/slates/platform/go-live-slate.md` § The build queue (items 2, 4, 5, 9)
- `docs/slates/tech-debt/db-performance-slate.md` § 5; `docs/testing.md` § The boot cost
- `docs/lint-family.md` (census-then-ratchet), `docs/subsystems/persistence.md`, `moderation.md`, `light.md`
