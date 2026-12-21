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
| 2 | security (#366 #365) | running |
| 3 | keeping the live box up (#197 #211 #281 stale-reference boot #282 reset procedure) | — |
| 4 | keys (#247, the guest id) | running (with wave 2) |
| 5 | performance (#357 #326 jumps #180/#329 #297) | — |
| 6 | the soak pool | — |
| 7 | tech debt (#301 #322 #348 #347 #349 #359 #354 #319) | — |
| 8 | tooling and gates | — |

## Decisions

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
