# Saxonberg 2.0 Roadmap

Forward-looking work, organized by area. The phase numbering from
the legacy `PLAN.md` is no longer load-bearing; treat it as
historical.

This roadmap is a navigation aid. Concrete design lives in slates
under `docs/`; implementation guidance lives in `docs/architecture.md`
and the subsystem references under `docs/subsystems/`. The
[design-philosophy.md](./design-philosophy.md) is the principle
that shapes every slate.

> **Sequenced sibling (2026-07-31):**
> [living-world-roadmap.md](./living-world-roadmap.md) — a
> **dependency-ordered** nine-phase build sequence for the family of systems
> that *grow, are kept, sicken, spoil and are worked* (farming · ranching ·
> pets · preservation · disease · the health vertical · stewardship · seasonal
> labor). This doc organizes **by area**; that one organizes **by order**, and
> is narrower and newer where they overlap. **Phases 1–3 are shipped:**
> the houseplant / growth model
> ([husbandry.md](./subsystems/husbandry.md)) and Hinkley Hills — ground
> you own, the garden bed, the harvest and land use
> ([smallholding.md](./subsystems/smallholding.md)). **Farming Stage A
> then rode phase 2's substrate (2026-09-01):** the fruit cycle /
> perennial tap, the ten grown families, the farmers market, and the
> first production brain (`farms`, shipped in trade-farming). **Phase 3
> shipped 2026-09-04** — the food-safety build: the silent second
> population, the water state that curing and drying change, butchering,
> and the *growth term* phase 6 inherits already working
> ([spoilage.md](./subsystems/spoilage.md)). **Stage B
> (Heart's Delight) is no longer gated on residences** — Waves 0–5 landed
> (`HoldingWarren`/`PlatPlan`/`HoldingProgramme`, D17 identity), and B0
> re-grounds. ⭐⭐ **The FARMSTEAD build then shipped both blockers at once
> (2026-09-06):** winter is real (cold and short days *at a place*, not a
> mode), and ranching landed with it — the field-room and `plot`, the soil
> ledger's four reserves, the sward and grazing-vs-hay, the herdbook,
> draft/return, the taps, body condition as a stock, and the university
> teaching farm bound from archetypes with **zero pack code**. See
> [soil.md](./subsystems/soil.md) + [ranching.md](./subsystems/ranching.md).
>    ⭐⭐ **BEES/POLLINATION then shipped 2026-09-30** (MR !310) — cut from
> the farmstead build rather than half-shipped, and taken whole a cycle
> later: the colony as the animal, wintering by the hive's own walls,
> swarm · abscond · starve, hefting with no number in it, and ⭐ the
> first RGO whose reservoir is *somebody else's land* — a colony forages
> a radius it does not own and leaves a fruit set behind, so two keepers
> on one valley find each other out with no ledger telling them. See
> [apiculture.md](./subsystems/apiculture.md).
> ⚠ Still cut and recorded rather than half-shipped: **foraging**;
> breeding writes *served* and gestation is a follow-on. See [towns-slate](./slates/world/towns-slate.md) D27 +
> [venue-and-supply-slate](./slates/trades/venue-and-supply-slate.md) V11.
> ⭐⭐ **DRILLING shipped 2026-10-09** (MR !353) — the RGO family's
> **seeded**-field member, and the one whose instrument deliberately
> cannot answer the question that matters: a trap's STRUCTURE reads with
> a bracket that narrows with the instrument and widens with depth, and
> whether it is CHARGED has no reading anywhere in the game. So a dry
> hole survives every improvement to the instruments and a bore's
> payroll is a **bet**, which is the whole trade. Also the crest-derived
> fluid leg (full closure over the crest, nothing at the rim, so *the
> place the ground tells you about is not the place to dig*), a bore as
> a POINT rather than a place, and `separation: cuts | fractions` —
> *you cannot distil crude and choose not to make the light ends.* See
> [drilling.md](./subsystems/drilling.md).
> ⚠ Its review round moved `hire`/`dismiss` OUT of the trade and into
> the kernel's employment verbs, where every house in the realm can
> reach them — see [employment.md](./subsystems/employment.md)
> § Dismissal. ⚠ Deferred and recorded: the river leg (D17, a
> cross-cutting water capability) and the crew's RATE, which is a
> balance question against a running game.
> ⭐⭐ **Phase 5's first half — PETS — shipped 2026-09-17** (MR !257): the
> kept animal as a rung, the bond as regard × handling, feeding as a
> ladder, the offer as a moment the animal decides, naming as the
> promotion, and the residency pin (what loads a pet) — see
> [pets.md](./subsystems/pets.md). Its tail (the off-screen digest, home
> range, pet combat, breeding) stays in the pets slate; the load half of
> residency's *policy* is [eager-residency-slate](./slates/tech-debt/eager-residency-slate.md).
> ⭐⭐ **FORESTRY shipped 2026-09-18** (MR !262) — the family's first
> wood: a `Wood` location that IS ground with a `StandMixin` cover (the
> field's shape, on the singleton cell), `fell` and the bole (a trunk
> too heavy to lift; cross-cut into lengths), the persistable coppice
> `Panel` on a one-game-year rotation, planting a standard with the deed
> written by the ground, eight woods + eight trees, the Hanging Wood
> above Rejection as rows only — see
> [forestry.md](./subsystems/forestry.md). ⚠ An authored wood is always
> a wood: no runtime land-use conversion, nothing simulates a tree. Its
> tail (`analyze wood`, partial yield, the Cover seam, the tree axes)
> stays in [forestry-slate](./slates/trades/forestry-slate.md); sawing
> and carpentry are their own trades.

---


## ⭐ Shipped: controller liquidity (2026-11)

Every controller does one act, and the act's rule is on the model
([command-spec.md](./subsystems/command-spec.md) § The remedy ladder,
[perception.md](./subsystems/perception.md)): a name with a space in it is
quoted (`buy "dog loaf"`) and greedy is prose only; a closed word list is
`type: enum`; a command is `verb target` or `verb subcommand target`, never
deeper (`client-layout|card|shelf|style`, `outfit`, `stream-rotation`); a
multi-act controller became protocol mixins or one controller per form (two
new words, `spud` and `paste`); permissions moved onto the methods that
write; reach is one walk (`PerceptionApi.reach`); `survey` retired into
`analyze rooms` and `measure paint`. What it left: the loose ends of size →
[size-slate](./subsystems/size.md), list grammar →
[mql-lists-slate](./slates/engine/mql-lists-slate.md).

## ⭐ Shipped: controllers are input and output (2026-11)

The command chain, end to end ([command-routing.md](./subsystems/command-routing.md),
[command-spec.md](./subsystems/command-spec.md)): `verb@source` picks which
offer of a verb you mean, and a refusal names the other thing that also
answers it; a world act looks in the room first; names are keywords; one
view answers to one word (synonyms deleted, `l`/`i`/`h`/`?`/`'` kept as
removable player aliases); an institution transaction is a subcommand of its
noun (`house appoint`, `job apply`, `shelf consign`, `title transfer`); every
view has a `category:` and `help` lists by it; `do` runs a script (`make` is
gone); the acts' rules moved onto their objects and the words stayed on the
controller; signed-out bodies are destructed (linkdead stay). What it left:
crowd timing → [crowded-rooms-slate](./slates/tech-debt/crowded-rooms-slate.md),
the radial → [affordance-verb-slate](./slates/engine/affordance-verb-slate.md).

## ⭐ Shipped: crowded rooms (2026-11-18)

Thirty people in the square: `say` p95 110 ms (2.7 s before), all at once
1.5 s (5 s), login p95 2.3 s (15 s); an empty world idles at 0.17 of a core
(0.81; accepted against 0.15). The room's own reading never changes the
world (a mould sets on the clock whoever looks); a body read no longer
integrates the body; a card re-resolves only what changed and a hidden card
costs nothing. Left — a login or an arrival into a full room →
[crowded-rooms-slate § The next ceiling](./slates/tech-debt/crowded-rooms-slate.md).

## ⭐ Shipped: the envelope (2026-09-24)

Two questions, one answer — *why can you see on the city streets at
midnight?* and *why don't you freeze in the lounge?* — and both had the
same bad answer: **a number somebody typed.**

- **Night is real and survivable.** Outdoor light follows the sun, the
  moon's phase and altitude, and the cloud. A full moon high in a clear
  sky is enough to move by; a moonless one is not.
- **Every room's light has a source a player can point at.** Derived
  where it can be (the sky, spill through an open doorway), declared
  where it cannot (a window, a glow), and **dark where there is none** —
  which is correct rather than a bug. The census reached zero.
- **A town lights its streets and it costs the town something** — and
  when nobody pays, the streets go dark. No lamp object anywhere.
- **A room's warmth is derived** from what it is built of, what stands
  open, and what is burning in it. The 21 °C indoor decree is gone.
- **Fire is answerable for what it consumes** — a lantern you light goes
  out, and a hearth you stop feeding stops warming. ✅ **And it can be
  FED** (the fire build, 2026-10): fuel is a bed somebody stokes, so a
  forge no longer arrives pre-fuelled and unfeedable, and what is in the
  bed decides the heat, the light, the smoke and what the smoke tastes
  of. → [fire.md](./subsystems/fire.md)
- **Cold is a cost, not a death sentence** — the body's cold branch was
  retuned against measurement, and capped at what shivering can actually
  do.

⚠ Deliberately NOT here (in the fire/thermal build): piped supply,
metering, and an energy *industry*. What that built is the **demand** —
the reason an energy trade would have customers when it shipped. ✅ **The
energy build then shipped it** — the goods leg (lamp oil, a producer, a
depleting store, a civic bill) and the electric grid (a feeder network, a
parcel meter, `analyze grid`'s derived epoch), both epochs at once. See
[energy.md](./subsystems/energy.md); ✅ **the power-utility build then made it a utility** (MR !773):
sources, dispatch, shedding by consent, `power`, the bill across a pen. The
remaining tiers (interior circuits, gas, fuel sources) stay in
[power-utility-slate](./slates/trades/power-utility-slate.md).

⭐ **And three things the review and the sweep changed, each worth its
line:** what a place is bounded by is an **`enclosure:`** (a fence is not
a wall, and a pen has an enclosure and no envelope); `props:`/`cast:`
gained **`costume:`** as a third designation and `PopulatesMixin` became
**`StagedMixin`** to pair with the `Offstage` room off-shift cast already
wait in; and a browser walk **at solar noon** — the hour the wire drive
can never reach, because it boots at midnight — found that an opening was
passing its neighbour's whole flux, so a chain of bright rooms made each
other `blinding`. Light from another scope is capped at the brightest
neighbour's illuminance now.

## Foundation (shipped)

The substrate is in place. Major shipped surfaces:

- **Auth + persistence** — Google OAuth; the **self-persistence spine**
  (`PersistableMixin`/`PersistableApi` — any host captures its own fields +
  inventory + gear + location into `holder_snapshots`, routed through
  call-security; **multi-instance nested hosts** ride a keyed `{ref, key}`
  reference, so many instances of one template nest without collapsing;
  Avatar migrated onto it, so gear/inventory now survive
  logout); template/clone track for the Idea hierarchy; Marshaller
  framework for non-default serialization.
- **Standard Model + mixins** — class-factory mixin pattern,
  `Mixins` registry, composition rules; `PropertiedMixin` for
  typed properties.
- **Spatial substrate** — `Stuff` / `Idea` / `Thing` /
  `Location` / `Vessel`, `Cartesian` / `Spherical` zones, exits,
  doors, windows, the Boundary substrate (Adornable +
  Adornment + Conduit), Sealable.
- **Light & Boundary subsystem** — Light value object,
  propagation walk via `VisionModality.signalAt` (called directly on the
  vision singleton), per-viewer perception
  (`VisionModality.canSee`, `perceivedBand`), the Boundary
  substrate's channel-keyed transmissivity (one of five conduit
  kinds shipped with the perception substrate).
- **Quantities substrate** — `Quantity<U>` value object,
  per-unit math op table, tag-table registry, YAML-authored
  scales, `<quantity>` Mml emission (registered, non-inert, and
  carrying `channel` / `via` / `lo` / `hi` so a reading survives the
  wire as a number with provenance), marshaller integration.
  Consumed by Light (lux/lumen/Kelvin), Material (kg/m³, g/mol),
  Tangible (kg); future channels (sound, heat) plug in via the
  same shape. See [docs/subsystems/quantities.md](./subsystems/quantities.md).
- **Race / species / organism (v1)** — Material substrate, Clade
  taxonomy, BodyPlan + Species, OrganismMixin, SexedMixin,
  SpeciesApi (kingdoms, lifecycle predicates, `isAnimate`).
  Animacy gating on commands. v1 acceptance roster: Homo
  sapiens, Homo khazadicus (now *robustus*), Lithobates catesbeianus,
  Spathiphyllum wallisii, Constructa metallica (now the constructed
  people). ⭐ **Decomposed by the species build (!889, 2026-12)**: a base
  plus capabilities composed by species classes, eight playable peoples,
  hearing and touch as a kind's, a species temperament, a creature named
  to the rung you can tell, the image genealogy's data half — see
  [race.md](./subsystems/race.md).
- **Command framework** — YAML view + controller MVC, validators
  (field + verb-level), MQL grammar (pronouns, multi-select,
  chains, filters, focus), per-character aliases (`AliasMixin`).
- **Shell** — `EnvironmentMixin` (settings keyspace),
  `WorkspaceMixin` (`pwd`/`cd`/`ls`/`cat`/`grep`/`write`/
  `mkdir`/`rm`/`cp`/`mv`), `AuthorMixin` (`clone`/`reload`/
  `destruct`/`eval`/`goto` — `teleport` moved to `MobileMixin` in the
  TPA reform: it is a movement verb, not an authorial one),
  `PerceiverMixin` (`look` /
  `scry`), prose / liquid templating.
- **Communications** — `Sensor` / `Vocal` / `Mobile` mixins;
  `say` / `dm` controllers; messaging subsystem (MML, scene
  composer, movement-message settings); `MudlogApi`.
- **Event system** — `EventApi` global pub/sub bus, Witness
  pattern, `EventRegistry` Idea bootstrapped via
  `BootstrapManager`. Spatial-mixin lifecycle hooks dispatched
  through `ContainmentApi.move`, `Mobile.traverse`,
  `ConnectionApi`.
- **Module hot-reload** — `HotReloadApi` with module registry,
  dependency graph, admin `reload` verb,
  `StuffApi.clone`-integrated lifecycle.
- **Call security** — proxy interceptor pipeline, decorators,
  policies, `@CallSecurity` / `@Final` / `@Unshadowable`,
  `SecurityApi.decorateApiClass`.
- **Bootstrap + state model** — `BootstrapManager`, unified
  state model (Shadow; `PostRegistration` retired 2026-10-01 — the hook
  is `onCreate` on `Stuff`), HomeZone for
  per-player namespace at `/home/<playerId>`.
- **Spawn shape (declarative authoring)** — Template
  `environment:` field, `StagedMixin`, escape hatch via
  `onCreate`. Shipped — see
  [subsystems/templates.md](./subsystems/templates.md),
  [spatial.md](./subsystems/spatial.md), and
  [boundary.md](./subsystems/boundary.md) (deferred notes preserved in
  templates.md).
- **Client/server wire substrate** — the cockpit's foundation,
  shipped:
  [response-envelope.md](./subsystems/response-envelope.md)
  (structured machine channel beside MML),
  [events.md](./subsystems/events.md) (class-per-event
  vocabulary on `EventApi`),
  [mql-subscription.md](./subsystems/mql-subscription.md)
  (client-driven live-state: subscribe via MQL, server diffs
  deltas), [prompt.md](./subsystems/prompt.md) (`PromptApi`
  Tier-1 surface + cardinality/onExcess disambiguation), and
  [card-surface.md](./subsystems/card-surface.md) (the right
  column as a feed of cards — one birth path, pinned as the whole
  lifetime, liveness scoped to attention, one inspection card laid
  out by `StuffKind`). These graduated from slates to subsystems.

See [docs/architecture.md](./architecture.md) for layout and
[docs/subsystems/](./subsystems/) for individual references.

---

## What's next — two parallel tracks

> **Near-term priority now lives in
> [launch-worklist.md](./launch-worklist.md)** — the guild-derived
> economy gap list (2026-07-28): the extraction faucets, the transform
> chain, the polity-paper demand floor, and the sinks that must exist
> before a persistent beta, readiness-tagged. The track structure
> below remains the substrate map.

The substrate is deep enough that work now splits cleanly into two
tracks that run **in parallel**, distinguished by whether a client
dependency gates the work:

- **Track A — Client (cockpit).** Rides the shipped wire
  (mql-subscription + prompt + envelope). Each item is a *tandem
  slice* (smallest server addition + matching widget) or
  *client-pull* (server already has what it needs; the client
  iterates). The inspection pane already landed this way.
- **Track B — Server substrate.** *Server-first*: pure mechanism
  that builds and proves out against the existing text client and
  the shipped wire — **no client blocker**. Verbs like `analyze` /
  `say` / `wear` exercise it without any cockpit work.

The taxonomy (server-first / tandem / client-pull) and the
prioritized near-term work live in this section. The full
slate catalogue (the menu these are drawn from) is generated —
[docs/slates/README.md](./slates/README.md); **Active design
slates** below keeps only what that index cannot carry.

### Track A — Client (cockpit), near-term

The two original near-term items both shipped (message-rendering
2026-06; prompt-stack absorbed into the CommandBar's slot multiplexer
during the console-foundations merge — see retired list below). What
remains in the near-term Track A queue:

1. **Client-pull cockpit buildout** — the layout/composition substrate
   shipped (cockpit-layouts build, 2026-06: server-authoritative `layout`
   axis + per-bar input mode + livestream-viewer + builder + the
   summoned-pane tier — see
   [cockpit.md](./subsystems/cockpit.md)). What remains:
   the education content surface (video + transcript), the study /
   classroom / tutor modes, and theming polish. Per
   [client-cockpit-slate.md](./slates/client/client-cockpit-slate.md);
   decomposes into per-track requirements docs at build time.
2. **Scoped-authoring GUI** (the room editor) — blocked on
   access landing in Track B; will pair with the new-player flow.
   ([scoped-authoring-slate.md](./slates/platform/scoped-authoring-slate.md))

> **Retired from Track A** (so future passes don't re-suggest):
>
> - **Message-rendering.** Shipped 2026-06 — see
>   [message-rendering.md](./subsystems/message-rendering.md).
>   Nested-aware renderer, stylesheet engine + three themes
>   (`ink`/`marble`/`high-contrast` — the civic ground, 2026-08),
>   per-message-type templates, Discord-dialect markdown, custom URI
>   schemes, mentions, `style` verb + overlay.
> - **Prompt-stack client UI.** Shipped in the console-foundations
>   merge. The CommandBar is a slot-multiplexed input that absorbs
>   every Tier 1 kind (choice / confirm / text / mql-object /
>   mql-many) directly — no separate `PromptArea` component. Slot
>   picker, draft state per slot, chip affordances, X-cancel, mode
>   sigils + tints, echo-snapshot pairing all land there.
>   ([prompt-stack-slate.md](./slates/engine/prompt-stack-slate.md) stays
>   open for Tier 2/3 kinds and future-wave server polish.)
> - **Vitals tandem slice.** The original "HP/MV widget over
>   `me.vitals`" framing reflected the scalar-HP shape Vitals had
>   before the slate was rewritten. Vitals is a full server substrate,
>   not a client first-vertical. The **substrate (models) has now
>   shipped** — the `Creature` body/agency split, vital signs,
>   `vitalProfile`, typed anatomy + tissue, the two-kind condition type
>   system, the generalized `Reserve` substrate, and the death/
>   consciousness seams ([vitals.md](./subsystems/vitals.md),
>   [reserve.md](./subsystems/reserve.md)). The first *drivers* on the
>   substrate have since shipped: **encumbrance** (the carry-weight gauge,
>   [encumbrance.md](./subsystems/encumbrance.md)) and **metabolism** (the
>   intake-and-chemistry driver — `eat`/`vomit`, the digestion buffer,
>   coupled recovery, and the first condition-*driver*: floored reserves
>   spawn `starvation`/`dehydration`/`collapse` and progress to the death
>   seam, [metabolism.md](./subsystems/metabolism.md)), and **respiration**
>   (the air-exchange driver that finally drives `spo2` to an anoxia death
>   seam on drowning / vacuum, plus the carried-air scuba loop,
>   [respiration.md](./subsystems/respiration.md)), **exertion** (the
>   producer side — ONE `exert({durationS, powerW})` event from every
>   working verb, the five slow stocks, reach as a body read, the mirror,
>   the gym, [exertion.md](./subsystems/exertion.md)), and **harm** (the
>   first *injury* driver — the `inflict` producer, live trauma
>   progression reconcile-on-read, bleed → `exsanguination`, and the
>   non-combat medic vertical `assess`/`treat`/`dress`/`undress` +
>   the `DressingMixin`/`Bandage` capability,
>   [harm.md](./subsystems/harm.md)). The instrument-mediated medicine
>   branches SHIPPED in the **clinical-medicine build** (2026-09):
>   `suture`, `operate` over the `Operation` catalogue, the foreign-body
>   wound, `prescribe`→`administer`, and the whole **blood loop**
>   (type/draw/store/transfuse + the `marrow` reserve,
>   [blood.md](./subsystems/blood.md)) with the `medicine`/`nursing`
>   Discipline split and a personal `calendar`
>   ([calendar.md](./subsystems/calendar.md)). The **blood-BANK economy**
>   — the civic donated-blood window, the gift credit, NPC restock, and the
>   `transfusion` service — SHIPPED in the **blood-economy build**
>   (2026-10-05, MR !333; → [blood-slate](./slates/engine/blood-slate.md)
>   for the deferred tail). Still deferred: the
>   *general* / instrument-mediated assess + measure-on-patient, the
>   diagnostic **labs** vertical (→
>   [sampling-and-labs-slate](./slates/trades/sampling-and-labs-slate.md)),
>   the preindustrial
>   **ice trade** (cold storage's powered rung SHIPPED 2026-10-01, MR !320
>   — a powered blood fridge now keeps units cold, the freezer makes ice,
>   and a cooler carries it; only the harvest/ice-house trade is left →
>   [cold-chain-slate](./slates/trades/cold-chain-slate.md)), and the full
>   surgery build (→
>   [surgery-specialty-slate](./slates/trades/surgery-specialty-slate.md)).
>   The *general* death-transition driver SHIPPED 2026-08-01 — every driver
>   now routes through one `ConditionApi.die`
>   ([mortality.md](./subsystems/mortality.md)).
>   ([vitals-slate.md](./slates/engine/vitals-slate.md))
> - **Things-here / Inventory chip strips.** Drafted as
>   tandem-slice training wheels before the inspection pane
>   shipped. The pane's `here` + `contents` payload already
>   renders clickable room contents inline; ambient awareness of
>   state changes rides the terminal scrollback. No compelling
>   user need surfaced in 2026-06-06 scoping. The cockpit slate's
>   panel inventory (Room-state row) already reflects this
>   absorption.
> - **Console filtering drawer.** **Shipped** in the
>   console-foundations merge (gutter stripe + filter drawer +
>   mute-count badges + topics + tabbed terminal +
>   `ClientStateMixin` substrate).
>   ([console-filtering-slate.md](./slates/client/console-filtering-slate.md))

### Track B — Server substrate, near-term

Ordered by leverage + dependency:

1. **Access / capability `can()`** — foundational; gates
   scoped-authoring and spoiler, and absorbs the
   communication-policy slate. Pure server. **Wave 1 shipped
   (2026-06)**: `AccessApi` thin facade over the singleton
   `AccessRegistry` Stuff with four predicates
   (`can` resource-targeted slice walk, `canMutateZone` role-gated,
   `isAuthor` broad content-scope, `isWizard` orthogonal
   TS-escape axis — renamed from `isDeveloper` by the wizard-authority
   build) + `resolveSourceFolderZone` path resolver;
   `Zone.ownerGroup` / `accessGroups` persistent inheritable fields;
   the narrow-entry pattern (`FromController` policy applied to
   `StuffApi.forceDestruct` + `ContainmentApi.forceMove`); the
   three bootstrap-seeded groups (`'core'` / `'lounge'` /
   `'wizards'`, renamed from `'developers'`) with the lounge FolderZones; MQL
   `ctx.permission` snapshot wire-up; access checks on all 13
   author-tier and workspace verb controllers; two declarative
   validators (`requiresCoreAccess`, `requiresWizard`). See
   [access.md](./subsystems/access.md). Wave 2+ deferred:
   possession / ownership / location capability sources,
   action-level enforcement for chat / door / channel,
   deny-wins composition, audit sink wiring (call-security
   Pillar 5), tier vocabulary, class-allowlist for content
   writes.
   ([access-slate.md](./slates/platform/access-slate.md))
2. **Senses** — the unified `Modality` substrate (sound = the
   hearing channel); high content leverage, `analyze`/`measure`
   are text verbs. **Wave 1 shipped** (2026-06): authoring surface
   (per-sense `Detail` slot map, `<sense channel="X">` MML,
   `senseStripAugmenter`, four single-sense verbs, gestalt `sense`
   verb, auto-on-entry, hierarchical perception topic tree) AND
   the physics substrate (`Modality` base + seven singletons +
   `PerceptionApi`; field propagation walks for vision / smell /
   sound; touch ambient + per-detail temperature via biome chain;
   ESP via augment-conferred AetherMixin; per-frame modality
   attribution + reception gating; ambient producers via
   `Biome._defaultAmbientSoundLevel`). See
   [senses.md](./subsystems/senses.md). Still ahead (Wave 2/3):
   smell trails / temporal persistence, active-sense pattern
   (echolocation), full ESP local-field walk, ~~per-species
   hearing / tactile / gustatory profiles~~ (shipped by the species
   build — the `Senses` capability), RT60 / reverberation,
   stealth as sensorium-relative perception.
   ([senses-slate.md](slates/engine/senses-slate.md))
3. **Social cluster (server halves)** — **shipped (2026-06)**:
   `SoulMixin` emotes with `EmoteGrammar` slot binder + ~35-emote
   starter roster + `:` / `;` prefix dispatch; comms acoustic
   cleanup (whisper / shout / `say --to`) with `meta.acousticDb`
   stamps; `GroupApi` facade over four providers (managed / MQL /
   contacts / channel); `ContactsMixin` personal lists on Avatar;
   chat substrate with `Channel` Documents, `ChannelCatalogue`
   singleton, and the Phase 1 opt-in `fallthrough: true` command
   framework flag; DM hardening (multi-target via collapsed
   `tell` surface, reply/reply-all, cohort state — later moved to
   the hosted comms update by the capability-hosting build);
   `broadcast` verb; **act-scoped emote reactions** (the
   aggregate-delta substrate + `react` verb + chip UI — see
   [reactions.md](./subsystems/reactions.md)). See
   [emotes.md](./subsystems/emotes.md),
   [grouping.md](./subsystems/grouping.md),
   [chat.md](./subsystems/chat.md),
   [contacts.md](./subsystems/contacts.md). Still ahead: Layer 3
   entitlements; chat Wave 2+ (role overlay,
   config block, directory — ~~edit/delete, mentions, pinned~~ shipped
   with the forums build, 2026-12, [chat.md](./subsystems/chat.md));
   broadcast permission gate (waits on access slate); rate
   limiting; vitals-aware acoustic dB; recognition-family
   buildup over the contacts substrate.
   ([emotes](slates/engine/emotes-slate.md) /
   [comms](./slates/engine/comms-slate.md) /
   [chat](./slates/engine/chat-slate.md) /
   [social-graph](./slates/engine/social-graph-slate.md))
4. **Collision** — *decomposed; not a standalone near-term pick
   (resolved 2026-06-10).* The slate bundled three different-priority
   concerns that disperse rather than ship as a unit:
   - **Intentional blocking** (the gate guard) is **behavior**, not a
     mixin — it lands as a **`guards` brain** under
     [npc-behavior](./slates/engine/npc-behavior-slate.md), riding a small
     block-substrate seam in the locomotion cascade (the
     already-present-but-hollow `'blocked'` gate in
     `LocomotionControllerBase.composeRejection`). The slate's
     `BlockerBehavior`-as-composed-mixin is the *wrong shape* under the
     brain model (behavior = data configuring a swappable brain, never a
     bespoke mixin). The diegetic "why you can't pass" requirement is
     already ~80% met by the engine's per-gate, source-attributed
     rejection prose (doors say *"The oak door is closed."*).
   - **Capacity** (room/vessel occupancy caps) and **pushing**
     (`Pushable` + `PushActivity`) are **defer-til-content** — a field +
     validator, and a verb + activity respectively, each cheap to add the
     day specific content asks.
   So don't re-surface collision as "what's next": its live half is a
   brain owned by npc-behavior; the rest waits on content.
   ([collision-slate.md](./slates/engine/collision-slate.md))
5. **Recognition family** — recognition (full) + identification
   (substrate) + the viewer-aware naming step (the realized
   `DescribeApi v2`) **shipped 2026-06** as the belief subsystem; see
   [belief.md](./subsystems/belief.md). The **`regard` facet** (the third
   belief realm — per-viewer signed attitude, `RegardApi`/`RegardLogic`,
   the reverse `{realm,referent}` index) then **shipped 2026-06** as the
   first brick toward reputation / the Compact's Sybil keystone.
   The **renown aggregation substrate** then **shipped 2026-06**
   ([renown.md](./subsystems/renown.md): per-scope signed standing, decay,
   the reaction + reception signal generators, log-saturation). The
   **influence stocks** then **shipped 2026-06** as its first consumer
   ([influence.md](./subsystems/influence.md)): the consumer (engagement
   meter), **labor** (make) faucet, the **conviction** spend substrate
   (abstain/quorum, no verb yet), the durable-`templatePath` re-key, and the
   **authorship ledger** ([provenance.md](./subsystems/provenance.md)) — the
   capital faucet, the ballot/chambers, and NPC-susceptibility / eigenvector
   weighting stay deferred. The **social-graph attention layer**
   (crowd-bucket verbosity + the `notify` notification policy) then
   **shipped 2026-06** as social-graph Wave 3
   ([social-graph.md](./subsystems/social-graph.md)); its remaining tail
   is Wave 4 (account-level federation) + the message-restyle live wiring.
   Remaining tails: identification's
   **pedagogical instrument seam** (`analyze X with Y`, real Material
   chemistry) — ✅ **shipped 2026-09-24** as the instrumentation build's
   reading ladder ([instrumentation.md](./subsystems/instrumentation.md)):
   `analyze <channel> [subject] with <tool>` over 31 channels, each a row
   a pack ships, with real Material chemistry on the `chemistry` channel
   — plus partial-ID + misidentification, and the **aether
   id-aug** ambient trigger (axes unresolved + aug substrate retooling).
   ([reputation](./slates/society/reputation-slate.md) /
   [social-graph](./slates/engine/social-graph-slate.md) /
   [identification](./slates/engine/identification-slate.md))
6. **Augmentation Wave 2+ + npc-dialogue** — Wave 1 augmentation
   shipped 2026-06 (substrate + AetherImplant; see
   [augmentation.md](./subsystems/augmentation.md)); the
   capability-hosting build (2026-06) then shipped the **three-base
   capability model** + aether-as-host (comms + travel credential as
   hosted updates, the reachable scan's self + host-descent legs (now
   the MQL `reachable` seed), species
   intrinsic conferral). Wave 2+ adds the install/remove medical
   procedure, char-gen loadout, other augment Stuff (translation,
   prosthetics, sensor packages, motor / cognitive), and failure
   modes. Npc-dialogue **Wave 1 shipped 2026-06** (the branching-tree
   responder + `talk to` + auto-introduce; see
   [npc-dialogue.md](./subsystems/npc-dialogue.md)); the scripted
   `intent-dialogue` / LLM front-end is the tail.
   ([augmentation](./slates/engine/augmentation-slate.md) /
   [npc-dialogue](./slates/engine/npc-dialogue-slate.md))

The **new-player flow** straddles both tracks: char-gen engine +
fast-travel terminals are Track B (server-first) — the **char-gen
engine shipped in Wave 1** (see `docs/subsystems/char-gen.md`); the onboarding
journey content + the authoring GUI are Track A. Reactions, chat,
and spoiler each have a server half (Track B) and a client surface
(Track A) — land the server half first, surface it when the
cockpit reaches it.

---

## Active design slates

The exploratory design pass — the **catalogue** the two tracks
above draw from. Each slate is a working doc shaped for review;
concrete implementation follows when a slate is promoted to formal
requirements.

⭐ **The catalogue itself is generated —
[docs/slates/README.md](./slates/README.md).** Four tables, every
slate in exactly one, each row carrying what is **left** to build:
*greenfield* (nothing shipped yet — a clean cycle with no substrate
to respect), *continuations* (substrate shipped, a build's worth
remains), *waves* (rides another build) and *tails* (small,
opportunistic). The rows are read from each slate's own status block
by `./tools/slate-index`, so a wrong row is fixed **in the slate**,
never in an index — and this section keeps only what that index
cannot carry.

### Top-level guidance

- [docs/design-philosophy.md](./design-philosophy.md) — "model
  the smallest fidelity content needs, do it honestly, present
  in layers." Spatial-fidelity axis; ranged-action and capacity
  worked examples.
- [docs/runtime-model.md](./runtime-model.md) — Node event
  loop, timing primitives, wire transmission, multi-client
  reality, isolation tradeoffs. Reference doc consumed by
  slates that schedule work.

### Cross-slate notes

What a per-slate row has no place to say: how slates group, and what
nobody owns.

- **The comms / social / expression cluster** —
  [senses](./slates/engine/senses-slate.md),
  [emotes](./slates/engine/emotes-slate.md),
  [comms](./slates/engine/comms-slate.md),
  [chat](./slates/engine/chat-slate.md),
  [reactions](./slates/engine/reactions-slate.md),
  [npc-dialogue](./slates/engine/npc-dialogue-slate.md),
  [access](./slates/platform/access-slate.md) and
  [spoiler](./slates/platform/spoiler-slate.md) were designed as one
  connected pass; they build in waves, not in one cycle.
- **The connected new-player flow** —
  [char-gen](./subsystems/char-gen.md) → lounge →
  [fast-travel](./slates/engine/fast-travel-slate.md) →
  [onboarding](./slates/client/onboarding-slate.md) → dorm +
  [authoring](./slates/platform/scoped-authoring-slate.md), each
  thin-engine / content-heavy.
- **Assessment integrity** — server-side grading + don't-publish-
  answers + assessment design; owned by the future education-vertical
  /assessment system, *not* the
  [spoiler slate](./slates/platform/spoiler-slate.md) (which is
  best-effort experience-spoiler gating only).
- [docs/adjoining-systems.md](./adjoining-systems.md) —
  catalog of unexplored subsystems (Tier 1 graduated; Tier
  2/3 remain).

---

## v1 punch list — small, concrete remaining items

Tactical work that doesn't need a slate. Pull these in
opportunistically.

- ✅ **Every corpse gets its own identity** — shipped by the identity
  build (`design/dossier`, MR !248), ahead of #40 by decision.
  `mintCorpseFrom` passes `asIdentityPath` with `CirculationWarren`'s
  scheme-derived pattern, and it survives the two things the item flagged:
  `reembody` (one person, several corpses — the *moment* is the second
  half of the key) and a shared `Extra` deceased key (same second falls
  through to an ordinal, asked of the registry so it survives a reboot).
  **#40 is unblocked.** See
  [mortality.md](./subsystems/mortality.md) § *A corpse's own identity*.
- ⚠⚠ **The Hearthworks has no inbound exit.** Found by the food-safety
  drive, in a live browser, by trying to walk there: the TPA board offers
  only Terminus and nothing connects onward, so both Hearthworks venues —
  the cookhouse and the forge, and therefore the whole cooking, smithing
  and preserving surface — are reachable **solely** through a seat's
  `startLocation`. Every one of those builds proved itself in a room no
  ordinary player can get to. The fix is content, not code: an exit or a
  TPA node. ⭐ The general lesson is the one worth keeping — **a venue can
  pass every gate a build has and still be unreachable**, because
  reachability of the *place* is nobody's acceptance criterion.
- **Interactive prompt stack (Framework 11)** — *shipped*. Server
  (`PromptApi` choice / confirm / text / mqlObject / mqlMany +
  cardinality disambiguation; see
  [prompt.md](./subsystems/prompt.md)) and client (CommandBar slot
  multiplexer) both live end-to-end. Tier 2/3 kinds remain in the
  slate.
- **MQL disambiguation prompts** — *shipped* end-to-end (`onExcess:
  prompt` → `PromptApi.mqlObject` → CommandBar chip render → typed
  or chip-click response).
- **MQL sort / named-group operators** (`:sort.X`, `@@group`).
  Add when demand is real.
- **Real authoring-tier permission check** in MQL — *shipped*
  (2026-06): the `_MqlAdminFlag` stub retired, the resolver
  now consults a dispatcher-stamped `ctx.permission` snapshot
  populated from `AccessApi.isAuthor`; see
  [access.md](./subsystems/access.md). Per-result resource
  targeting (each `prop:`/`mixin:`/`class:`/`template:` filter
  hiding non-author-readable matches) remains as the next
  authoring-tier MQL build.
- **Markup language semantic tags + client renderer** — extend
  MML with `<command>` / `<direction>` / `<item>` / `<exit>` /
  `<npc>` / `<player>` / `<quantity>` and formal tags
  (`<color>` / `<size>` / `<link>`). Foundation for clickable
  links and richer rendering.
- **Look fallback for non-Visible rooms** — current "You see
  nothing special." reads wrong for plain locations like the
  void.
- **Model piping** (PowerShell-style) — foundational for
  scripting; medium.
- **Utility APIs** — `StringApi`, `TimeApi`, `ObjectApi`,
  `CallstackApi`, `FileApi`, `AssertApi`. Take on demand.
  `MudlogApi` exists but is incomplete.
- ~~**Recognition / viewer-aware presentation**~~ — **shipped**
  (presentation build, 2026-09-11; see
  [presentation.md](./subsystems/presentation.md)). A thing presents a
  `NounPhrase` (stem · register · count); a reference states which of
  **six forms** it needs, resolved late beside the viewer, so the rich
  forms survive a broadcast — `getDisplayParts` in a better shape than
  the slate imagined. ⚠ What the slate still owns:
  **minimal-distinguishing rendering** (*Mitch* until there are two,
  then *Mitch H.*), which a docstring claimed for years and which has
  never existed → [naming-slate.md](./slates/engine/naming-slate.md).

---

## Substrate buildout — slate implementation

The early dependency stack is **shipped**: Quantities → Embodiment
→ Locomotion → Activity (see Foundation + the subsystem docs). The
remaining substrate is sequenced as **Track B** under *What's next*
above (access → senses → social cluster → collision → recognition
family → augmentation/npc-dialogue), plus the **Race follow-on**
slices below.

One sequencing note worth keeping: the **recognition family**
(recognition + identification + social-graph) ships best as a
*unit* — the slates compose tightly (per-viewer state + DescribeApi
v2 + buckets), and dispersed shipping creates hard-to-test partial
states. (The persistence-framework upgrade the per-record stores wanted
has since shipped as the self-persistence spine — see
[persistence.md](./subsystems/persistence.md).)

---

## Race subsystem follow-on

V1 shipped the substrate. Deferred work, sequenced as content
demands:

- ~~**Death / resurrection flow**~~ — **SHIPPED 2026-08-01**
  ([mortality.md](./subsystems/mortality.md)): the dying clock, the
  single `ConditionApi.die` transition, the corpse as a forensic
  `Creature`, the shade, and `reembody` + the `passage` floor. Still
  open: the underworld content, the re-embodiment service, and the
  recuperation model (the floor ships one crude diminishment).
- **Instantiate the `Condition` catalogue at boot** — surfaced by the
  mortality build's end-to-end pass. Condition seeds are inserted as
  template rows and nothing clones them into Ideas, so
  `findByTemplatePath` answers null for every condition in a running
  world and all authored `Condition` behavior (observable signs, names,
  progression, `toxinBehavior`) is inert. Every consumer tolerates the
  null, so nothing fails loudly. Small build; unblocks the disease and
  medic verticals. See [vitals.md](./subsystems/vitals.md).
- **DietApi + Edible + Portable** — material toxicity authored
  but no consumer reads it. Needs eater-side diet check.
- **Per-Detail materials and tissue authoring** — v1 is
  bulk-only. Needed for tissue-zone seams (eye, wing, hand).
- **Genetics** — alleles, inheritance, mutation, evolution. A
  sub-subsystem of its own.
- **Per-individual variation** — feature mixins for the
  unique-individual layer above species.
- ~~**Sleep / circadian**~~ — **shipped** (sleep !756, people;
  organism-sleep !768, every body whose species sleeps, on its kind's
  rhythm). See [sleep.md](./subsystems/sleep.md).
- **Aging** — life stages, species lifespans, per-stage
  property changes.
- **Polymorph** — runtime body-plan swap. Slot map
  reconciliation across body-plan changes.
- **Character-creation UI** — currently no UI for picking
  species, sex, gender, body-plan-derived options.

---

## Adjoining systems still in queue

From [docs/adjoining-systems.md](./adjoining-systems.md). Tier
1 graduated to slates; remainder by tier:

**Tier 2** — extends established patterns:

- #4 Scent and persistent traces — **smell is now a channel in
  [senses-slate](slates/engine/senses-slate.md)** (the `PerceptionChannel`
  substrate); the remaining work is the *persistent-trace* half (trails
  that linger), which needs activity emission hooks (deferred in
  activity-slate) and pulls on #9.
- #6 Visibility-within-room — what's visible at varying
  containment depths; partial absorbance into DescribeApi v2
  via recognition-slate.
- #7 Memory of observed events — partially absorbed by
  recognition + identification's per-viewer stores; broader
  Witness-pattern memory is the unfinished part.
- #10 Activity layer — non-locomotion sustained tasks (read,
  forge, brew); largely covered by activity-slate; specific
  content (a brewing recipe, a reading flow) lands as the
  content asks.

