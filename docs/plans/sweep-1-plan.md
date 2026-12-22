# Sweep 1 — the running record

The batch list is GitLab issue #369 (about 65 items, one MR); the issues are the requirements and there is no
requirements doc. This file is the build's record: each wave's outcome per issue, the decisions the sweep made, and
the time ledger. Retired at `/finalize`.

**Lanes kept out:** metabolism (#364, #317 → build-4), the CMS and MCP endpoints (#339–#342, #350 → build-2),
chat (#263 → build-1). Thirst deaths in drives (#296) are fixed in the test harness. A soak file wrong in itself goes
back to the soak lane. Night mode: forks are decided by the lenses and recorded here.

## Waves

| wave | subject | status |
|---|---|---|
| 0 | housekeeping — close what !887 fixed | ✅ done |
| 1 | crashes and blockers (#311 #303 #325 #314/#345/#363 #344 #313 #264 #265) | ✅ done (18 min) |
| 2 | security (#366 #365) | ✅ done |
| 3 | keeping the live box up (#197 #211 #281 stale-reference boot #282 reset procedure) | ✅ done (24 min) |
| 4 | keys (#247, the guest id) | ✅ done (with wave 2, 26 min) |
| 5 | performance (#357 #326 jumps #180/#329 #297 + #211's profile) | ✅ done (2 h 20) |
| 6 | the soak pool | ✅ done (2 h 45) |
| 7 | tech debt (#301 #322 #348 #347 #349 #359 #354 #319) + NPC hypothermia + house-card TypeError + cast-home double | ✅ done (2 h 50) |
| 8 | tooling and gates | ✅ done (55 min) |

## Decisions

- **#366:** the box's ledger is gated by an around-save hook (`UpdateEventsHook`). It admits only the process edge and the `boot`, `stop` and `update` roots. Decided by the nearest pattern (DomainHook with `SystemRootOf`); a schema `writers:` gate would have been new substrate. `deleteMany` on the collection stays ungated (noted in live-ops.md).
- **#365:** `illustrate --set` has a size cap of 500 rows, refused as `set-too-large`. Lens 1 chose it: a set is a family, so its natural floor is its size.
- **Guest id:** a guest's identity is derived from its session principal (`/platform/agent/Avatar/guest-<id>`). Lens 1 chose it (a derivable world). ⚑ **For the owner:** a guest's second tab now joins the same guest, the way a player's second tab does, instead of making a new guest.
- **Stale-reference boot:** the skip unit is the field or the item, never the whole record, and a skip happens only in restore mode. The missing row is read only after a failure, so a good restore pays nothing.
- **#197:** players are saved first in the shutdown sweep (lens 3a). The play-bucket flush runs under its own `shutdown` root.
- **#357:** the issue's hypothesis was wrong; the shore read itself is cheap. Reads were queued behind a respiration re-check that ran about 10,000 times a day. The re-check now runs one at a time, with the toxin dose multiplied by the calls it stands for, so the physics is unchanged (lens 1). A gill-breather breathes the water at a pool's surface (lens 1).
- **#211's stalls:** the heat read and the core projection are held for one catch-up pass. The nearest pattern is the existing rest and clothing holds.
- ⚑ **For the owner (design):** breath ticks during a jump run about 10,000 a day per body. Coarser ticks for an unwatched body would cut the rest of the cost, but they move when cues and deaths land. Also: a hewer in the Rejection mine suffocates and recovers over and over; is that intended?
- **#296:** a soak jump is "lived". The harness tops up any reserve below 10 % (food and water only), fails a jump that kills a body by name, and logs every death (lens 1). In a bar, `look bar` is the counter (lens 3a). A way into the water answers to its phrase, not the bare word (BerthExit pattern). A place seen across a way answers to its name only (tracts D30). A refused opening advance stays owed.
- ⚑ **For the owner:** Dave's Bar's 170 advance is spent within seconds, on about 154 of supply bounties and 15 of wages, leaving the house about 1. So eternal-city step 7 (buy for the house) is refused. Should the advance be bigger, or should the drive change?
- **NPC cold:** every person wears a wool jumper. Lens 3a: a person in a 5 °C room wears one. It is a grain default; a row can `remove:` it. A hand's seat stations count as its entitled places, as cast-in-winter D11 always said.
- **#359:** a prompt is answerable from any of the person's own sockets.
- **#301:** a body moves by teleport; `TeleportOptions` gained `way`/`by` for the cause's words.
- ⚑ **For the owner (wave 7):** no launch-world person can find anything to eat. The staff pizza (ruled in the bar-cast slate) is unbuilt, so the lounge cast starves in about 3–5 game days, even on a real-time box. The lounge and launch interiors have no heating, at 4–8 °C. A jumper is never taken off in summer. And a clock jump runs no brain (behavior.md, D15 deferred), so a jumped world's NPCs don't fend.
- **#313 follow-up:** the hand is taken through the singleton door alone, because `lint:get-or-create` refuses a resident pre-check in front of it.

## Per-issue outcomes

**Wave 0:** each fix was confirmed in code on 642e08c8c9 and noted on its issue.
- **Closed** with the fix's commit: #270, #271, #272, #273, #274, #275, #276, #277, #278, #279, #193, #312. #209 was already closed; a note now confirms the fix (`BankingLogic.ts:3026`).
- **#191 left open:** five of its seven items are fixed and one is moot. The last item, whether an implant that isn't seated shows the line, has no home in any slate or doc.
- **#300 and #305 are not moot.** #300's places still ship in `test-fixtures`; its two bugs are in the test itself (a light-dependent name check, and an implant the avatar doesn't start with). #305 is in launch-world content. Both move to wave 6.

## Time to merge (updated 2026-12-21)
Not estimated yet — waves 1–2 set the rate.

**Wave 1:**
- **Fixed:**
  - #311 (e5cabe177a): renamed `rerunHeldLine` and `releaseSustainedOn` so no mixin shares the hands' `releaseHeld`.
  - #325 (00275f6425): `resolveLanding` takes a lounge-room row to its warren's host.
  - #313 (8cd2b7e90e): the roster tick waits for the stop's establishment before it fetches a hand.
- **Already fixed on master** (each commit checked as an ancestor of master):
  - #303 by 85c92588b9
  - #314, #345 and #363 by f46e340db5
  - #344 by 63e2b84a39 and 497b5ab43d (not reproduced; the boot log fits the deadlock they fixed)
  - #264 by 0e44b82bc5
  - #265 by 0d3f4b8665
- **Found, not fixed:** a hand whose `cast:` home is not their roster station is still fetched standalone, so a later stand-up of that home clones a second copy. This goes to wave 7. The member-name census gate goes to wave 8.
- **Checks:** test:near 5322 passed (6.6 min), eight gates green, tsc clean.

**Waves 2 and 4:**
- **Fixed:**
  - #366 (7d57f3cdb2)
  - #365 (145758c04e)
  - the guest id (6f569f2d7f, ed51cd27b0); `identity-mints` ceiling 2→1
- **Already fixed on master:** #247, by 1f2aad3e66 (pinned by `access-token.agent.test.ts:334`). A leftover duck probe in `DiagnosticLogic` was removed; duck ceiling 425→424.
- **Left open:** #365's three other deferred items.

**Wave 3:**
- **#197, fixed in part** (dc8e8e3e85):
  - **Shutdown save:** each host is now written once (a warren's rooms were written several times). Players go in the first batch.
  - **State-loss bug:** `flushPlay` was refused at every stop, so play buckets were lost on restart.
  - **Timing:** each phase of the stop now logs its time. Capture already took only 1–5 s; the 37–73 s stop is spent elsewhere, and the next drive's log will show where.
- **#211, not fixed:** left for wave 5's heap profile; the capture recipe is in wave 5's brief.
- **#281, already fixed on master** by 251bde9302 (`dropUndeclaredIndexes`, with tests).
- **Stale-reference boot, built at the three restore doors** (b5eb728498, ebe14b6083). The slate is now PARTLY BUILT; still unbuilt are diagnostics, the rest of the census and the pre-deploy check.
- **#282, fixed** (ed9465a7c3). `DEPLOY_ENV` is written by materialize, and the tool never guesses production.
- **Content-reset runbook** is in deployment.md (8d6b060870).
- **Checks:** test:near 6727 passed (449 s); gates green.

**Wave 5** (9 worlds, measured; scripts, profiles and logs are in the scratchpad's `prof/`):
- **#357, fixed:**
  - **Commits:** b51a3e11d5, e91d8ad6b8, 26c4817517, 1debea0ee9.
  - **Canary:** total time 27.1 → 11.2 s; a jump settles in 11.4 → 2.0 s.
  - **Field-population:** the first 88 jumps settle in 961 → 270 s total. The jump that stalled the loop for over 5 minutes now settles in 1.5 s.
- **#211, stalls fixed** (c46001d60f, 1debea0ee9): 180 heat-budget solves fell to 1 per catch-up pass. The memory growth did not reproduce: RSS stayed flat at 1.04–1.18 GB over 100 game days.
- **#326, fixed** (0953c46b10): a brain skips an empty source, and a body that can't act doesn't deliberate. 48 % of dispatches fell to 0 `nothing-to-drink` refusals.
- **The money sweep did not slow the jumps:** money code was 0.1 % of CPU; the orchestrator's measurement in #357 agrees. The proxy costs 25–30 % everywhere.
- **#180 and #329:** the server died on the #311 name collision (an unhandled SecurityError), already fixed in this branch by e5cabe177a.
- **#297, improved:** the retort passes (300 → 30 s) and the clamp takes 201 s; 20/22 pass. Drive 10's 60 s wait after a jump and drive 13's condenser are soak-file drift. The next lever is the hewer's respiration reconcile, 36 % of the clamp step.
- **Found, for wave 7:** `EmploymentLogic` house card: `actor.getCarriedContents is not a function` (duck typing).
- **To the soak lane:** field-population 6a, `buy sickle` refused for no means of payment; and `drink standpipe` returns an unknown verb.
- **Checks:** test:near 8142 passed; water, fishing, diving and fuel packs green.

**Wave 6** (9 worlds, about 2 h 45):
- **Fixed:**
  - #296 (01f148f583, dfcdea58be): a body goes 4–6 days without drinking and lives
  - the quay ambiguity: #330, #331, #332, #333, #334, #336 (3c143f891f, d922f29607)
  - #299, the abstract-row warning (3c143f891f)
  - #337, the advance (d47d6ac1c4)
  - #268, `look bar` (b81a36ccbb)
  - #304 (b81a36ccbb)
  - #300: 11/12 green; the depot's staff not standing at the depot is a roster question (b81a36ccbb)
  - #289 and #356, drives rewritten but not re-driven (4df6a24269)
  - #305, green in both runs (already fixed by 9de77834fc)
- **Drift, handed to the soak lane:**
  - #291, #323, #179: carrying rules the drives break
  - #324 and load-on-use S1: dim reads
  - #293, #320
  - economic-bootstrap step 3: alpha faucets
  - river-a: hypothermia while waiting outdoors
  - river-d: 25–31
- **Not run (long soak; the lane re-runs on this build):** #298, #327, #188, whiskey #337, #328, #329, #294, #335, #237, court.dirty 7/16/17, privacy-holes 13–14
- **Still red:**
  - the Duncan Hall instruments' `look`, undiagnosed
  - #288, a design question
- ⚑ **Found by the death log:** NPCs die of hypothermia within 2–7 game days in plain jumped worlds: Dave, Pemby, Odell, Berta and the Rejection staff. Wave 7 takes it.
- **Checks:** test:near 8530 passed; one wake-matrix timing flake (#351 class) passes in isolation.

**Wave 7** (about 2 h 50, ten probe worlds; logs in the scratchpad's `w7/`):
- **Fixed:**
  - NPC cold: jumper on every person (c0880211e8); seat stations as places a hand may use (9bbcb00639)
  - house card dealt only to a standing body; the cause was a hand dying mid-await (24f64e9f04)
  - #301 (0c31f16b96, 765deebac3); the ratchet lint is deferred
  - #322 (325380c7d2)
  - #348 parts 1–2 (6440b718d3); part 3 was already fixed; part 4 not reproduced
  - #347 (53df3d91ce)
  - #349 (ecbac3b773)
  - #359 (92e34b2040)
  - #354 (bd223a8aa8)
  - economic-bootstrap step 3: test only, it stages an appropriation (db41794522). The step still cascades from step 2's #343 cold farm hand.
- **Not a bug:**
  - The cast-home double: no shipping row can make one.
  - river-d 25–31: the soak file's naming step falls back to "a human" and appoints the founder. The read is right, pinned by 8f919b5c4b. Handed to the soak lane.
- **Blocked:** #319 needs a history of roll membership and standing, which no store keeps (new substrate; B1).
- **Checks:** test:near 9370 passed (3 moderation tests fixed); test-fixtures 294/294; gates green.

**Wave 8:**
- **Fixed:**
  - #351, timing tests waiting on events or progress instead of fixed ticks (8f05e1894d, 818f46abf2)
  - #262, guard-merge reads the MR's head (81e0415263)
  - `[p]reload.js` waits in testing.md (26131afd70)
  - #315, #316 and per-world server logs in tools/soak (202e997bc2)
- **Already fixed:** HouseAccount, by 4b9ef8ac66.
- **#368 blocked:** a fresh arrival reaches Market Street only through Dave's dialogue prompt, which a bench step can't answer, and its counters are trade-only. It needs a bench prompt-step and venue acts. The issue stays open.
- **New gates** (ceilings re-pinned on merge day):

| gate | issue | ceiling |
|---|---|---|
| `lint:api-gates` | #346, #353 | 1531 |
| `lint:stuff-surface` | #358 | 26 |
| `lint:mixin-shadows` | #321 | 50 |
| `lint:soak-drives` | #284 | 1 |
| `lint:roster-stations` | #280 | 11 |

- **Clashes the mixin-shadows gate found, not fixed:** `getVolumeM3` (Bulkable vs Assembled) and `placementFor` (Placing vs Container).
- **Deferred:** the #301 census. It needs type-checked arguments, and the reason is recorded in lint-family.md.
- **Master** 642e08c8c9..b4928c0603 brings only `paths.soak.dirty.wire.test.ts`: no drive or walk this build runs goes through it.

**Review round (soak lane findings):**
- **ac94ebec39 — a soak hand lives a jumped day.** The death was thirst. Lived jumps now go in 6-hour steps, with each floor sized to the step. A player's arc is stamped before the first await, and nourish checks for death again after its read.
- **b8442ec1be and d69a53ad8d — law-set dials** are staged with `testharness setting` in the sleep, organism-sleep, cast-in-winter, species, floor and economic-bootstrap drives.
  - cast-in-winter: 9/9.
  - sleep: 19/20; step 3's wording was updated and has not been re-run.
  - organism-sleep: 15/18. Steps 8, 11 and 17 are red on a fresh master world too, so they are pre-existing and filed as #371.
