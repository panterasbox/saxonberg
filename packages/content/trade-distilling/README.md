# trade-distilling

The distilling trade — a **capability** pack (it ships `src/`).

- `src/thing/SpiritBottle.ts` — `/platform/thing/Package` with the spirits
  preset (0.75 L, sealed, `spirit` keyword). Every filled bottle is a row
  over it.
- `src/thing/Still.ts` — the distiller's station: the furnace family's
  composition plus the `still` tool capability.
- `content/trade/distilling/idea/material/` — the worts, the washes, and the
  spirits as substances (`spirit/`; the `tags` carry the recipe category).
- `content/recipes/`, `content/maturation-profiles/`,
  `content/fraction-schedules/` — the mashes, the infusions, the ferments
  and the cuts.
- `content/trade/distilling/thing/` — the stills, the mash tun, the vats and
  casks, the still book, the racking, and the empty spirit bottle.

⭐ The **filled** bottles are goods and ship in `cuisine`
(`/goods/cuisine/thing/drink/spirit-bottle/…`), which depends on this pack;
this one never names them (`lint:goods-packs`). The producers' premises (the
yards below, their stock, their outfits, and Volk) are rows of the place they
stand in, `/world/terminus/city/goods-yards/`.

A corpo pack supplies capital + the mark; a corpo-owned producer
points UP at its owner. The trade
names nobody downstream. Every stub trade names
`/world/terminus/city/counting-houses/distributor/thing/counter` in its hand's `consigns` config.

## ⭐ The roster — who makes what, and why it is legible

Four producers consign onto the one cash-and-carry counter. The shelf is
meant to *take a side* (corpos-slate), so every row has an owner with an
ethos and a position:

| producer | what it is | rows |
|---|---|---|
| **Veshko's yard** (`/corpo/veshko`) | the volume distillery — the Ruthless Optimizer | the six **unbranded rail** pours (gin, vodka, whiskey, light + dark rum, tequila) **and** Volk |
| **Hollis's floor** (`/corpo/hollis`) | mass retail; distills **nothing** | Old Hollis, Hollis Cane — Hollis's mark on Veshko's liquid |
| **Crowsfoot** | the small house across town | its premium gin **and** the four botanical specialties — bitters, orange and bitter liqueur, aperitivo |
| *(the cash-and-carry)* | the distributor — brokers, produces nothing | — |

**Same still, three positions.** Veshko's whiskey is sold unbranded on
the rail, and again as *Old Hollis* wearing Hollis's mark. A curious
player who reads `interiorMaterial` finds the same liquid at two prices —
the Kirkland structure, and the point of the whole exercise.

⭐ **The rail carries no mark, so it lives at the goods' own paths**
(`/goods/cuisine/thing/drink/spirit-bottle/gin`), not under Veshko's yard; only the
stock line that names it says who makes it. That gap is deliberate: **the corpo is in
your glass even when there is no mark on the bottle.**

⭐ **The independent has a real position, not a curiosity's.** A negroni
needs bitter liqueur, a spritz needs aperitivo, an old-fashioned needs
bitters — so a bar cannot serve its menu without dealing with Crowsfoot,
however much cheaper the corpo's rail is.
