# Dairying — making milk keep

The dairy trade, as a reader finds it. Shipped by the dairy build
(2026-10): the capability pack `trade-dairying` at `/trade/dairying`, the
Heart's Delight dairy farm and co-op creamery, and Rejection's goats.

⭐ **Milk is what you have to do something with TODAY.** It turns in about
a game day warm and keeps several days cool (`milk.yaml`: `Ea` 60 kJ/mol,
`a_w` 0.99 — derived from the shipped growth dials and pinned by
`Freshness.hold.test.ts`). Every product of the trade is a way of making
it keep, and every one rides shipped substrate: the pack ships **no verb,
no controller, no Api**.

## The chain

| act | what happens | substrate |
|---|---|---|
| `milk cow into pail` | litres of the animal's own milk; the milker's identity stamped on it; unwashed hands put `e-coli` in it and on the pail | `ProducingMixin` (`taps.md`) |
| `pour pail into pan`, wait, `pour pan into pail` | the charge **stands** (`restDays`), then the skim draws off and **stops at the cream** — a share derived from the milk's fat | `SettingPan` = `FractionatingMixin` (`fractionation.md`), schedule `milk-setting` |
| `pour pan into churn`, `churn` | between ~283 and 291 K the cream **breaks** (churned cream); too cold it will not come; too warm it comes greasy (`fair`) | `Churn` is the kernel's `HandWorkedMixin` (`handWorkPlan` → `workByHand`); ⭐ `churn` is this pack's own verb (`cmd/crafting/churn.yaml` + `ChurnController`, afforded by the `Churn` class) since controller-liquidity W18 — it was an arm of `stir` |
| `pour churn into jug` | buttermilk draws off; **butter** is the residue — a `fat`, so every fried recipe takes it. ⭐ Butter is a `Fat` material (idea-rows, 2026-12; it was a generic `Food` with milk's figures and no melting point): it melts at **305 K** (milk fat's final melt), so by a hot hearth it runs and in the cool creamery it stays firm — below its point it sets inside its crock, as tallow does, and a cook cannot ladle set butter cold. Cheese carries a cheese's figures | schedule `churning` |
| `put vat on hearth` | the vat sits on the lit fire and warms; the thermometer reads it | `put`'s placement + the furnace couple (`heat vat` retired in controller-liquidity W7c) |
| `pour crock into vat` | a crock of whey IS a living lactic culture: the pour pitches the batch; milk poured into the crock feeds it | profile `whey-starter` (`kind: culture`) |
| `pour rennet into vat` | the batch **rekeys** to renneted milk — a firm curd — whatever the order of rennet and starter | profile `soft-curd`'s `transforms` (`maturation.md`) |
| (wait) | the batch sets: the vat holds whey over a curd whose share derives from the milk's fat and protein | profiles `soft-curd` / `firm-curd`, `leesShare` |
| `pour vat into pail` | the whey comes off down to the curd; poured into the crock it is next time's starter | the lees split |
| `pour vat into hoop`, `get stone`, `put stone on hoop`, wait, `get wheel` | the curd **drains and sets** in the hoop's shape; pressed, it is drier and keeps longer. ⭐ The whey runs to what is under the hoop — a pail it stands on, else a puddle of whey on the floor under a hoop on a bare board — a band under the curd's grade (the one drip, matter-model-overlaps D10) | `Hoop` = a kernel `Mould` (`mould.md`); the curds' `drainSetting` |
| `cure wheel` | salt binds water — the hard wheel's second hurdle; the same wheel comes back, still what it was made from | trade-cooking's `cure`, which finds dairying's `salt-wheel` recipe by its item slot |
| `put wheel on rack` (the cheese room) | the wheel **ripens** by its own temperature: young · coming on · ripe · (soft) over · (too warm) dead | `Wheel` = `RipeningMixin(PortionedMixin(CuttableMixin(Provision)))` (`maturation.md` § the discrete twin) |
| `cut wheel`, `get wedge from wheel`, `shelf consign wedge` | eight wedges, neat with a knife and ragged without; one carried off keeps the wheel's state (not its ripening) and sells on the co-op shelf. A recipe that wants *one cheese* draws a wedge off a cut wheel | the kernel's `PortionedMixin` (`crafting.md` § A whole food in portions); it was `split wheel` until food had its own act; `retail.md` |

## Heat, and its cost

A vat on the fire integrates its own trajectory, so heat outside a recipe
**already kills**: `Freshness`, `Contamination` and the batch's culture
each die above their own threshold. ⭐ **The scald mark**: a batch whose
peak temperature since the fill passed its profile's `scaldAboveK`
(355 K for a curd) sets `poor` — pasteurizing at about 63 °C is safe;
boiling is not. ⚠ Milk scalded in a POT and poured into the vat arrives
unmarked (the mark is the batch's, not the payload's) — the deferred
`BulkPayload.peakK` seam.