**Tier 3** — peripheral / forcing-function-driven:

- #8 Multi-actor coordination — lift-the-log-together,
  carry-the-stretcher, two-player levers. Stresses
  activity-slate's single-actor model.
- #9 Persistent location state — bloodstains, footprints,
  soot. Temporal traces; pulls on #4.
- #11 Heat as physics channel — the **`PerceptionChannel`
  generalization is now realized in
  [senses-slate](slates/engine/senses-slate.md)** (thermoreception is a
  channel); remaining work is heat's *physics* (propagation / sources /
  Quantity in Kelvin), parallel to light and sound, plugging into the
  established channel shape.
- #12 Pedagogical seam — largely absorbed by quantities-
  slate; remaining work is content-team integration.

---

## Platform / production

Required for v1.0 ship. Most depend on the substrate slates
landing first.

- **Templates, mods, and isolated-vm sandboxing (Framework
  13)** — mod base class (Content / Capability / Full), mod
  registry, dependency loader, `isolated-vm` integration,
  bridged whitelisted Apis, resource limits (CPU / memory /
  timeout), monitoring hooks. The runtime-model
  [Tier 2 isolation discussion](./runtime-model.md#isolation-options)
  is the framing. *The **Content** and **Capability** corners have shipped as
  **content packs** — data or capability (code-shipping) deliverables with a three-way
  reconcile installer, an install record, and the `pack` operator verb;
  wave 2 (2026-08) added the document / settings / subject / wiki /
  command-view kinds, collapsed the per-kind collections into
  `documents`, retired seven seeders; wave 3 (2026-08) made the platform
  pack **pack zero** — manifests carry `requires` (groups + title
  claims) / `boot` / `maintainers`, the last three seeders and
  `mud/bootstrap.ts` are gone, title is held by the executive
  organization and the `core` group is deleted; wave 4a (2026-08-28,
  MR !203) renamed `/domain/` → `/world/` with no migration, added the
  `/trade/` root + the first two trade packs (eighteen ship), deleted
  every migration / adoption / compat path in the tree, and moved every
  template and engine source path onto the `<root>/<branch>/` pattern
  (`/platform`, `/stuff`, `/trade/<x>`; `thing`·`idea`·`agent`·`location`;
  `command` → `cmd`); wave 4b (2026-08-27, MR !204) made the lounge
  ONE pack, minted the `hearthworks` venue pack and `trade-hospitality`
  (twenty ship; generic-objects ships no recipes), graduated
  `Offstage` and the clock's movement to `lib/` and the composition-only
  classes to `platform/thing/`; **capability packs** (2026-08-28,
  MR !205) made a pack able to ship `src/` — the class-source table,
  file-URL imports, the server's `exports` map as the pack import
  profile, the pack list in the deployment manifest, the rung check —
  proven on `arcana` (magic's substrate: the item classes with
  Ring/Amulet/Potion new, disciplines, verbs, banks) and
  `arcane-library` (spells, every clonable, the loci); nineteen ship.
  Wave 5 (homing the rest of `world-seed` and deleting it) remains.
  Left: wave 5 (see
  [content-packs.md](./subsystems/content-packs.md) /
  [content-packs-slate.md](./slates/platform/content-packs-slate.md));
  Capability / Full (new-code mods, needing `isolated-vm`) remain.*
- **Persistence framework upgrade** — fine-grained per-record
  access patterns. Recognition + identification + social-graph
  stores need it; current `Persistable` is whole-document. May
  fold in a parallel "social/memory store" using MongoDB
  collections directly, with its own schema and indices.
- **Idle eviction for Stuff lifecycle** — **shipped** as the residency
  substrate ([residency.md](./subsystems/residency.md)): a real-time
  sweep lets abandoned `Stuff` self-evict via the `canEvict` hook
  (default-cull, override-to-veto), recency fed by dispatch-touch +
  presence, observe-first. The game-time **reset** sweep is the deferred
  sibling in the same home.
- **Guest accounts** — **shipped** as the anonymous-guest path of the
  client shell (see [client-shell.md](./subsystems/client-shell.md)):
  a `/auth/guest` ephemeral principal, a randomized throwaway avatar
  minted on Enter with a reserved-word NameBank name, destroyed on
  disconnect, persisting nothing. Lowered the barrier to first-time
  exploration. *Remaining*: abuse controls (rate-limit / per-IP /
  captcha) hang off the single `mayMintGuest` gate when needed.
- **GraphQL admin API** — `type-graphql` schema, resolvers
  over running game state for inspection / dashboards.
- **Production hardening (Phase 10)** — test coverage to >80%,
  integration / E2E flows, sandbox escape tests, MongoDB
  connection pooling, message batching, memory-leak audit,
  load testing, error boundaries, admin commands.
- ~~**Deployment infrastructure**~~ — ✅ **live ops (MR !904)**: the
  box follows master by hot reload, reboots through an in-game
  countdown, CI builds the client and a Friday Docker image, `/healthz`
  says whether the world is open ([live-ops.md](./subsystems/live-ops.md),
  [deployment.md](./deployment.md)). Config is SSM Parameter Store at
  deploy time. Multi-box (CodeDeploy, a second instance) is releases-slate
  § 0's *much later world*.

---

## Client UX

Canonical client design surface is the cockpit slate:
[docs/slates/client/client-cockpit-slate.md](./slates/client/client-cockpit-slate.md).
It covers the v1 cockpit (layout, click model, modes, panel
inventory, MML semantic tags, MQL-subscription consumption,
content surface, prompt line, envelope rendering, character
creation) and names what's deferred. Per-track requirements docs
decompose from the slate at build time.

Long-term opportunities explicitly out of v1 cockpit scope (the
slate flags them as separate projects):

- **Visual map generator** — 3D map rendered from the spatial
  subsystem. Own project, own slate; cockpit reserves the layout
  slot but does not build it.
- **Content illustrations** — **shipped** as the media subsystem
  (see [media.md](./subsystems/media.md)): pens as rows, every image an
  `illustration` document with a public label, commissioned and approved
  in the game by the PM's seat (images !903), S3 serving. *Remaining*:
  commissioning beyond the seat with quotas (publication-slate), a
  player's own portrait (char-gen), external embeds (Twitch / video).
- **Dedicated content CMS** — Wave 1 shipped: a REST-only CMS surface
  of the SPA (`?surface=cms`) with a unified file/template explorer and
  a lazy-loaded Monaco code editor over the existing source/template
  backends, dev-tier and context-gated (see
  [cms.md](./subsystems/cms.md)). **Wave 2 (the Studio) shipped**: the
  mixin-aware composition surface — a schema-driven, `@authorable`-derived
  content-editor form, the blueprint catalogue, and the class scaffold/commit
  bridge across the wizard-lockdown code boundary (see
  [studio.md](./subsystems/studio.md)); it also lit the first authoring-
  intelligence catalogs (mixin particles + named blueprints). ~~**The alpha
  CMS**~~ **shipped** (2026-12-22): every player browses the three trees,
  search over names and paths, `cms <path>`, read only + Open as card,
  versions compared in each store; with it a wiki page for every mixin,
  composition pages, one reading card, the public wiki page, the engine's
  reference in production, the API site restyled, the runtime import guard
  and one canonical mixin order (cms.md, wiki.md, help.md, mixins.md).
  *Remaining* (per [cms-slate.md](./slates/platform/cms-slate.md) +
  [authoring-intelligence-slate.md](./slates/platform/authoring-intelligence-slate.md)):
  full-text search, per-type / bespoke content editors + the zone/map
  canvas, the external-editor/LSP / engine-typed IntelliSense path,
  drafts/publish + the law==code forums-review gate, and versioning (the
  op-log).
- ~~**Mobile cockpit**~~ — **shipped**. The chrome half landed
  2026-08-12 (Build C, client-rebuild Wave 1); the **play surface**
  landed with waves 2.5 + 4: one card per thing you look at, stacking
  and ageing, one strip of named views, the radial and the prompt
  strip, all at both form factors. See
  [card-surface.md](./subsystems/card-surface.md) and
  [client-shell.md](./subsystems/client-shell.md).

  ⚠ Two pieces named here were deliberately NOT built, and the reasons
  are recorded rather than deferred by omission: **routed feeds** were
  retired (a routing stamp applied at delivery cannot re-sort history,
  and the frame store does not persist it — so every backfilled frame
  fell to `world`), and the **focus chain** became a detail trail
  scoped to one card, because the card stack is the history a
  breadcrumb used to stand in for.

---

## Aspirational / long-term

- **Domain mods** — Education (adaptive learning, course /
  quiz events), Retail, others.
- **AI-driven NPCs** — LLM-backed faculty, staff, student NPCs
  as a Capability Mod.
- **Modding marketplace / community content** with the
  sandboxed mod API.
- **In-game scripting** for users (sandboxed).
- **Web forms for complex commands** (crafting UI, character
  sheet) and graphical elements (avatar art, room
  illustrations).
- **LMS integration** — sync, progress tracking, adaptive
  content.
- **Distributed deployment** — sharded zones, cross-server
  social-graph federation.
- **Phase 11+ persistence** — full `Thing` persistence with
  location reconstruction, advanced template diffing.

---

## Suggested order

The near-term order lives in **What's next — two parallel tracks**
(top of the doc): Track A (client/cockpit) and Track B (server
substrate) run concurrently, each with its own six-item sequence.
Beyond those near-term items:

1. **Tracks A + B in parallel** — the two near-term sequences. The
   v1 punch-list tactical items (markup tags, look fallback, MQL
   extensions, utility APIs) land opportunistically alongside,
   without blocking either track.
2. **New-player flow** — char-gen → onboarding → fast-travel →
   scoped-authoring, drawing the server halves from Track B and the
   GUI/journey from Track A as both mature.
3. **Race subsystem follow-on slices** — pull as content needs.
   Death / DietApi / tissue early; genetics later.
4. **Mods + isolated-vm + persistence upgrade** — v1.0 platform
   work. Significant lift; start once substrate feels stable. The
   per-record persistence upgrade probably lands with the
   recognition family.
5. **Production hardening + deployment** — once mods exist.
6. **Aspirational** — opportunistic.

---

## What got skipped or absorbed

For audit. Items from previous roadmaps that are done, absorbed,
or no longer load-bearing:

- **Phase 5 ("Communications")** — absorbed; `say` / `tell` +
  `Sensor` / `Vocal` shipped.
- **Phase 6 ("Extended Object Model")** — absorbed; `Thing`,
  `Detailed`, `Propertied`, `Location` all in tree.
- **Phase 8 ("Advanced API Layer")** — partially shipped; rest
  is the "Utility APIs" punch-list item.
- **Light & Boundary subsystem** — shipped. The Light value
  object, propagation walk, per-viewer perception, and the
  Boundary substrate (Window, Door retrofit) all landed. ⚠ The `Window`
  CLASS landed; no window row has ever been authored — see
  [boundary.md § Window](./subsystems/boundary.md).
- **Race subsystem v1** — shipped. Material substrate, Clade,
  BodyPlan + Species, OrganismMixin, SexedMixin, SpeciesApi,
  animacy gating.
- **Event System** — shipped. EventApi + Witness pattern +
  EventRegistry + lifecycle hooks; class-per-event vocabulary
  added for the subscription substrate.
- **Client/server wire substrate** — shipped, graduated from
  slates to subsystems: response-envelope, mql-subscription
  (live-state diffs), prompt (`PromptApi` + cardinality
  disambiguation), and the inspection pane. The cockpit's
  foundation; remaining client work is Track A.
- **Module hot-reload** — shipped. HotReloadApi + admin
  `reload` command + clone integration.
- **AliasMixin** — shipped. Per-character verb aliases.
- **Shell tooling** — shipped. Workspace + Author + Perceiver +
  Environment mixins, the verb suite, HomeZone, spawn-shape.
- **Bootstrap subsystem** — shipped. `BootstrapManager` for
  ordered system-singleton creation.
- **Marshaller framework** — shipped. Custom serialization
  escape hatch.
- **`MarkupApi`** — PLAN.md spec'd a server-side helper class;
  current code calls into `api/mml.ts` directly. Decision
  pending: keep direct or formalize wrapper. Punch-list item.
- **VM2** — settled on `isolated-vm`. No action.
- **Phase 6-8 client features** (split-pane, tabs, mini-map,
  sound) — rolled into "Client UX."
