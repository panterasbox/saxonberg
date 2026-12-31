# The hut: a new pack put into a running game

> **Status:** findings of a throwaway experiment, 2026-12-31, branch `spike/hut` (from master `99da903142`). Never merges.
> **Tests:** [publication-slate](./publication-slate.md) § 9, *The test*.

**Did it pass?** *"A stranger opens their first place, and nobody else in the game notices anything except a new door."*
**No, but it is close, and mostly for two reasons: the whole game stops for four to six seconds, and nobody can take the
place away again safely.** The hut itself went in without a restart, worked, and was still there after one.

## The table, tried

| the slate says | true? | what happened |
|---|---|---|
| a new pack means an install and a restart | **false** | it went in live from a folder outside the repo. It needed a shim, since no command takes a folder |
| `PackApi.sync` takes a folder, and then asks nothing of the installed packs | **true, and that is a fault** | a pack that `extends:` anything from another pack is refused (*"which no pack in this install set ships"*). So no person can come from the common person row. It has to be told of the installed packs |
| its ground, groups and titles are granted first, by the same sync | **true, with a trap** | the ground went to a maintainers group with **nobody in it**. The second sync, by the same Prime Minister, was refused: *"claims '/world/hut', which … does not hold"*. `pack staff hut` cured it |
| its rooms, people and things are written, and loaded when reached for | **true** | the first person through the door loaded them. That took 1.4 s |
| its commands, recipes and other lists are told | **true for what was tried** | the emote worked for everybody at once, and its changed wording too. The recipe was known by name. The rule could be read in the CMS. The hut shipped no commands |
| its scripts | **not tried** | the hut has none |
| a way in is the neighbor's yes | **true, and it works today** | the neighbor saved their own room through the CMS with one more exit |
| the start-up looks only at installed packages, so it would not be there after a restart | **false** | everything came back: room, person, emote, recipe, title, staff, and the neighbor's door. The rows live in the database and the start-up leaves them alone. `pack status` calls it *NOT in this build* |

What the restart **does not** do is read the folder again, so an edit there waits for the next sync.

## What broke, in the order it blocks somebody

1. **Nobody but the executive can publish.** An ordinary player gets *"the pack office does not recognize your commission"*.
2. **There is no command for a folder** (the shim below).
3. **The folder alone cannot use anything shared.** See the table.
4. **The whole game stops for 4.1 to 5.9 s** on every sync told of the installed packs, even one that changes nothing.
   A two-row pack synced from its folder alone stopped it for at most 158 ms. The difference is reading every other
   pack's files from disk in one go.
5. **The second sync is refused** until somebody staffs the pack.
6. **A new thing in a standing room never arrives.** A cook pot added to the room's `props:` was reported as a success and
   was not there. It appeared after the restart. The changed description, the changed person and the changed emote did
   arrive live.
7. **A change to a row undoes what a player did.** The row says the lamp is unlit, a player had lit it, and changing its
   description put it out. The player was told nothing. Every authored field that also changes in play is open to this.
8. **Taking the place away strands whoever is inside.** They were told nothing. They could still talk. `look` had no room
   to show, and `out` answered *"You can't walk that way."* What was in their hands stayed; the bowl on the floor and the
   tomatoes in it went. The sync did not refuse and did not mention them.
9. **The neighbor's door then throws an error** (*"Something went wrong there … Reference WE92"*) until the next restart.
   After it, the door says *"Nothing lies that way yet."*
10. **The door does not heal when the place comes back.** With the hut synced in again it still said *"Nothing lies that
    way yet."* I did not try having the neighbor save the room again, which boundary.md says is the cure.
11. **An empty pack must still have an empty `content/` folder**, or the sync fails with a raw file error.
12. **The new exit is not a word you can type.** `hut` is not understood; `go hut` is.

**`title offline` is the gentler way out, and it ships.** On a second place it moved the person inside to a marker that says
what happened, and answered the one who ran it properly. Even so, the person moved **was sent nothing**: they found out by
looking. It took 389 ms, and stopped the loop for about 100.

