# trade-hospitality

The hospitality trade — a **capability pack** (it ships `source/`). Root
`/trade/hospitality`.

- `source/thing/IceBin.ts` — the insulated ice holder (a vacuum-insulated Flask whose interior is ice; a recipe's `ice:` draws from it).
- `source/thing/Tap.ts` — the dispensing station: a `Placing` fixture that is a `tap` tool; the keg it draws from rests beside it in the room, where the gather walk already sees it.
- `content/thing/` — the tools, the stations, the nine glasses (`category:` is the glassware par key), the house tablet.
- `content/idea/material/` — the house-made juices the press yields.
- `documents/recipes/` — the four `press-*` recipes. The drinks are goods: the menu's recipes ship in `cuisine` (`recipes/cocktail`, `hot`, `poured`).
- `content/place/{bar,cellar}.yaml` — the bundles a venue populates by reference.
- `documents/archetypes/hospitality.archetype.yaml` — the venue archetype (`archetype.materialize()` (`hospitality')` builds the test venue).

Tests: `pnpm --filter @saxonberg/content-trade-hospitality test` — `source/__tests__/menu.test.ts` builds the venue from the archetype, stocks it from cuisine's and the trades' rows and orders every menu line.

Since the review of the libations MR the bar's own steps ship here too: `muddle`, `strain`, `garnish`, `mix`, `serve` under `documents/cmd/crafting/` with their controllers in `source/idea/cmd/crafting/`; the shaker, mixing-glass and muddler rows author the verbs they confer. `pour`/`stir`/`wash` stay platform (a pot pours and stirs too; a basin washes anything); `menu`/`order` are platform `retail`.

`source/` ships the classes only this trade names: `IceBin`, `Tap`, and
`GlassRack` (the glass pool's home — an open container; the kernel knows
no rack class, only that the gather walk descends open containers).

The bar's four workings are authored on the instruments that perform
them — shaker (`shaken`), mixing-glass (`stirred`), muddler (`muddled`),
bar-spoon (`built`). The kernel keeps no technique table: a trade that
presses or churns names its own working on its own tool.