## Ice cream (food-and-drink, 2026-12-26)

`sweet-cream` (cream and sugar, into a jug) and `salted-ice` (a block of ice and salt) are two recipes and no new verb.
Shut the jug in an icebox with the salted ice, open it to `stir` as the cream stiffens, and it comes out as a batch of
ice cream; plain ice is not cold enough to set it. Left alone it sets coarse, a band down; left out it melts back to
sweet cream. The physics is thermal.md § *Salt and sugar lower it*.

## A live ferment holds spoilage

While a batch with a strain is converting — or a culture is alive, or a
wheel is ripening — **the population is the flora**, and the spoilage
gauge holds (`SpoilageHolding`, asked by `Freshness`). ⚠ Contamination is
never held: a raw-milk cheese keeps its pathogens, which is the point of
pasteurizing.

## The species reach the cheese through the numbers

Three milks share the tag `milk` (cow, ewe, goat), so one schedule and
one profile serve them all. Cream and curd shares are
`CompositionShare`s evaluated against each milk's own fat and protein —
ewe's milk gives about twice the cow's curd with nothing authored per
species. A batch remembers what it was made from (`madeFrom`) and the
wheel's taste names it (*made from goat's milk*). **A fourth dairy animal is a material row and a
tap line.**

## The herd

A tap has a **sex** (`TapSpec.sex` — a bull refuses in his own voice) and
a **rest** (`restDays` — a cow dried off and returned is still dry if
redrafted inside it, and back in milk after). A herd book's
`femaleFraction` is a herd fact; a drafted head's seeded sex is applied at
the draft. A **vell** comes only off a young head (`ButcheryYield.maxAgeDays`)
— the dairy farm's calf register is the creamery's rennet supply.

## The venues

- **Heart's Delight** — the dairy farm on the flats south of the gate (the
  byre: herd book, calf register, a pail, a block for the bull calves),
  titled to the dairy household; the **co-op creamery** southwest of the
  gate (pans, churn, vat, hoops, the starter crock, the rennet jar, a dairy
  fire, press stones, a salting trough, the co-op's shelf), titled to the
  `creamery-coop` organization; the **cheese room** below it at 284 K.
- **Rejection** — three nannies in a pen west of the yard gate, with a
  pail, a pan, a crock, a small vat and a hoop. Rows only: Rejection still
  ships no TypeScript.

⭐ **A second creamery is rows.** Nothing here names a venue.

⭐ **The crock remembers** (matter-model-overlaps D11). The starter crock is
terracotta — porous past holding water bare — so it learns a tenth of what
it held (the cream's own smell among it) and gives that back to the next
milk, losing what it gives; `wash crock` spends up to half of it a wash. A
glazed crock seals and remembers nothing. It is the wall's one exchange
([faces.md](./faces.md)), the same one an oak cask runs.

## Discipline

`dairying` (ISCED 0721), a specialization of `fermenting`. Credited by the
setting and churning draws (the schedules' `discipline`), a fill into the
hoop (the mould's `discipline`), and the rennet, scald and ricotta
recipes. Competence grades; it never gates.

## Deferred

- Staffing the twice-a-day tap → `ranching-slate`.
- NPCs buying cheese and butter → `nutrition-and-fitness-slate`.
- Whey to pigs, feeding anything → `ranching-slate`.
- Calving as the lactation's cause (`freshen` is the seam) →
  `ranching-slate`.
- Fluid milk sold cold, the separator, HTST → `cold-chain-slate`.
- Salt in the hoop; rind care, bloomy and blue moulds; `BulkPayload.peakK`
  → `dairy-slate`.
- Cured meats composing `RipeningMixin` → `cooking-slate`.
- ⚠ The kill curve is about half as temperature-sensitive as real milk
  pathogens (flash pasteurization under-kills) → a finding on
  `spoilage.md`.

## History

- **2026-10-16 — the browser walks.** Three pails in the byre and two at
  the goat pen (more than one milker); the creamery and its cheese room
  each HANG a lantern (`adornments:` — a lamp loose among the props lights
  nothing), and the creamery authors `extent: 5`, because every Delight
  room otherwise takes the zone's 20 m cell and a 400 m² room reads
  `very-dim` under any lantern. The cheese room keeps the cell: sized, its
  racked wheel spoiled (suspected atmosphere, not traced).

- **2026-11-20 — matter-model overlaps (MR !644).** Whey runs to what is
  under the hoop by the one drip (a puddle on a bare board); the terracotta
  starter crock and the oak churn remember what they held and `wash` spends
  it; a glazed crock remembers nothing.
