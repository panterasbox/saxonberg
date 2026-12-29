# Crafting — the three branches & the repair economy

Crafting is the **transformation** stage of the economy: where raw
inputs become valued goods — the point at which value is minted. The
first build shipped the **served path** at Dave's Bar (the bulk
cocktail branch); the crafting-branches build grew it to **three
branches over the one skeleton** — the bar's bulk drinks, **smithing**
(discrete metal stock + heat → formed gear), and **cooking** (discrete
food stock + low heat → stamped edible meals) — plus the full
**lifecycle**: crafted → used → worn → sharpened/repaired → broken →
salvaged. Crafted gear is real gear: a forged blade's material, grade,
and condition are consumed by the shipped readers (`analyze weapon` /
`analyze response`, combat's instrument-delivery scale, the covering
stack).

The substrate (`lib/craft/`, `api/crafting.ts`, `CraftingLogic`,
`RecipeCatalogue`) is **general and reusable**; Dave's Bar, the
Hearthworks smithy, and the cookhouse are authored *content* over it
(templates + recipe Documents), never venue-specific classes.

## The model: crafting is location-agnostic

The thing crafting represents is **transformation**, which has nothing
to do with place. The primitive is:

```
recipe + maker + reachable tools/inputs + (fixed) control → stamped output
```

`CraftingApi` has **no "venue" concept**. Feasibility is **emergent** —
"can I craft this here?" reduces to "are the required tools + inputs
reachable from the maker?" There is **no `CraftingVenueMixin`** (an
early draft's mistake that fused recipe-knowledge, maker,
means-of-production, and the offer onto one Location flag). Each of
those is its own concept with its own home:

- **Recipe** — the transform spec, a `Document` (see below).
- **Maker** — the agent who performs the craft and is stamped as
  provenance. ⭐ **Nothing is composed to be one**: `resolveMaker` asks
  `Employed.isFulfilling(discipline)` — on shift, in a seat whose house
  lists the recipe's discipline under `fulfills`, standing somewhere that
  house operates. An Avatar and an NPC answer identically, which is what
  makes a PLAYER on shift the resolved maker. (Until the trades-and-labor
  build this was an augment-gated `MakerMixin` composed only on `Crafter`,
  an NPC class — so the grant was unreachable by a player.) See
  [employment.md](./employment.md).
- **Tools + inputs** — ordinary `Tangible` matter, wherever it
  physically sits; reachability is the only feasibility gate.
- **Offer / `Menu`** — a *curated* list of offered recipes, its own
  `Tangible` object you `read`/`order` from, decoupled from
  craftability, from where crafting happens, and from the maker.

"Dave's Bar" is therefore **emergent**: a room that contains a `Menu`,
a maker, and the matter. Remove any and you can't get a drink there —
with a diegetic reason, not a flag flip.

## Value-objects & vocabulary (`lib/craft/`)

- **`Grade`** (`Grade.ts`) — an ordinal quality band, the first quality
  axis. `GRADE_BANDS = ['poor','fair','fine','exceptional','masterful']`
  (low→high, doubles as the validation array). `Grade.of(band)`,
  `getBand`/`getOrdinal`/`renderBandWord`/`compareTo`/`min`/`max`.
  `deriveAtFixedControl(inputs, _control?)` = **weakest-link** (`min`
  across input grades), `fair` fallback for an ungraded craft; `_control`
  is the deferred skill seam (ignored in v1). A plain value-object, **not**
  a `Quantity` (grade is ordinal-categorical, not a measured scalar).
- **`Batch`** (`Batch.ts`) — ⭐ **the record of one making**: what went in, how spoiled it was, what the heat did to it, who
  made it and how well. Both routes use it, in the order a thing is made: what goes in is read as it goes in (`pour` a
  vessel's, `put` a thing, `bank` a build's contribution); `asPool(material)` / `asPiece(material, food)` say what it comes
  to; `intoPool(slot)` / `intoPiece(piece)` write it. `topUp` folds in what a vessel already held, `warm` heats the bowl it is
  ladled into, `flavorLeftIn` is what the frying fat keeps. It chooses, matches, spends and mints nothing: that is
  `CraftingLogic`'s. ⚠ A new fact about a made thing is a member here, never a second writer beside it.
