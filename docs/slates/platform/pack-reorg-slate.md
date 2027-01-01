# Pack reorg slate — every shared thing in a pack that says what it is

> **Status: MOSTLY BUILT** — `cuisine` (!936), then everything else with the three folders (!961)
> → [content-packs](../../subsystems/content-packs.md)
> **Left:** whether `/stuff` goes away · what a wood belongs to, the forester or nature
> **Size:** a tail

> **Maturity:** mostly built · 2026-12-31

Opened 2026-12-29 by the owner, reviewing food and drink (!936): *"both of those I really want to eventually get down to almost nothing, and hopefully even get rid of them in favor of more specialized packs"*, and *"make sure we document the
rest of it I dont wanna forget we need to reorg our content packs."*

## What was built, 2026-12-31

!961 first filed what lay off its pack's ground in a folder called `elsewhere/`, 1,116 files of 37 packs, and left it for a later build. That was the design session's mistake,
and the owner said so before it merged: *"almost everything went in elsewhere/. the whole point of the build was to put things where they belong and this elsewhere dir is
almost all of it. what are we going to have to do to do it for real"*. So the same branch did it: *"yeah do it, /nature is fine, room kinds in platform"*, and to the design session, *"yeah /nature is right"*.

**An address may change only when it is on a one-to-one list of moves** (`tools/pack-folders/emptied.yaml`, 1,117 of them). Every other address is as it was, every mention follows, and the
proof is the whole world installed before and after, each row and document compared word for word through that list.

| where it is now | what |
|---|---|
| `/nature`, pack `nature` | every species and biome, whoever farms or ships it; the materials nobody has to make; aromas, sensations, body modules, size charts |
| `/goods/{arms,clothing,furniture,tools,tableware}` | the goods, and the recipes that make them (the smith's sword is a good; how he makes it is the trade's) |
| `/platform` | what the engine hands out (`/platform/thing/issued/…`: coin, key, card, corpse), the kinds of room, wall, garment, vessel and person anybody extends, the fireboxes |
| `/trade/<x>/idea/material/…` | a material that trade makes: flour, dough, lamp oil, milk |
| `/system/arcana` | the library of spells and magic items |
| `/religion/jeruelism`, pack `jeruelism` | the faith, out of the lounge's pack |
| where they were | wiki pages, addresses, agencies, the platform's own roots: never misplaced, and now said in the manifest (`grounds:`) |

Two calls the build made. **A room that comes furnished is a good**: the bathroom, bedroom, living room, kitchen, warming hut and drop-in restroom name beds and lamps,
which are goods, so they are furniture's; the bare kinds of room and wall are the platform's. **The Compact's offices stay with the
platform**, which cannot start without them.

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

## Open

1. **A substance a trade wins but does not make** (oak, granite, salt) is nature's today. Ruling 2 read strictly sends oak to forestry.
2. **Does `/stuff` go away?** Only the reference world still has rows there (its rivers, lanes and ships).

## See also

[content-packs](../../subsystems/content-packs.md) · [content-packs-slate](./content-packs-slate.md) · [pack-boundary-slate](./pack-boundary-slate.md) · [pack-seams-slate](./pack-seams-slate.md) ·
[gitlab-and-packs-slate](./gitlab-and-packs-slate.md) (*which packs are really platform*)
