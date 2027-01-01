# Three folders in every pack — requirements

> **Status: AGREED — the owner, 2026-12-31.** **Kind:** refactor/sweep · **Leads from:** content
> **Runs alone**, right after the spelling rename (!957) and before every other build. Nothing else may be open while it is.
> Seeded by [publication-slate](../slates/platform/publication-slate.md) § *A pack says plainly what is what*.

**What it is for [the owner]:** *"we should be explicit about what gets filed where. Looking at this I would have no idea what's what."*

## What changes

```
trade-hospitality/
  pack.yaml                                    root: /trade/hospitality
  content/thing/back-bar.yaml                  was content/trade/hospitality/thing/back-bar.yaml
  documents/recipes/martini.recipe.yaml        was content/trade/hospitality/recipes/martini.yaml
  documents/msh/last-call.msh.yaml             was content/msh/last-call.msh
  source/idea/cmd/crafting/MixController.ts    was src/idea/cmd/crafting/MixController.ts
```

1. **Three folders, one for each tree the game has.** What a file *is* can be read from the folder it is in, and nothing else decides it.
2. ⭐⭐ **A file's folder and name carry the record's path and kind; the file holds the data.** `documents/desserts/summer/tart.recipe.yaml` is a `recipe` at
   `<root>/desserts/summer/tart`, and everything in the file is the recipe's own. Scripts and wiki pages included.
   - **The folder is the address**, as it is for content and source. No folder name is special: an author may keep recipes wherever they like. The owner:
     *"its my content I should be able to organize it how I want. but everything is still path addressed"*.
   - **The kind is said once**: in the name on disk, in `kind` on the stored record (which is what a search reads), and never inside the body.
3. **Every path is written from the pack's own ground**, and that ground is said once, in `pack.yaml`.
4. ⭐ **What a pack still puts on somebody else's ground goes in `elsewhere/`**, with its whole path:
   `elsewhere/stuff/content/idea/species/carp.yaml`. *One pack, one root* was ruled on 2026-12-29 (pack-reorg-slate, 4); 47 of our 73 packs break it, with 1,473
   files, most of them under `/stuff`. This build does not mend that. It puts them where they can be seen, and a count that may only
   fall. The reorganization empties the folder, and a stranger's pack may not have one.
   The owner: *"I'm not wild about this elsewhere thing but if it has to be it has to be. the whole point is to get shit where it belongs. and if it's just
   placeholder test shit who cares just put it wherever out of the way."* So:
   - **It is a waiting room and not a feature.** Whatever can go where it belongs without changing an address goes there now.
   - **`test-fixtures`** (353 of the files) goes in whole and is left alone. It is not in the count, and no time is spent on it.
   - Of the other 1,120 or so, about 755 are four library packs (`generic-objects`, `species`, `base-library`, `arcane-library`) that the reorganization takes apart.
5. A file in the wrong tree, or a document whose name does not say a declared kind, **stops its pack's install and is named**. Today it quietly becomes a row.
6. ⭐ **In the editor a person edits the body, and the interface holds the rest.** The owner: *"we should put controls into the interface to force them to fill out
   what needs to be filled out and the only part you edit freely is the script or the data block"*. A new document asks for its folder, its name and its kind, and is
   not made until all three are given. The kind picker offers what a person may make. After that the kind is shown beside the body and does not change. An agent's
   `write` of a new document names its kind too. *New text* becomes this, and no longer makes a `texts/` folder of its own.
7. ⛔ **Nothing guesses.** The owner: *"no guessing, you need to fail when people dont do things right."* What the installer skips or fills in without a word today
   stops the pack and is named (the plan's D14 lists each).

## What does not change

- ⭐⭐ **Not one path in the game.** Every row, document and class answers to exactly the address it has now. A list of every address, taken before and
  after, is the proof, and it must match to the last one.
- No row's or document's content, but for a script, whose text moves under `source:`.
- No pack gains, loses or trades anything.

## The surface

`pack` and the browser editor show the three folders. An author who opens an old bookmark finds the thing: its address did not change. Nothing else is
seen by a player.

## Size *(counted 2026-12-31)*

73 packs · 4,080 rows · about 3,430 documents of 62 kinds, 1,203 of them command views and 956 reasons · 211 wiki pages · about 80 settings and 60 kind
declarations, which are documents too · 1,010 code files. Every tool, check and test that knows `content/` or `src/` learns the new names; the hand-written lists of
them are the risk.

## How it is done

By a script that can be run again, so that it can be made again on top of whatever landed last. The move and the change to the installer are one merge. The
script stays until every branch that was open has been carried over, and then goes.

## The drive

| # | does | sees |
|---|---|---|
| 1 | the list of addresses, before and after | the same, all of them |
| 2 | start on a database that already holds the old layout | nothing is reported changed, added or gone |
| 3 | start on an empty one | the same world |
| 4 | walk the lounge, the bar and Market Street; order; read a wiki page; `help` a verb; run a script; an emote | as before |
| 5 | edit a row and a document in the browser, `pack sync` | they go live, from the new places |
| 6 | put a document whose name says no kind in a pack, and a row in `documents/` | each stops that pack's install, named |
| 6b | put a recipe in a folder of your own (`documents/desserts/tart.yaml`), from a pack; and make a text in a folder of your own in the editor | each is its kind, at that address; the editor will not make one with no kind picked |
| 7 | follow a merge on a running world, as the live box would | it says it needs a restart, and comes back whole |

## Not in it

Emptying `elsewhere/` → [pack-reorg-slate](../slates/platform/pack-reorg-slate.md) · homes, publishing, licenses → packs-and-homes · names that begin with `./` or
`/pack/` → packs-and-homes.