- **`Pinch`** (`Pinch.ts`) — one seasoning's worth, in the hand: how much of what, and all it brings. See *Seasoning*.
- **`PlaceSetting`** (`PlaceSetting.ts`) — a recipe that uses nothing up: what makes a place at a table. See
  [spatial § `arrange`](./spatial.md#arrange-a-surface-laid-to-a-pattern).
- **`ToolCapability`** (`ToolCapability.ts`) — the capability
  **contract**: an **open** vocabulary (any kebab name a recipe's
  `toolCapabilities` and a tool row's `capabilities` agree on — the
  kernel keeps no list, so a pack that ships a `still` and the recipes
  that need one edits nothing here) + `ToolCapabilities.validateEntry`
  and the `CapabilitySpec` parameterized-entry shape (`kind`, **`verbs`**
  — the command-view keys the entry confers, the row's own data —
  `rate`/`control`/`technique`, `RATE_MIN`/`RATE_MAX`). There is **no
  workbench concept** —
  "workbench" is just the word for capabilities too heavy to carry: the
  pot and whetstone are portable capital, the anvil (60 kg — a fixture
  by encumbrance, not by flag) and forge are not, so camp-stew is
  possible in the wilds and a blade is venue-bound, diegetically.

⭐ **Grade is the only quality axis, and there are no rarity tiers** —
rejecting them is load-bearing (the crafting slate's decision, kept by
every build since). A Diablo-style *common / rare / epic / legendary*
stamp fuses four things this model keeps apart: **quality** is the Grade
verdict (earned, rendered as a band-word, never a number); **uniqueness**
is provenance (a named, attributed masterwork IS the "legendary item" —
earned, not dropped); **power** is horizontal and diegetic (better, never
bigger); **scarcity** is emergent economics (few exist, hard to make, a
famous maker) — never a stamped tier. Everything rarity buys — legible
specialness, the chase, named items — falls out of Grade + provenance +
the economy, without the loot-faucet treadmill that generates rarity in
the first place. For a consumable (a drink) rarity is a non-concept: it
is drunk and gone; only its Grade and who made it matter.

⭐ **A new capability KIND must pass the unitasker test** (the cooking
build): *does some recipe genuinely need a gate no existing kind
provides?* Every kind a recipe names is a thing every venue of that trade
on the server must stock — that is a kind's real cost. The `strainer`
passed (broth cannot clarify without it); a garlic press does not (it is
a `knife` application). The ROW axis is where variety goes, unbounded and
cheap: entries are parameterized (`{ kind, rate, control, technique }`),
so ten knives are one kind — a carbon-steel chef's knife with high
`control`, a rusty paring knife with low, a mezzaluna with a `technique`
stamp — and no kernel or recipe notices. Which is why *"one good chef's
knife is all you need"* is mechanically true here: `control` lives in
the capital and floors the outcome grade, so one fine knife carries the
roster and the gadget drawer adds nothing to any resolve — honest vanity
demand for the smith, the potter and the carver; sold and displayed,
never required.

## Mixins (`lib/craft/`)

All are registered in `lib/mixin.ts` (`Mixins.Graded`/`Tool`/
`Crafted`/`Maker`/`ManualBuild`, plus the material-axis
`Durable`/`Keen`) with a `MixinApi.isX` predicate. No
`#`-private instance state (proxy trap); persisted fields are public for
the Hydrator; per-field invariants ride accessor pairs.

- **`GradedMixin`** (`Graded.ts`) — the shared grade carrier (input
  bottles **and** `CraftedMixin`). The persist-string / value-object
  split: the persisted field is the band **word** (`gradeBand: string`),
  and the `Grade` value-object rides separate contract methods
  (`getGrade`/`setGrade` ↔ `getGradeBand`/`setGradeBand`). `setGradeBand`
  validates via `Grade.isBand`.
- **`DurableMixin`** (`lib/material/Durable.ts` — the wear-state axis of a
  physical object, sibling of `Tangible`/`Constructed`; **not** a crafting
  mixin) — the durable-good substrate: a `condition` (0..1, private
  `_condition` accessor pair clamping) that `wear()`s on **use, not the
  clock** (economy Law 2), plus `isBroken()` (the capability-loss
  threshold — see the lifecycle section; `repair` is its restore).
  Composed by tools, **weapons, and armor alike** (durability is not
  "tool"); narrow via `MixinApi.isDurable`. Its fast-cycling sibling is
  **`KeenMixin`** (`lib/material/Keen.ts`) — the edge axis, on `Weapon`.
- **`ToolMixin`** (`Tool.ts`) — the crafting **capabilities** layer:
  `capabilities: string[]` a recipe requires by kind. A `Tool` composes
  `ToolMixin(DurableMixin(…))` — a tool is a durable good that *also* offers
  capabilities; the durability lives on `DurableMixin`, not here.
- **`SteepableMixin`** (`Steepable.ts`) — the general **infusion**
  substrate: a solute that gives up an extract when steeped in a solvent
  (water + herb → draught, water + leaves → tea, later spirits/oil →
  tincture/infused oil). Carries `steepsInto: string` (the extract
  Material path) + the affordance for the **platform** `steep`
  verb, contributed OUTWARD to whoever carries the solute
  (`commandContributions.environment`). Kernel because cooking, medicine
  and distilling have no common pack ancestor; `trade-medicine`'s `Simple`
  is its first consumer. The verb (`platform/idea/cmd/crafting/
  SteepController`) runs a `ManualBuildStep` (the `'hands'` slot) and gates
  the solvent by a Material `solvent` tag — **v1 = water only**; the
  solvent-dependent output (tincture vs tea vs oil), extraction efficiency
  and hot/cold kinetics are deferred to a real cooking-infusion build.
  `MixinApi.isSteepable`. ⚠ Shipped medicine-only with a hardcoded output
  in the clinical-medicine build, then generalised in review — the honest
  substrate, so it does not poison the well for cooking.
- **`CraftedMixin`** (`Crafted.ts`, composes `GradedMixin(Base)`) — the
  per-instance **maker's mark**. Own persistent fields `{maker (templatePath),
  recipe (the recipe's word — its path's leaf), craftedAt (game-seconds)}`, set once via `stamp(spec)`
  at craft-resolve. `renderVerdict()` renders the **DF-style** verdict —
  band-word headline + grade-keyed prose + maker name as the viewer knows
  them — through the `Verdict` value object (`lib/craft/Verdict.ts`) —
  **never a number**. The crafted instance's `templatePath` still points at the
  shared output template; the mark is the per-instance overlay. The future
  corpos(marks) build extends this. ⭐⭐ **On a bulk holder it is the
  VESSEL's own making, never the batch's** (matter-model-overlaps D2): a
  batch's grade, maker (identity path) and `craftedAt` ride its
  `BulkPayload`, and the BATCH's verdict is its own line on any holder —
  `BulkableMixin`'s `batchVerdictAugmenter` (*"What is in it looks fine: …
  Made by …"*, a `Verdict` off the payload), crafted holder or not — while a
  crafted vessel in use still says its OWN making
  (`Crafted.renderVerdict`, the vessel's line; `help pour`: *the vessel
  keeps its own making*).
- ⚠ **`MakerMixin` (`Maker.ts`) is GONE** — retired by the
  trades-and-labor build. *Who fulfils an order here* is the SEAT's
  (`Position.fulfills`, read off the shift), never a mixin. It was never
  used to gate `serve`/`mix` (those are general agent verbs; maker = the
  giver), and that is unchanged.
- **`ManualBuildMixin`** (`ManualBuild.ts`, the `Builds` interface,
  `MixinApi.isBuildVessel`) — the **vessel-as-buffer** for a step-by-step
  build (the shaker / mixing glass). A runtime-only buffer of graded
  `BuildContribution`s (`addContribution`/`getContributions`/`clearBuild`)
  the `pour` verb banks into and `strain` mints from. (It also used
  to record each step's typed command for a silent auto-transcription;
  that is gone — § The knowledge ladder.) No persistent fields — a build is
  transient.

> ⭐ **The ingot is not the only faucet; every finished good is one too.**
> A production chain that stops at the ingot *moves* the faucet without
> closing it — the recipe layer is not a follow-on, it is the half that
> makes a chain economic rather than scenic (graduated from the metal
> chain slate, 2026-09).

### `epoch` on a tool (fishing A3, 2026-09)

`ToolMixin.epoch` + `lib/craft/Epoch.ts` — the closed epoch vocabulary the
forestry build wrote (three files byte-identical to `build/forestry`). A
row stamps `epoch: medieval`; the land-use covenant is the reader. The
tackle ladder (hand · rod-and-line · pot · net medieval; reel, fly, trawl
later) is the first content that authors it beside forestry's.

## Recipe = a `Document` (the Emote pattern)

A recipe is **data** — no mutable state, no lifecycle, no per-instance
identity. So it is **not** a Stuff/`Idea` (the clone pipeline, proxy
wrap, and singleton registration would buy nothing) and **not** a
`domain` template (a template's one job is to hydrate a Stuff; a
never-cloned template is a wart — the rejected `Topic` shape). The home
is the codebase's pattern for authored reference data that isn't Stuff:
a **`Document`** managed by a catalogue singleton — the
`Emote`↔`SoulCatalogue` relationship.

- **`Recipe`** (`lib/craft/Recipe.ts` — since content-packs wave 2 a
  **value shape** over one `documents` row of `kind: 'recipe'`, named by
  its path; its word is the path's LEAF (a typed word, unique at install —
  [content-packs.md](./content-packs.md)), and the card carries `word` and
  `output` (`recipeFor(output)` reads it); `fromData(data, path)` validates
  what the retired seeder validated, `toData` is the inverse, `fieldMeta` stays as the
  wiki's spoiler schema) — typed accessors over `name`, `keywords`,
  `inputSlots: RecipeSlot[]`, `toolCapabilities: string[]`,
  `outputTemplate` (a **real** cloneable template), `outputMaterial`,
  `baseGradeBand?`, and the branch fields below. The boundary stays
  honest — `outputTemplate` is a Stuff cloned by the pipeline; only the
  recipe-as-knowledge is a Document. `Recipe ≠ template` (a form can
  have several recipes).

  **The schema grew without forking — one Document, additive fields**
  (old rows parse byte-identically; `Recipe.schema.test.ts` is the
  round-trip guard):

  - `RecipeInputSlot` is discriminated by `kind`: absent/`'bulk'` is
    the bar's slot (`measureL` litres); `kind: 'item'` is a
    discrete/glob slot (`count` units of a reachable Tangible whose
    Material carries the `category` tag — an ingot, a root vegetable;
    ungraded stock derives at `fair`).
    ⭐ `massKg` in place of `count`: as many pieces as come to that weight
    (two apples, or thirty cherries), or that much OFF a piece more than twice
    as big (a cup out of a 25 kg sack of rice, a knob off a lump of suet) and
    the rest stays (`RecipeSlot.cutFrom`). By hand `pour rice into pot --amount
    0.2L` measures it; a whole sack tipped in is a leftover, and no recipe.
  - ⭐ **A poured slot takes a food that has SET** (`Ingredient.setLitres`): lard
    goes hard in its crock in a cold pantry and butter in any room, and the
    cook cuts the measure off the lump. By hand it goes in the pot as it is,
    and is matched as the pour it melts to.
  - ⭐ **A food weighs everything that went in it**, poured or carried, and what
    is `servedHot` comes off the fire hot, a pizza as much as a stew.
  - ⭐ `cure.solute` packs a piece in salt that is brushed off again; `cure.moisture`
    dries it and leaves its record alone (hardtack is flour and water). A salted
    piece cooked into a dish brings the salt it took up (`Moist.withSaltTakenUp`).
  - ⭐⭐ **What a slot leaves to the cook** (food-and-drink D20; the decision is
    `lib/craft/RecipeSlot.ts`): `optional: true`; `oneOf: [fat, suet]` in place
    of `category` (the plain dish uses the first); `upTo: 3` — none, or up to
    three things of the category. Every key is closed: an unknown one is a
    `ContentError`. A slot's name is a singular noun, because a refusal counts it.
    ⭐ Sentences go on after a dish's `outputAppearance` (*… with olives*, *you eat … with
    a spoon*), so write one that ends in the food: *a soft folded yellow omelette*, never
    *an omelette, folded and still trembling*.
  - `category: recipe:<word>` — **the making of that recipe** ([below](#a-dish-as-an-ingredient)).
  - `returns: 0.9` on a poured slot — that share of it is not in the dish. A fat goes
    back in its crock, tasting a little of what it fried; water is tipped out, so
    nobody's butt tastes of a pudding.
  - `stages: [{ requiresHeatK, holdS, maxHeatK, medium }, …]` — a dish worked in
    stretches, in place of the single four. Those four then read as the LAST
    stretch's; `getPeakHeatK()` is the fire it needs.
  - `portions` + `portionNoun` (a thing you hold) · `portionKg` (a served dish:
    what one sitting takes, in place of 0.4 L). `Recipe.getPortions()` is what a
    divided food reads off `Crafted.getRecipe()`.
  - ⛔ **A recipe never states what its dish tastes like.** `tastes`, `aromas`,
    `sensations` and their kin are refused at read: what goes in says it, and the heat.
  - `requiresHeatK?` — the **heat gate**: craft-resolve declines
    (`insufficient-heat`, diegetic) unless
    `reachableHeatK(maker) ≥ requiresHeatK` — the fire
    build's D9 seam, consumed. The forge holds 1300 K (2080 K with the
    bellows worked), the oven 500 K — so the belt-knife's 1400 K
    genuinely requires the bellows and the whole cooking ladder runs at
    a lit hearth. Heat is a *reachability* fact like tools: camp-stew
    works at any campfire.
  - `outputApplication?: 'bulk' | 'tangible' | 'edible'` (absent =
    `'bulk'`) — the branch discriminator the output/consume seams
    dispatch on.
  - `outputPortionL?` — the edible portion the dish is filled to.
  - `outputAppearance?` — a **derived** blend's prose (per-dish content
    belongs on the recipe, never on a Material row).
  - `outputMaterial?` — now an OPTIONAL authored-substance **override**;
    empty (the shipped roster) ⇒ the blend **derives** (below).
  - `difficulty?` / `discipline?` — the authored **ladder placement**
    the craft-resolve evidence records (see the knowledge ladder below);
    absent ⇒ no advancement row (every bar row).
- **`RecipeCatalogue`** (`obj/RecipeCatalogue.ts`, singleton
  `Idea` at `/platform/idea/catalogue/RecipeCatalogue`) — caches
  `DocumentApi.listOfKind('recipe')`, resolves by word + keyword (`order
  martini` → one recipe) and by path (`getRecipeAt` — an authored
  citation such as a menu's `offeredRecipes:` names a path), `warm()` on
  `onCreate`, re-warmed as the installer's go-live after a live
  `pack sync`. ⭐ **Stood at boot as `CraftingApi`'s declared `needs`**
  (with the discipline dictionary; load-on-use W10 — no pack `boot:`
  line): the sync readers (`BlendIdentity`, `ThermalDose`,
  `Archetype.effectiveRows`, which asks `recipesOf(<its trade>)`) go through `CraftingApi.recipes()`, which
  throws `DocumentNotResidentError` if it is ever cold; `Crafted.setRecipe`
  and the bulk payload's recipe are plain setters, and no act readies it. ⚠ A runtime
  record (`BulkPayload.recipeId`, `Crafted.recipe`, a thermal dose) keeps
  the recipe's WORD, not its path — the word is derived from the path and
  unique, and a player types it. The `SoulCatalogue` shape. **Read methods
  are ungated** (the topic vocabulary's "public knowledge" precedent — a
  catalogued recipe is openly resolvable; v1 has no minting verb, so no
  `RecipeApi` and no dangling gate string).
- **The `generic-objects` pack** (`packages/content/generic-objects/
  content/recipes/<word>.yaml`, one file per recipe; the basename IS the
  word, and the file carries no `recipeId:` line) — installed by `PackApi.install` and reconciled
  three-way; a file with an empty `inputSlots` or no `outputTemplate`
  fails the pack at `read`. The former `RecipeSeeder` +
  `mud/config/recipes.yaml` are gone; the collapse migration carried an
  existing dev DB's `recipes` rows across (`_id`s preserved).

### ⭐⭐ Cooking with choices (food-and-drink D21, D22)

`cook pizza with olives, mushrooms`. The view's `ingredient` slot is a LIST (`multiple: true` on
`type: objects`): each name is a query of its own, and the slot an array of their results. The controller hands
them on as `CraftRequest.chosen`, plain `NamedMatter`s; **`Recipe.choose` decides** and answers the fills or one of four refusals, each a
reason row under `platform/reasons/craft/`: `nothing-to-choose`, `none-in-reach`, `not-taken`, `takes-fewer`. They
are said before anything is missed.

- Bare, the plain dish: the required slots, the first of a `oneOf`, no optional ingredient spent.
- A name goes to the first choice slot that takes it and has room. A name only a REQUIRED slot takes steers that
  slot, because to say a dish does not take the cheese it is made of would be untrue.
- What is on a shop's counter is seen and is not to hand: *none in reach*, never *doesn't take*.
- ⭐ **The name says what was chosen** (`Recipe.choicesAmong` + `calledWith`): on a piece its short description (*a
  red pizza with olives and mushrooms*), in a bowl `payload.choices` and the appearance. The words come from the
  things themselves (`Ingredient.word`), so the hand build and the one-shot name a dish alike.

**What a thing is to a recipe is one read**, `lib/craft/Ingredient.ts`: poured or carried, the tags it answers to, the
recipes it is the making of, its grade, its word. The gather and the pot both build one.

### A dish as an ingredient

A made batch with no substance of its own (a sauce, a broth, a stew) fills a slot that names its recipe, and never one
that asks for a TAG: a stew is not water because water went in, and a poured mug of coffee is not coffee for the next
one. A recipe with an authored substance is found by that substance too, whoever made it.

⛔ **Nobody's supper goes in the pot** (`Ingredient.isOpenTo`, asked of whatever a recipe reaches for by itself):

- a batch somebody has eaten or drunk from is out (`startedOn`, set as the mouthful is taken; a cook tasting the
  sauce does not set it, and it follows a pour);
- somebody else's is out — its title (`contentsOwner`), else its maker — until the cook is carrying it. ⭐ A dish or
  drink made to order is the patron's from the moment it is made;
- a loaf somebody has bitten is only its baker's or owner's. An untouched one on the shared table is stock, as before.

A cook who names the thing after `with` has said so, and the question is not asked.

### A flight: small pours of other drinks (food-and-drink D70, 2026-12-26)

`pours: [{ recipe, measureL, called, of? }]` in place of `inputSlots`: each entry is another drink's recipe, by path, made
small. `Recipe.asPour` is that drink at the pour's measure (the same proportions, no ice and no garnish, into the glass this
row's `outputTemplate` names), and it goes through the one craft path like any other, so each glass keeps its own record,
its own recipe and its maker's mark. `of` narrows a drink of one pour, where its row would take any beer. The row names one
tool, the thing the glasses come on (`tasting-board`, a `Tool` that is `Placing`); the craft wants a bare one, sets the glasses
down on it, and hands the board over. The board reads what is on it (`FlightBoard.getLong`).

⭐ **A craft is two halves**: `matchCraft` finds every input, tool and heat and spends nothing; `workCraft` claims the vessel and
spends them. A flight matches all four before it works any, over one set of claims, so a flight is refused whole or made whole.

Consumer: Dave's Bar's *tasting flight*. The row is the house's (`/world/lounge/recipes/tasting-flight`): which four is a
house's choice, another house writes its own four.

## Craft-resolve: `CraftingApi` / `CraftingLogic`

The gated forwarding pair (the `ProvenanceApi`↔`ProvenanceLogic` shape):
`api/crafting.ts` is the thin gated shell (`SecurityApi.decorateApiClass`),
`platform/idea/api/CraftingLogic.ts` is the `@internal` logic singleton at
`/platform/idea/api/crafting`, methods gated
`@CallSecurity(FromModule('/api/crafting#CraftingApi'))`. Sub-logic is
**module-private** functions (no intra-singleton `this.x()`).

**Call shapes** (their home is `api/crafting.ts`):

- `CraftRequest { recipeRef: string; makerMode: 'self' | 'fulfilling-bartender'; brand?: string; chosen?: … }`
  — **no principal**. (`brand` is v1's single-`with` selection; the
  per-slot `inputSelections` map is deferred.)
- `CraftOutcome = { ok: true; output: Stuff; grade: Grade } | { ok: false; reason: CraftDeclineReason; detail: string }`
  — a discriminated union; **declines** (out of gin, no shaker) are
  data, **programmatic/conservation breaches throw**.
- Statics: `craft(req)`, `lookupRecipe(ref)`, `offeredRecipes(menu)`.

**`craftImpl` algorithm:**

1. **Resolve recipe** via `RecipeCatalogue` (id or keyword) → decline
   `no-recipe`.
2. **Resolve maker by `makerMode`** (un-spoofable; wire carries only the
   mode): `'self'` → `ExecutionContextApi.getActingAuthor()` (the giver,
   for `serve`/`mix`); `'fulfilling-bartender'` → the giver is the
   *patron*, so find a present agent whose seat serves **the recipe's
   discipline** (`isFulfilling(discipline)`) in the patron's location.
   Never off the wire.

   ⚠⚠ **The discipline leg is load-bearing, and so is the tie-break now.**
   A venue can run two trades off one business (the Hearthworks: a smith
   and a cook over both its rooms), so the discipline leg decides *who is
   even able*. The agent-coordination build then handed the able set to the
   **house**: `organization.callFor({patron, candidates})` picks by its own
   `call:` policy (`regulars` · `rota`) rather than by sorting identity
   paths. ⚠ Until that shipped, ties fell to the **lowest identity path** —
   predictable rather than right, and in practice one bartender on a rail
   of four was served forever while every other seat was decorative. A
   maker with no resolvable house is now refused rather than served; see
   [employment.md § The call](./employment.md).

   ⭐⭐ **Somebody else if anybody else; otherwise yourself.** The able set
   is *other people in the room first*, and the asker only when nobody else
   able is present. Both halves matter: a patron in a staffed bar is never
   served by themselves, and **the lone hand on its own floor, in its own
   seat, asking a room containing nobody else, is the answer** — which is
   what makes a one-hand yard able to work its own station at all. Until
   2026-10-01 the asker was excluded outright, so the distilling yard's own
   crush leg answered *"there's no one on hand to make that"* and could
   never have worked. The player case carries no loophole: `canMake`
   applies identically, and `order` still settles the house's charge.

   ⭐ **A player maker.** Retiring the maker marker made a PLAYER on shift
   in a `fulfills` seat a resolvable maker — the seam employment.md had
   deferred as *player tending*. Today the engine crafts as them, exactly
   as it does for an NPC, which is the least surprising default and
   arguably the wrong one. The alternatives are *you craft it yourself with
   the verbs* (real work, real friction, and a customer waiting on a
   human's attention) or *a hybrid — the engine crafts, the grade reads
   your competence*. Nobody has chosen; the default was inherited rather
   than decided.
3. **Gather reachable matter** (`gatherMatter`) — the walk's real
   shape: the room's direct contents (surface-resting items already
   have `container = the room`), **the maker's own inventory** (held
   kit + carried stock), and **one-level descent into open room
   containers** — a Sealable-closed (or locked) container never feeds
   a craft; open-ness is the switch (the pantry-chest pull, honestly);
   a non-Sealable room container counts always-open; containers
   carried by *other* agents are never descended into. Partition into
   tools / graded bulk bottles / **parts** (a made, non-bulk good — a
   `Part` such as an axe head, the pool a billed slot draws from) /
   **item candidates** (Material-bearing Tangibles that are raw matter —
   never a tool, crafted gear, a container, a bottle, or anything living:
   the anvil never feeds the forge). ⭐ Since thing-rows a part is a
   `Part`, not a `Tool` stating `capabilities: []`: it is gathered as a
   part, never into the tool pool and never as stock. A `Lump` (field
   stone, slag, bone, marl) is not `Crafted`, so it is stock; a `Fuel` is
   `Graded`, not `Crafted`, so it is stock as before.
4. **Match input slots** — dispatched per slot on `kind`. Bulk: a
   bottle whose `Material` carries the `category` tag, `grade ≥
   minGrade`, available litres ≥ `measureL`, per-bottle claims
   tracked. Item: `count` units drawn greedily across candidates by
   the same tag rule (a glob covers many units, a discrete Tangible
   one; ungraded stock counts `fair`), or `massKg` of them, off a piece
   more than twice as big; per-source claimed units tracked. Honor `brand`, else highest grade → decline
   `insufficient-input`.
5. **Match tools** — per required capability, a present tool with
   `hasCapability` → decline `missing-tool`. (A **broken** tool offers
   no capabilities — see the lifecycle below.)
6. **The heat gate**, stretch by stretch — a stage's `requiresHeatK` over what
   the fire gives through that stage's medium → decline
   `insufficient-heat` ("the forge is cold").
7. **Derive grade** — `Grade.deriveAtFixedControl(matched)` (bulk +
   item grades together), floored at `baseGrade`.
8. **Clone output** — `StuffApi.clone(outputTemplate)` → decline
   `no-output`.
9. **Apply output properties** — dispatched on `outputApplication`:
   - `'bulk'` / `'edible'` — fill the output's bulk slot at
     `Σ measureL` / `outputPortionL`. The substance is **derived by
     default**: the slot points at the ONE generic blend base
     (`/platform/idea/material/blend` / `/platform/idea/material/cooked`) and a per-instance
     **`BulkPayload`** carries the recipe, what the cook chose, and the
     record of every input by its share of the mass, with what the heat of
     the working did to each. What it feeds, tastes of and poisons with are
     read off that, never written. An authored `outputMaterial` remains a
     supported override (that substance, with the same record when it is
     food; paint and lye keep none — asserts edibility for
     `'edible'`). See [bulk.md](./bulk.md) § BulkPayload and the
     fixed-vocabulary rule in [race.md](./race.md).
   - `'tangible'` — `applyTangibleOutput`: flow the **primary matched
     item input's Material** + the summed consumed mass onto the
     cloned Tangible (an iron ingot makes an iron knife —
     mass-conserving; the `ThermalLogic` casting-stamp surface). A food you
     hold (a loaf, a pizza) carries the same record a bowl's does, in its own
     fields, and weighs everything that went in, poured or carried.
10. **Stamp** — a `tangible`/`assembled` output: assert
    `isCrafted(output)` (else throw — output template misauthored),
    `output.stamp({maker, grade, recipe, craftedAt})`. ⭐ A `bulk`/`edible`
    output is a BATCH in a claimed glass, bowl or pot: its `grade`, `maker`
    and `craftedAt` go on the out slot's payload (matter-model-overlaps D2)
    and the vessel keeps its own making — a potter's bowl is still the
    potter's whatever the cook plates in it.
11. **Consume inputs** — `consumeBulkInputs` (strict `BulkableApi`
    debits) + `consumeItemInputs` (a glob debited by exactly the
    matched units, destructed when fully drawn; what a `massKg` slot cut or a
    portion took comes off a piece that stays; any other discrete Tangible is
    destructed whole — its chattel id released by the shipped
    `onDestruct` path). Short debits throw (conservation breach).
12. **Wear tools** — each matched tool `.wear()` (Law 2), then takes
    its own act of the use, `Tooled.afterUse()` (a `ToolMixin` `@hook`,
    default nothing). `KitchenTool` answers it with a film of grease: a
    used kitchen tool is a dirty one (thing-rows).
13. **The evidence tail** — `recordCraftEvidence` (see the knowledge
    ladder): an advancement deed for the maker + the known-of claim
    for watching agents, iff the recipe authors a `discipline`.

Placement is the verb's job, not craft's (`craft` returns the output).

### The domain seams (the branch architecture)

The apply/consume steps are the **only** domain-specific steps,
isolated behind named module-private fns — the promise "other domains
arrive as new branches, not a rewrite," kept: smithing arrived as
`applyTangibleOutput` + `consumeItemInputs`, cooking as
`applyEdibleOutput` over the same item consume; `craftImpl` dispatches
on the recipe's `outputApplication` and the skeleton
(slots-by-constraint, tools-by-capability, the heat gate, weakest-link
grade, provenance, the fixed-control seam) is domain-neutral.
**Physics forms state, recipes form shape**: smelting/casting stays the
phase engine (Forge + `MeltableMixin` + `Casting` — see
[fire.md](./fire.md)/[thermal.md](./thermal.md)); recipes own the
*forming* physics can't express (ingot → blade). **Assembly** (output
properties emerge from components) is a genuinely different model,
still deferred — not faked.

> ⭐⭐⭐ **The deferral acquired a DRIVER 2026-10-09 —
> [assembly-slate](../slates/trades/assembly-slate.md).** The one-line
> definition above is kept verbatim there; what the slate adds is the
> **epoch argument**: a factory is an assembly of assemblies, so
> **you cannot build a factory until you can build a thing from parts**,
> and the industrial verticals all sit behind it. Three findings worth
> knowing from here: **the axis is the JOINT** (bespoke → the threaded
> fastener → irreversible), so a joint **document** carries condition ·
> operation · strength · reversibility · **signature** — and the
> row-plus-one-verb-plus-instrument shape is already shipped as
> `harm.md`'s `operation` documents; **`salvage` is already disassembly**,
> and *reversibility decides whether taking a thing apart yields parts or
> scrap*, so the verb needs a reader rather than a sibling; and ⚠
> **`Durable` wear with no parts makes every failure TOTAL** — an axe is a
> head and a haft, and the haft is what breaks.

> ⭐⭐ **Built by the assembly build (MR !361): `AssembledMixin` composes
> only on a class that IS made of parts.** Each family that has
> assembled members gets a narrow subclass — `AssembledTool`,
> `AssembledWeapon`, `AssembledLauncher`, `AssembledGarment`, `Cask`
> (a `Vat` of staves), `Lantern` (a `Lamp` with panes), `AssembledChair`,
> the generic `Assembly`, and two pack ones — and the broad family
> (`Tool`, `Vat`, `Lamp`, `Furniture`, `Receptacle`) stays as it was. The
> first cut put it on the families as "vacuous for a one-input thing",
> and every caller grew an `isAssembly()` guard to re-narrow the host
> set: the tell that the host is wrong ([antipatterns.md § a mixin composed on a
> broad family](../antipatterns.md#a-mixin-composed-on-a-broad-family-then-guarded-back-down)). `MixinApi.isAssembled` is now the
> whole question, and `lint:bills` arm 7 holds *a row has a bill ⇔ its
> class composes `AssembledMixin`* both ways.
>
> ⚠ **Superseded by the repair build (W1, 2026-10-17):** the twins were
> folded back into their families, and a billless member is *one piece*
> rather than a non-assembly — the guard problem is gone because every
> method is total on one piece. See [assembly.md § Host
> placement](./assembly.md#host-placement--the-families-a-monolith-is-one-piece). The full model — bills, joints,
> wear, the grain carry — is [assembly.md](./assembly.md).

## The offer: `CommerceMenu` + the venue subclasses

The venue-neutral base is **`lib/commerce/Menu.ts`** (`CommerceMenu`, a
`PricedOfferMixin(Thing)` object — a `Tangible` you
`read`/`order` from, **not** a place capability and **not** a mixin).
It owns the offer machinery: `offeredRecipes: string[]`,
`resolveOrder(keyword)` (gates on the **offer**, not craftability),
`resolveIn(context)` (the affording menu or the reachable one — the
`instanceof CommerceMenu` filter matches any venue subclass), the
inherited `prices`/`priceFor` (Law 1: worth on the offer — the same
`PricedOfferMixin` the store's `Stock` composes), and the offer-listing
`getLong()`.

A menu affords **commerce only** — the base's `commandContributions` is
`menu`/`order`, any venue, and the ONE concrete `platform/thing/Menu`
(content packs wave 4b collapsed the three empty venue subclasses —
the lounge's `Menu`, `SmithyMenu`, `KitchenMenu` — into it; what
differed was the rows' data: `offeredRecipes`, prices). The
*working* verbs are **instrument-conferred, and named exactly once** —
on the class of the thing that performs the act, as `static
commandContributions`. There is **no kernel table** (libations retired
`CAPABILITY_TABLE`: the kernel could not name a trade's view without
owning the trade) **and no row-level verb list** — `capabilities[].verbs`
and `placement` were deleted after them, because two records of one fact
is the same failure one level down (see
[command-routing.md](./command-routing.md) § *There is ONE record of verb
affordances*). A capability entry now names a **requirement and a
working**, never a verb.

⭐ **Split by what performs the act.** That is the discipline that keeps
one record honest, and the bar is the worked example — its six verbs
used to be a single list copied verbatim onto two rows:

| verb | performed by | declared on |
|---|---|---|
| platform `pour`, `stir` | the build VESSEL — what a build is banked into and worked on | `ManualBuildMixin` (shaker, mixing glass, cook pot) |
| hospitality `strain` | the STRAINER | `/trade/hospitality/thing/Strainer` |
| hospitality `mix`, `serve`, `garnish` | the STATION — whole-drink acts at the bar | `/trade/hospitality/thing/BarStation` (back-bar, well) |
| hospitality `muddle` | the MUDDLER | `/trade/hospitality/thing/Muddler` |
| cooking `cook`, `plate`, platform `heat` | the POT | `/trade/cooking/thing/CookPot` |
| platform `heat` on a plain vessel | the FURNACE — you set it on a lit fire | `BurnerMixin` (oven, kiln, forge) |
| smithing `hammer`, `quench`, `forge` + platform `repair`, `salvage` | the ANVIL | `/trade/smithing/thing/Anvil` |
| platform `repair`, `salvage` | mending capital | `/platform/thing/MendingTool` (sewing kit, sewing machine) |
| platform `cut` (planned by the target or the tool — § One `cut`) | the SHEARS — and the bench is the same class, faster; the ICE SAW | `/trade/tailoring/thing/CuttingTool` (shears, cutting table) · `/trade/ice/thing/IceSaw` |
| tailoring `sew`, `alter` + platform `repair`, `salvage` | the NEEDLE | `/trade/tailoring/thing/SewingTool` (needle-case) |
| smithing `sharpen` | the STONE, **carried only** | `/trade/smithing/thing/Whetstone` |
| platform `water` | the CAN, **carried only** | `/platform/thing/WateringCan` |
| `striking` · `strainer` · `juicer` · `tap` · `bar-spoon` · `still` | — | bare kinds: recipe-side requirements, no verbs |

⚠⚠ **Tailoring was the one trade that broke this rule, and it broke it
for a whole build.** `cut`, `sew` and `alter` were all declared on
`CuttingTable` — a room fixture. `cut` at least happens *on* a table;
`sew` does not happen on furniture at all, and the split ran wrong in
both directions: a player holding a sewing kit in a field was offered no
`sew`, and a player standing at the shipped sewing MACHINE — the rate-3
tool this table's last row exists to demonstrate — was offered none
either. The kit carried the capability, the table carried the
affordance, and neither carried both. Fixed by applying the rule above
rather than by inventing anything: two instrument classes, and both
rungs as rows over each.

⭐ **A `SewingTool` extends `MendingTool`**, so a needle-case mends as
well as sews. ⚠ It must **restate** `repair`/`salvage`: `bucketFilenames`
unions a class's own contributions with every *mixin* in its chain, but
a base **class** is not a mixin and `getContributions` is a plain
property read — so a subclass's static shadows its base's outright.
**Mixins union; base classes shadow.**

### ⭐ A recipe's serving words (alpha-places, 2026-12-12)

A recipe row may author **`served:`** — what the hand that makes it to order
is said to do, as the phrase after its name (`pours you a coffee`). When
`order` off a menu calls a maker and the row has words, the outcome is the
house's own line: *The barista pours you a coffee. That's ⊙2.* — the maker
by its **definite** phrase (a role at its post is *the* barista; a named
hand is its name), the words, and the price only when money moved
(`Recipe.getServedLine`; the craft names its maker on `CraftSuccess.maker`,
and `CommerceMenu.orderPlanFor` hands the line to `order` as `said`). A row
with no words keeps the shipped line, *a martini is set down in front of
you. (⊙9)* — every cocktail today. The verb had no other honest source (the
owner's ruling: *"recipe serving words is fine"*). The words are a
lowercase phrase with no closing stop, refused at read otherwise. Shipped
on the two hot drinks: coffee (`pours you a coffee`, so Tolla says it at
the bar too) and tea (`pours you a cup of tea`). ⚠ The served line drops
the bank's corpo mark the parenthesized tail carries (`(⊙2, hollis)`) —
the transcript names the price alone.

### ⭐ One `cut` — the target or the tool plans it (storage-and-ice, 2026-10-17)

`cut` is ONE kernel view (`platform/cmd/crafting/cut.yaml`, controller
`/platform/idea/cmd/crafting/CutController`) over a by-shape protocol in
`lib/craft/Cuttable.ts` — the collision ladder's first rung, unify
behind an interface; tailoring's own `cut` view and controller were
deleted. The controller is dumb and asks two sides in order:

1. the **target**, when it is `Cuttable` (`cutPlan(req)`) — or, when the
   target was a bare word (`cut marked`, `cut hole`), the room's floor
   if THAT is `Cuttable` (the ice sheet; see
   [watershed.md](./watershed.md) § The ice sheet);
2. else the first bound **tool** that is a `CutPlanner`
   (`cutPlanFor(target, req)`, `null` = not mine) — tailoring's
   `CuttingTool` plans any cloth, because the bolt is the weaver's and
   the pattern the tailor's.

⚠ `CutPlanner` is a kernel protocol mixin (`CutPlannerMixin`), though only
`CuttingTool` composes it, because a kernel verb reaching a pack's tool
needs a kernel-declared shape. `cut.yaml`'s target stays `requires: any`:
cloth is cut by the tool's planner and composes no `CuttableMixin`.

### ⭐⭐ One act convention — the object answers, the controller words (controllers-are-io D4)

`lib/craft/ActPlan.ts` carries no `Mml`. An act answers with a reason and
the facts:

- `ActRefusal<R, X>` — `{ok: false, reason, facts?}`;
- `ActOutcome<F>` — `{ok: true, facts}`;
- `ActPlan<B, F, X>` — `{ok: true, durationMs, effortW, facts, onComplete,
  onAbort?}`: `facts` is what the begin words need, and `onComplete` lands
  as an outcome or a late refusal. How long and how hard are the act's.

Each protocol file declares a CLOSED reason union and facts types. The
controller words them in an exhaustive `switch` with a `never` arm, so the
compiler is the census of what a verb can say, and an alternate controller
can word everything differently while changing nothing in the world.
`CommandController.engagePlan(context, plan, words)` and the
`EngagedActController.engageAct(context, plan, words)` overload run a plan;
`words` is `{beginSelf, beginPeers?, onRefused, onDone?}`.

⚠ **The cost, and it is real:** a kernel verb's words are the kernel
controller's, so a pack host's reasons sit in the kernel's union and its
sentences in the kernel controller. A new reason for `dip` is a kernel edit,
or the pack ships its own controller. "A second cuttable thing needs no
kernel edit" still holds when it reuses reasons.

### ⭐ Cutting is several acts (controller-liquidity D14)

The cuts plan themselves, and **each act is its own small protocol** — the
target answers an `ActPlan` or a closed refusal, the asking controller words
it. Until D14 one `cutPlan({verb, …})` answered ten verbs through a
`CutAnswers` map and every answer carried its `verb` back for the asker to
narrow on; a verb string on a request is a dispatch nobody can see. Now:

| act | protocol / method | hosts | verb |
|---|---|---|---|
| `cut` | `CuttableMixin.cutPlan(req)` | any whole food (`PortionedMixin`, below), `Rope`, `SugarLoaf`, `IceSheet`, forestry `Bole` (the cross-cut — one length of round timber, a felling axe among the tools); the tool side `CutPlannerMixin` (tailoring `CuttingTool`) | kernel `cut` |
| saw | `Bole.sawPlanFor(actor, saw)` — a method on its one host since controller-liquidity W17 (`SawableMixin` folded) | `Bole` (one green length); any other wood is weighed as it is by the verb | carpentry `saw` (the sawmill asks a `Bole` by class) |
| rive | `RivableMixin.rivePlanFor({actor, froe, into})` | `Bole`, `Billet` | forestry `rive` (`requires: RivableMixin`) |
| butcher | `ButcherableMixin.butcherPlanFor(actor, lines)` — the carcass ledger; the default is the body with no ledger, spent at once | `Corpse` | cooking `butcher` |
| groove · scrape |X (methods — one host) | water `IceSheet` | trade-ice |
| scribe · snap · groze | `GlassSheet.scribePlan` · `snapPlan` · `grozePlan` (methods — one host) | glass `GlassSheet` | trade-glass |

`CutRequest` carries `part` (a word naming part of the target — `cut hole`,
`cut marked` on the ice underfoot), never the raw typed text. **The line:**
only the cut's decision is the target's. Instrument checks (the saw, the
froe, the knife) stay on the controller, and so does the saw's timing,
because a sawmill's pace is the instrument's. A bole spends the endurance a
length costs when the length LANDS, never before the engagement could refuse.
`shear` is a tap, not a cut. ⚠ `fell bole` retired: a bole is `cut`.

### ⭐ A whole food in portions (food-and-drink, 2026-12-26)

`PortionedMixin` (`lib/craft/Portioned.ts`) is a food made to be divided: `platform/thing/PortionedFood` (a pizza, a pie, a cake, a
roast), baking's `Loaf`, the dairy's `Wheel`. Not `Provision`: an egg would answer *cannot be cut* forever.

- **What a row or a recipe says:** `portions` and `portionNoun` (*slice*, *wedge*, *piece*). A recipe's win over its output's row
  (`Batch.intoPiece`), and a recipe that states them over a class that does not divide throws. A food that comes out of the oven divided
  (a tray of cookies) states `division: neat`. ⭐ A whole that is nothing but its portions is named for them (`batch of oat cookies`,
  noun `cookie`): `look` says *Twelve cookies.* and one taken away is *an oat cookie*.
- ⭐⭐ **One number, so bites and portions never double-count.** What is left is kept in portions (`5.9` of eight) and a portion weighs
  the mass over that. Whatever comes off goes through `Tangible.lighten(kg)`, the one way matter leaves a thing that stays itself, which
  moves both. A wheel that dries has drier wedges, not fewer.
- **`cut` needs no tool.** With a `cutting` tool in reach the portions are neat; without, the food is pulled apart: `ragged`, a band
  poorer, crumbs on what it lies on. Taking or eating a portion off an uncut whole tears it the same way. The whole affords `cut` itself.
- **`get slice from pizza`** (`takeAway`): the whole answers for its own noun, and the slice is a thing with the whole's whole record.
  Everything it copies is per kilogram or a poison in a sitting's worth, so the slices together poison as the pie would. ⭐ It is titled
  as the whole is, to its owner or to nobody, never to whoever took it; and what keeps the whole (a box holding it for somebody, a thing
  fixed in place) keeps a slice. ⚠ The slice never carries the whole's own keyword, or the next `get slice from pizza` would find the slice.
- **A cut whole is as many as its portions to a recipe's item slot**: *one cheese* is a wedge. An uncut one is one thing. A cure works on
  the whole of it, and it stays cut as it was. Drawing a portion is not a bite, so a house's cut wheel stays everybody's stock; one somebody
  has eaten from is nobody else's (`Ingredient.isOpenTo`).

### ⭐ Seasoning (food-and-drink, 2026-12-26)

`season <food> with <seasoning>` (`platform/cmd/crafting/season.yaml`, conferred by `EatingMixin`, so every person has it
anywhere) → `SeasonController` → `CraftingApi.season`. The measure is the seasoning's own: a material
states `pinch: { word: pinch | spoonful | splash, grams }` (`EdibilityMixin.pinch`, a `PinchMeasure`), and a made
dish with no material of its own states the same key on its **recipe** (`Recipe.getPinch`). ⭐ Any food may state one, and
one that states none is no seasoning: a new seasoning is a row.

- **One pinch, three carriers.** A pool (a bowl, a glass, a pot of stew), a piece (a loaf with all its slices, a cut, one
  slice), and a pot **still being filled**, where the pinch goes into the heaviest thing banked
  (`Builds.takePinch`). It is never a contribution of its own, or a salted stew would match no recipe.
- **Whose decision.** The seasoning says how much a pinch of it is (`Ingredient.pinch()`), and what it brings is a `Pinch`
  (`lib/craft/Pinch.ts`), the seasoning in the hand. The food takes it in, each part of it its own share: what it is steeped in
  and how far gone it is (`steepIn`: `Freshness(slot)`, or a piece's own), what lives in it (`catchFrom`: `Contamination(slot)`,
  likewise), and its makeup and weight (`Pinch.stirInto` a vessel; `absorbMakeup` for a piece). `CraftingLogic` finds the food and the
  seasoning, says what is wrong, and has the source give the pinch up (`Pinch.leaveSource`).
- **By weight, both ways.** The sack loses what the food gains; the makeup folds by mass, so `taste`, nutrition, spoilage
  and later cooking all read it with nothing told about seasoning. The food's heat is brought up to date first, so what
  goes in late has not been cooking all along.
- **The dish stays its cook's**, with its grade and its name. Doses the seasoning brought are signed by whoever made it
  (`ToxinTag.maker`, read by `Metabolic.recordToxinMaker` before the food's own): poison in the salt names the salt's
  maker. ⚠ Only a dose that is dissolved or formed; a poison that is part of the salt's own makeup names nobody, as it
  names nobody in a stew.
- Nothing warns of too much. Salt's own liking turns past its peak, and `taste` says so.

### ⚠⚠ The tool ladder ranks on RATE, and used to rank on luck

Every trade here is the same shape: **rung zero is portable and bad,
rung one is fixed and good** — spindle/wheel, hand-loom/broad-loom,
household-vat/dye-vat, sewing-kit/sewing-machine, shears/cutting-table.

`ManualBuildController.findCapability` scanned held kit first and
returned the **first** match, so **carrying your cheap tool made you
worse off than leaving it at home**: walk into a workshop with a spindle
in your pack and you spun at the spindle's rate beside an idle wheel.
Nothing reported it and nothing could have — a slower step is not an
error, it completes and produces the right goods, and the only symptom
is a number nobody sees. It now picks the best rate, held-first on ties,
so no equal-rung arrangement moves.

⭐⭐ **And it no longer walks.** `findCapability` was the reachability
hunt `lint:controller-resolution` exists to remove, hoisted into the base so
that 24 step controllers hunted through one method the census could not
see. Each step's view now **declares** its instrument as a plural arg —
`weave.yaml`: `loom`, `default: "reachable:[capability.weaving]"`,
`type: objects` — and the base offers `bestInstrument(bound, kind)`,
which ranks what the binder bound. The binder resolves *identity* (every
reachable thing offering the kind, held gear first); the controller
narrows on the one thing no predicate asks (*which is best*). The same
move retired `findBuildVessel`: bare `stir`/`heat`/`pour`/`muddle`/
`strain`/`plate`/`knead`/`hammer`/`quench` work the build you are
at because the view's `default:` says so, not because the controller
looked. `hammer the ingot with the sledge on the big anvil` is now a
sentence; it was not before.

⚠ Ranked on **rate only**. `control` is a separate axis a step may read
for quality — `cut` charges a unit of cloth for a `coarse` instrument,
which is what makes a bench worth walking to — and folding the two into
one score would silently trade somebody's cloth for their time.

**Carried vs reachable is the bucket, not a second word.** A class
declaring both `environment` and `peers` is reachable (carried or on the
floor); one declaring only `environment` is personal capital — your own
whetstone anywhere, and nothing from a stone across the room. The
row-level `placement: reachable | carried` was a coarser rename of a
subset of the four buckets, and could not express `self` or `inventory`
at all.

⚠ **A class per instrument is the price, and it is the right one.** A
row can no longer vary its verbs — the sewing kit and the sewing machine
differ in `rate` and `control`, which is row data, and afford
identically, which is class data. That is the point. It also closes a
cross-pack leak for free: a pack's classes name only that pack's views,
so `Whetstone` moved out of `/platform/thing/` rather than let the
kernel name `trade/smithing/…/sharpen.yaml`.

The surface follows capital, not venue flags (the menu is for ordering,
not making; camp cooking works because reachable heat + a pot IS a
kitchen).

**Where a crafting verb lives** — with the pack whose content affords
it: `heat`, `pour`, `stir`, `repair`, `salvage`,
`wash` are platform (a pot and a shaker both pour and stir; a furnace
heats; a basin washes; mending is any trade's); `menu`/`order` are platform
**retail** (a menu is commerce, any venue); `muddle`, `strain`,
`garnish`, `mix`, `serve` are `trade-hospitality`'s; `cook`, `plate`
are `trade-cooking`'s; `forge`, `hammer`, `quench`, `sharpen`
are `trade-smithing`'s — each a capability pack with its controllers in
`src/idea/cmd/crafting/` and the tests beside them. The kitchen bundle
and the cook-pot row are cooking's too (the bundle collects the
trade's instruments).

`BurnerMixin` statically confers `heat` (with `light`/`douse`/`pump`)
— an appliance mixin, not a `Tool` host. (⚠ There is no generic
`make`: the verb of that name only ever replayed a player's script, and it
is the shell's `do` now — see § The knowledge ladder.) Capability entries are
**parameterized**: `{ kind, rate?, control?, technique? }` (a bare
string = the defaulted spec) — `rate` is a work-rate multiplier (clamped 0.25–10 at read)
that divides the engaged duration of the steps the kind confers (the
**conferring kind paces the step**: the anvil paces `hammer`/`quench`,
the `mending` instrument the now-engaged `repair`; the `striking`
hammer is a requirement, never a pacer), and `control` is a Grade band
embedded in the capital that **floors** the outcome grade of work done
with the instrument (craft, mint, repair — floor only; the ceiling
stays the skill seam's). `analyze` reads a control-bearing tool's
band. `CocktailShaker` backs both the shaker and the mixing glass and
carries no affordance statics of its own — what they perform in common
(`pour`, `stir`) is `ManualBuildMixin`'s, and what differs between them
is the technique, which is row data. Affordance surfaces refresh on the
next containment delta, so a `setCapabilities` edit or a break/repair
doesn't re-push mid-placement — which no longer matters for the verb
SET, since that is now fixed by the class.

`MenuController`/`OrderController` import the lib base, so `order` is
venue-generic: a smithy with a menu and an on-shift maker just works.

## Verbs (the `crafting` command category)

`content/platform/cmd/crafting/*.yaml` views + `mud/platform/idea/cmd/crafting/*Controller.ts`.
A `CraftController` base centralizes decline rendering
(`declineToScene`) **and the can-make deed gate** (`requireDeed` — the
one gate `forge`/`cook`/`mix`/`serve`/`bake` share; a non-catalogue ref
passes ungated, `order` never calls it); all controllers return `void`,
emitting via `ctx.note` + `MessageApi.scene`.

- **`menu`** — render the present Menu's offer.
- **`order <item> [with <brand>]`** — maker = **fulfilling maker**
  (`'fulfilling-bartender'` — the historical name for "present active
  maker", reused unchanged across venues); resolve the Menu,
  `resolveOrder`, craft, hand the output to the patron (the giver).
  **Never knowledge-gated.**
- **`serve <patron> a <item> [with <brand>]`** — maker = **giver**
  (`'self'`); craft and move to the patron.
- **`mix <item> [with <brand>]`** — maker = **giver**; craft and hold.
- **`forge <item> [with <metal>]`** / **`cook <dish>`** — the branch
  one-shots: maker = **giver**, **deed-gated** on the knowledge ladder
  (below); `with` steers the stock pick exactly as the bar's brand.
  ⭐ A `CraftRequest` may also carry a **`target`** — the item an act is
  performed ON, preferred for any input slot it satisfies. Without it,
  `dry` would pick a plain cut off the table instead of the one you had
  just salted, and hurdle-stacking would be unreachable by a player.
  A preference, not a gate.
- **`sharpen <blade>`** / **`repair <item>`** / **`salvage <item>`** —
  the maintenance acts (see the lifecycle below). Standalone diegetic
  verbs per the subcommand sieve; any future introspective growth
  (inspect/estimate/quote) grows as subcommands, not verb sprawl.

`serve`/`mix`/`forge`/`cook` are general agent verbs; `order` routes to
the present on-shift maker.

- **`wash <glass>`** (libations) — afforded by **`WaterFixture`** (the
  bar basin, the water tap, the dorm tap, the standpipe) in the `peers`
  bucket. ⚠ It shipped on `UnboundedReceptacle` — *inexhaustible liquid
  source* — whose other row is the demo's **coffee urn**, and in the
  `environment` bucket, which grants OUTWARD to the containers ABOVE a
  thing. A basin is the player's SIBLING and nobody carries one, so
  **`wash` was afforded to nobody, anywhere it shipped**; the controller
  tests passed throughout because they call the controller. Affordance
  is wiring, and wiring needs its own assertion
  (`lib/command/__tests__/WaterFixture.affordance.test.ts`).
  The controller stays deliberately more permissive than the affordance
  — any reachable bulk holder whose matter is water, a carried jug
  included. The fixture provides DISCOVERABILITY; water in reach is what
  makes it work. A static cannot read a holder's contents, and should
  not: that is the state-dependent affordance the `InstanceContributor`
  seam expressed, deleted for the reasons in
  [command-routing.md](./command-routing.md).
  An engaged step (~3 s) that needs a
  reachable water source: a `Bulkable` holder whose material carries the
  **`water` tag** (the basin/tap `UnboundedReceptacle` affords the view).
  ⚠ The tag, and only the tag — this once also matched the material's
  keyword and display name, which is how it worked at all, since the
  water row carried no `water` tag; see
  [antipatterns.md](../antipatterns.md) § *Keywords Where You Mean
  Identity*.
  ⭐ Water here is a **precondition, not a consumable**: the controller
  checks that a water holder is in reach and moves nothing out of it —
  washing does not draw the basin down. That is the precedent for any
  act that *needs* water without *using* it; an act that consumes water
  (filling, drinking, a recipe's `water` input) goes through
  [bulk.md](./bulk.md)'s transfer and, where the source is supplied,
  [watershed.md](./watershed.md)'s `SupplyState`.

  ⚠⚠ **And it is no longer a glassware verb.** It was
  `instanceof CraftVessel`, so a **knife** could not be washed at all —
  which the food-safety build made load-bearing, because a knife that has
  been in a carcass is the one implement that most needs it and washing is
  the whole counterplay to cross-contamination. It now accepts anything
  `Serviceable` (the soil mark) or `Contaminable` (the pathogen load), and
  a target may be either or both. ⚠ It clears a **surface** and never
  contents: washing a pot of bad stew is not a cure for the stew.

  ⭐ **The effect is `vessel.wash()` on `CraftVessel`**, not an Api call.
  It tips the dregs, destroys any garnish inside, drops the ice and the
  technique stamp, and marks it clean. It was `CraftingApi.washGlass`
  (placed there because an engaged `onComplete` runs under the scheduler
  frame, so a `FromModule(WashController)` gate could never pass) — but
  that was a *gating* argument, not a placement one: every line touched
  nothing but the vessel's own state, and with the writer inside the
  class `soiled` needs no gate at all. Named for the vessel rather than
  the glass, because a syrup bottle and a juice bottle are
  `CraftVessel`s too. Bussing is `get <glass>` / `put <glass> in rack` —
  shipped verbs.
  ### ⭐ `wash <garment>` — the same verb, a third branch (textiles)

  `wash`'s target already required `CraftedMixin`, and a `Garment`
  composes it — so the laundry branch needed **no arg change and no new
  verb**. Each wash strips colour in proportion to `1 − fastness`, so an
  un-mordanted piece comes out of the first tub pale and a well-mordanted
  one survives many washes.

  ⭐ **This is where the dyer's craft is measured.** Hue comes from the
  dyestuff; *durability comes from the craft*, which is why competence
  in dyeing buys fastness and repeatability and never a brighter colour.

  ⚠⚠ **Three concepts share the word, and they are not folded together.**
  The soil mark (`Serviceable`) is *is this claimable for a fill* and the
  pathogen load (`Contaminable`) is *is it dirty* — both binary by
  necessity. What laundering does to a garment is *how much colour is
  still bound*, which is continuous. So the routing reads all three:
  a `Dyed` target that is **neither** serviceware nor a contamination
  carrier is a garment and takes `launderGarment`; anything else takes
  the wash flow above, which folds `launder()` in so **a dyed apron
  still fades when it is washed for the soil**. ⚠ Water stays a
  **precondition, never a consumable** on both branches, which is also
  why there is no laundry vocation: the care loop is not an errand per
  wash.

- **`cure`**, **`dry`/`hang`**, **`smoke`** (trade-cooking) — the
  **preserving acts**, one `PreserveController` base and three six-line
  subclasses that name only a recipe id and their prose. Each recipe
  authors a `cure: { moisture?, solute? }` block applied to the output's
  water state as the **stronger** of each axis, so a weaker second
  treatment never un-cures and two separate acts stack (salt it, then dry
  it). ⚠ **Not deed-gated**, unlike `cook`: the can-make deed is earned by
  making the thing once, and a gated verb that is the ONLY way to make it
  can never be satisfied — a gate whose key does not exist is a lock, so
  these follow `order`.
- **`butcher`** (trade-cooking) — take a dead animal apart. Gated
  on a reachable `constructionForm: 'bladed'` implement, refused on a
  person's corpse, and the cuts carry the carcass's AGE (see
  [spoilage.md](./spoilage.md)).

⭐⭐ **One verb, one station, and the class name predicts its surface.** The
four larder verbs are each afforded by the fixture that performs them —
`ButcherBlock` · `SaltingTrough` · `DryingRack` · `SmokeChimney` — with
`CookPot` keeping only `heat`/`cook`/`plate`.

⚠ They were all briefly conferred by **`CookPot`**, which handed anyone
standing near a saucepan the power to take a hog apart, and stopped that
class's name from predicting its own surface. It is the
`wash`-on-`UnboundedReceptacle` mistake exactly — *an urn is not a
degraded basin*, and a pot is not a degraded butcher's block. Pinned by
`src/__tests__/kitchen-affordances.test.ts`, because **affordance is
wiring and wiring needs its own assertion**.

⭐ Each keeps the fixture/instrument split `wash` documents: the station
gives DISCOVERABILITY, and something in reach gives capability — an edge
for the block, salt for the trough, a cool fire for the chimney. And all
four are `peers`-only and fixed in place, which has an honest consequence:
**you cannot field-dress a boar in the woods.** You carry it home to the
block with the clock already running, which is exactly the pressure the
cuts' age model exists to create.
- **`muddle`** — a `ManualBuild` step like `stir`; needs a reachable
  `muddler` capability; records `BuildMethod` `'muddled'`.
  `shake` already existed then (as a second word on `stir.yaml`; deleted
  since by one view, one word — the shaker shakes when you `stir` it); `mix`
  is the resolve verb — nothing was renamed.

## ⭐ The glass pool, the technique, ice, garnish (libations D9/D10)

**A drink is made IN a real glass.** For `outputApplication: bulk` (the
bar's default) `craftImpl` no longer clones the output: `claimGlass`
takes the first reachable **clean, empty** vessel of the output's
**kind** (the gather walk already descends open room containers, so a
hospitality's `GlassRack` — an open `Container(Good)` — is in the pool
scan; the kernel knows no rack class, only that the walk descends open
containers); none → the diegetic decline **`no-glass`** ("no clean
coupe").

⭐ **The rail rule: an unnamed pour takes the CHEAPEST liquid that clears
the recipe's `minGrade`; `with <brand>` overrides it.** That is what a bar
does, and it is what makes stocking a decision — your well sets the margin
on every drink nobody specified, which is most of them, while the good
bottle is not squandered on a guest who did not ask for it. The resolve
took the *highest* grade before, which poured the premium gin into every
anonymous G&T. Item inputs order the same way (the bruised lime goes in
the daiquiri).

⭐ **The match is the vessel kind (`category`, [bulk.md](./bulk.md)), not
the template path** — `outputVesselKind` reads the output row's own
`category`, and a row that declares none falls back to path-matching, the
behaviour before kinds existed. This is what makes a washed-out vessel
and a factory-fresh one the **same input to a fill**, which is what a
real line does. Path-matching meant a drained can of cola could never be
refilled — walked past in favour of one nobody had drunk from — so an
emptied vessel was economically dead the moment it was emptied, and the
returns loop was blocked at its first step. The claimed glass is marked
`soiled` at fill; `serve`/`order` hand over the claimed glass. `tangible`
outputs still clone (smithing's transform); **`edible` outputs claim from
the same pool** since the cooking build — see *Dinnerware is a pool* below. Breakage needs no mechanism: `throw` /
`StuffApi.destruct` remove a glass and the par sheet reports the
shortfall.

`CraftVessel` is now `Crafted(Thermal(Bulkable(Container(Detailed(
Thing)))))` — a `Container` so a garnish is a thing *in* the glass and
leaves with it (a placement was rejected: a placed item's container is
the room, so a handed-over glass would leave its olive behind); `Thermal`
so the temperature is real. Fields: `soiled` (`isSoiled()`; **`soil()`** is the public
one-way act anyone who USES a vessel may call, and `wash()` the only road
back — the raw `setSoiled` stays gated to `CraftingLogic` + the two
Hydrator arms precisely because it is the only other way to set it
`false`), `category` (the glassware par key — `coupe`,
`rocks`, …; `getCategory()`), `iceKg`, `iceForm`, `technique`. Glass
rows: `class: /platform/thing/CraftVessel`, `category`, `interiorBulk:
true`, `interiorCapacity`.

**Recipe** (`lib/craft/Recipe.ts`) gains `garnish?: { category, count?
}` and `ice?: 'cubes' | 'crushed' | 'none'`. The count measure is the
shipped `count` on `kind: item` slots (no new field); a dash is
`measureL: 0.001`.

### ⭐ Technique — an OPEN vocabulary the instrument owns

**The kernel keeps no technique list and no effect table.** A technique
is any kebab word a tool row names, and its numbers are that row's data:

```yaml
capabilities:
  - { kind: shaker,
      technique: { name: shaken, chillK: 8, dilutionL: 0.02, aerated: true, priority: 2 } }
```

⭐ **The tool is what knows.** A shaker is what makes a drink shaken, and
a shaker is what knows shaking chills ~8 K and folds in ~20 mL of
meltwater. A kernel table of `shaken | stirred | built | muddled` said,
wrongly, that those are facts about *crafting* rather than facts about
*bar tools* — so a cheese pack could not have `pressed` without a kernel
MR. Same smell, same fix, as the capability vocabulary above.

Resolution (`Techniques.fromTools`):

- ⚠ **The recipe's `toolCapabilities` filter the field.** Only an
  instrument offering a capability the recipe *required* may name the
  working — otherwise the furniture in the room would decide and one
  recipe would come out differently in two bars.
- **A recipe requiring no instrument is `built`.** A gin & tonic is built
  in the glass; a mixing glass on the well must not quietly stir it.
- Among the eligible, highest **`priority`** wins — *the finishing
  instrument names the drink* (a whiskey smash is muddled, then shaken,
  so shaker and mixing-glass outrank muddler).
- The **hand path** (`stir`/`muddle`) takes the working and its numbers
  from the instrument in reach — `stir shaker` shakes, `stir mixing
  glass` stirs (the tool is what knows; controllers-are-io D16). An unauthored word finishes neutral.

Hospitality authors the bar's four: shaker (shaken), mixing-glass
(stirred), muddler (muddled), bar-spoon (built).

At the fill (`applyBulkOutput`): the technique's chill + dilution;
**ice** — `crafting.iceKg` (0.15) of `ice` bulk moved from any reachable
`Bulkable` whose material carries the `ice` tag (the hospitality
`IceBin`; `insufficient-input: ice` if wanted and absent); **garnish** —
a reachable item matched by category, moved INTO the glass (the
`GarnishController` flourish now does the same at completion);
**carbonation** — a `BulkPayload.tags` union of the inputs' tags, so a
soda input reads "fizzing". Any Bulkable holder in reach is now an
input candidate (ungraded ⇒ `fair`) — that is how the ice bin and the
water tap feed a craft; a Crafted vessel is never descended into.

**Ice melts on read.** `CraftVessel.reconcileThermal` clamps the
temperature at water's `meltingPoint` while `iceKg > 0`; heat that would
raise it instead melts `ΔJ / latentHeatOfFusion` kg into the slot as
water (dilution — a real bulk credit), and Newton cooling resumes when
the ice is gone. Applied at the fill too: a room-temperature pour over
150 g of ice melts ~55 g at once (the honest arithmetic; tests assert
conservation). Nothing is scheduled. Presentation reads the stamps and
contents: "shaken, cloudy with air", "on the rocks", "fizzing", "with an
olive".

**House-made inputs.** Two rules the menu forced: a Crafted bulk vessel
holding a real (non-blend) material — a recipe with authored
`outputMaterial`, like pressed juice or syrup — is a bulk **source**, not
a pool glass; and such a recipe **tops up** a reachable bottle of the
same template already holding that material (one juice bottle a day,
not one per lime). `press-{lime,lemon,orange,grapefruit}` (tool `juicer`,
`kind: item` produce, `outputPortionL`) and cooking's
`simple-syrup` (sugar + water, `requiresHeatK: 340`, tool `pot`) are
ordinary `bulk` recipes over this.

The kernel's two generic materials moved to the **platform pack** —
`/platform/idea/material/blend` (`GENERIC_MIXED_MATERIAL`) and
`/platform/idea/material/cooked` (`GENERIC_COOKED_MATERIAL`) — because a
kernel module may not name a trade pack's row.

## The doneness seam (the grain-chain build)

`Recipe` gained `maxHeatK` — the heat a working must **not** exceed
(sentinel `0` = states none). Enforced twice and never as a decline:

1. **At the mint.** `Batch` (`doneness`) stamps the dose the recipe asked for
   onto the output (so every dish comes out of its own working `done`),
   plus scorch time when the delivered heat was over the ceiling.
2. **After the mint.** `ThermalDoseMixin` keeps integrating on the object
   — the loaf you left in the oven.

A fire over the ceiling still **mints**: the bread came out, it came out
black. Burnt is the object with the band; there is no burnt template and
no second terminal.

⚠ The heat the ceiling reads is **`deliveredHeatK`**, not `workingHeatK`.
The resolve pins `workingHeatK = requiresHeatK` on purpose (*a stew
simmered beside a roaring forge was simmered*), which is right for the
kill and makes the ceiling unanswerable — so the delivered figure, medium
cap included, is threaded alongside it into the three output seams.

`Recipe.getHoldS()` **never returns zero**: an unauthored hold reads
`thermal.dose.defaultHoldS`. `getAuthoredHoldS()` is the raw field. See
[spoilage.md § Doneness](./spoilage.md).


## The manual build (the by-hand path)

Alongside the one-shot served path, a drink can be **built by hand**, one
command at a time — the path the scripting build added. Each step
is an **engaged activity** (`ManualBuildStep`, the `'hands'` slot, the
activity substrate's first durative-verb consumer — see
[activity.md](./activity.md)): the effect lands **at completion**, so a
barge-in `cancel` mid-step leaves partial matter standing.

- **`pour <spirit> into <vessel>`** — debit **one
  serving** of what is poured off the chosen reachable graded bottle (the
  material's `servingKg` at its density, `Material.servingKgOf()` — gin
  60 ml, dry vermouth 10 ml, bitters 2 ml; `--amount 30ml` measures
  instead) to the discard sink — conservation — and bank a graded
  `BuildContribution` into the vessel's buffer. One row field is both the
  nutrition serving and the jigger, so a new spirit needs no code; three
  pours of sweet vermouth is a negroni's measure. (The vessel-less `add`
  form is deleted: one view, one word.)
- **`stir <vessel>`** — record the mix method on the build (the vessel
  names it: a shaker shakes).
- ⭐ **A step's instrument takes the use too.** A controller passes the
  tool it worked with as `BuildStepOptions.instrument`; `ManualBuildStep`
  calls its `afterUse()` at completion, so `muddle` leaves the muddler
  greasy (thing-rows). A cancelled step dirties nothing.
- **`strain [<vessel>] into <glass>`** — the **terminal mint**.
- **`garnish <glass> with <garnish>`** — the finishing flourish.

The vessel is a `ManualBuildMixin` build vessel (`CocktailShaker` backs
both the shaker and the mixing glass — `capabilities` decide which recipe
tool it satisfies). At `strain`, **`CraftingApi.mintFromBuild`**
reverse-matches the accumulated contributions to a recipe and mints the
graded, maker's-marked drink into the glass, **reusing the one quality
model** (weakest-link `Grade`, one `Batch`). The mark is the
drink's payload's, never the shaker's or the glass's (D2), so the vessel
need not be Crafted.

⭐⭐ **A recipe is a proportion, not a list of minimums** (ceramics re-plan
R1-D2/D3; `matchBuild` → `Recipe.workedBy` + `Recipe.fit`). A build is a recipe when:

- the heat holds: for a dish of one heat, ≤ the hottest the build was taken to,
  clamped by the recipe's medium. ⭐ For a staged one the build's heats answer IN
  ORDER (`Builds.getHeats`, one per `heat`), each held to the boil of whatever was
  in the pot by then: heat the meat dry, add the water, heat again. Water in from
  the start and there was no sear;
- **every bulk category is present and in proportion.** Each bulk
  contribution joins the first bulk slot whose category it carries and
  whose grade floor it meets, so two pours of gin are one gin. Over the
  measured categories the target fraction is `t_i = measureL_i × ρ_i / Σ`
  and the build's `a_i = kg_i / Σ`, both at the BANKED material's
  density, and `d = max_i |a_i − t_i|` must sit within
  `crafting.proportion.tolerance` (0.12). A bulk slot with no
  `measureL` is presence-only and outside the sum;
- **the batch is big enough:** the build's measured mass reaches
  `crafting.proportion.minScale` (0.5) of the recipe's — a half measure
  is still a martini, a thimble is a taste;
- **item slots are COUNTED** (a stack sums into its slot), so a workpiece build
  matches as it always did; a `massKg` slot takes as many pieces as reach it,
  none more than twice its weight;
- ⭐ **the plain dish's gaps may be gaps** (D22): an optional slot by none, an
  `upTo` by none to N, a `oneOf` by any of them, none of it moving the
  proportion. A chosen pour has to be about the recipe's measure beside the rest;
- **no leftovers** — a contribution that joins no slot makes the build
  something else.

Off the proportion costs grade, taken before the recipe's base floor:
`d ≤ tol/3` is free, `≤ 2·tol/3` one band, `≤ tol` two — a lean batch is
a poorer batch. When several recipes match, the most heat-demanding wins
(the smithing ladder), then the closer proportion (a wet martini's
60 : 20 is the wet martini, not a lean dry one), then, ⭐ of two that fit
alike, the one that asked more exactly (`narrower`): the rarer tag
(*proofed dough* before *dough*), then the recipe the bench is laid for (the
kind of vessel it goes into, a tool only it names), then the nearer hold,
then catalogue order. ⚠ Two recipes that ask for the very same things of the
same bench cannot be told apart by hand: only the first is ever learned.
The one-shot `craft` is untouched: it draws exactly each slot's measure,
so its proportion is exact by construction.

⭐⭐ **Water nobody graded is an ingredient** (food-and-drink R14): a butt, a
bucket, a tap bank at `fair`, the grade the one-shot gives them. Into a vessel
nobody is building in, a plain liquid is only what the vessel holds (a pot of
water, to boil a bandage in); it becomes the build's first contribution the
moment something goes in with it, however it got there (`fill pot from river`
too), and `plate` finishes a vessel that holds one thing and no more. A liquid
poured on a batch at work is the batch's: a leaven on a dough is pitched.
`Ingredient.banked()` is the one record of a thing going in.

⭐ **Both routes are one dish**: a matched build is held at the recipe's own heat
(`Batch.held`), as the one-shot's is, so `cookedAtK`, the kill and the warmth of
the bowl agree; only the scorch reads what the fire really gave.

An off-spec
build still yields *a* thing — the generic blend base named by its own
row (`mixed drink` / `cooked fare`), its payload still honestly summed
from what went in — but matches no recipe (`recipeId === ''`), the
discriminator the knowledge ladder rides. The maker is derived from
`getActingAuthor`, never a parameter.

### The by-hand paths, per branch (the uniform ladder shape)

The bar's shape — a build buffer, 3–4 engaged step verbs, a terminal
mint that reverse-matches — is the **universal learning route**; the
buffer grew `kind: 'item'` contributions (category + tags + count +
grade) and a max-latching **`heatedToK`** (`noteHeat` — the `heat` step
records the reachable heat; a recipe's `requiresHeatK` is checked
against it at the mint; reset by `clearBuild`).

- **Smithing** — the **workpiece IS the buffer** (`Ingot` composes
  `ManualBuildMixin`): `heat [<workpiece>]` (engaged; requires
  reachable heat > 0; latches the reached K at completion — re-read, so
  a fire that dies mid-step latches nothing) → `hammer [<workpiece>]`
  (engaged; requires a reachable `striking` tool + `anvil` capability +
  a workpiece that has taken heat; **banks the workpiece's own
  item-contribution once** via the substrate's idempotent
  `Builds.bankWorkpiece()` — the once-rule lives on the mixin, not in
  the verb, so no authored verb can double-bank; the hammer wears) →
  `quench [<workpiece>]` (the terminal
  mint — `mintFromBuild` with `workpiece`: a matched tangible recipe
  clones its output and the workpiece's Material + mass flow onto it,
  the workpiece consumed; an off-spec build mints a **generic worked
  lump** — a re-meltable `/stuff/thing/casting/Casting`, `recipeId ''`, no mark).
- **Cooking** — the pot is the vessel (`CookPot` — `ManualBuild` +
  `Tool(pot)` + `Crafted`, itself a smithing recipe output): the
  existing `pour` verb grew a **discrete-ingredient branch** (a
  Material-bearing Tangible added to a build vessel is consumed at
  completion and banked as an item-contribution) → `stir` (unchanged)
  → `heat [<pot>]` (the same HeatController) → `plate [<pot>] into
  <dish>` (the terminal mint — a matched edible recipe fills the dish
  with the authored food Material at the portion; off-spec mints the
  generic **pot-luck** fill). ⭐ A build that comes to food you can HOLD (a
  loaf, a cured cut: `outputApplication: tangible`) is that recipe's thing,
  put in your hands, and asks for no dish (`mintPiece`). A vessel's build is
  never a thing that is not food: a pot does not make a knife. Every row of
  `thing/kind/cookware` (a skillet, a wok, a baking sheet, a pie tin, a kettle)
  is such a vessel.
- **Baking** — `pour` flour, water and salt into the trough, `knead`, wait for the
  proof, `pour dough onto baking sheet --amount 1L`, `heat baking sheet` at the
  oven, `plate baking sheet`. A finish says the command its trade makes it with
  in one go (`bake lean-loaf`): `verb:` on the Discipline row
  (`RecipeView.verb`), else the finishing verb's own.
- **Steeping** — `steep barley in malting floor`. A solute that names no extract
  is asked of the recipes (`recipeTaking('')`: a recipe of one thing and a
  liquid, no fire and no tool); the mint (`steep:`) spends the thing and all
  the liquid, or, when it comes to nothing, neither.
- **Compounding** — ⭐ the same mint over a vessel's **charge** rather
  than a buffer (ceramics re-plan R1-D7): `knead` at a
  `CompoundingMixin` vessel (a glaze tub, the batch pot, a temper pit)
  calls `mintFromBuild({ charge })`; the vessel's
  `chargeContributions()` reads its pieces and belly as contributions
  (each piece's `massKg` banked), and the one path runs — grade, the
  inputs' spoilage + kit, the maker — then the **namer**: the vessel's
  `productMaterial` (a piece cloned from `productTemplate`, else the
  belly), else the matched recipe, else the pot-luck. The charge is
  consumed by the mint. A charge's pot-luck conserves mass — everything
  that was in the vessel, at the generic's density — where a PLATED
  pot-luck is a portion of the pot (`outputPortionL`'s rule, the generic
  0.3 L), never its whole mass.

`strain`/`quench`/`plate` mint through `CraftingApi.mintFromBuild`, which
records the can-make **deed** like every craft (§ The knowledge ladder)
and returns `learned: true` the first time — the verb then says *"you've
worked out how to …"* and names the one-shot verb that now works.

### ⭐⭐ Smithing's two extra acts (metallurgy, 2026-09)

Neither is a recipe, and that is the point: they are things that happen
to metal rather than forms a smith chooses.

- **Consolidation.** A bloomery's product is a spongy, slag-shot mass
  with about a quarter of its weight in trapped glass. The **first**
  `hammer` on one — fired by `bankWorkpiece()` returning `true`, so
  exactly once — squeezes the slag out, leaves it on the floor, and puts
  a **bar** in the smith's hands carrying the bloom's carbon. The bloom
  stops existing. ⚠ The mass loss is visible and it is the lesson.
  ⭐ A bloom rich enough in carbon consolidates into a STEEL bar rather
  than a wrought one — *natural steel*, which is how most pre-modern
  steel was actually made.

  ⚠⚠ **Why a transform and not a recipe**, because it is a kernel
  constraint worth knowing: `mintWorkpiece` REQUIRES a recipe's output
  to compose `CraftedMixin` (it stamps a maker's mark), and
  `isItemCandidate` EXCLUDES a Crafted non-food from the one-shot
  `forge` gather (a made form is not raw matter). Those two are a pincer
  on **any recipe whose output is meant to be STOCK for the next
  recipe**: a plain `Ingot` output throws, and a Crafted bar can never be
  forged. Consolidation at the hammer is also simply truer — quenching a
  bloom would be actively wrong.

- **Heat treatment.** `quench` on a heated but **un-worked** piece (an
  empty build) is not a mistake — it is the other thing quenching does,
  and the piece's own carbon decides what happens: wrought iron takes
  nothing (*quenching is not a ritual*), steel **hardens**, cast iron
  **cracks** into two halves. The next `heat` anneals it back, which is
  why a smith quenches last. ⚠ `temper` is recorded and reported by
  `analyze chemistry` with no mechanical consumer yet.

⭐ **`forgeable` is the anvil's tag.** Every `[striking, anvil]` recipe's
stock slot asks for it, and hot iron, steel and copper carry it.
`ferrous` would admit a pig of cast iron (it shatters); `metal` would
admit a pig and a bloom (a quarter glass). One tag, one rule — so the
kernel's gather never picks up what an anvil cannot work, silently and
correctly, and the two verbs a player can still point at a pig decline
diegetically and say what it is.

⚠⚠ **That last sentence was false when it was written.** `hammer.yaml`
gated its target on `DurableMixin`, which no metal stock composes, so
`hammer pig` was refused at the binder with *"a pig of cast iron doesn't
wear out"* — and so was `hammer ingot`, the example in the view's own
help. The controller's cast-iron sentence was unreachable by any route.
Fixed 2026-09-16 (the gate is `AlloyedMixin`; the cast-iron check also
now sits ahead of the heat check, because *"heat it first"* is advice
that cannot work on a pig). Pinned by
`trade-smithing/src/__tests__/verb-gates.test.ts`, which checks the YAML
against the classes — see [antipatterns.md § A view's `requires:` naming
a mixin the verb's targets don't compose](../antipatterns.md).

⭐ **A tangible recipe's authored `outputMaterial` now wins**, with the
primary stock's flowing otherwise. The field has existed since the first
recipe schema and the edible and bulk paths read it; the tangible path
did not, so a transform that genuinely CHANGES what the matter is had no
way to say so. Both mint paths also flow a piece's `alloying` onto an
Alloyed output, which is what keeps a carburized bar's carbon.

## Drink → metabolism (honest alcohol)

The output glass is `Bulkable` and holds the generic blend with a record of what went in, so a drink's alcohol is its
spirits': change the bottle and it changes. `drink`/`sip` → `BulkableApi` → `MetabolicMixin.ingest` → `getBAC` doses by
how much of it goes down. Quality stays a `Grade` verdict, never a number.

## Surface presentation: resting items aren't loose

The back-bar's bottles + tools sit **on** a `Placing` fixture (placed
via the bar's `props: { onto }` — see [spatial.md](./spatial.md)),
so they read "on the back-bar," reachable but **not loose room
clutter**. The shared rule is `Container.getLooseContents(items?)`: it
filters out any item whose `getRestingOn()` is itself in the set, and is
applied by `look`/`sense` (room branch) **and** the inspection card
(`Container.contents`). Examining the surface (`look back-bar` /
`sense back-bar`) reveals what rests on it via an "── On it:" drill-in
(`Placing.getPlaced(name?)`, one line per member with the heading off
the member's own row). This is the discovery path that keeps the
stock out of the room view.

## Dave's Bar content (where it lives)

No bar-specific classes — content composes general mixins. Classes are
homed by what they *are*:

- **Building blocks** → `lib/`: `Surface` (`lib/spatial/`, a
  `PlacingMixin` fixture), `Tool` (`lib/craft/`), `Crafter`
  (`lib/character/`, `MakerMixin(NPC)` — ⚠ both retired by
  trades-and-labor), `NPC` (`lib/character/`, the
  minimal concrete `Character` — shares its path with the npc-behavior
  lane's richer `NPC`, which the add/add merge resolves to).
- **Commons** → `platform/thing/` (content packs wave 4b — composition-only
  classes are commons, not content): `CraftVessel`
  (`Crafted(Thermal(Bulkable(Container(Good))))` since
  libations, `getLong()` appends the verdict), `Menu`, `GradedReceptacle`
  (`BrandedMixin(GradedMixin(BulkableMixin(Good)))`) and over it
  `Package` (the stock vessel — [retail.md](./retail.md)), `Crate`,
  `NeonSign`, `TipJar`. ⭐ A class
  named for ONE trade's fixture ships in that trade's pack, not here —
  `GlassRack` and `CocktailShaker` (the build vessel) are hospitality's, `CookPot` cooking's, `SpiritBottle`
  and `Still` distilling's. See [content-packs.md](./content-packs.md) § *Where a class lives*.
- **Singleton** → `obj/`: `RecipeCatalogue`.
- **Recipes** live where the trade that introduces them lives (content
  packs wave 4a/4b): `trade-smithing` ships the smithing five at
  `/trade/smithing/recipes/<id>`, `trade-cooking` its roster (nineteen
  since the cooking + food-safety builds — § *The roster* below),
  `trade-hospitality` the bar's 21 cocktails + coffee and the four
  presses, each stub trade its serving recipe (`pint`, `glass-of-{red,
  white,sparkling}`, `soft-drink`, `simple-syrup`) — the 24-line menu of the
  libations slate; `generic-objects` ships none. The
  catalogue is **path-agnostic** — it rebuilds from every `recipe`
  document whoever installed it — so a venue's `craft` never knows
  which pack its recipe came from.

**Seeds:** the station templates are the hospitality trade's
(`trade-hospitality/content/trade/hospitality/thing/` — back-bar, well,
shaker, mixing-glass, muddler, bar-spoon, strainer, juicer, tap, ice-bin,
water-tap, basin, glass-rack, house-tablet, tip-jar, the nine pool
glasses + the juice bottle; `src/thing/{IceBin,Tap}.ts` — hospitality is
a capability pack since libations); the venue's own rows sit in
`panterasbox-lounge/content/world/lounge/thing/` (bar-menu, house-tablet,
tv, remote) and `agent/` (dave and the five bartenders). **The `Bar` populates NO bottle**
— the rail is stocked by the head bartender's `restocks` brain buying at the
distributor ([retail.md](./retail.md), [employment.md](./employment.md)).
Every libation `Material` lives with the trade whose PROCESS makes it
(`/trade/{distilling,brewing,winemaking,bottling,produce,cooking}/idea/material/`);
base-library keeps water, air, salt-water. `trade-hospitality/content/
archetypes/hospitality.yaml` is the venue archetype its own `menu.test.ts`
materializes a bar from (`archetype.materialize()`) to order all 24
lines. Crafted drinks are transient runtime matter (persisted nowhere;
reset on restart).

## Persistence story

| Kind | Form | Lifetime |
|---|---|---|
| Room / NPC / bottles / tools / Materials | **templates** (cloned) | re-seeded; cloned fresh |
| Recipe knowledge | **`documents {kind: recipe}`** (the `generic-objects` pack) | persisted reference data, pack-installed |
| Crafted drinks | transient runtime matter | reset on restart |

### ✅ A made good is where it was left — custody is derived in `move`

Found 2026-10-09 (a crafted good minted onto a floor was placed nowhere,
so the room's capture skipped it and a sealed cask's clock reset at
restart); **resolved by the assembly build (MR !361)** — first as a
`ContainmentApi.land` chokepoint plus a `lint:mint-custody` ratchet, then,
in review, by deleting both: ⭐⭐ **custody is derived in the movement
primitive itself.** `ContainmentApi.move` records an owned good's place
on every move by anyone, and titles a FRESH good (arriving from nowhere)
by derivation — first from what it was **made from** (the craft mint
passes its consumed inputs as `madeFrom`; a member salvaged out of a
whole is the whole's owner's); else the hands it lands in; else the
acting person in a live command; else its recorded maker. No verb stamps
or follows custody by hand, so there is nothing for the next verb to
forget. See
[spatial.md § Two layers of movement](./spatial.md).

### The refusal names somebody

`not-learned` is a **different answer from `no-maker`**, and the difference
is the mechanism: somebody *is* tending and none of them knows this one. The
prose says who could — *"Nobody here knows how to make that. Tolla Ninthall could."* —
because *"come back at two, Tolla can make that"* is a far better answer than
*"no"*, and because a house whose whole staff cannot make a listed line is a
standing job advertisement.

### Which verbs are gated

`cook` · `forge` · `bake` through `CraftController.requireDeed`, and
**`mix` and `serve`** as well. ⚠ Both shipped **ungated**: a player who had
read the board could `mix` a Negroni they had never made, while the script
runner (`make` then) refused them the same drink. `order` is gated differently and on
purpose — the gate applies to the *maker it resolves*, not to the patron.

⚠ `preserve` stays ungated, by documented design: a gate whose key does not
exist is a lock. See the Deferred section.

### ⭐⭐ The knowledge ladder — crafting's, not scripting's (2026-10-18)

`unknown → known-of → can-make`, keys in `lib/craft/RecipeKnowledge.ts`.
Reading a menu (or watching a craft) mints the **known-of** claim; the
**can-make** deed is minted the first time you MAKE the recipe, by any
crafting act — `CraftingLogic.recordCraftEvidence` runs on every `craft`
and `mintFromBuild` (a hand build, a carve, a fit, a grind, a one-shot)
and returns whether this making taught it (`CraftSuccess.learned`). The
deed goes to the **maker**, never a patron: an `order` filled by the smith
teaches the smith.

⚠⚠ **History, because it shaped what is broken.** Until this date the deed
was minted by the SCRIPT system (`ScriptApi.captureManualBuild`), in the
same call that silently auto-transcribed the hand build into a
"recipe-script" — and only from `strain`, `quench` and `plate`. So:
`knead`, `carve`, `fit` and every one-shot taught nothing; the script
runner `make` sat behind this crafting gate (and was read, by players and
by a plan, as the generic crafting verb it never was); the transcript was
written under the shared lineage `templatePath` while the runner read the
identity path, so no player's transcript was ever found; and the hand
build resolved its maker by lineage, so a quench credited whichever Avatar
the row resolved to (the crafting drive's undiagnosed `it.fails`). Now the
deed is crafting's, the maker resolves by identity, nothing is transcribed
behind the player's back, and the runner is the shell's ungated `do`.

⚠ **A gate is only satisfiable where an ungated act makes the recipe
first.** A recipe whose only maker is a gated one-shot (the loaves, which
only `bake` makes) can never be learned; the census of those, and of the
recipes no verb reaches at all, is
[script-runner-decouple-findings-slate](../slates/tech-debt/script-runner-decouple-findings-slate.md).

### ⭐ Mixology is a real seat question now

The 20 cocktails author `discipline: mixology` (the four presses and the
coffee stay `bartending` — a squeezed lime is not mixology). That only works
because `Employed.isFulfilling` **walks `specializes`**: a `bartending` seat
fulfils every specialization of bartending. ⚠⚠ Without the walk, moving the
rows would have made every bartender seat in the realm stop fulfilling every
cocktail — `order` answering *"There's no one on hand to make that"* in a
bar with four barkeeps in it. See [employment.md](./employment.md).

## The lifecycle: two wear axes, repair, broken, salvage

**Keenness vs condition — two axes, two cadences** (collapsing them was
the named antipattern):

- **`condition`** (`DurableMixin`, `lib/material/`) — structural; decays
  slowly (combat: a landed weapon strike wears the weapon
  `crafting.wear.weaponPerStrike`; each covering layer that attenuates
  a mechanical blow wears `crafting.wear.armorPerBlow` — see
  [combat.md](./combat.md) / [materials-response.md](./materials-response.md));
  scales the response as shipped; restored by **`repair`**.
- **`keenness`** (`KeenMixin`, `lib/material/Keen.ts` — `Mixins.Keen`,
  `MixinApi.isKeen`; composed on `Weapon`, blades only this build) —
  the working surface; decays fast (landed edge/point strikes `dull()`)
  and modestly scales edge/point *delivery*
  (`keennessDeliveryFactor()` = lerp from
  `crafting.keenness.deliveryFloor`); fully restored by **`sharpen`** —
  a carried-whetstone engaged ritual (interruptible, hands slot,
  `crafting.keenness.sharpenDurationMs`, the rasp emitted as an
  `Audible` so the room hears it; the stone wears). Afforded by
  *carrying* the whetstone — personal capital, works anywhere. Bands
  only (`keen/serviceable/dulled/blunted`) everywhere but `analyze`.
  Sharpen never touches condition; repair never touches keenness —
  independently observable via `analyze`.

⭐ **A casting is MADE (B95).** `Casting`, `Ingot` and `MetalCasting`
compose `CraftedMixin`: a cast carries its maker (the pool's, else the
mould's), a grade (the mould's, capped by its making faults) and its cast
record (`castFrom`: the impression it was taken from and the trade of the
mould it set in). Crafting still takes them as STOCK, because what melts
back exists to be worked (`isItemCandidate`: crafted but `Meltable`, like
converted wood's `Seasoning`). A cured or fired product is capped by its
stock's grade: weakest link.

`Crafted` also carries `madeFrom` (B104): the MATERIAL a thing was made
from (a wheel of cheese, *made from ewe's milk*). It rides a set (the
mould's cast) and a transform that keeps the thing (a wheel salted). It
was a duck-probed interface on dairying's wheel.

**Broken is capability loss, not a state machine**:
`DurableMixin.isBroken()` = condition ≤ `crafting.brokenThreshold`, where
⭐ condition is the wear gauge × the body's integrity (its cracks and dunts —
the one damage record, review R2-D1; repair restores the gauge,
`getWearCondition`, and a rivet the damage); a
broken tool's `hasCapability` goes dark (it fails recipe tool-matching
until repaired); a broken weapon's delivery is clamped to
`crafting.brokenDeliveryFloor` (combat's bounded
`instrumentDeliveryScale` — the shared
`MaterialApi.gradeConditionScale` × `MaterialApi.materialScale` × the
keenness factor, broken-floored, folded into strike energy). ⭐ The
material term joined with the metallurgy build: an iron blade delivers
about 83 % of a steel one on an edge, which is what makes the metal
chain's whole question worth asking. See
[materials-response.md](./materials-response.md).

**`repair <item>`** (`CraftingApi.repair`) — ⭐⭐ **a mend can be done
badly** (repair D8, 2026-10-17). Per part, under the trade that MADE the
part, at the HAND's band in that trade, by `MEND_BY_BAND` — derived,
never rolled (`uncertainty.md`: *roll to decide what the world is, never
what your action did*):

| band | ceiling | grade | joints | stock |
|---|---|---|---|---|
| untrained | 0.60 | −1 | left just slack | ×1 |
| novice | 0.75 | −1 | — | ×1 |
| competent | sound | — | — | ×1 |
| proficient | sound | — | — | ×0.85 |
| expert | sound | — | — | ×0.70 |

The condition comes up to the ceiling, never down; the grade loss
COMPOUNDS (a second untrained mend loses another band). The trade is
`disciplineOf(line)` — the recipe that made the member, else the recipe
that makes its row (`RecipeCatalogue.recipeFor`, `tangible` recipes
only), else the trade of the mould it was cast in (`Crafted.getCastFrom().discipline` —
the one cast record, review R2-D6);
a part with no knowable trade is mended as if competent (`lint:bills`
arm 8 names every such part). The instrument is the PART's material's:
metal at reachable heat ≥ `crafting.repair.metalHeatK` (the anvil, when
present, is the control instrument), wood a `cutting` tool, anything else
a `mending` kit. Cost mass = `part mass × (1 − condition) ×
crafting.repair.costFactor × stock(band)`, doubled broken
(`crafting.repair.brokenFactor`), drawn from stock of the part's own
material first, then a family tag, ⛔ never `organic`. A thing of parts
runs the ladder in `assembly.md § repair`; a thing of one piece is one
line on its own fields. ⭐ A FAILED metal part is **re-made** at its
recipe's heat and tools (a broken pick-head wants 1200 K, a worn one
900 K) — and a part that bore a name loses it, and the reforger may name
it once (Narsil's rule). Every mend appends a `MendRecord` (`Durable.mends`
— who, their band, the trade, sound or short); `look` prints the condition
WORD and *mended by …*, and `analyze condition` is the appraiser's
detail. `CraftingApi.diagnose` runs the same ladder without committing —
every fault, whether this hand can mend it here, and what it would draw.

**`salvage <item>`** (`CraftingApi.salvage` — the one generic lossy
melt-down, the entropy sink): flatten the item's Material composition;
each constituent above the dust floor yields in its natural raw form —
`metal` → a re-meltable `/stuff/thing/casting/metal-casting` (`AlloyedMixin`:
composition AND temper) at `crafting.salvageRate`; a **meltable
non-metal** (a material with a melting point and no `metal` tag — glass,
wax) → a re-meltable `/stuff/thing/casting/Casting` (`CompositionMixin` only —
see [glass.md](./glass.md) § Composition vs temper) **whole** (rate
1.0), carrying the piece's instance alloying, because breaking is not melting and glass pays its
entropy in colour rather than mass (the one-way-toward-green arrow, not
a mass sink — glass build D7); anything else → an `/stuff/thing/Scrap`
stack (a `StackableMixin(Good)`, material-stamped, **quantity by mass**
at 0.1 kg units). Conservation asserted **per branch** (Σ output ≤ Σ
branch ceilings, throw on breach); provenance, grade, and the chattel id die with the form
(the shipped destruct release). Salvaging the forged knife yields less
iron than the ingot that made it — lossless would break conservation;
losing the value-add makes it self-limiting.

**And the loss is the point** (graduated from the sanitation slate,
2026-09): teardown must return *less* than went in. If it returned
everything, materials would never leave circulation and crafting would
have no standing demand for raw extraction — **the loss is what keeps
mining and farming necessary**, which makes `crafting.salvageRate` a real
balance lever on the whole primary sector.

## The venues (content over existing patterns, wholesale)

The Hearthworks smithy grew into a working venue (anvil + smith's
hammer + workbench + ingot/hide stock + a `Menu` + Berta), and a
**cookhouse** joined the zone (a 500 K clay hearth + `CookPot` + the
open pantry chest — `/platform/thing/Chest`, `Sealable + Container + Staged`,
the honest chest-pull — + a `Menu` + Odo). Both paths at each:
order it (served) or make it yourself with their tools (the DIY floor,
unpriced — the teaching venue). The general store sells the personal
kit: whetstone, iron ingots, sewing kit.

**The Business wiring is load-bearing, not decoration** (learned in
this build): `order` resolves its maker off the SHIFT, so a venue with no
rostered on-shift position has **nobody to serve it** —
`hearthworks/content/world/terminus/city/hearthworks/idea/business.yaml` rosters
the smith + cook 24/7, and since trades-and-labor each names the
discipline it serves (`fulfills: [smithing]` / `[cooking]`) rather than a
bare flag, because this house is precisely the one that runs two trades
over both its rooms. See [employment.md](./employment.md). New graded-stock
form: `/platform/thing/Provision` (`GradedMixin(Good)`) — the
discrete sibling of the graded bottle; a *fine* prime cut is what the
fine-roast's `minGrade: fine` slot demands (the grade spread on solid
stock).

## ⭐ The cooking branch: method, dinnerware, cutlery, palate

The cooking build (2026-09-03). Four things, and the first is the one
that decides the other three.

### The MEDIUM — why boiling cannot brown, and no table says so

`Recipe.medium` is any material tag, or absent (dry), and it does exactly
two things:

1. the recipe must actually HAVE an input carrying the medium's **tag**
   (`water` ships on water; a cooking fat authors `fat`) — you cannot boil
   without water. Absence declines through the ordinary
   `insufficient-input` shape, with no new reason word;
2. the effective heat becomes `min(fire, the medium's phase ceiling)` —
   `Material.boilingPoint` for water, the new `Material.smokePoint` for a
   fat.

⭐ **`boil`, `simmer`, `poach`, `fry` and `roast` are not engine words and
never become any.** A wet recipe demanding 450 K declines
`insufficient-heat` at an 800 K hearth because the WATER stops at 373; the
same demand in tallow (smoking at 478 K) is simply cooked. The three-media
root-vegetable spine — the same two roots boiled at 373, roasted dry at
430, fried in fat at 440 — is three dishes out of one ingredient with no
method table anywhere. Syrup's elevated boiling point needs no special
case: it rides its own row.

A medium no material in reach carries **fails `lint:aromas`**: a typo must not
silently cook a stew over an uncapped fire. The by-hand `matchBuild`
clamps identically (`resolveMediumCaps` pre-resolves the banked media so
the reverse-match stays synchronous), so the same meat banked with water
comes out the 373 K stew even at 800 K, and banked without it comes out a
dry roast.

⚠ **A cook reaches for a fat that will take the heat.** The medium pick is
two passes: prefer a candidate whose ceiling clears the recipe, else take
the best there is so the gate still says `insufficient-heat` rather than
the lie `insufficient-input` over a full bottle. Three readings, all
correct — a fat that works, a fat that cannot, no fat at all.

⭐ **The working heat is not the room's heat.** The gate asks what the
setup can SUPPLY; what the food was held at is the recipe's own demand.
That second number is what the spoilage kill and the heat-labile toxin
kill read (see [spoilage.md](./spoilage.md)).

⚠⚠ A working that reaches the kill temperature starts the dish sterile
AND deposits the dose its inputs' spoilage had already earned as a formed
toxin. Cooking rotten meat gives you a dish that keeps and poisons you —
never a free lunch.

### The roster — one ingredient, four outcomes

`trade-cooking/content/recipes/` fills the method × difficulty grid the
medium rule implies, and every rung teaches one thing. **Wet** —
`boiled-roots` (trivial: you cannot ruin it, and it never browns),
`root-mash` · `stewed-orchard-fruit` · `simple-syrup` (easy),
`hearty-stew` and `clear-broth` (standard — the broth wants the
`strainer` kind; clarity is the grade made visible). **Dry** —
`toasted-ration` (trivial), `roasted-roots` (standard — ⭐ the Maillard
pair to the boiled ones: the same root at 430 K > 415 K, browner and
better), `hearth-roast` (standard, fair meat) under `fine-roast` (hard,
fine meat). **Fat** — `render-tallow` (easy — ⭐ the bootstrap: the fat
method's enabling material is itself a recipe, stew meat in, tallow
out), `press-olive-oil` (standard, no heat, the `juicer` kind — plant
fat vs animal fat is two smoke points, the cap mechanic taught by
comparison), `pan-fried-roots` (standard — fat carries heat past water's
373 K), `crisp-fried-cutlet` (hard — ~455 K against olive oil's smoke
point vs tallow's: your fat choice is the difficulty). The food-safety
build added `seared-cut`, `warmed-through` and the three cures. Two fat
Materials (`tallow`, `olive-oil`, each with `smokePoint`), **zero new
instruments** (the pot carries all three media; oil rides the press), a
tallow crock and an oil bottle as the only new output rows. The
formidable row — braise, doneness-as-skill, confit — is the tending
wave's.

### Dinnerware is a POOL, not a mint

`Dish extends CraftVessel`. The two were parallel implementations of one
thing — claimed, filled, marked used, washed, claimed again — except that
Dish had none of it, so every plated meal CLONED a plate into the world
and nobody ever washed up. Bussing was real work at the bar and free in
the kitchen, for no reason but that the classes were written a month
apart. Dish's whole remaining delta is `NutritionLabelMixin`.

Three commons dinnerware kinds — `plate`, `bowl`, `platter` — and a
recipe's output row names which one its dish comes out in, so the method
shows up on the table.

⭐ **`CookPot` is a `CraftVessel` too**, which is what makes
*pot-as-last-resort* a claim rather than a special case: with no clean
crockery in reach, dinner lands in the pot it was cooked in and you eat
standing over the fire. Every strand is one a pot wants — Bulkable holds
the stew, Container holds what you dropped in, Thermal gives it a
temperature, soiled/wash because you wash a pot.

⚠ **The bar's `no-glass` stays HARD.** No clean coupe, no martini. Dinner
is not cancelled for want of a bowl; a round of drinks is. The asymmetry
is deliberate.

⚠ A pot full of dinner is stock only for a recipe that names it, and only its
own cook's ([§ A dish as an ingredient](#a-dish-as-an-ingredient)).

### Cutlery — it reads, it never gates

`lib/bulk/Cutlery.ts` is a small enumerated kernel vocabulary (`spoon` ·
`fork` · `table-knife`, in preference order). `eat` claims the first clean
one in reach — held kit before the table — dirties it, and says so; with
nothing to hand you eat with your fingers. ⚠ **Same act, same nutrition,
same grade; only the sentence differs.** Food you can only eat with the
right implement is a lock dressed up as flavour, and this must never
become one.

A utensil is an ordinary `CraftVessel` with its interior slot never
filled — serviceware without contents — so it is claimed, soiled, washed
at the basin and counted on the par like any other vessel. The kernel has
to know the list because `eat` cannot ask "is this a spoon?" without one;
enumerating it makes adding a kind a diff a reviewer sees.

### The palate — taste is DERIVED, and it reads you

`taste <dish>` renders on the taste channel only, and what it says depends
on the taster's competence **in the discipline that made the thing**
(`BulkPayload.discipline`, recorded from the recipe) — so a cocktail reads
through the bartender's craft and a stew through the cook's, and the
kernel never knows a discipline word. A blend no recipe made records none
and reads at the floor:

| band | what you get |
|---|---|
| untrained / novice | the tastes, sensations and smells, each with its strength, and how you like it |
| competent | …and the ingredients, by name |
| proficient / expert | …and the grade of the making |

⭐ **No dish anywhere authors what it tastes like.** Its tastes, smells and sensations are read off the record of what
went in and what heat did to it (`BlendLabel.notes`), each at its own strength; change what goes in and the reading
changes with nothing else edited. `Material.tastes` is a CLOSED five-word set (sweet · salty · sour · bitter · umami, the
physiology's own list, not a flavor-note bank); what a mouth feels beside them is a `sensation` any pack ships. The
whole of it is [food.md](./food.md) and [metabolism.md](./metabolism.md#aroma-taste-and-the-palate).

The competence read is the SYNC digest cache, and a cold cache reads as
the floor band — honest rather than defective: an unexercised palate IS a
novice palate. ⚠ Never a gate: every band tastes the food.

⭐ **That read is the person's now** (`PalateMixin`, [metabolism.md](./metabolism.md)): a
palate lives on the taster, not the vessel. What follows is why it took three hosts.

It sat on `ServingVessel` first, after two wrong hosts, both defended with a sentence
that was true:

1. **`BulkableMixin`** — which put a taste-palate augmenter on `Floor`
   (puddles), `GardenBed`, `PlantPot`, `AirTank` and `WateringCan`, made
   it re-derive "…but only a food vessel with contents" in four guard
   lines, and dragged `lib/advancement` into the bulk substrate.
   **Firing on hosts you then have to guard your way back out of is the
   tell that a mixin is on the wrong host.**
2. **`CraftVessel`** — "everything somebody made something in". Also
   true, and still too wide: that class is the wort bucket, the must
   bucket, the tallow crock, the **wash bucket** and the cutlery too, so
   a table knife and a bucket of dirty water read as things you taste.
   ⭐ **The second tell is quieter and worth learning:** the doc block
   listed its own hosts as "dishes, platters, the cook pot, the bar's
   glasses, the syrup and oil bottles" — a list already narrower than
   where the mixin composed, and still wrong at both ends. **When a
   comment has to enumerate a subset of its own hosts, the subset is the
   class.**

`ServingVessel extends CraftVessel`: the shared half is claim · soil ·
wash · par, which a wort bucket and a coupe both do. The palate is the
half only one of them has.

### ✅ The serviceware tier

```
CraftVessel        + VesselKind + Serviceable   a trade's working vessel
  │                                             wort/must/wash bucket,
  │                                             tallow crock, oil bottle
  │
  └─ ServingVessel                    a made portion reaches a person IN it
       │                              the 9 glasses, syrup + juice bottles
       ├─ Dish     + NutritionLabel
       └─ CookPot  (trade-cooking)

Cutlery            + Serviceable + CutleryMixin   what you eat WITH
                                                  spoon · fork · table-knife
```

⭐ **`ServiceableMixin` (`lib/craft/Serviceable.ts`) is the half a coupe
and a horn spoon genuinely share** — claimed clean, dirtied by use,
washed at the basin, counted on the house par. `CraftVessel` overrides
`wash()` and `isClaimable()` to add the dregs, the ice and the slot, so
**neither needs a guard**.

⚠⚠ **What it fixed.** The cutlery was a `CraftVessel` — its row argued
for it, correctly, on the claim/soil/wash/par behaviour — and paid three
prices: an interior bulk slot it never fills, an ice charge, and a
`wash()` that opened with *"⚠ … `getBulk` THROWS on a host that has no
such slot"*. **A method that throws on part of its own host set is the
host set being wrong.**

⭐⭐ **And the root cause was one field in the wrong place.** The utensil
kind was stored in `category`, which lived on `BulkableMixin` — so *"this
is a spoon"* required *"this is a bulk vessel"*, and `eat` found one by
asking `MixinApi.isBulkable` and then duck-typing `isClaimable`/`soil` off
a `Partial<{…}>`. `category` was right where it was: it is the VESSEL
kind, shared with vats and kegs, and a vat has one without being
serviceware. The cutlery was borrowing a vocabulary that was never about
it. `utensilKind` on `CutleryMixin` is the one that is, and `eat` now
narrows on `isCutlery` + `isServiceable`.


## ⭐⭐ The sweetener vocabulary — and why `sweetener` gates nothing

Written by the taps build, which added the third sweetener and found the
question had never been settled.

**Four tags, and only three of them are recipe tags:**

| tag | what carries it | who may match on it |
|---|---|---|
| `sugar` | cooking's granulated sugar | a recipe that wants sugar |
| `honey` | apiculture's honey | a recipe that wants honey |
| `syrup` | hospitality's simple syrup, forestry's birch and maple syrup | a recipe that wants syrup |
| **`sweetener`** | **all of them** | ⛔ **nothing, by design** |

⛔ **No recipe may slot `category: sweetener`.** It is the FAMILY tag —
useful for a read, a label, a `taste`, a shelf — and matching on it
would mean a cocktail accepting granulated sugar and a dough accepting
honey, which is not a distinction any cook would recognise. The three
specific tags are what a slot asks for.

⭐ The practical payoff, and the reason the vocabulary was worth writing
down: **a new sweetener is a tag, never a recipe edit.** Forestry's two
syrups are accepted by the Lounge's four shipped cocktails (all of which
slot `category: syrup`) with **zero lines changed in
`trade-hospitality`** — which is the demand checkpoint the whole
sugaring vertical rests on, and is what made it worth boiling anything.

⚠ `honey.yaml`'s header already records the half of this it got right on
its own: *deliberately not `sugar`*. What it could not know was whether
the family tag was load-bearing. It is not.

---

## ⭐ The textile chain — three trades over one substrate

`trade-textiles` · `trade-dyeing` · `trade-tailoring` ship as
capability packs and add **eight verbs and no more**:

| pack | verbs (category) | Discipline | what competence buys |
|---|---|---|---|
| textiles | `scutch` `spin` `weave` (`textiles`) | `/trade/textiles/idea/Discipline/textiles` | **how fine you can go before it breaks** |
| dyeing | `mordant` `dye` (`dyeing`) | `/trade/dyeing/idea/Discipline/dyeing` | **fastness and repeatability**, never a hue |
| tailoring | `sew` `alter` (`tailoring`) + the platform `cut` it plans | `/trade/tailoring/idea/Discipline/tailoring` | **fit precision** |

⭐ Two more affordances ship as **stanzas on views that already exist** —
`measure figure` on the platform's `measure` (the `measure strike`
precedent) and the saved-set stanza on the dressing view — so a whole
wardrobe and the tailor's fitting cost **zero verbs**.

⭐⭐ **Preparation and finishing ship with zero verbs at all.** Retting
is a real slow bacterial ferment, so `MaturingMixin` runs it
unchanged; the bleaching green is that shape applied to weather. What
you do is judge the moment — and the pit has four days' grace before
`turnedMaterial` (vinegar's mechanism, verbatim) makes the fibre
worthless.

⚠ Every one of these competence answers keeps the trade rule: **it never
buys yield.** Overreaching on `spin` does not make worse yarn, it makes
**less** yarn; a poor mordant does not make a duller colour, it makes
one that washes out. Full detail in
[textiles.md](./textiles.md).

## Deferred (non-goals)

**Skill-as-control** — the declared **next crafting wave**
(`deriveAtFixedControl`'s `_control`: tightness / reachable envelope /
defect rate; every Transcript row from this build already counts when
it lands); **assembly** recipes; the **tailoring branch** (the jerkin
recipe + `mending` are its attach points; waits on a fiber source);
recipe-spread vectors beyond watching (taught curricula, discovery,
tradeable recipe-items); runtime affordance recompute on
`setCapabilities`/break-repair (surfaces refresh on the next
containment delta);
powered tool variants / the electric machine's supply gate (the
forge's `requiresHeatK` shape is the socket — the electricity consumer
build); per-capability wear differentiation + machine-vs-hand
advancement-evidence asymmetry; workshop lockers; batching
(`forge nails --count 5`); DIY stock-pricing; skill-scaled salvage
yield; working-surface maintenance beyond edges (seasoning/tuning —
`KeenMixin` is deliberately edge-only); environmental decay (rust/rot
at rest); glassmaking/brewing/alchemy (later branch consumers of the
same seams); corpos/brands at corporate scale; viewer-relative
appraisal + congener→hangover.

⭐ **The metal-stamp seam (metallurgy, 2026-09-16)** — two deferred
pieces that attach at the same place and should land together:

- **`temper` as mechanics.** `quench` records a temper word on metal
  stock and `analyze chemistry` reports it; nothing reads it. It wants to
  reach a made thing's `materialScale` in
  [materials-response.md](./materials-response.md), which is the stamp
  seam that doc already names.
- **Carbon on the blade.** `AlloyedMixin` stops at STOCK (`Ingot` ·
  `Casting` · `Bloom`) deliberately — a blade's metal is its Material
  ROW, and carbon on a blade would make every mint guard for it. The day
  something reads per-instance carbon on a finished piece, the mixin
  composes onto `Weapon`/`Garment` and the fraction flows through **both**
  mint paths (the recipe mint and the manual build). ⚠ Not before: a
  field nothing reads is a field every author has to think about.


> ⭐ **A recipe's requirements and outputs carry a reveal level.** Inputs, tools, heat, difficulty, grade band and every output field. `name`/`keywords`/`discipline` stay open — a search index nobody can read indexes nothing. `spoiler: 1` with
> `spoilerName: 0`, so a reader sees which properties exist with the
> values collapsed — **one click, not a lock**, and a reader who set
> `spoiler.appetite` higher never sees a collapse at all. The rule
> the sweep settled on: *collapse what the WORLD measures, never what
> the PLAYER operates.* Levels are declared on the field and therefore
> apply wherever the value surfaces. See
> [wiki.md](./wiki.md) § the reveal model.

---

## Cross-references

- **Substrate consumed:** [templates](./templates.md),
  [persistence](./persistence.md), [race](./race.md) (Material),
  [bulk](./bulk.md), [metabolism](./metabolism.md), [food](./food.md),
  [spatial](./spatial.md) (Placing + `getLooseContents`),
  [provenance](./provenance.md) (the authorship ledger this instance-mark
  sits beside), [command-routing](./command-routing.md) /
  [command-spec](./command-spec.md), [mixins](./mixins.md),
  [call-security](./call-security.md), [watershed](./watershed.md) (boiling is a
  temperature: there is no `boil` verb, a wet recipe is
  `requiresHeatK` + `medium: water`, and `purifiedByBoiling` fires in the
  thermal phase engine once contents are held at the boil).
- **Seeding slates:** `docs/slates/trades/crafting-slate.md`,
  `docs/slates/world/daves-bar-slate.md`; parent
  `docs/slates/society/economy-slate.md`.
- **Future builds grafting on:** corpos(marks) extends `CraftedMixin`;
  deconstruction reverses craft-resolve; the recipe-learning loop builds
  on the script-shaped verbs; npc-behavior wraps the serve-on-order
  reflex.

### ⭐⭐⭐ `applyMethodFit` — did the method suit the meat?

Beside `applyControlFloor`, at the one place a build's grade is derived. A
muscle that works carries connective tissue, and collagen gelatinizes only
under long moist heat — so a shoulder braises and a loin sears, and getting
it backwards costs **one band of grade**.

The method is read off fields a recipe already had: `medium: water` plus a
hold of two game hours is `long-moist`, anything else `fast-dry`
(`CookingAttempt`). ⭐ **No recipe schema change** — that vocabulary
shipped to model a phase ceiling and describes the method exactly.

⚠ It reads the **material**, not the cut object, so it covers the by-hand
build whose contributions are snapshots carrying only a `materialPath`;
reading the object would have left that route a laundering path where a
stewed loin came out ungraded because it went through a pot. ⭐ And the
fit is asymmetric: a tough cut cooked fast is inedible where a tender cut
braised is merely wasted. Full model:
[butchery.md](./butchery.md).

---

## History — the whiskey-styles build (2026-10-05)

**`Recipe.imparts: [{type, amount}]`** — aroma compounds the WORKING puts
into its output, mg/L (`metabolism.md`'s closed vocabulary). Read by
`applyBulkOutput`, **additively**: `imparts` is the concentration in the
output, so a kiln that puts 30 mg/L of smoke into malt does that however
much malt you made — a kiln does not dilute its own smoke. Validated at
`fromData`, where an unknown aroma word or a non-positive amount
**throws** rather than being dropped: either would fail closed and
silent, and the output would simply never smell of anything.

⭐⭐⭐ **RESOLVED by the fire build (2026-10): the smoke comes from the
FIRE.** This paragraph used to explain why `imparts` was on the recipe
instead of the fuel — *"`BurnerMixin`'s fuel is a bare `%` reserve and
`reachableHeatForImpl` returns a temperature, never a source, so nothing
in the engine knows what a kiln is burning"*, which left **two fires in
the fiction and one in the model**. A burner knows its fuel now (a bed:
kilograms, by material), so:

- **`Material.combustionImparts`** carries what a fuel puts into the air
  when it burns. Only `peat` authors one today (`smoke: 40` on jute, for
  the bee smoker, is the other);
- **`fireImpartsFor(maker)`** walks the maker's reachable heat source and
  folds each fuel material's tags **weighted by its share of the bed** —
  so a half-peat fire imparts half the smoke, with no branch anywhere;
- **`addAromasTo`** applies it in **all three** output branches. ⛔ That
  last word is load-bearing: `applyEdibleOutput` folded *neither*
  `imparts` nor the fire's, and the edible branch is the one **cooking**
  takes — so smoke-curing had been a recipe declaring an outcome rather
  than a fire causing one.

⭐ So `kiln-malt-peated` is **deleted**. The same recipe over peat and
over oak now gives two different malts, one `Recipe` row, and a third
fuel is a material row and no code. ⚠ And the turf is a thing somebody
`stoke`s rather than a line in an input list — which means the fire can
*ask the turf whether it is dry*, and refuses an as-cut one in the
shipped words (*"It is too sodden to catch."*). An item slot could never
see moisture; that was the seam this closes.

**`Recipe.volatiles: [{material, litresPerKg}]`** is the sibling for what
leaves as a GAS rather than staying in the output: wood → charcoal **+
tar**, coal → coke **+ coal tar + coal gas**. Routed by the thermal
transition through the holding chamber's `Burner.receiveVolatiles` hook (a
retort's condenser, a gasometer; B105 — it was a structural probe), the
rest emitted into the scope — so a retort with nothing attached puts its
volatiles in the room, which is what the clamp does and why the collier
discards them.

**⭐ A powered grind survives a restart** (controller-liquidity, after
the master merge). The water path takes the charge into the hopper at the
start and the stones run on the game clock — so the grind in flight is
STATE, not a closure: `pendingGrind` (the charge, the extraction, the
maker, the payload, `dueAtS`) is a persisted runtime field, and its setter
arms the landing, so the restore re-arms it. Before, a restart mid-grind
lost the grain outright. The quern's grind is an engagement and still does
not survive one (the `ManualBuild` rule) — but it took nothing yet.

**⛔⛔ `ComminutingMixin.products[]` — the mill makes what it is fed.**
`productMaterial` was ONE path per instrument row and both shipped mill
rows pinned it to **wheat flour**, while `MillController.chargeFrom`
accepted anything tagged `grain` or `malt`. So a sack of malt ground on
the quern came out as wheat flour, which no mash slot asks for.
Consequences, all silent: every grain of grist in the realm came off the
distributor's counter (whose own comment advertised an arbitrage the
quern could not perform); `barley-flour.yaml` and `grist-sack.yaml` were
dead rows nothing could produce; and the whiskey vertical's "malt becomes
grist" link **had never once run** — the test claiming to prove it
compared two rows' tags and ground nothing.

```yaml
products:
  - { inputTag: malt,  product: …/grist, residueFraction: 0, vessel: …/grist-sack }
  - { inputTag: wheat, product: …/wheat-flour, residue: …/bran, … }
  - { inputTag: barley, product: …/barley-flour, residue: …/bran, … }
```

First match wins (author the specific before the general), and the scalar
fields remain the fallback so **every shipped row behaves exactly as it
did** until it authors a table. ⭐ `residueFraction` is per-feed and malt
authors **0**: you grind malt to grist whole, because the husk is the
filter bed the mash lauters through — bolting it out is how you get a
stuck mash. So a brewer's grind and a baker's grind are different acts on
one machine, derived from the feed rather than chosen on a dial.

⚠ A grind also **kept nothing**: `fill()` cloned a fresh sack and stamped
only the plan's composition and water, so any per-litre concentration on
the feed was dropped. It folds the source payload through
`BulkableApi.blendPayloads` now.

## History — the dairy build (2026-10)

- **`stir churn`** records method `churned` (the `churn` word that once
  joined `stir.yaml` is deleted: one view, one word). ⚠ Superseded by
  W18: `churn` is its own verb again — the dairying pack's, its own act.
  ⭐ The view is `requires: any` now and the controller narrows to two arms:
  a build vessel records the method; a hand-worked vessel (the kernel's
  **`HandWorkedMixin`**, `workByHand(method)` → an `ActOutcome` or `null`,
  `lib/craft/HandWorked.ts` since the ceramics review) works its own charge
  and says what came of it. ⚠ Why not a build
  vessel: a `pour` into a build vessel (`ManualBuildMixin.receivePour`) BANKS the matter as a contribution
  and drains the source, so cream poured into a build-vessel churn would
  vanish. `HandWorkedMixin` confers the view (a static on its class).
- ~~**`heat`'s placing arm**~~ — **retired in controller-liquidity W7c**
  (the owner's call): a vat is warmed by `put vat on hearth`, `put`'s act;
  `heat` binds only a `HeatedMixin` thing (below).
- ⭐ **One act behind each kernel word (controller-liquidity W7c).** `heat`
  asks `HeatedMixin.heatPlanFor(actor)` (`lib/fire/Heated.ts`): a build
  (`ManualBuildMixin` composes it) latches the heat it took and a tempered
  piece anneals; an instrument (the medicine kits, `KitchenTool`) held in
  the flame takes a dry heat and is sterilized. ~~`stir` asked
  `AgitatedMixin.agitatePlanFor`~~ — **undone in W18** (below). `dry` is two shapes with two controllers (`dry.yaml` hangs
  it up, the forecast the thing's `Moist.hoursToDry` / `Wet.dryingHours`;
  `dry-rub.yaml`, `with` required, rubs it dry).
- ⭐⭐ **Two false unifications undone (controller-liquidity W18, owner
  2026-11-10).** W7c's `AgitatedMixin` stitched three acts behind `stir`
  with a union result; the ruling gave each act its word: a compounding
  vessel is worked by the verb its MATTER wants, and a churn is `churn`ed
  (the dairying pack's verb over `HandWorkedMixin.handWorkPlan`). The same
  ruling split `rake` (a grate, `Burner.rakePlan`) out of `sweep` — see
  cleanliness.md. (`stir` itself is a protocol again — the next bullet —
  because its hosts now answer ONE act, *being stirred*, not three.)
- ⭐⭐ **`stir` is the protocol `StirTargetMixin` (matter-model-overlaps
  D15).** One method, `stirPlanFor(req) → StirPlan | StirRefusal`,
  answered by what is stirred: a build (`ManualBuildMixin` — its method;
  with nothing banked it answers `super`, the vessel's liquid, where it
  used to refuse `empty-build`), a compound (`CompoundingMixin`, by its
  matter's `workVerb`), a knead vessel that compounds nothing (`wrong-work`
  — *too stiff, knead it*), and a liquid in a holder (`BulkableMixin`,
  which asks a Thermal holder's `noteAgitated()` whether the stir started a
  crop — thermal.md § Crystallizing). An empty holder, a surface slot or
  one holding no liquid: `nothing-to-stir`, the reason's row.
- ⭐⭐ **`stir` what runs, `knead` what is stiff (owner 2026-11-10;
  controller-liquidity W19).** A compound's state routes the verb, and
  the predicate is the one that already chose a stir's two minutes or a
  knead's quarter-hour — `Compounding.workVerb()`, read off the contents
  (any `elastomer` → knead; `plastic` matter → knead unless the free water
  in the belly is ≥ 0.4× its mass, a slip; no plastic matter → stir). No
  new field. `knead` asks `kneadPlanFor`, `stir` asks `stirPlanFor`; each
  refuses `wrong-work` (`facts.work` = the other verb), worded by its own
  controller ("there is nothing to knead. Stir it." / "too stiff to stir —
  knead it"). So a paint pot, a glaze or slip tub, a plaster tub, a varnish
  pot and the glass batch pot are `stir`red; the rubber tub, the rubber
  cement pot and the temper pit are `knead`ed. The controller asks the
  ONE protocol method (`StirTargetMixin.stirPlanFor`, above) and words the
  answer; which host answers — a compound, a knead vessel that compounds
  nothing (a dough trough — a dough is stiff), a build, a liquid — is the
  target's, never a controller arm.
- ⭐ **A mould is not a recipe** — the cheese hoop, the ingot mould and the
  ice pan decide the shape of what sets in them with no verb, no recipe
  and no deed; a pour into a mould credits its discipline. See
  [mould.md](./mould.md).
- The commons **pail is a `CraftVessel`** (washable, a surface load).

## What making dirties, and the kitchen tier (2026-10-17)

`Recipe.soils` (and `WorkResult.soils`; a tap's is derived — cleanliness B49) name what a
making deposits and where; the maker lands it (`Hygiene.soilFrom`). A
Soilable tool short of *sanitised* — and a dirty hand — inoculates the
perishable inputs before the working's kill. A pot on the boil (what is in it) and
`heat <instrument>` stamp the heat the clean tiers read. See [cleanliness.md](./cleanliness.md).

## History — storage-and-ice (MR !378, 2026-10-18)

- `cut` became one kernel
  view over the `Cuttable`/`CutPlanner` protocol (tailoring and the ice
  sheet implement it); salvage and the off-spec lump mint
  `metal-casting` for metal and a composition-only `Casting` otherwise.

## History — controllers-are-io (MR !527, 2026-11)

- **The words came off the object** (W4, `70254af27^..d66b3e15d`):
  `ActPlan` lost `beginSelf`/`beginPeers` and every `line: Mml`; an act
  returns a closed `reason` union or facts, and the controller words them
  (`engagePlan(context, plan, words)`). `boil` folded into `heat` and the
  vessel's bath (D8c); `scrub` became `wash --hard`; the cuts plan
  themselves (one protocol per act since controller-liquidity D14).
- **The script runner left crafting** (W6, D18): `make` is deleted and the
  shell's `do` runs a named script; the craft's can-make deed is minted in
  `CraftingLogic.recordCraftEvidence`, and `RecipeKnowledge` lives in
  `lib/craft/`. `lib/craft/Tooled.ts` is `lib/craft/Tool.ts` (W3).

## History — documents path identity (2026-11-09)

A recipe is named by its path (its word the leaf, no `recipeId:` line);
`RecipeCatalogue` left the boot list and reads cold as an error. See git
log for the `reqs/documents-path-identity` branch.

## History — controller liquidity (MR !561, 2026-11)

Build range `14af1e8ba..726c1f195`. Cutting became several acts, each its
own small protocol (D14, W6 `187eb96c1`): `Cuttable`'s ten-verb answer map
is gone; `RivableMixin` and `ButcherableMixin` are kernel protocols, the
saw is `Bole.sawPlanFor` (its one-host `SawableMixin` folded in W17), and
`groove`/`scrape`/`scribe`/`snap`/`groze` are host methods. `heat` became
one act over `HeatedMixin` (W7c, `b0869cda5`) and lost its placing arm to
`put … on`; `fit` kept assembly and the face coat became `paste` (a rung-5
word); `dry` is two shapes with two controllers. `stir` went through
`AgitatedMixin` (W7c), was undone (W18, `34f8e50c3`) and settled as *stir
what runs, knead what is stiff* (W19, `9a25745d1`, `Compounding.workVerb`).
`ActChoices` (W4) lets the model return the set and the controller pick,
refuse or ask; `engagePlan` moved up to `CommandController` so any controller
can engage an `ActPlan`.

## History — matter-model overlaps (MR !644, 2026-11-20)

`stir` is a protocol (`StirTargetMixin`: a build, a compound, a liquid — the
controller's three host arms went, and an empty build hands the stir to the
liquid). The mend ladder gained `mendHoles` (a `patched` mend from the
hull's own material). A by-hand build stamps its out slot's PAYLOAD, never
the vessel (`vessel-not-crafted` is gone).
