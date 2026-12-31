# Food and drink: where the review stands (2026-12-28, 20:30)

MR !936, `.build-phase` = `review`. **Merge order: whichever of sweep-2 (!937) and this build is ready first; neither waits for the other (owner, 2026-12-29).** The second takes 17 conflicted files. The food has moved to its own pack ([food-pack-move.md](./food-pack-move.md), [the list](./food-pack-list.md)); what it still needs is a boot on fresh content, the drive and the walk again. Then one full week in the lounge, then `/finalize`. The owner starts `/finalize` and `/merge`; nobody else does.

## ⭐⭐ Tonight's orders (the owner, 2026-12-29 evening; they are out)
*"Finish the review changes. When sweep-2 merges, merge master in, fix what breaks, and rerun the tests it touches. Then have a fresh agent audit the branch, and fix what it finds. Stop before /finalize and don't merge. Leave me a short list of what
changed since I last looked, and any questions with your recommendation."*

1. **Finish the review changes**: the cuisine move's hand items and checks, and `diet` removed (R38; agent running) · rename `species-and-names` to **`species`**: id, package, folder, `/species-and-names/…` documents to `/species/…`, rows keep
   `/stuff/idea/species` (owner: *"should really just be the species pack now"*) · the live part: a boot after `reset:db`, the drive's steps, rubber's file once whole (steps 4, 12, 23), the walk, one week in the lounge (S1, 7 days).
