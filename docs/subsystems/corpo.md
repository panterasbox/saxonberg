# Corpos: the mark and the fault line

A handful of fictional megacorps own most of the private sector. This
subsystem is the **mark substrate**: the corpos and their product brands as
authored reference-identities, a **brand → corpo** ownership resolution, and
a per-product **mark** so every branded thing in the world is *truthfully
owned* ("a product of Veshko"). Driven into existence by Dave's Bar needing
its back-bar booze attributed to real corpos; general world-content well
beyond it.

This is the **near-term** half of the corpos slate. The player-facing
faction gameplay — the multipolar approval vector, competition, sponsorship —
is deferred (see [Deferred](#deferred)). Seeded by
[corpos-slate.md](../slates/society/corpos-slate.md); first consumer is
[daves-bar-slate.md](../slates/world/daves-bar-slate.md).

The recipe mirrors the advancement **Catalog**
([advancement.md](./advancement.md)): a singleton catalogue over pure-data
leaf `Idea` templates — corpos keyed on a durable `key`, marks on their
**path** — queried by a thin gated Api, referenced cross-Stuff by a string
resolved on read (the `Material` / `Species` reference-identity pattern).

### Why three axes — trade, brand, capital

(Graduated from the libations slate, 2026-09.) Everyday language collapses
three things into one word, and the model once inherited the collapse —
*"does Goodkin make whiskey?"* seemed to need a mixin on a bottle. Kirkland
vodka: the **brand** is Costco's, the **maker** is an Ohio distillery that
also makes other people's, the **capital** is Costco's.

| axis | what it is | in the model |
|---|---|---|
| **a trade** | a **process** — grow, ferment, distil, cook, bottle | a pack (*pack = a trade*) |
| **a brand** | a **mark** — a label with an `owner` | a `Brand` row; content-only; anyone's |
| **a corpo** | **capital** — it owns businesses | an organization; a corpo distillery is a `Business` with `parentOrganization` |

Once separated, **corpos private-label generics** is real economics, not
style: Volk is the well rail, made in volume, everywhere; premium is
independent *by count*; and a corpo *buying* an independent brand — the
label stays, the capital changes — falls out of the split as a future
mechanic for free. **No per-corpo mixins**: a mixin that only sets a key is
what a template row does (`brand:`); ethos behaviour belongs on the
corpo's business (pricing, the approval vector) or on the material, never
on the bottle. The corpo packs stay data packs.

## The mark is diegetic, not the provenance ledger

The corpo mark is **in-fiction brand-ownership** — "this bottle is a product
of Veshko." It is **orthogonal** to the `AuthoringEvent` provenance ledger
([provenance.md](./provenance.md)), which records the *real-world* author of
a template. The slate's "riding the provenance/maker's-mark layer" is
thematic framing; this subsystem does not read or write `authoring_events`.
A corpo is a content reference-identity; an author is an account.

## Two leaf tiers

Both are pure-data leaf `Idea`s authored as templates and read by the
catalogue from `template.data` — **never cloned as live Stuff** (the
`Discipline` / `Topic` discipline).

- **`Corpo`** (`lib/corpo/Corpo.ts`, templates under `/stuff/idea/corpo/Corpo/`) —
  one megacorp. Fields: `key` (durable join), `label`, `sector`, `ethos`
  (the load-bearing culture slot), `aesthetic`, `temperament` (the player
  temperament it magnetizes), `description`, and **`rivals`** (a list of
  corpo `key`s — the fault-line edge). A corpo is distinguished by
  *sector + ethos + aesthetic*, **not** Good/Evil — the fault line is
  tribal, not moralistic.
- **`Brand`** (`platform/idea/corpo/Brand.ts`) — one product line, a row
  **under its owner** (below). Fields: `name`, **`owner`** (the owning corpo
  `key`, or `''` = independent — under a firm's folder the folder says it and
  the row states none), `government` (a polity's colors), `category` (the honest product category —
  `gin`, `vodka`, `whiskey`), `positioning` (an authored label, **data
  only** — the price→quality economics belong to the bar / economy builds),
  and `descriptor`.

### ⭐ A mark lives under its owner (paths W5)

| | |
|---|---|
| a firm's mark | `/corpo/<firm>/brands/<mark>` — the folder names the owner |
| an independent business's mark | a `Brand` row **beside** its business row (a sibling under the same `idea/` folder): Crowsfoot Gin at `/world/terminus/city/goods-yards/crowsfoot/idea/crowsfoot-gin`, the Greywater Line's colors at `/world/terminus/city/harbor/line/idea/greywater-line` (a corpo with no firm folder yet, so its row states `owner:`) |
| a polity's colors | ⚠ undesigned — `flag-terminus-city` stays at `/stuff/idea/corpo/Brand/` until a home is ruled (paths W5 gap) |

The catalogue finds a mark **wherever it lies, by its class**
(`Template.findByClass(Brand.CLASS_PATH)` — a mark beside a business has no
folder in common with a firm's, so no path infix finds both). The path is
the mark's identity; its **leaf is its word** (`volk`) and no `key:` is
authored. A `brand:` reference names a mark by path, or by a trailing part
of it while that names one mark (`GrammarApi.pathAmong`, paths S7) — so
`brand: volk` on the lounge's sign reads exactly as before, and a word two
marks share names neither (the warm says so once; the reference must give
the path). **The pen** over a firm's marks is the title claim on
`/corpo/<firm>` (its committee group's): whoever holds it registers or edits
a mark, in the CMS like any row, and nobody else does.

### `owner === ''` is the independent

A brand with an empty `owner` is a real, named brand carried by **no** corpo
— the microdistiller / family operation (Crowsfoot Gin). The independent
path falls out of the model as the *absence of an owner edge*, not a
special-cased second mechanism (no `Independent` pseudo-corpo). The `''`
sentinel mirrors `Discipline.iscedf: ''` ("no anchor") and round-trips
cleanly through the descriptor coercer. An independent brand resolves to a
**null corpo** — the absence is itself legible.

### The joins: a corpo's `key`, a mark's path

The `owner` and `rivals` edges reference corpos by durable `key`
(`'veshko'`), distinct from templatePath — the `Discipline.key` /
`Topic.topic` precedent. A **mark** is its path (paths W5): a stamped
product names it by path or by its unique word, and the portfolio index is
corpo key → mark paths. (Before W5 a mark was keyed by an authored `key:`
under `/stuff/idea/corpo/Brand/`; the word survived as the leaf, so no stamp
changed.)

## The catalogue, logic, and Api (the three-part split)

The advancement-precedent three singletons:

- **`CorpoCatalogue`** (`obj/CorpoCatalogue.ts`, `/platform/idea/catalogue/CorpoCatalogue`) — the
  read-only **data-cache** singleton (`Idea`), a **lazy dictionary**. Its
  `onCreate` reads the `Corpo` rows under `/stuff/idea/corpo/Corpo/` and
  every `Brand` row by its class into two descriptor maps (corpos by `key`,
  marks by path), then builds a
  derived **portfolio index** (corpo key → owned mark paths) — the "portfolio
  is the forward edge" projection as a cheap precomputed inverted index. A
  *Catalogue* (holds authored data), not a Registry (holds code) — per the
  [grouping.md](./grouping.md) convention. ⭐ No pack `boot:` entry
  (documents path identity, 2026-11-09); it is `CorpoApi`'s declared
  `needs`, stood once at boot by `AppBootstrap` (load-on-use W10), and `CorpoLogic`'s sync reads throw
  `DocumentNotResidentError` when it is cold rather than answering empty.
  Singleton-destruct refusal.
- **`CorpoLogic`** (`platform/idea/api/CorpoLogic.ts`, `/platform/idea/api/corpo`) — the gated
  logic singleton. Reads only the in-memory catalogue (no per-owner Mongo →
  **no connection guard**, unlike `AdvancementLogic`). Internals are
  module-private free functions so there are no intra-singleton `this.x()`
  calls to trip the gate; each public method carries
  `FromModule('/api/corpo#CorpoApi')`.
- **`CorpoApi`** (`api/corpo.ts`) — the thin forwarding shell, resolving the
  HMR-able logic via `StuffApi.singletonSync`; ends in
  `SecurityApi.decorateApiClass`.

### `CorpoApi` method surface

| method | role |
|---|---|
| `corpoOfBrand(brand)` | a mark (path or unique word) → owning corpo; **independent / unknown → `null`** |
| `corpoOf(obj)` | a `Branded` Stuff → its corpo (reads the mark via the method contract) |
| `brandOf(obj)` | a `Branded` Stuff → its brand descriptor |
| `getBrand(brand)` / `getCorpo(corpoKey)` | a mark (path or unique word) / a corpo key → descriptor (a brand's carries its `path` and its word, `key`) |
| `portfolioOf(corpoKey)` | a corpo's brand portfolio (the forward edge), resolved to descriptors |
| `rivalsOf(corpoKey)` | a corpo's rivals, resolved to descriptors (unknown keys dropped) |
| `listCorpos()` / `listBrands()` | the full rosters |

## The mark: `BrandedMixin`

`lib/corpo/Branded.ts` is the per-product mark. A branded Stuff names one
`Brand` — by path, or by its unique word — in its **`brand`** field (renamed from
`_brandKey`, 2026-11, so the applier's `set<Field>` door is `setBrand`);
`getBrand()` / `getCorpo()` resolve on **each call** through `CorpoApi`
(HMR-safe — no cached instance, the `Material` cross-ref precedent). An
empty `brand` is unbranded; a brand whose `owner` is empty resolves to a
`null` corpo. ⭐ **Resident from boot**: the brand dictionary is
`CorpoApi`'s declared `needs` (and the government dictionary
`GovernmentApi`'s), stood once by `AppBootstrap` (load-on-use W10), so
`setBrand` is a plain setter and every sync read above finds it.

Two surfaces beyond the accessors:

- **MQL visibility** — `static subscribableFields` projects two flat fields,
  `brand` and `corpo` (the corpo key is `null` for an independent), keyed on
  `brand`. The method-derived live-query projection seam `Tangible` uses
  for `bulkMaterial` — **not** a redundant `PropertiedMixin` prop (the
  inter-Stuff method-only contract).
- **In-world perception** — `static markupAugmenters` appends a *derived*
  corpo line to the host's long description at render time ("`Volk` — a
  product of Veshko."; independents read "an independent label, carried by
  no corpo"). Derived, so it stays truthful even if the brand is re-pathed —
  the same augmenter slot `Visible` / `Detailed` contribute through, folded
  by `Mml.augment`.

`Branded` is general (any Stuff can be marked — a bottle, later a venue or an
`Adornment`) — ⚠ **general, but never universal.** It is composed
deliberately, one host at a time; the hosts today are the shipped branded
Things, the kernel's `KeptAnimal` and ranching's `Livestock`. It is
**not** on `Creature`: a mark says whose work or whose herd a thing is,
which is not a question about a person. (It was on `Creature` between the
ranching and base-class-narrowing builds — see
[ranching.md](./ranching.md).) The working bottle is `/platform/thing/Package` (a Graded,
Bulkable, Sealable, Circulating receptacle — libations); its `brand`
is the mark. The mark-only `BrandedBottle` proof class and its two demo
rows were retired in the libations drain — every shipped branded thing
is now a real bottle in a trade or corpo pack.

## Authored content (v1, the booze slice)

- Five corpos: **Veshko** (Ruthless Optimizer), **Goodkin** (Paternalist,
  floats apart — empty `rivals`), **Vionne** (Prestige House, rivals Hollis),
  **Hollis** (Populist, rivals Vionne), **Aevex** (Disruptor, rivals
  Veshko). The two mutual rivalry pairs (Vionne↔Hollis, Veshko↔Aevex) encode
  the fault-line map; "Independents vs all" is structural (the absence of an
  owner), not an edge.
- Six booze brands: Volk (Veshko), Goodkin Reserve (Goodkin), Vionne Noir
  (Vionne), Old Hollis (Hollis), aevex zero (Aevex), and **Crowsfoot Gin**
  (independent — empty `owner`).
- The branded bottles are real floor product, and they live in the
  **trade** pack: Volk and the unbranded Veshko liquid under
  `/world/terminus/city/goods-yards/veshko/thing/` (resolves to Veshko), Old Hollis /
  Hollis Cane under `/trade/distilling/thing/`, and Crowsfoot under
  `/trade/distilling/thing/` (resolves to a null corpo) — end-to-end mark
  resolution + the derived perception line on a working `Package`. The
  Crowsfoot **Brand** row sits beside the business that makes it, in
  `test-fixtures` (paths W5; it shipped with `trade-distilling` at the old
  `/stuff/idea/corpo/Brand/` prefix before).

### A corpo pack is capital + the mark, nothing else

The rule, decided at the libations review: **a corpo pack ships the
`Corpo` row, its `Brand` rows (under `/corpo/<key>/brands/`) and its
organization chart (`/corpo/<key>/organization`) — never a
product and never a trade locality.** A bottle of Volk is a product of
the distilling *process*; the only thing "corpo" about it is one field
(`brand`) pointing at a Brand row, which is exactly what the corpo
pack supplies. So a corpo-owned producer — Veshko's distillery yard,
Hollis's bottling floor — lives in its **trade** pack as an outfit
(Business + Stock + hand + floor) whose `parentOrganization` points *up*
at `/corpo/<x>/organization`; the trade pack depends on the corpo pack, never the
reverse. The only localities a corpo pack would ever ship are
corpo-shaped buildings (a branch, an HQ). A store franchised by a corpo
belongs to its *neighborhood* pack. The requirements' D14 table had
placed the bottle rows in the corpo packs; that was the error.

The `rivals` edges are **authored canon with no runtime consumer this build**
— the fault-line map is real and queryable, but nothing reads it yet (the
`Discipline`-edge precedent: graph real, consumption deferred).

## Deferred

The player-facing cross-cutting-axis build (corpos-slate § Deferred): the
**multipolar approval vector** (signed per-corpo standing, conduct-driven
affiliation, the independent path as a region of approval-space),
competition / territory, sponsorship (corpos sponsoring guild branches /
venues / shops), and approval → benefit/access conversion. Portfolios beyond
booze (augments, food, tools, media) are authored as consumers need them.
The price ≠ quality economics belong to the bar / economy / crafting builds.

## ⭐ A corpo is a mark; its ORGANIZATION is the chart

A `Corpo` is a **mark** — a key, a sector, an ethos, a set of rivals. A
mark cannot hold a position or hire anyone, which is why this doc could
not answer *"who runs Veshko?"* and why the Goodkin branch had no
expressible appointer.

Each corpo now has an **organization** beside its mark
([employment.md](./employment.md)):

| | |
|---|---|
| the mark | `/stuff/idea/corpo/Corpo/<key>` — sector, ethos, aesthetic, rivals |
| the firm's folder | `/corpo/<key>` — **no row** (paths W5, D19): a folder, as `/compact/legislature` is the legislature's |
| the chart | `/corpo/<key>/organization` — an `/platform/idea/Organization` with a `chief-executive` position |
| its marks | `/corpo/<key>/brands/<mark>` — `Brand` rows |
| the board | the committee group at `/corpo/<key>/groups/committee`, holding title over `/corpo/<key>` (the Registrar of Corporations its pen) |

⭐ **The board is the committee.** `CompactApi.committeeOf` derives a
committee from **parcel title**, so a group holding title over
`/corpo/goodkin` *is* Goodkin's committee, and
`{kind: 'committee', parcel: '/corpo/goodkin'}` is an authority Goodkin's
board satisfies and nobody else does.

⭐ **This needed no new `PrincipalRef` kind.** The gap looked like it
demanded a fifth, corpo-shaped authority; what it actually wanted was for
a corpo to own some ground of its own. The substrate generalized without
growing.

### What it fixes

The Goodkin branch (`/world/terminus/city/counting-houses/business`) shipped
**unauthored** because neither `committee` nor `entity` could name its
appointer: the city holds title over the district the counter stands in,
and `entity` matches the principal's own templatePath, which a mark can
never be. It now names `{kind: 'committee', parcel: '/corpo/goodkin'}` —
and `parentOrganization: /corpo/goodkin/organization`, the first content consumer of
organization nesting.

⚠ **The load-bearing assertion is the negative one**: Goodkin's committee
**refuses a city staffer**. If `/corpo/goodkin` ever loses its parcel row,
`committeeOf` falls through to the state default (`core`) and every corpo
authority silently starts admitting the operator — a failure that would
otherwise pass review, so it is pinned by test.

### What ships empty, and why that is the honest state

Every board group has **no members** and every `chief-executive` position
is **unfilled**. Nobody works for these companies yet; that is a fact
about the companies, not a gap in the model — the same empty state the
Compact's press office ships in. ⛔ The founder sits on no board
(wizard-axis D18 deleted the committee backstop): on a cold box the
Registrar of Corporations — the founder by default, the board group's
OWNER — seats members with the `group` verb, and they appoint.

⚠ **A corpo organization is NOT a Business.** The holding company banks
nothing; its **subsidiaries** trade — the Goodkin branch today, a Veshko
yard later — each a Business with its own account naming the corpo as
`parentOrganization`. Nesting is not inheritance: a position is held where
it is authored, so the branch's tellers stay the branch's.

## Cross-references

- [corpos-slate.md](../slates/society/corpos-slate.md) — the model + the
  authored roster (canonical home)
- [daves-bar-slate.md](../slates/world/daves-bar-slate.md) — the first
  consumer (back-bar booze attribution)
- [advancement.md](./advancement.md) — the Catalog recipe this mirrors
  (`DisciplineCatalogue` over pure-data leaf `Idea`s)
- [provenance.md](./provenance.md) — the `AuthoringEvent` ledger (orthogonal:
  real-world authorship, **not** the diegetic corpo mark)
- [grouping.md](./grouping.md) — the catalogue (data) vs registry (code)
  naming convention
- [collections.md](./collections.md) — the method-only mixin surface

## History

- 2026-12-17 — paths W5: firms nest. Each firm's organization row moved
  from `/corpo/<key>` to `/corpo/<key>/organization` (`/corpo/<key>` is a
  folder — the folder/leaf invariant forbade rows under an `Organization`
  row), its marks from `/stuff/idea/corpo/Brand/<key>` to
  `/corpo/<key>/brands/<mark>`, an independent's beside its business;
  `CorpoCatalogue` reads marks by class and keys them by path; `Brand.key`
  retired (the word is the leaf). Content reset at deploy.

- 2026-11-09 — documents path identity: `CorpoCatalogue` left the boot list
  (it loaded on reach through `CorpoApi.ready()`; since load-on-use W10 it
  stands at boot as `CorpoApi`'s `needs`), and `Branded._brandKey`
  became `brand`. See git log for the `reqs/documents-path-identity` branch.