**Somebody signed out in the hut** when it went came back in the lounge, with no word about why.

## What the second player noticed

| | |
|---|---|
| the first sync (standing next door) | nothing on screen: no frames at all. The game did not answer for 4.3 s |
| a later sync, in the middle of a conversation next door | nothing on screen; a 5.0 s stop. The registrar's question was still open |
| the neighbor's room saved with the new door | **nothing, not even the door.** Their open room card was not updated; the exit showed at the next `look`. A 0.3 s stop at one door, 0.5 s at the other |
| **anywhere in the game** | the hut's emote. `;hutknock` worked for a player who had never been there |
| inside the hut, a line changed | the card updated itself with the new words; the lamp went out unannounced |

So the test's exception is not met either: the one thing they should notice is the one thing they are not told.

## What was left after it was taken away

- **Gone:** the rows, the recipe, the emote, the rule.
- **Left:** both titles (`/world/hut` and its maintainers group's own), the group and its member, the install record, and the
  neighbor's exit. Players' maps and saved places still name it. Nothing says so, and no command clears them: the pack still
  has a status, with *no open conflicts*.

## The numbers

| | took | longest stop |
|---|---|---|
| sync, folder alone, 2 rows | 0.6 s | 158 ms |
| first sync, told of the installed packs | 5.0 s | 4.25 s by `/stats` |
| the same, nothing changed | 5.5 s | 4.95 s |
| a line changed | 5.6 s | 4.90 s |
| lamp removed | 9.5 s | 4.21 s |
| everything removed | 5.4 s | 4.19 s |
| put back, just after a restart | 10.4 s | 5.88 s |

Stops were timed from outside by asking `/healthz` every few milliseconds. `/stats` keeps only the worst since the start, so
its figure is quoted where it was a new worst. The machine was running other builds, so read these as sizes, not as a benchmark.

## The smallest honest `publish`

1. **A folder, and who may.** Whoever holds the ground, not only the executive.
2. **What is installed comes from the database, not from reading every pack again.** The rows and install records are
   already there. This is most of the pause, and it also cures the refused `extends:`.
3. **The author is on the pack's roll from the first publish**, so the second one works.
4. **Say who is inside before anything is written**, and move them out as `title offline` does. Tell them.
5. **Close, change, open:** `title offline`, sync, stand the rooms up fresh, `title publish`. That brings in new things and
   leaves no half-changed room. It also puts out lamps, so what players did needs a rule: a publish keeps it, or says it won't.
6. **Unpublish as its own act.** Titles, group, record and the neighbor's door are dealt with, not left.
7. **The door:** mended when the place returns, never an error when it goes, and shown on an open room card.

A list of folders for the start-up is **not** needed to keep a place across a restart. It is needed only to pick up a newer
version at start-up, or if the database is rebuilt: a content reset would lose the hut. *(Reasoned; not tried.)*

## What I did, and decided

- **The shim:** `pack sync` takes an absolute folder in place of an id, and `<folder>@all` passes the installed packs as well
  (`PackSyncController.ts`, a few lines). Nothing else in the engine changed.
- **The pack** is in `spike-hut-pack/`: a zone, a room, a lamp, a person, a recipe, an emote and a rule, with no code. It ran
  from a folder outside the repo. That copy is version 2, after the edits.
- **The door** opened from the testbed plaza, saved by a player on the testbed's committee.
- **The conversation next door was held elsewhere.** Nobody on the plaza has anything to say, and the talkers I tried could not
  be cloned there. So the second player talked to the infirmary's night registrar, while the hut synced and while that room
  got a door to a second tiny pack, a shed.
- **The recipe was never cooked.** The hut's first version had no pot, which was my mistake. With one, `cook` said the hands
  have to learn it first, and I did not find the way to make this salad by hand. That is the recipe's and not the sync's.
- **Not tried:** whether somebody stranded recovers by signing in again; a conflict between the author's edit and a live one;
  a pack whose words clash with another's; a pack with scripts; a content reset.
- **Time:** about 25 minutes with a game up, of which three starts took most (264 s and 195 s for the two I timed).