2. **When !937 merges**: merge `origin/master` in (17 files were in conflict on 2026-12-29; `build/sweep-2-food` holds build-4's own resolution up to `9371dab711`), fix what breaks, re-run what it touches. Their rename list comes from build-4.
3. **A fresh agent audits the branch**, read-only, given the code and not our conclusions; fix what it finds.
4. ⛔ **Stop there.** No `/finalize`, no full suite, no `lint:family`, no merge.
⚠ **19:37: this build's agent closed every tmux session on the machine** (a kill with an empty pid; see agent-rules.md). Nothing was lost here. **It goes in the owner's note, first.**

**The live part is done** (2026-12-30, 01:30; run by run in the plan's Drive record, *After the food moved to its own pack*). The food drive is green on the moved packs, the walk is green, rubber's 4, 12, 21 and 23 are green, and the week in the
lounge gave a pie every day and clean glasses every evening. Fixed on the way: `4ff7d07e2d` (orders posted twice), `eda7e87e79` (`smell`), `57b9c0398b` (the last glass of a bottle). **Not run:** the full suite, `lint:family`, S4, and the drive's
other steps since `4ff7d07e2d`.
⭐ **!937 merged** (`9f979e0e5c`): item 2 STARTED 2026-12-30 12:10, in build-2 itself. Merge log: [merge-sweep-2.md](./merge-sweep-2.md).
**All of tonight's orders are done, 2026-12-30 19:30, at `b287a2d964`**: sweep-2 merged (`b0a284808a`), the inbox merged (`ea2f35dec3`), a fresh audit, its findings fixed ([audit-fixes.md](./audit-fixes.md)), and the food drive, the walk and rubber's two steps run after them.
⭐ **Religion (!945) is merged in too** (`216ec71df6`; code last changed at `13fea6a81f`), with the owner's six limits (`8d4b19a2cf`: *"yes raise those six limits and fix Patron"*), Patron and the salt refill. Nothing else lands before this build.
⭐ **The owner rechecks before `/finalize`**: [recheck.md](./recheck.md) is the list.

**Waiting:**
- ⛔ **Thirst deaths** (soak: 105 and more in the three-month wearables drive on `b1ffca8960`, 46 and 47 on master; 88 with the salt dial at 0). **Ours, fixed `8b28299fc0`:** everybody who banks is born with a card, and being handed it read the body, which started its hunger and sleep at birth; at its first bedtime it was billed for its whole life at once. Thirty days, one run each: people dying a second time of thirst, hunger or heat 11 → 4; thirst deaths in all 23 → 20, so the total is not shown to be mended.
  **Master's, #409, not touched:** an unwatched body is not brought current, so nobody feels thirst before it is at 0; a need that cannot be met blocks the next; Counting-Houses lists no commons, so the infirmary and the market square find no water. Written up: about 40 lines in `NPC.ts`, the owner's call.
  ⚠ **The jumped drives mislead:** NPCs beat on real time (every 120 s), so a run that takes longer in real time gives more beats and more deaths. Per beat the branches are level (master 4.3, ours 3.8 and 5.0). A fair comparison sets `behavior.beatNightlyMs` low on both. Asked of soak at this commit.
- **The pizza's title** (ours to see, master's rule): `followCustodyOnce` takes a restored good for a fresh mint, so `derivedTitle` rung 4 gives a good that was nobody's to its maker at every restart. Stew's given-away pizza is his again, the staff won't eat it, and he bakes no other until it goes stale. Recommended: a good read back from a record is not a mint and keeps the title it was saved with, none included.
- **For the owner:** house rule 1.5 (side rooms' tables) · *no furniture to speak of* beside a bookshelf · `protein` and `vitamin-c` in a fresh body · the bar's money before the month-long soak · the card's words at the shelf and the ferry · the stale scripts.

5. **The note for the owner**: what changed since they last looked (they last saw: `diet` agreed out, the species rename agreed), questions with a recommendation each.

## The owner's review
- Done: mixins, food and material classes, crafting code, player commands, MQL, the palates collection, NPC, **all the TypeScript**.
- Now: the **content** changes. They review from the file list and ask *why is this file changing for a food build, and does the change fit that thing's own design?*
- Rulings are R21-R38 in the requirements, and *Review rulings* in the plan.
- NPC brains are rubber-stamped until the owner's deep dive on brains.

## Running and next, in order (one agent at a time in this worktree)
1. **Lists out of MQL**: DONE, `b07a45367d`. `api/mql/**`, `api/mql.ts`, `api/command-line.ts` and `CommandLineLogic.ts` are identical to master (checked).
2. **The cleanup batch**: DONE, 16 items, `0f640d16dc`..`f4fa3b9e48`.
3. **The retest**: DONE at `f262747cac`. All 36 steps green since the batch (34 in one run, 23 and 33 re-run after fixes); the walk's bar, eating and offer stations green. The step-by-step
   record is in the plan's Drive record. `.suite/drive-green` is NOT written.
4. **The MR description**: rewritten 2026-12-28.
5. **Waiting for the owner**: the words for a card that is not yours; the kitchen bin's line. Then small fixes and `/finalize`.

## Owed after the merge
- ⭐ **The rest of the pack reorg**: [pack-reorg-slate](../../slates/platform/pack-reorg-slate.md) (owner, 2026-12-29: *"I dont wanna forget"*). At `/finalize`: run `./tools/slate-index`, and move the script out of this folder to `tools/`.
- **The kitchen's own storage** (owner, 2026-12-29), with the bar's money: today the pantry stands on the back-bar, because that is the shelf the par sheet reads.
- Send build-4 (sweep-2) the list of moved and removed names the moment !936 merges: they hold their long drives for it.
- A small MR after sweep-2: the lounge's dozing-off and waking lines (D67; drive step 35's skipped test).
- Its own build, with the owner: a line on screen for any timed act and how to stop it (the client reads no `engagement-started`).
- *and* and lists for every command, and `my <thing>` (#429): command syntax, never MQL's.
- The soak lane: `food-and-drink.soak.dirty.wire.test.ts`, never run; ask for the lounge's month (S1) first, because Stew stopped bringing pies on a world with many
  clock jumps and nobody knows why.
- Issues filed: #422-#426, #429, #434, #435. Not filed yet: nutrition labels read like a lab report (*water 353200mg*).
