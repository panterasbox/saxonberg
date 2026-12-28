# Food and drink: where the review stands (2026-12-28, 13:50)

MR !936, `.build-phase` = `review`. **Merge order, ruled: this build, then sweep-2 (!937).** The owner starts `/finalize` and `/merge`; nobody else does.

## The owner's review
- Done: mixins, food and material classes, crafting code, player commands, MQL, the palates collection, NPC, **all the TypeScript**.
- Now: the **content** changes. They review from the file list and ask *why is this file changing for a food build, and does the change fit that thing's own design?*
- Rulings are R21-R29 in the requirements, and *Review rulings* in the plan.
- NPC brains are rubber-stamped until the owner's deep dive on brains.

## Running and next, in order (one agent at a time in this worktree)
1. **Lists out of MQL** (agent running since about 12:00): `api/mql/**` back to master's; a list slot binds an array of ordinary values; the command line splits on
   tokens; `diet add` and `remove` lose `greedy`. Commit: `refactor(command): a list is the command line's, and MQL finds objects (review)`.
2. **The cleanup batch**: [review-cleanup-batch.md](./review-cleanup-batch.md), 11 items, not started. Its agent also gets [agent-rules.md](./agent-rules.md).
   It ends with the owner's own check: every changed file outside food's ground, quietest first, one line each on why. That list goes in the MR.
3. **Hot and cold in words** on `look` and the food card: *It is too hot to eat in a hurry.* · *It has gone cold.* The requirements promise the card says it; the
   wording was offered twice and not objected to. Tell the owner when it ships.
4. **Re-verify what 1 to 3 touched**: the drive's steps judged by file (the last record is 35 of 36 in one run at `379d9a0255`, step 4 fixed since; 14 steps re-run
   green after the wearables merge at `3b0f71470f`), the browser walk's offer, eat and bar stations, then tell the owner it is ready for `/finalize`.
5. Update the MR description: rulings, the card rule near the top (it reverses *a finder can spend it*), the file list, what is not in.

## Owed after the merge
- Send build-4 (sweep-2) the list of moved and removed names the moment !936 merges: they hold their long drives for it.
- A small MR after sweep-2: the lounge's dozing-off and waking lines (D67; drive step 35's skipped test).
- Its own build, with the owner: a line on screen for any timed act and how to stop it (the client reads no `engagement-started`).
- *and* and lists for every command, and `my <thing>` (#429): command syntax, never MQL's.
- The soak lane: `food-and-drink.soak.dirty.wire.test.ts`, never run; ask for the lounge's month (S1) first, because Stew stopped bringing pies on a world with many
  clock jumps and nobody knows why.
- Issues filed: #422-#426, #429, #434, #435. Not filed yet: nutrition labels read like a lab report (*water 353200mg*).
