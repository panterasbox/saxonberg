# Food and drink: where the review stands (2026-12-28, 20:30)

MR !936, `.build-phase` = `review`. **Merge order, ruled: this build, then sweep-2 (!937).** The owner starts `/finalize` and `/merge`; nobody else does.

## The owner's review
- Done: mixins, food and material classes, crafting code, player commands, MQL, the palates collection, NPC, **all the TypeScript**.
- Now: the **content** changes. They review from the file list and ask *why is this file changing for a food build, and does the change fit that thing's own design?*
- Rulings are R21-R29 in the requirements, and *Review rulings* in the plan.
- NPC brains are rubber-stamped until the owner's deep dive on brains.

## Running and next, in order (one agent at a time in this worktree)
1. **Lists out of MQL**: DONE, `b07a45367d`. `api/mql/**`, `api/mql.ts`, `api/command-line.ts` and `CommandLineLogic.ts` are identical to master (checked).
2. **The cleanup batch**: DONE and proved, 16 items. Plan § Drive record, *After the cleanup batch*: 36 of 36 steps, two beside them, the walk's bar, eating and offer stations.
3. The owner's check list, [changed-files.md](./changed-files.md), goes in the MR.
4. Not run: the full suite and `lint:family`. They wait for the owner's `/finalize`.
5. Update the MR description: rulings, the card rule near the top (it reverses *a finder can spend it*), the file list, what is not in.

## Owed after the merge
- Send build-4 (sweep-2) the list of moved and removed names the moment !936 merges: they hold their long drives for it.
- A small MR after sweep-2: the lounge's dozing-off and waking lines (D67; drive step 35's skipped test).
- Its own build, with the owner: a line on screen for any timed act and how to stop it (the client reads no `engagement-started`).
- *and* and lists for every command, and `my <thing>` (#429): command syntax, never MQL's.
- The soak lane: `food-and-drink.soak.dirty.wire.test.ts`, never run; ask for the lounge's month (S1) first, because Stew stopped bringing pies on a world with many
  clock jumps and nobody knows why.
- Issues filed: #422-#426, #429, #434, #435. Not filed yet: nutrition labels read like a lab report (*water 353200mg*).
