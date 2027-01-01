# Pack reorg slate — every shared thing in a pack that says what it is

> **Status: STARTED** — the first piece, `cuisine` at `/goods/cuisine`, shipped in !936
> → [content-packs](../../subsystems/content-packs.md)
> **Left:** `generic-objects` and `base-library` taken apart · the `/goods` packs after
> cuisine (clothing, arms and armor, furniture, tools, tableware) · a home for species,
> materials and smells (perhaps `/nature`) · `/arcane-library` off the top level · the
> rows trades still ship under `/stuff` · one root per pack for content and documents
> **Size:** a build

> **Maturity:** sketched · 2026-12-29

Opened 2026-12-29 by the owner, reviewing food and drink (!936): *"both of those I really want to eventually get down to almost nothing, and hopefully even get rid of them in favor of more specialized packs"*, and *"make sure we document the
rest of it I dont wanna forget we need to reorg our content packs."*

## Where it stands: `elsewhere/` is the list

Since !961 a pack keeps what is not on its own ground in `elsewhere/`, so what this slate has to move can be seen: **1,116 files in 37 packs** (2026-12-31), 878 of them in
`generic-objects`, `species`, `base-library` and `arcane-library`. `scripts/elsewhere-baseline.txt` has one line a pack, a number may only fall, and a new pack may not have the folder. 215 of
the files lie on *another pack's* ground (173 wiki pages under `/wiki`, 32 of the platform's documents under `/compact`): moving one changes which pack ships it. `tools/pack-move.py` takes a
list of moves by address and has a dry run; it does not move code.

## What is ruled

1. **`generic-objects` and `base-library` shrink to almost nothing**, in favor of specialized packs, and go if they can.
2. ⭐⭐ **One owner for each substance; as many goods made of it as anybody likes.** The trade whose process makes a stuff owns it, and there is never a second one. A good made of it (what is bought, ordered, worn, sat on) belongs to a product
   pack; another pack's version `extends:` it.
3. **A product pack depends on the trades, never the reverse.** A trade ships its process, tools and commands.
4. ⭐⭐ **A pack has one root, and its content and its documents both sit under it**, so one grant gives a committee both: `<root>/<branch>/…` (`thing`, `idea`, `agent`, `place`) for content, `<root>/<kind>/…` (`recipes`, …) for documents. The
   trades already do this.
5. **`/goods/<pack>` is what you get**: made or grown for people to use. `/trade` is how it is made.
6. **What belongs to a people goes with its culture** (brakk, a way of laying a table).
7. ⛔ Not `/stuff/<pack>`: `Stuff` is the live object and a document is not one. Not `/library`: a trade is one too. No new pack at the very top.

## What is there to move (counted 2026-12-29, before cuisine moves)

| would become | from | rows, about |
|---|---|---|
| `/goods/clothing` | `generic-objects`: clothes, footing | 35 |
| `/goods/arms` | `generic-objects`: arms, armor, traps | 30 |
| `/goods/furniture` | `generic-objects`: fixtures, fireboxes, surfaces, the bed and seat kinds | 45 |
| `/goods/tools` | `generic-objects`: gear, instruments, timepieces, casting | 50 |
| `/goods/tableware` | `generic-objects`: vessels, cutlery; `base-library`: place settings | 25 |
| materials | `base-library`: metals, woods, rock, earth, gases, tissues, textiles | 200 |
| smells, tastes, sensations | `base-library` | 180 |
| species | `species`, and what fishing, forestry, ranching, mining and others still ship | 260 with the crops |
| buildings | `generic-objects`: `stuff/place` | 15 |

The rest of `generic-objects` is odds and ends that belong to somebody already: the coin, the payment card and the key, the corpse, the person and the cat, rags and sweepings, the bandage, the flush valve.

`arcane-library` (wands, scrolls and spells, 46 rows) is a pack of this kind already, filed at the top level as `/arcane-library` with its rows under `/stuff/{idea,thing}/magic`.

## Open

1. ⭐ **Where nature lives.** Species, materials and smells are there before anybody made anything, so they are not goods. `/nature` was said and not ruled. One root or three?
2. **Who owns a substance no trade makes**: water, air, granite, oak. Mining and forestry win some of them; does the material follow the trade that wins it, or stay with nature? (Rule 2 read strictly sends oak to forestry.)
3. **Buildings.** The kinds of room and wall: goods, a pack of their own, or construction's?
4. **What stays in the platform.** The person, the corpse, the coin, the key: things the engine itself hands out.
5. **Is `arcane-library` goods?** A wand is; a spell is not. By rule 4 they want one root.
6. **Do `/stuff/thing` and `/stuff/idea` go away**, or stay as the commons for whatever has no pack?
7. **One build or several.** A move changes addresses everywhere and is proved by the same checks whatever its size, so a few big moves cost less than many small ones; but each blocks every other build in flight while it lands.

## What cuisine leaves for the next one

`tools/pack-move.py` is the script: it moves rows by rule and rewrites every reference, with a dry run, and can be pointed at another
pack. What it could not see, and a hand had to: tests that build a path from pieces, prose that names a path, and a row's `extends:`
that crosses the new border the wrong way. Two gates hold for every pack here: `lint:goods-packs` (a trade never depends on a goods
pack) and `lint:one-substance` (a substance is defined once).

## See also

[content-packs](../../subsystems/content-packs.md) · [content-packs-slate](./content-packs-slate.md) · [pack-boundary-slate](./pack-boundary-slate.md) · [pack-seams-slate](./pack-seams-slate.md) ·
[gitlab-and-packs-slate](./gitlab-and-packs-slate.md) (*which packs are really platform*)
