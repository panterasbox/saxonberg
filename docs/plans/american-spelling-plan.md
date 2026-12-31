# American spelling: the word list

**Status: AGREED by the owner, 2026-12-31. Nothing is renamed until food-and-drink (!936) is on master.**

One sweep changes the British spellings in code, content, docs and saved field names to American ones. There are no
requirements: nothing new is designed. This page is the judgment part. Counts are whole words on food-and-drink's branch
(`abf103eb9a`, 2026-12-31) and are recounted on the merged code before the sweep starts.

**Size:** about 19,000 uses across the server, the content, the docs and the client.

## The four that needed a ruling (owner: "this is good")

The American word is already taken, or both spellings ship.

| # | today | the problem | ruled |
|---|---|---|---|
| 1 | the `draught` command (a fire's air: `draught forge wide`) | `draft` is already a command: cut one head out of a herd | **`damper`**: `damper forge wide`. No command has that name |
| 2 | `storey`, `storeys` (floors of a building) | `story` is a word of the narrative side | prose says *two-story*; the field and code names become **`level`**, `levels` |
| 3 | `mould` (the form you cast in) | American uses `mold` for this and for the fungus, and the fungus is already `mold` here | **`mold`** for both, as Americans write it. Code that needs both at once says `castingMold` |
| 4 | `whisky` (blended, grain, malt, vat) beside `whiskey` | both spellings ship; Scotch keeps *whisky* even in America | **`whiskey`** everywhere |

## What changes

| group | uses | examples |
|---|---|---|
| -our → -or | 3,970 | colour, behaviour, labour, neighbour, vapour, flavour, favour, honour, odour, parlour, armour, harbour, rumour |
| litre, metre → liter, meter | 3,590 | and milli-, centi-, kilo-. Printed amounts change: *two liters* |
| mould → mold | 2,770 | mouldboard → moldboard, moulder → molder, smoulder → smolder |
| -re → -er | 1,820 | fibre → fiber, centre → center, theatre → theater, calibre → caliber, nitre → niter |
| doubled L → single | 1,690 | labelled, traveller, modelled, fuelled, signalling, levelled, jeweller |
| -ise, -yse → -ize, -yze | 970 | normalise, recognise, organise, optimise, analyse |
| grey → gray | 700 | and the invented herb: greywort → graywort, grey-draught → gray-draught |
| plough → plow | 470 | the command is already `plow`; the tool, its parts and the ice plow follow it |
| -ce / -se | 440 | defence → defense, offence → offense, licence → license; the verb practise → practice |
| ae, oe → e | 180 | anaesthesia → anesthesia, anaemia → anemia, pharmacopoeia → pharmacopeia |
| one at a time | 680 | moult → molt · judgement → judgment · aluminium → aluminum · yoghurt → yogurt · sulphur → sulfur · gaol → jail · kerb → curb · tyre → tire · artefact → artifact · cheque → check · jewellery → jewelry · pyjamas → pajamas · haulier → hauler · learnt, spoilt → learned, spoiled |

`draught` in the sense of a current of air becomes `draft` in prose (*drafty*). A drink of potion stays `draught`.

## What a player notices

- **Commands typed:** only `draught` → `damper`, and `fire … --draught` → `--damper`.
- **Item names:** the plow and its parts, every mold, gray things (wolf, hood, mullet, cast iron), aluminum, yogurt,
  naphtha and turpentine vapor, whiskey, graywort.
- **Printed amounts:** liters and meters.
- The old spelling stops working as a name for the thing. Old spellings are not kept as aliases.

## What stays

- **`catalogue`** (owner, 2026-12-31).
- **`programme`** (owner, 2026-12-31): the row a home is stamped from (`house-programme`, `programmePath`). Each home is a
  copy that runs it, a program inside the program, and the spelling keeps it apart from the stream's `program`. Only the
  handful of casual uses in docs (*a research programme*) become *program*.
- **Proper nouns:** the Greywater, its places and its Line.
- **Spellings Americans use too:** aether · marshaller · cancelled · dialogue · ochre · omelette · burnt · archaeology ·
  aesthetic · towards, backwards, afterwards · draught, for a potion.
- **`tonne`:** the metric ton, a different unit from the American ton.
- **British words that are not spellings:** byre, fortnight, autumn, maize, cupboard. Choosing those is voice.
- **Latin names, quoted text and other people's names.** A species, an outside license and a library's own field names
  are never touched.

## How it runs

1. **After the merge:** recount, and check which other builds are open.
2. **The rename is a script** that reads this list and handles files, paths, class names, fields and prose together.
   A build that is open at the time can run it on its own branch instead of resolving conflicts by hand.
3. **One group at a time**, each its own commit, with the type check, the touched tests and the gates that read paths.
4. **By hand:** the four rows at the top, saved field names and setting keys (`mould.*`, `draught.banked`,
   `litresPerGameDay`), and every place where the new spelling already exists beside the old one.
5. **A lint** that refuses the listed British spellings, so they cannot return. It allows everything under *What stays*.
6. **Checks:** the full suite once, and existing drives that cross the renamed ground (casting, painting, farming, fire).
7. **Deploy:** a content reset, since content paths and saved field names change.
