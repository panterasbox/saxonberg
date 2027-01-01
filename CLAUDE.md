# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repo.

This file is the orientation doc + the load-bearing project rules.
Subsystem detail lives in `docs/`.

## Project Overview

Saxonberg 2.0 — an immersive multiplayer role-playing educational
platform. TypeScript across the stack within a `pnpm` monorepo
(`packages/server`, `packages/client`, `packages/types`). For the
product vision see [docs/vision.md](./docs/vision.md).

## Language — American English

**Write American English everywhere** — prose, docs, comments, content rows,
help text, commit messages, and every new name: *harbor*, *color*, *center*,
*behavior*, *gray*, *mold*, *meter*, *program*. The owner: *"we speak
american here."* `pnpm lint:american-spelling` refuses the British spellings
listed in `tools/american-spelling/words.txt`. Kept on purpose: `catalogue`;
`programme` (the row a home is stamped from, apart from the stream's
`program`); a potion is a `draught`, air is a `draft`, a fire's control is its
`damper`. Proper nouns keep their authored spelling (the Greywater).

## Documentation Map

The `docs/` tree is the source of truth for architecture and subsystem
behavior. Read the relevant doc before editing in its area.

- ⭐⭐⭐ [docs/design-lenses.md](./docs/design-lenses.md) — **THE SEVEN
  LENSES every high-level design is interrogated with** (six until
  2026-09-29), and the standing rule for any fork: 1 **pedagogy** (what
  Discipline does it exercise; is the world derivable) · 2 **creative
  expression** (the ordinary case with no code, the bespoke case
  without breaking; ⭐ personalization is a *derivative of supply-chain
  depth*) · **3a immersion** (the fiction cannot betray itself) +
  **3b participation** (⭐ not *roleplay a blacksmith* — the economy has
  a blacksmith-shaped hole; measured by *can the polity do something we
  did not want*) · 4 **values** (⭐⭐ lens 1 governs what has a derivable
  right answer, 4 what has **none and must be decided anyway**; a gauge
  converts an undecidable choice into a calculable one) ·
  5 **continuity** (⭐ *not* "technology & magic" — does the capability
  survive the epoch; test = **does the new object answer the same
  commands**; it is lens 2's time axis and inherits its veto) ·
  6 **economy** (produces · consumes · who pays · was the demand there
  first) · 7 **governance** (⭐ split out of 6 — when it judges a PERSON,
  name the criterion, the appeal, and the entrenchment tier). A
  **scorecard, not a gate**: 1 and 2 decide forks, and ⭐ **when they
  decide one, don't ask — pick it and say which limb chose.** Run the
  pass at the slate and at requirements. ⭐⭐⭐ **Every answer has an
  altitude — invariant · grain · title**: the middle is where most of
  this design's values live, so answer *as if building the game the
  platform is for* and say which answers are the **grain** (a default
  an author may change) rather than the law; **neutrality is the
  attention company's answer, not ours.** ⚠ NOT
  [docs/lenses/](./docs/lenses/README.md) — the borrowed Schell deck,
  **restarted 2026-09-29** (17 entries, indexed *by our lens*; the
  previous 29 were retired to
  [lens-deck-salvage.md](./docs/lens-deck-salvage.md), which holds the
  slate checklist and the two ratified essence sentences).
- [docs/architecture.md](./docs/architecture.md) — three-layer
  architecture, Manager vs Api, mixin organization, file structure
- [docs/antipatterns.md](./docs/antipatterns.md) — patterns to avoid:
  the INDEX (read its Universal rules in full, then the layer you touch);
  each entry ranked by reach · caught · guard and kept in its home
- [docs/ref-shapes.md](./docs/ref-shapes.md) — how a field points at
  other Stuff, declared in `static fieldMeta` on two axes (`ref` —
  **identity** path-string vs **instance** live ref — and, for
  instance refs, `lifetime` — weak/symmetric/owned, enforced by the
  proxy get trap and destruct slot 2.5), the
  R2.1–R2.4 cleanup rules for live-ref fields, method-surface
  conventions, exemplars, antipatterns; the **identity/lineage/backing
  doctrine** (class=lineage, templatePath=identity — kind for content,
  instance for minted singletons with scheme-derived keys; a template
  ROW is a hydration source for authored content only — minted
  identities back onto `holder_snapshots` / a purpose Document /
  nothing, and a per-instance `domain` row is the anti-pattern, the
  legacy per-player Avatar row's retirement being tracked work; a row
  may `extends:` one parent — resolved at read, never flattened)
- [docs/vision.md](./docs/vision.md) — product vision
- [docs/arcane-science.md](./docs/arcane-science.md) — the invented-but-
  honest science of magic (one postulate, the laws, the price list) +
  **8 binding content-authoring rules** any magic content must obey
- [docs/compact-political-science.md](./docs/compact-political-science.md)
  — the Compact as teachable political science; the sibling course
- [docs/uncertainty.md](./docs/uncertainty.md) — where randomness may
  enter and where it may never: the **four provenances** (epistemic /
  environmental / generative legal, **resolutional banned** — *roll to
  decide what the world IS, never what your action DID*), seeded-not-drawn,
  luck-is-not-a-stat, mysticism as a correlation not a mechanism, and the
  **abstraction law** (an abstraction is legitimate while it still costs
  somebody the activity)
- [docs/measurement.md](./docs/measurement.md) — what the platform may
  **count**, who says what a count is **worth**, and what it **imposes**:
  the three layers (engine measures · subject values · polity imposes),
  the Mara/Aletheia property (*the feed hides the measurement; the mirror
  shows you*), the **no-gauge reading rules**, *the first screen is the
  syllabus*, and **layer 3 enumerated** in three entrenchment tiers —
  A1–A16 amendable by nobody, B by whoever ships the code (the AGPL is
  the check), C by the polity
- [docs/lint-family.md](./docs/lint-family.md) — the build-time gates:
  the **derived** roster (`lint:family` runs every `lint:*`), what each
  gate protects and why, and ⭐ the **census-then-ratchet** pattern for
  removing an antipattern
- [docs/roadmap.md](./docs/roadmap.md) — what's left to build
- [docs/deployment.md](./docs/deployment.md) — deployment & infra:
  single Lightsail box + Caddy/Let's Encrypt + Mongo Atlas, GitLab CI
  (validate + Pages; deploy at standup), config via SSM Parameter Store
  (deploy-time materialization, local stays `.env`), cost model, the
  AWS cleanup record, and the one-time standup runbook
- [docs/workflow.md](./docs/workflow.md) — feature-cycle process:
  slate → requirements → plan → build → review → pre-merge sweep →
  merge. Defines the artifact taxonomy
  (slate/requirements/plan/subsystem), their lifetimes, and the
  retirement rules at sweep time. ⭐ **The line: requirements = what
  the PRODUCT needs, plan = what the CODE needs** — if a requirements
  sentence names a class, a file or a method, it is in the wrong doc.
  ⭐⭐ **The build phase's exit criterion is the DRIVE** (run the
  requirements doc's drive script against the running game before the
  MR opens — tests build state, they never use it). Planning runs on
  **Fable** (the `planner` agent). Skills + agents are **tracked** at
  `.claude/skills/` + `.claude/agents/` (`/requirements`, `/plan`,
  `/build`, `/finalize`; `/mr-iterate` retired 2026-09-03 — review is a
  conversation). ⭐⭐ **`/build` does not stop** — it runs to the MR,
  deciding what needs deciding and recording it; the "stop and get
  sign-off" rules are constraints to route around, not checkpoints.
- [docs/settlement-model.md](./docs/settlement-model.md) — the
  settlement model: the **sixteen needs** every town must meet or import
  (which are also the archetype list), the site-driven vs exit-driven
  **type taxonomy** (resource · node · suburb · industry · LULU · city),
  the specialization gradient (*a city is where the general store
  fragments*), ⭐ **zoning exists because of density, not order**,
  singleton-vs-warren, the one-`PlatBook` growth mechanism and the three
  land markets, the business ladder, and the **six networks** the realm
  is connected by
- [docs/vocations.md](./docs/vocations.md) — the vocations &
  industries register: the demand test, the five criteria for a real
  vocation, four gap-finding methods, and the shipped/designed/gap
  matrix by chain position
- [docs/mql-grammar.md](./docs/mql-grammar.md) — MQL grammar
  reference for players / authors writing queries (seeds, chain
  operators, filters, pronouns, examples)
- Subsystem references in `docs/subsystems/`. Each doc is the source
  of truth for its area — read it before editing. Map entries are ONE-LINE pointers by design — a build that grows a subsystem expands the DOC, never this blurb.
  - [templates.md](./docs/subsystems/templates.md) — clone pipeline, the TemplateApplier (three phases × three modes; `hydratorClass` retired), TemplateApi, folder/leaf invariant, `extends:` row inheritance
  - [persistence.md](./docs/subsystems/persistence.md) — Document vs Templates→Stuff, PersistenceManager, hooks; the self-persistence spine (PersistableMixin → `holder_snapshots`)
  - [archive.md](./docs/subsystems/archive.md) — the nightly encrypted copy of everything (box + S3 Object Lock), the two key shares (PM, Archivist), `archive`/`archive log`, the box tool
  - [record-layer.md](./docs/subsystems/record-layer.md) — what the server remembers for you: the per-player frame store, `recall` over three corpora, the nightly reset policy
  - [lifecycle.md](./docs/subsystems/lifecycle.md) — create/destroy choreography, construction sentinel, onDestruct
  - [residency.md](./docs/subsystems/residency.md) — object self-maintenance sweeps: self-eviction of the cold tail, `canEvict` veto, ResidencyLogic
  - [residence.md](./docs/subsystems/residence.md) — the dorm-room first home over Warren + parcels + spine; `(scope, key)` multi-instance persistence; DeferredDestinationExit; Katie
  - [identity.md](./docs/subsystems/identity.md) — who a character IS: the `Cast`/`Extra` rungs (name OR the definite article), the authored dossier as seeded evidence + the archetype stamp, who answers for you, the three gates; ⭐ the Compact stays players-only by ARITHMETIC
  - [holding.md](./docs/subsystems/holding.md) — the residence ladder as ONE substrate: a holding is a warren one level down; Warren/RoomWarren/CirculationWarren tiers, `FloorplanWarren` (a plan on its owner's row, shared with ships), PlatPlan + the gate ring, the shell clock vs the goods clock, tenure terms, the D/P decision index
  - [state-model.md](./docs/subsystems/state-model.md) — what gets persisted; Avatar self-contained, Document track for auth/meta
  - [connection.md](./docs/subsystems/connection.md) — login/logout, WebSocket upgrade, Interactive/Login/Avatar handoff, multiplexing
  - [char-gen.md](./docs/subsystems/char-gen.md) — new-player intake: `enroll` draft machine, species dossier + NameBank, commit/spawn atomicity
  - [client-shell.md](./docs/subsystems/client-shell.md) — client front door: top bar, widget shelf, status bar, the mobile bar + pull-down + command sheet, the front door + character select, anonymous-guest path, reconnect machine, the honest-state primitives
  - [tooltips.md](./docs/subsystems/tooltips.md) — one tooltip for the whole client: a small document (header · facts · prose · spoiler), two containers one content with cards and NO pin, three sources (client · help · a gated wiki excerpt) and the server-gated one-shot describe (reach + light), `spoiler.appetite`, gestures, the no-native-title gate
  - [navigation-card.md](./docs/subsystems/navigation-card.md) — the Explore card: your own zone map as a map app (camera, grid, legend, lenses), the two-line trail, the compass + named ways, every place/you row in every place always; built for a newcomer
  - [cockpit.md](./docs/subsystems/cockpit.md) — the `cockpit` verb + the non-diegetic `client-layout|card|shelf|style` verbs; the mode × arrangement axes + the legacy mapping; the input-mode exemption as a rule; watch embed; `client-shelf` + `first`
  - [messaging.md](./docs/subsystems/messaging.md) — MML, Scene composer, sensor routing, Vocal/Aether/Soul capability split
  - [message-rendering.md](./docs/subsystems/message-rendering.md) — server MML → client renderer, theme/overlay cascade, font-by-register
  - [presentation.md](./docs/subsystems/presentation.md) — what a thing is CALLED and which form a sentence needs: the `NounPhrase` (stem · register · count, built through `GrammarApi`), the seven late-bound forms (`bare · handle · acquainted · concise · presence · distinguishing · formal`), ⭐ `bare`/`handle` consult no perception gate — disguise is perceptual, anonymity declarative — the handle chain (authored keyword → job → *someone*; no species on a channel), and chat anonymity
  - [media.md](./docs/subsystems/media.md) — images: pens as rows, every image an `illustration` document with a public label, `illustrate` (commission · approve · spend, the PM's seat), placeholders off prod, the MCP tool
  - [topics.md](./docs/subsystems/topics.md) — the 7 closed roots (subject matter only; facets carry the rest), TopicCatalogue, three-tier resolution, the build/runtime/install/boot totality gate
  - [emotes.md](./docs/subsystems/emotes.md) — SoulMixin (emotes only), Emote Document + EmoteGrammar, SoulCatalogue, the sigil decides (`;word` catalog, `:text` free-form, a bare word never an emote)
  - [reactions.md](./docs/subsystems/reactions.md) — act-scoped emote aggregation, fixed-cadence flush, the `react` verb
  - [grouping.md](./docs/subsystems/grouping.md) — GroupApi facade over three GroupProvider impls, GroupRef typed strings
  - [comms.md](./docs/subsystems/comms.md) — acoustic Vocal speech vs aether comms (dm/tell), the person's `CommsMixin`
  - [aether-devices.md](./docs/subsystems/aether-devices.md) — reaching past the room: tuners (the phone, the implant, the shade species), apps on `AetherHostMixin`, held-never-silent, the battery + charger, ownership as the lock
  - [exchange.md](./docs/subsystems/exchange.md) — the Exchange: your apps, licenses and aether credentials are your character's (on the body's snapshot, forked to its other bodies), a carrier only shows them, installing is buying, the Exchange Business is the works and the sale
  - [chat.md](./docs/subsystems/chat.md) — Channel Document, three kinds, ChannelCatalogue; rides the forums Subject layer
  - [contacts.md](./docs/subsystems/contacts.md) — per-Avatar named lists, durable identifiers only, owner-only privacy
  - [social-graph.md](./docs/subsystems/social-graph.md) — attention rules (NotifyPolicy), display-lensing, presence relay, the `notify` verb
  - [moderation.md](./docs/subsystems/moderation.md) — the Constabulary seat and its grant, the append-only `moderation_events` record read three ways, `mod` (mute · eject · ban · delete · the queue), `conduct` (report · the public log + each seat's reversal rate), `contacts ignore|block`, the host's filter + automod, retraction, the relay's moderation half
  - [forums.md](./docs/subsystems/forums.md) — a subject is a `subject` document at a path (its holder keeps it, its readers are the path's), Thread→Post Entry tree, ordered/open organizers, shortest-suffix naming, `forum_events`
  - [press.md](./docs/subsystems/press.md) — publishers, releases, the news ticker: PublisherMixin, appointing-authority-appoints/position-publishes, Release docs, `press` verb, the anonymous press room
  - [shell-environment.md](./docs/subsystems/shell-environment.md) — EnvironmentMixin settings keyspace, lookup chain, `settings`/`var`
  - [shell-alias.md](./docs/subsystems/shell-alias.md) — per-character verb aliases, expandAliases, the `alias` verb
  - [prose.md](./docs/subsystems/prose.md) — ProseApi Liquid templating, Mml-aware output, default filters
  - [call-security.md](./docs/subsystems/call-security.md) — proxy interception, decorators, policies, shadows, participant contracts, FromController
  - [access.md](./docs/subsystems/access.md) — AccessApi predicates (wizard/archwizard axes), parcel-title ownership, the code-trust lockdown
  - [parcel.md](./docs/subsystems/parcel.md) — real-property title: ParcelRecord + chain-of-title, ParcelRegistry, `ownerOf`, `subdivide`/`transfer`
  - [sandbox.md](./docs/subsystems/sandbox.md) — the holodeck: circle-scope taint, the PM policy table, the Layer-4 boundary, the wire-body crossing + wardrobe door, the Forkable substrate, jurisdiction-targeted eval
  - [chattel.md](./docs/subsystems/chattel.md) — per-instance ownership of movables: durable `_chattelId`, stamp/transfer/ownerOf, chain-of-title
  - [furnishing.md](./docs/subsystems/furnishing.md) — a good is kept by its container (`isKept`), the `Locker` and lease end; PersistentLocation + the four archetypes; acreage (ground vs floors)
  - [court.md](./docs/subsystems/court.md) — the realm's court for moderation cases: a case filed in the act that holds (`--propose`), pleaded or contested, decided by the jury pool, lapsed on read; the `court` verb on `CitizenMixin`, the advisory jury, the reversal rate, Court Day and the verdict line
  - [votes.md](./docs/subsystems/votes.md) — one vote substrate for everything (`Vote` + `Ballot`, secret or public by projection): the show's polls, the court's jury, the floor's continuous standing-weighted counts and weighted ranked elections; the `poll` verb
  - [governance.md](./docs/subsystems/governance.md) — the Compact's offices as rows that cite law (`office` kind, `OfficeCatalogue`), seated or vacant by `appointedBy`, the `office` verb
  - [floor.md](./docs/subsystems/floor.md) — the legislature as BODIES: a `body` document at a path declares its houses, rolls, seats and executive; bills, per-house counts that certify themselves, the PM's window, ranked elections, `--in`, the Govern screen; the Moderators' Guild is the second body
  - [civics.md](./docs/subsystems/civics.md) — diegetic government: the Government data Idea + catalogue, Locality-declared jurisdiction, derive-on-read residency, seats-as-positions, the `government` verb; the meta committee reads on CompactApi
  - [livestream.md](./docs/subsystems/livestream.md) — the stream a person's Rodney app runs (not the body): `BroadcastMixin`'s five phases, the program document (pen + proven feeds), per-streamer feed + control tokens, on-air redaction, `requiresProgram`, the `rodney`/`program` verbs
  - [streaming.md](./docs/subsystems/streaming.md) — unified `watch`/`tune` over StreamerTarget; per-platform transports (Twitch/YouTube/Kick — Kick = webhook-inbound + the KickProfile provider); overlay chat forwarding
  - [display.md](./docs/subsystems/display.md) — screens: `DisplayMixin` (a tablet, a wall TV, the terminal's board are one thing), the four pairing policies + the unconditional `held` rung, stream/card sources, the projection rule (*the display you can see shows X* — `cockpit.watch` + a per-viewer card push), the modem as a predicate on the DRIVER, `resolveFor` ladder, `refreshViewer`; ⚠ a display confers no money authority
  - [twitch-relay.md](./docs/subsystems/twitch-relay.md) — [superseded → streaming.md] the Twitch transport: EventSub reader, reauth flow, RelaySpeaker
  - [properties.md](./docs/subsystems/properties.md) — PropertiedMixin, Property<T>, transient vs saved storage, masks
  - [command-routing.md](./docs/subsystems/command-routing.md) — YAML view + controller MVC, dispatch chain, validators, affordance attribution + resolution, async override
  - [command-parsing.md](./docs/subsystems/command-parsing.md) — CommandLineApi tokenizer, RawToken, `format()` round-trip, `msh`
  - [command-spec.md](./docs/subsystems/command-spec.md) — author guide for verbs: YAML shape, controller refs as paths, domain-local commands, categories
  - [scripting.md](./docs/subsystems/scripting.md) — command-native interpreter: wrap-not-replace parser, generator Interpreter, game-time Coroutine, `def`/`do`
  - [mql.md](./docs/subsystems/mql.md) — MQL internals: pipeline, scope-walk, predicates, `person`/`reachable` seeds, system mode
  - [tracked-collections.md](./docs/subsystems/tracked-collections.md) — an answer asked often and made of a few things (who is online, who works here) is a **tracker** on `TrackedApi`, corrected by what changes it and never scanned for; what `TrackedApi.touch(this)` in a setter means
  - [subscription.md](./docs/subsystems/subscription.md) — the ONE wire for every state push: `subscribe` names a source by template path, `rev`-stamped deltas, `SubscriptionSourceMixin`'s six sources (MQL, forums, client state, the press ticker, your map, where you are); events stay events
  - [mql-subscription.md](./docs/subsystems/mql-subscription.md) — live MQL subscriptions: per-Interactive registry, dep index, batched re-resolve, diffing
  - [card-surface.md](./docs/subsystems/card-surface.md) — the right column as a FEED of cards, and a LOG not an index: one birth path (a command pushes; the wire cannot name a card), pinned = the whole lifetime, live = scoped to attention (newest holds the subscription), ONE inspection card laid out by `StuffKind`, subject-bound subscriptions, one sweep, `shell.result` as a filter
  - [prompt.md](./docs/subsystems/prompt.md) — PromptApi (choice/confirm/text/mqlObject/mqlMany), resolver map, cardinality policy
  - [mixins.md](./docs/subsystems/mixins.md) — class-factory mixins, `_mixinName`, Mixins registry, MixinApi predicates, composition order
  - [zone.md](./docs/subsystems/zone.md) — Zone/SpatialZone/FolderZone roots, resolveZoneForPath, field inheritance, copies (`MintedZone` + `ZoneMintingMixin` — a warren mints a zone per copy)
  - [spatial.md](./docs/subsystems/spatial.md) — containment/movement substrate: Container/Containable/Mobile/Placing/Sealable, vessels; **Placement** — where inside its container a thing sits (`on`·`in`·`from`, a row-extensible vocabulary), and the two composition refusals; arrival routing (`arrivalFor` — the destination decides) and chambers (one interior OR named chambers)
  - [carrying.md](./docs/subsystems/carrying.md) — what a body carries: `move` is the one way onto a body and a carrier routes what it cannot hold (a bag, else set down with the line), hands and grip, the tiers hand · ready · packed, `stow`/`ready` into a free hand, pockets as chambers, the belt, leading
  - [size.md](./docs/subsystems/size.md) — a thing has a size: `ShapedMixin` + `shape` documents, `Dimensions`, a container bounds the sides it closes (`fitRefusal`), clearance and the body's envelope, gravity
  - [location.md](./docs/subsystems/location.md) — room/coordinate/zone geometry, the Warren elastic graph, lounge content, `startLocation`
  - [boundary.md](./docs/subsystems/boundary.md) — a way's boundary as ONE object whose sides are the exits (channel table, `freeFrom`, `WayRecord`), the edge rules + `track`s, exits/doors/Adornable, exit-kind templates, locks & keys
  - [location-graph.md](./docs/subsystems/location-graph.md) — the world's shape as a collection, and what a player knows of it: the `location_graph` projection + its invariant lint, `published` on the parcel (draft = a wall, offline = a camera), ⭐⭐ the per-player **map** document (channels `walked` · `seen` · `searched` · `published`, claims append and nothing is corrected) and the evidence firewall — ⛔ the index must never reach a client; ⭐⭐⭐ **routing** (`Traversal` — one walk, parameterized; a plan is a hypothesis that states its assumptions; cost per axis with the renderer selecting; the firewall made STRUCTURAL by an import gate) and the `route` verb
  - [bulk.md](./docs/subsystems/bulk.md) — continuous matter and NOTHING else: Bulkable slots, transfer/drain-through, measure grammar, fill/pour/drink; the vessel kind is `VesselKindMixin`, and `BulkPayload` carries only what cannot derive (subsystems declare their own fields onto it)
  - [light.md](./docs/subsystems/light.md) — Light value object, `signalAt`, AmbientLit, LightSource, per-viewer perception
  - [augmentation.md](./docs/subsystems/augmentation.md) — augment-confers-mixin, getActiveMixins, @RequiresActive, the three-base capability model
  - [senses.md](./docs/subsystems/senses.md) — SenseChannel vocabulary, Modality singletons, PerceptionApi
  - [quantities.md](./docs/subsystems/quantities.md) — Quantity<U> substrate, Unit catalog, QuantityMarshaller
  - [perception.md](./docs/subsystems/perception.md) — viewer-aware queries, Shadow seam, the concealment/detection face on PerceptionApi, Audible push
  - [belief.md](./docs/subsystems/belief.md) — per-viewer identity memory: BeliefStore realms, the describeFor recognition face, disguise, regard, DISCOVERY
  - [concealment.md](./docs/subsystems/concealment.md) — presence-concealment gate: ConcealableMixin bands, honest-fog seams, `search`, the awareness Discipline
  - [hazard.md](./docs/subsystems/hazard.md) — traps: self-resolving HazardMixin, HazardDelivery, the three generics + the Sunken Delve
  - [stealth.md](./docs/subsystems/stealth.md) — actor-face of concealment: HidingMixin, motion degrades, ambush, the `wary` brain, TrapKit, the stealth Discipline
  - [accountability.md](./docs/subsystems/accountability.md) — unified harm-consent ledger: `accountability_events`, derive-on-read blame, producers-not-chokepoint
  - [chronicle.md](./docs/subsystems/chronicle.md) — append-only identity ledger: deed vs claim, three singularity patterns, the `chronicle` verb
  - [consumer.md](./docs/subsystems/consumer.md) — [retired → standing-ledger.md] the consumer stock; Play is lines on the standing ledger now
  - [advancement.md](./docs/subsystems/advancement.md) — growth measurement: Discipline catalog, Transcript, derive-on-read Competence bands, conferrals
  - [trait.md](./docs/subsystems/trait.md) — the personality layer: 19 opposed pairs, `disposition_events`, derive-on-read TraitPosition, regard baseline
  - [narrative.md](./docs/subsystems/narrative.md) — acts, beats and tropes: who is acting on every root (`acting`), the act id on every ledger, the exercise record, the versioned beat vocabulary, the trope matcher, the optional roster (`morality-commons`); ⭐ the kernel holds no moral opinion
  - [renown.md](./docs/subsystems/renown.md) — measured standing: `renown_events` → RenownStanding, reaction + reception signals, per-scope derive
  - [influence.md](./docs/subsystems/influence.md) — the three-chamber contract: StandingApi (was InfluenceApi), the play bucket (`labor_events`), the account roll-up seam, conviction hold/flip/tally
  - [standing-ledger.md](./docs/subsystems/standing-ledger.md) — one standing: `StandingApi`, the append-only standing ledger every chamber's awards are lines of, each chamber kept by its office (Fund the Receiver-General, Make the PM), Make's draw and pledges, Play's milestones · tropes · debt, every number from law, receipts and the award log
  - [provenance.md](./docs/subsystems/provenance.md) — authorship ledger: `authoring_events`, context-derived author, the `recordAuthoring` gate, `sharesOf` over the git authorship projection
  - [crafting.md](./docs/subsystems/crafting.md) — craft-resolve, Grade/Tool/Durable/Crafted mixins, Recipe docs, the by-hand manual build, Dave's Bar
  - [food.md](./docs/subsystems/food.md) — what a dish IS and who owns each part: one record of what went in, every taste, smell and dose read off it; choices, portions, seasoning, palates, the meal, place settings, Stew's kitchen; how to write a food
  - [assembly.md](./docs/subsystems/assembly.md) — a made thing that KEEPS its parts: ⭐ transformation destroys identity, assembly preserves it; the bill on the kind + the parts record on the instance, `Joint` rows (reversibility decides `salvage`), localized wear and `repair`, the one verb `fit`, the families it composes on (no bill = one piece) and part state on the line, the wood column (`rive`/`saw`/`carve`, seasoning, the grain carry) and the compartment
  - [decay.md](./docs/subsystems/decay.md) — rust · rot · mold · frost · fade as AUTHORED per-part marks (a condition ceiling, lost metal, a failing band) or DERIVED ONCE at mint from a history of `decay-environment` stays — no clock; `DegradationMixin` on the material, `brush` as a protocol each host answers, `analyze soundness`
  - [retail.md](./docs/subsystems/retail.md) — the general store: PricedOffer, the Stock counter, consignment over chattel, `buy`/`shelf consign`/`shelf reclaim`, the `ForSale` offer protocol, the hire (`rent`); the kernel/pack line (the MECHANISM is kernel substrate, the class a row names is `trade-shopkeeping`'s) + `lint:counters`
  - [corpo.md](./docs/subsystems/corpo.md) — the mark substrate: Corpo/Brand data Ideas, CorpoCatalogue, BrandedMixin resolve-on-read
  - [cleanliness.md](./docs/subsystems/cleanliness.md) — dirt as STATE (`SoilableMixin`: deposits by site × kind over `DirtKind` rows, set stains, the wash and the clean tiers from the process record), the body's hygiene, the wash chemistry (cleansers named by their material), places (the floor, the heap, the midden, the flue), the people paid for it (laundress, attendant, doorman), how a player KNOWS (`look`, `smell`, `analyze cleanliness`)
  - [textiles.md](./docs/subsystems/textiles.md) — cloth and what it is FOR: purpose is which channel a garment intercepts, the covering ladder + derived `clo`, fit as two numbers and a stamp, the subtractive dye stack + fade, the soiling seam; the three-trade chain
  - [banking.md](./docs/subsystems/banking.md) — two-tier money, the conservation chokepoint, custodial banks, settle/credential, coinage, Terms, quotas
  - [attendant.md](./docs/subsystems/attendant.md) — storefront attention: queue + lease on AttendantMixin, AttendanceEngagement, idle-eviction sweep
  - [employment.md](./docs/subsystems/employment.md) — the Business Idea, positions/roster/shifts/wages/tips; what a SEAT grants as data on the seat (`fulfills`/`purchases`, read off the shift — the maker marker retired); derived openings, the closed hiring vocabulary, the derived help-wanted sign, `apply` + `clock on/off`; the CALL (`call: regulars | rota`, `callFor` over capability → your regular → the freest → rotation) and the roster tick that relocates and covers
  - [books.md](./docs/subsystems/books.md) — the real-money books: the beancount journal, its generated export, the month rule, the `books` skill; Fund's bar reads them
  - [contract.md](./docs/subsystems/contract.md) — the work-contract (gig) substrate: clauses over verifiable conditions, escrow, the board, the custodian rule
  - [credit.md](./docs/subsystems/credit.md) — money that is owed: the three-rung ladder (terms → inventory finance → working capital) gated on the borrower's own ledger, the reserve's window and the two rules, the Arrival Note, rates as the lender's posted Terms, default revealed-not-scheduled and cured by trading, and the estate — dormant · escheated · reclaimed
  - [collections.md](./docs/subsystems/collections.md) — canonical surfaces for collection-shaped mixins, naming axes
  - [hot-reload.md](./docs/subsystems/hot-reload.md) — HotReloadApi state machine, clone integration, controller dispatch
  - [live-ops.md](./docs/subsystems/live-ops.md) — the box follows master: the version (read from the checkout), the `update_events` ledger, `reboot` (countdown, zero, the box's stop, the maintenance page), `update`, `MasterFollower` + `DeployNeed`'s table (bounded dependent reload, merges in order, holds, rollback, memory), deleted-vs-kept, the client's reboot mode, the kill switch
  - [content-packs.md](./docs/subsystems/content-packs.md) — versioned content packages: ⭐ the layout (`content/` rows · `documents/` `<name>.<kind>.yaml` · `source/` code; the folder is the address, the name says the kind, `grounds:` in the manifest names any other ground; a misfiled file stops its pack), the reconcile installer, the contribution kinds and their policies, `sourcePack` stamps, the manifest's `requires` (groups + title claims) / `boot` / `maintainers`, the boot union, `SAXONBERG_PACKS`, the **capability rung** (a pack ships `source/`; the class-source table, `resolveClassFile`, the server's `exports` map as the pack import profile, the deployment manifest, the rung check), the shipped packs (the platform is pack zero; arcana, trade-distilling and trade-hospitality the capability packs; trade-shopkeeping the first carved OUT of the kernel; distribution the decoupler; the metal chain's trade-mining/trade-fuel/trade-smelting over rejection, a venue pack with no code at all — and trade-forestry, whose pack-owned LOCATION class that venue's rows name, so a second wood is rows; tpa the teleport network's works behind the kernel's `TravelNode` shape; brains in packs; the stub trades)
  - [race.md](./docs/subsystems/race.md) — Material substrate (capabilities named for the physics, a tree of material classes, `lint:material-classes`), Clade scope (the tree by `parent`), BodyPlan, Species decomposed the same way (capabilities · classes · `lint:species-classes`, `isPerson`), the rung a creature is named to, OrganismMixin, animacy gating
  - [vitals.md](./docs/subsystems/vitals.md) — body-state substrate: the Agent/Creature/Character split, VitalsMixin, BodyPlan anatomy, death seams
  - [harm.md](./docs/subsystems/harm.md) — the injury driver: `ConditionApi.inflict`, five trauma behaviors, reconcile-on-read wounds, the medic vertical
  - [blood.md](./docs/subsystems/blood.md) — the blood loop: ABO type seeded on identity, the drawn unit's payload + freshness, the durative `bleed`/`transfuse` engaged acts and the `marrow` reserve, the transfusion-reaction condition, the operation catalogue + `Prescription` slip
  - [sleep.md](./docs/subsystems/sleep.md) — asleep as a state of consciousness (the body taken, the mind's tuners open, what wakes you by your kind's depth), sleep pressure on its own clock (`SleepRegulationMixin`) for every body whose species sleeps, a kind's habit on its species row, an animal's rule vs a person's `fends`, logout as a night with a floor, a dropped connection held two hours
  - [mind.md](./docs/subsystems/mind.md) — equanimity, one meter on every mind (`EquanimityMixin`): what frightens (sized by surprise), what slows and restores it, the felt word, the break, the readers (a fight's edge, composure in the Reeve Line's slope, mana, the long act's stretch), one meter per person across bodies
  - [mortality.md](./docs/subsystems/mortality.md) — the dying arc: the rescuable `dying` clock (which does NOT freeze on linkdead), the single `ConditionApi.die` transition, the corpse as a forensic body on the **Thing** branch, the shade (`undead`, `requiresEmbodied`), `reembody` + the `passage` floor
  - [butchery.md](./docs/subsystems/butchery.md) — breaking a carcass down: ⭐⭐ a muscle's `work` → connective tissue → cooking method (collagen gelatinizes only under long moist heat, so a shoulder braises and a loin sears — derivable without a table), tissue mass as a **share** of the whole body so one plan serves a canary and an ox, cuts that CLAIM muscles, the tool gate on depth and the hand on joint-vs-trim, and `lint:anatomy`
  - [materials-response.md](./docs/subsystems/materials-response.md) — `response = f(mechanism, material, construction)`: Channel vocab, resist/deliver grids, emergent layered armor
  - [combat.md](./docs/subsystems/combat.md) — the fight: sessions, poise, gambits, terms, narration; multi-party CombatGraph; feint + fog; weapon playstyle; the gym
  - [ranged.md](./docs/subsystems/ranged.md) — the `close·reach·near·far` band ladder, the arena cap from real room extent, aim×answer placement, the Delivery Profile, `energySource` readiness, splash-as-relationship + its consent gate, `throw`
  - [combat-hooks.md](./docs/subsystems/combat-hooks.md) — wizard-facing combat extension grammar: three `@hook` surfaces, the augment carrier, the influence bridge, species vocabulary
  - [electricity.md](./docs/subsystems/electricity.md) — the shock channel + conduction spread: the Ohm's-law core, the ElectricityApi walk, SustainedShock, FloodedCell
  - [energy.md](./docs/subsystems/energy.md) — the `/system/energy` power economy, both epochs: lamp-oil street lighting, and the electric grid as a utility — sources over the kernel `PowerSource` protocol, feeders under a city's extent, draw and dispatch with a moving rate, shedding by consent then by the utility's order, own sources and backups, the meter and its mirror (`power`, the utility's app, over the `MeterKeeper` seam), and the midnight bill that posts only across a pen
  - [maturation.md](./docs/subsystems/maturation.md) — the durative transform: MaturingMixin on the VESSEL, maturation-profile documents `BulkableApi` stands at boot, the grade/mark/strain transfer seam, cultures + the lees split, the cellar CO₂, the cellars brain, the work boards; zero new verbs
  - [mold.md](./docs/subsystems/mold.md) — the container decides the SHAPE of what sets in it: `MoldMixin` and the set site (a mold keeps the solid in its own form, any other vessel drops the material's cast), three consumers — the cheese hoop (drains), the ingot mold and the ice pan (freeze)
  - [fractionation.md](./docs/subsystems/fractionation.md) — ⭐ the sibling of maturation, driven by the VOLUME DRAWN rather than the clock: FractionSchedule rows (ordered spans, each with a character, a grade band, a toxin dose and an `aromaticCarry`), FractionatingMixin's four policy-seam overrides, the blurred optimistic read (*the nose hears what it wants to hear*), and the cut as the skill
  - [fire.md](./docs/subsystems/fire.md) — combustion + high heat: the heat channel, FireApi/Combustible, the ignition balance, phase change, furnaces, Hearthworks
  - [ceramics.md](./docs/subsystems/ceramics.md) — clay, the brickmaker and the potter: ⭐ firing is ONE rule (a material's kinetics on its own heat trajectory, no recipe), clay's year (won, weathered, tempered), the potter's hand (`shape`/`carve`/`fit`/`impress`), the clamp and the kiln, the maker's mark as the viewer knows it; `trade-ceramics` at `/trade/ceramics`
  - [faces.md](./docs/subsystems/faces.md) — a good has an outside and a vessel an inside, and a face carries coats: the glaze fired by heat-work, the lead leach by the contents' pH, the weeping jar that cools its water
  - [painting.md](./docs/subsystems/painting.md) — a building's outside and the coat that weathers: the landing (where a structure meets the weather), `Building` vs `Structure` (a ship's hull, a bare peak), every outside weathering on the exposure rule (`Faced.reconcileWeather`) and a building's fabric as its `Durable` condition, paint as binder + pigments, `paint`, the glued joint, lead · oily rags · turpentine, the colorman and the house painter
  - [glass.md](./docs/subsystems/glass.md) — the glass trade: ⭐ color is a GRADE not a choice (iron → tint by Beer–Lambert, derived never stored; cullet one-way-toward-green); the four kernel seams (`Color` on `Light`, the firing carries its charge, the meltable-non-metal salvage, light-strike on spoilage); the hot-work window (`dip`/`shape`/`reheat`/`crack` on a cooling gather) + the cold bench (`scribe`/`snap`/`groze`/`flatten`/`glaze`); the first authored `Window` rows a pane glazes; `trade-glass` at `/trade/glass`, a second glasshouse is rows
  - [rubber.md](./docs/subsystems/rubber.md) — the `trade-rubber` pack and the first technology: latex from Hevea under glass and wet-milled dandelion, caprock sulfur, the cure as DATA on the feedstock (`Crosslinking`: sulfur × heat × time → under-cured · cured · ebonite · burnt, no knowledge gate), `fire … for`, the mold decides the shape, the four corrections (wet conducts, the outer layer sheds rain, packing wears by material, acid names `once-living`), stretch, and the rubber works
  - [potash.md](./docs/subsystems/potash.md) — the ashery: ash with a strength (`alkaliShare`), brash, the hopper's derived lye and the egg, the iron pot on silk's plateau (cast at saturation), pearl ash by `calcine`, slaking and caustic lye, the ash round; ⭐ whose it is — the communal oven (a liquid carries its owner; untitled contents are the maker's)
  - [cordage.md](./docs/subsystems/cordage.md) — one rope, whose use is where its ends are tied (`Line`/`Rope`/`RopeEnd`; a hose is the other `Line`): `tie`/`untie`/`tug`/`splice`/`coil`/`cut … at`, knots as `Joint` rows dressed by `ropework`, the rope at a drop + the belay, tar as a coat, `trade-cordage`'s `twist` (a craft, real time, a crew at the wheel) and the Wharfside ropewalk
  - [magic.md](./docs/subsystems/magic.md) — effect substrate + casting: Effect-iff-gated-Api, the grid as Disciplines, CasterMixin faculty, suppression, the Practicum
  - [magic-items.md](./docs/subsystems/magic-items.md) — using a thing as a way to act: the EffectContext split (origin/actor/source), Arcane grid footprint, the three item classes + `S* = inflow/d` charge economy denominated in **τ**, `ManaPowered` as ChargedMixin's second consumer (the wall socket), BUC + the `canAfflict` veto, derived appearance + descriptor banks, the fade/defective-copy memory loop, census-gated distribution
  - [combat-formations.md](./docs/subsystems/combat-formations.md) — party-strategy policies over the threat graph: presets, three hooks, coup governance, the command Discipline
  - [party.md](./docs/subsystems/party.md) — the Party Idea + PartyRecord mirror, the fourth GroupProvider, the `sideOf`/`areAllied` combat seam, the `party` verb
  - [reserve.md](./docs/subsystems/reserve.md) — the generalized Reserve capacity axis, ReservedMixin, biological reserves
  - [encumbrance.md](./docs/subsystems/encumbrance.md) — the carry-weight gauge: LoadBearing derived burden, the consequence ladder, the haulage draft term
  - [exertion.md](./docs/subsystems/exertion.md) — what working does to a body: ONE `exert({durationS, powerW})` event from the scheduler / the traverse / the exchange; the five slow stocks (`lean` · `protein` · `wind` · `vitamin-c` · `alcohol-tolerance`); ⭐ reach as a body read, never a number (the run that breaks, the climb's rest, `lift`); every limit SOFT — work never collapses a body; the mirror (`look`'s body line); the `BODY` shelf row + the `self.body` cue; the `gym` archetype + `LoadDevice`
  - [metabolism.md](./docs/subsystems/metabolism.md) — the intake/chemistry driver: digestion buffer, reconcile-on-read, condition cascades, meal chemistry, toxins
  - [sanitation.md](./docs/subsystems/sanitation.md) — the body's output: the fill and the urge in words (`EliminationMixin`), `relieve` (one decision on the body), sinks over the `WasteSink` protocol (a premises cites its drain; the reclaimer, the outfall), the water closet that wears in its valve, the stall and the drop-in door, the amenity answer, norms + `leftBy` + the commons beats and tropes, Stew's `tidies` and the cleaner seat, lost and found
  - [husbandry.md](./docs/subsystems/husbandry.md) — the growth model: GrowingMixin reconcile-on-read (no far-past guard), min-of-four limiting factor, the pot-as-N=1-bed object shape, the houseplant
  - [smallholding.md](./docs/subsystems/smallholding.md) — ground you own: CultivableMixin (a pot is a bed with one slot), soil's own checkpoint, land use's closed six, weakest-link harvest grade, `title`, PlatBook/PlatWarren/LotGateExit, Hinkley Hills
  - [ground.md](./docs/subsystems/ground.md) — ⭐ what you are STANDING on: every Location's floor minted at `postRegister`, the five-rung material ladder, the derived ten-word kind (never authored), `noDefaultFloor` vs `onGrade` as two different questions, and the `/system/ground` pack the column + the surface character moved into
  - [footing.md](./docs/subsystems/footing.md) — a body standing on the ground: the sole it puts down, the step decided and never rolled, the one fall, what a floor does to a bare foot, a shoe or a hoof, calluses, horseshoes, and the hazards a place lists (none by default)
  - [construction.md](./docs/subsystems/construction.md) — what is over and around a place: `enclosure:`/`roof:` on the PLACE (a layer, a list outermost first, or `none`), a `Structure` that holds only membership and `levels`, ONE face rule computed as `Exposure` (top · faces · `holdsAir` · `rainReaches` · sky light by Beer–Lambert), the sun through glass as a heat term, and `lint:biome-sky` counting the places still on the legacy biome flag
  - [soil.md](./docs/subsystems/soil.md) — ground as a ledger: SoilMixin's four reserves + the sky edge, GroundCharacter (the third seeded field; character prices IMPROVEMENT, never yield), the survey ladder, tracts and the fields marked on them (`mark`), the sward, winter
  - [ranching.md](./docs/subsystems/ranching.md) — the animal economy: the herdbook as a filed record (you file, you do not hold the pen), draft/return, `flesh` as a stock, the taps, three ROLES not three classes, ⚠ breeding writes SERVED only
  - [dairying.md](./docs/subsystems/dairying.md) — milk and what you make it into before it turns: the `trade-dairying` pack (no verb, no Api) over maturation, fractionation, molds and spoilage — cream, butter, the scald, curd and whey, the wheel that ripens on a rack; the Delight's creamery and Rejection's goats
  - [taps.md](./docs/subsystems/taps.md) — ⭐⭐ taking a yield from a living thing on ITS schedule: the **feedback law** (does the act feed back on the rate — milk directly, eggs through a state the act prevents, wool/honey/sap not at all) and therefore whether there is anything to DECIDE at the act; `TapSpec` on `Species.production[]` + `TapWindowSpec` (`always · event · photoperiod · biome · weather`, `rising` splitting spring from autumn); `yieldShape` deciding whether a vessel is needed; `Tappable` as a SIBLING of `Workable`; ⛔ the standing-instruction relief was CUT in review (AC 7 unmet) → `standing-instructions-slate`
  - [apiculture.md](./docs/subsystems/apiculture.md) — bees: ⭐ the first RGO whose reservoir is somebody ELSE'S land (a colony forages a radius it does not own and leaves a fruit set behind), the colony as the animal and the queen the only individual, `ColonyMixin` wintering by its walls (`U = A/(t/k + R_films)`), swarm · abscond · starve, hefting as the read with no number in it, the sting that a veil and smoke price, crush-vs-spin as the epoch ladder
  - [forestry.md](./docs/subsystems/forestry.md) — the wood as a PLACE: ⭐ the four representations of a tree (place · slot-plant · record-rejected · prop), the `Wood` location that IS ground with a `StandMixin` cover (derive-on-read from its own soil, stamped only by the axe, read by `look` in words), `fell` and the **bole** (a trunk too heavy to lift, cross-cut a length at a time; every felled good stamped AND placed AND the feller captured), the persistable coppice `Panel` on a one-game-year rotation, the deed written by the ground, the closed wood vocabulary, daylight and no night, a second wood as rows only
  - [fishing.md](./docs/subsystems/fishing.md) — taking what a water holds: ⭐⭐ the fishery as a DERIVED record on a reach (the water pack's; capacity = Liebig habitat fit × abundance × length, only `drawn` is state, recovery by half-life), the reach reporting every parameter a tank will ever hold, the `Shore` read banded by competence, the bite as the fish's decision (one epistemic draw), the pure landing contest, ⭐ the rig as numbers on the rod coupled by the rows (present-at × where it feeds, the hook's gape, the lure worked not eaten, the keepnet a trap full of water), traps that reconcile at the haul, the fish as a `Contaminable` kept animal alive until it is not, the fisher and the fishmonger
  - [sericulture.md](./docs/subsystems/sericulture.md) — silk: the RGO whose take ends the animal — the rearing as a tray's state (degree-days off the tray's own temperature, leaf as a soft limit, seeded pébrine no sense reports), the stifle-or-lose-it deadline, `R = h²S` selection, reeling to a skein, degumming in the piece, the Hearts Delight silk house and the Wharfside reeler, a luxury priced as attended hours
  - [pets.md](./docs/subsystems/pets.md) — an animal kept for itself: `KeptAnimal` as a rung, the bond as regard × handling (*difficult, not feral*), feeding as a ladder the species declares, ⭐ the offer as a moment the animal decides (`offerRung` + `OfferEngagement`), the ask, naming as the promotion, and the residency pin — what loads a pet
  - [mining.md](./docs/subsystems/mining.md) — ground you cut: the Deposit field (seeded, never drawn), WorkingMixin's four reads, MineWarren carve/shore/promote, the damps + the canary, grade end-to-end to the smelt
  - [drilling.md](./docs/subsystems/drilling.md) — ground you SINK a hole in: ⭐⭐⭐ two factors and one channel (a trap's STRUCTURE reads with a depth-widening bracket; whether it is CHARGED has no reading anywhere, so a dry hole survives every instrument and the payroll is a BET), the crest-derived fluid leg, a bore as a POINT not a place (`GroundPointMixin`, no location-graph node), depth BANKED vs the swing ENGAGED, drilling as EMPLOYING, the append-only bore log the eye rung reads, and `separation: cuts | fractions` — you cannot distill crude and choose not to make the light ends
  - [pump.md](./docs/subsystems/pump.md) — moving a fluid UP: ⭐⭐⭐ the suction ceiling belongs to the MECHANISM (a `PumpMechanism` row that `pulls`), never the machine — `P_here/(ρ·g)` off `BiomeApi.suctionHeadFor`, so a hill or brine lifts less and a bucket has no ceiling; the `Pumpable` protocol the bellows also speaks; a pump SET IN its source (`Well` · `Wellhead` · `Conduit`); the packing as a worn part you re-pack by pulling the pump; a prime mover is a `Powered` implementer; a tap that reads its main (`suppliedBy`)
  - [spoilage.md](./docs/subsystems/spoilage.md) — food that goes off, and the food that hurts you: ⭐⭐ **spoilage is a CLOCK, contamination is an EVENT** — the microbial LOAD (`μ = μ_max · f_T · f_aw`) with FreshnessMixin on `Provision`, the bands, the kill as an Arrhenius RATE held for a recipe's `holdS`; the per-instance water state (`MoistureMixin` — `a_w = base · moisture · (1 − solute)`, hurdles that stack, drying reverses and curing does not); and the SILENT second population (`ContaminableMixin` — event-seeded, no sense reports it, its own kill curve + spore floor, `infect` vs `intoxicate`) with butchering as its one source; `lint:perishable` + `lint:pathogens`
  - [thermal.md](./docs/subsystems/thermal.md) — heat exchange: ThermalMixin Newton cooling, the thermos/campfire, ThermalRegulation; the **Coolbox** cold twin of the furnace couple (⚠ a solid melts because it is WARM — `reconcilePhase` had no ambient driver until 2026-09-28)
  - [respiration.md](./docs/subsystems/respiration.md) — air exchange + asphyxiation: the crisis engagement drain, `breathableMedia`, AirTank
  - [underwater.md](./docs/subsystems/underwater.md) — ⭐⭐ water as a STATE of any place (`WaterPlaceMixin`), the budded column of bands, crossings that cost real seconds, the medium, weight refuses only the way UP, drowning by cost, the surface hold, the `trade-diving` pack, the tide
  - [shell-workspace.md](./docs/subsystems/shell-workspace.md) — WorkspaceMixin cwd state, `workspace.tree`, read/write verb suite, SourceTreeApi
  - [shell-author.md](./docs/subsystems/shell-author.md) — AuthorMixin lifecycle + code-execution verbs, the EvalScript sandbox
  - [document-store.md](./docs/subsystems/document-store.md) — the third path-addressed tree: StoredDocument kinds (declared, not listed), DocumentApi, the parcel-title gate (`canAtPath`), the command-view code gate
  - [cms.md](./docs/subsystems/cms.md) — the REST CMS surface: unified tree over three backends, the session attribution bridge, Monaco, the save go-live split
  - [access-tokens.md](./docs/subsystems/access-tokens.md) — personal access tokens (`token issue|list|revoke`, scopes + extent, a secret shown once), the bearer second way in on REST and the socket, the agent mark on the authorship record, views that refuse agents (`agents:`), and the MCP program (`packages/mcp`)
  - [diagnostics.md](./docs/subsystems/diagnostics.md) — author diagnostics: three producers, the DiagnosticApi store, the `errors` verb + CMS pane
  - [git-workflow.md](./docs/subsystems/git-workflow.md) — the in-runtime VCS: GitApi snapshot-and-push, the same-gate security spine, the `git` verb + CMS panel
  - [studio.md](./docs/subsystems/studio.md) — the mixin-aware composition surface: describeClass/blueprints, the `@authorable` schema, the catalogue-first client
  - [perceiver.md](./docs/subsystems/perceiver.md) — PerceiverMixin (look/scry/locate), the Sensor/Visible/Perceiver split, ScryableMixin
  - [slot.md](./docs/subsystems/slot.md) — Slotted/Slottable substrate, accepts + fitsSlot, capacity, Foldable; **Attired** is the covering half split off Slotted (a rack is slotted and wears nothing) and composes on Creature
  - [embodiment.md](./docs/subsystems/embodiment.md) — Wearable/Wieldable body-side affordances, per-body-plan slotClaims, multi-slot atomicity
  - [posture.md](./docs/subsystems/posture.md) — Postured + Posed + Postures vocabulary, the posture-bearing slot
  - [conveyance.md](./docs/subsystems/conveyance.md) — Mountable/Drivable, the traverse ripple, mount/dismount, haulage (hitch/unhitch)
  - [locomotion.md](./docs/subsystems/locomotion.md) — LocomotionMode singletons, enablement mixins, per-mode controllers, the sneak/run pace modes
  - [logistics.md](./docs/subsystems/logistics.md) — goods over real ground: induced lanes, the Route/Journey, the paper, the depot, the haulage labor market, the cost surface
  - [fasttravel.md](./docs/subsystems/fasttravel.md) — the TPA teleport network, now a **utility that runs on mana**: ⭐⭐ the VERB is the kernel's and the NETWORK is the `tpa` pack's, meeting over the `TravelNode` shape (you must not need the TPA to teleport — free-in-your-extent and the anchored spell are kernel forks); FastTravelMixin nodes + `ride()`, the travel credential, the board-for-everyone, the three supplies + the arming floor + the amber band, the derived mana rate, the self-governing Authority
  - [credential.md](./docs/subsystems/credential.md) — the unified credential substrate: the wallet mixin, payment/travel/key kinds, lock/key + `presentsKey`
  - [stacks.md](./docs/subsystems/stacks.md) — fungible stacks: Stackable quantity, split/merge/applyQuantity, the MQL quantity surface
  - [response-envelope.md](./docs/subsystems/response-envelope.md) — DispatchResponseEnvelope, the `Note` union, Status auto-escalation, CommandContext
  - [activity.md](./docs/subsystems/activity.md) — the engagement framework: SchedulerApi, EngagedMixin slots, the AbortReason vocabulary
  - [behavior.md](./docs/subsystems/behavior.md) — NPC behavior: BehavedMixin data-specs, brains as modules, witness/`candidate` triggers, the ONE deliberation beat per agent + `Urgency`'s four bands × five `TaskKind`s, the NPC class
  - [npc-dialogue.md](./docs/subsystems/npc-dialogue.md) — the tree-dialogue responder: `talk`, the DialogueConversation engagement, the choice wheel, auto-introduce
  - [biome.md](./docs/subsystems/biome.md) — atmospheric substrate: Biome Idea, the outward-walking chain resolver, SkyExposed; the instrument rungs are `instrumentation.md`'s now (rows over `Tool`, not classes); ⚠ a biome loads as its place's constituent — there is no biome catalogue
  - [instrumentation.md](./docs/subsystems/instrumentation.md) — the reading ladder: ⭐⭐⭐ competence resolves DETAIL and never ACCESS; `analyze`/`measure`/`readings`/`sample`/`assay` flat over a `Reading` ROW any pack ships (`<root>/idea/reading/<channel>`), warmed by `ReadingCatalogue` (no Api); the seeded bracket, the instrument CEILING, the bench that keeps nothing of yours; ⚠ a required arg with no default fails closed and SILENT (the article defect is fixed in the binder); `analyze rooms` + `measure paint` took `survey`'s reads
  - [address.md](./docs/subsystems/address.md) — the rooted address namespace: the Locality tier, AddressableMixin, the longest-prefix resolve walk
  - [weather.md](./docs/subsystems/weather.md) — the stateless procedural weather field, pins + climate lean, wetness, puddles, storm lightning, cloud forms
  - [time.md](./docs/subsystems/time.md) — game-time: WorldClockApi, SchedulerApi, CelestialApi, the calendar; the Timekeeping display seam
  - [timepieces.md](./docs/subsystems/timepieces.md) — what tells the hour and what times a span: `Timekeeping`, the drift and the winding as two mixins, the wrist, `timer`/`stopwatch`/`alarm` from what does them, the smartwatch that reads its wearer
  - [calendar.md](./docs/subsystems/calendar.md) — the personal calendar, kept by the Calendar app on a person's line (`CalendarMixin`): entries, reminders, the `calendar` verb, medicine writing the follow-up date (`assess` never leaks it)
  - [app-settings.md](./docs/subsystems/app-settings.md) — the AppSettings singleton + key vocabulary, yaml seeding, AppApi reads, the `config` verb
  - [help.md](./docs/subsystems/help.md) — the in-game rulebook: the HelpTopic schema, the harvested catalogue, the REST help API, the `help` verb
  - [expanse.md](./docs/subsystems/expanse.md) — a region you cross by setting a course: ⭐⭐ the GRAPH is spherical (nodes are foci + a radius relative to the expanse, bands named edges drawn from them) and the CHART is lat/lon (`origin` the bridge); the voyage held by the craft as three fields, sight by curvature, seeded traffic, the Structure/Ship split, the water tier
  - [paper.md](./docs/subsystems/paper.md) — the medium: what paper adds to text in a game made of text (a thing · frozen · marked by its making · carried past the network), editions and the live screen, the sheet and the book as leaves with hands, tearing, bearer paper, the mill; printing is a placeholder (printing-slate)
  - [texts.md](./docs/subsystems/texts.md) — books: one text laid into pages for paper and phone, what a copy keeps, the reading page, the Books app, chapters that are missing or only described, and how a text tells a trope
  - [harbor.md](./docs/subsystems/harbor.md) — where ships are kept: the berth as a way named for her (`BerthExit`, the berth roll), the berth book + the harbormaster's `berth`, the hail, dues and `pay`, the bar's tidal window, the charter, the hire book
  - [ship.md](./docs/subsystems/ship.md) — a Structure that moves, is owned and can sink: kinds as one plan (`ShipWarren`), minted identity, the register + flag, owners via her company's cap table (`title transfer … shares`), the master, the gangway lock, the leak/bilge/`bail`, flooding and the wreck
  - [watershed.md](./docs/subsystems/watershed.md) — water that gets somewhere: zone elevation (and why `coords.z` is not it), the exact precipitation integral shared by soil and river, `Watercourse` (topology authored · direction derived · a compiled reachability set), flow + snowpack + derived navigability, the `Conduit` ladder (a sewer is the same object reversed) over the six-word `SupplyState`, storage as the build's one piece of state, rights (prior appropriation records · riparian derives), contamination by kind, and the three basins
  - [water-supply.md](./docs/subsystems/water-supply.md) — water that gets INTO a house and onto a field: the premises citation (fails closed), a tap implies its pipe (`PlumbedMixin`, on the room rung), chemistry and the kit, gates by an amount and the ditch's rota, soil inlets that pond and salt, wells on aquifers, sprinklers as rain in a circle
  - [river.md](./docs/subsystems/river.md) — the river as a LINE you are carried along: ⭐ only places are tracked (a reach patch is the water within hail, a moving place with a moving zone), one `Frame` protocol for chart and line, how anything moves is a trajectory, moving water is CHOSEN (`MovingWaterMixin`), small craft as things in water places (`paddle`), ships and the bar, ferries and the market boat, the water told by its character not its steps; ⭐ a mod imports only the mods it declares, the rest is a kernel protocol
  - [culture.md](./docs/subsystems/culture.md) — a people as rows: the `culture` kind (claims cited by `expresses:`, conditions in the world's vocabulary, the ethos rules), one folder per culture under `/culture` (kind dirs one folder down), names from a culture's tiered bank, the upbringing (`raiseIn`), holidays and the holiday index, the Ministry of Culture, `lint:cultures` + `lint:no-degree` (nothing shows, ranks or gates by culture)
  - [language.md](./docs/subsystems/language.md) — languages as texture, knowing yes/no (`LinguistMixin`): `say`/`whisper`/`shout --in` rendered per listener in `Scene` (words never ride a frame to a non-knower), set phrases, the aether always in the common tongue, scripts as rows (`scriptRefusalFor`)
  - [wiki.md](./docs/subsystems/wiki.md) — the community encyclopedia: typed subjects, the frozen render pipeline, the two-axis reveal model (capability DELETES / appetite TAGS) and its one gate, snippets vs components, sticky anchors, the `wiki` verb

## ⚠ Worktrees — read before committing

Four worktrees (`master`, `build-1/2/3`) share one bare repo at
`../.bare`. **They share branch refs but have separate working trees.**

> **Two worktrees on the same branch is a data-loss bug, not an
> inconvenience.** A commit from one moves the other's `HEAD` while
> leaving its files untouched; the second worktree is then a stale tree
> with a current HEAD, and `git add -A` from it records **everything it
> is missing as a deletion**. On 2026-08-02 this produced three commits
> that deleted up to 158 files each, with commit messages that said
> nothing about it.

**The rules:**

1. **Never `git add -A` / `git commit -a`.** Stage by name. This alone
   makes the failure impossible.
2. **One branch, one worktree.** Never check out a branch a sibling
   worktree already holds — `git worktree list` shows who has what.
   The `master` worktree should sit **detached** at `origin/master` when
   a build worktree is on `master`.
3. **Check before you commit:**
   `git rev-list --left-right --count origin/master...HEAD` — a non-zero
   **left** number means you are behind.

4. ⭐ **Push every turn, not every session.** *Unpushed work is the only
   kind you can lose* — 826 lines of design sat stranded in a worktree
   long enough to be swept into somebody else's `add -A`.
5. **Index files get SWEPT, not raced.** New files (a slate, a subsystem
   doc) are conflict-free by construction and safe to write from any
   worktree. **`CLAUDE.md`, `workflow.md`, `roadmap.md`,
   `slates/README.md`, `launch-worklist.md` are not** — leave the index
   line to the sweep rather than four sessions racing for it.
6. **The `master` worktree stays DETACHED and never commits.** Design
   work goes on a branch like everything else
   (`git switch -c design/<date>`) — **one extra command, and a mistake
   becomes a visible diff instead of a silent bad commit on master.**

**Orient first** — the first action of any session, before touching a
file:

```bash
./tools/wt-status
```

Which branch · does anyone else hold it · am I behind · is anything
unpushed. **Both 2026-08-02 failures were visible in this output and
nobody looked.**

7. ⭐⭐ **Reverting a wave? The baseline is the branch's own MERGE
   POINT, never `origin/master`.** `git checkout origin/master -- <file>`
   looks like a revert and is a **contamination**: master moves while you
   build (58 commits, during one review round, on 2026-10-02), so it
   pulls files from a master your branch has never merged — the
   stale-tree failure class rules 1–6 exist for, wearing a different
   hat. The safe sequence is to find the merge point, then verify
   **per file** that only the wave touched it:

   ```bash
   git log --oneline <merge-point>..HEAD -- <file>   # only the wave's commits?
   git checkout <merge-point> -- <file>
   ```

   The tell that caught it was a `git diff origin/master --stat` showing
   deletions in a directory the wave never touched.

8. **Merge on ORIGIN through the GitLab tool, never the git CLI.** A
   CLI merge performs the join in a worktree — the exact machinery
   rules 1–6 exist to keep away from — and it bypasses the MR, so the
   merge commit carries no review record and the remote never observes
   it. Merging a branch *into your own branch* to catch it up is a
   different act and is fine; landing it is the MR's job.

**Enforcement** — a tracked hook blocks all three failure modes:

```bash
git config core.hooksPath .githooks   # once per clone; config is not tracked
```

It refuses a commit when the branch is checked out in two worktrees, when
a commit deletes files while behind upstream, or when it deletes more
than ten files. Deliberate bulk deletion: `SAXONBERG_ALLOW=1 git commit`.

## Development Commands

### Package Management

```bash
pnpm install          # install all dependencies
pnpm install:all      # monorepo-specific install
```

### Development

```bash
pnpm dev              # run client and server concurrently
pnpm dev:server       # server only (cd packages/server && pnpm dev)
pnpm dev:client       # client only (cd packages/client && pnpm dev)
pnpm dev:clean        # kill every stale Saxonberg dev process, then stop
```

**Dev servers are self-cleaning.** `dev:server` and `dev:client` each run
`scripts/dev-preflight.mjs` first, which kills any stale dev process of
the same kind before claiming its port. This is not tidiness — `pnpm dev`
builds a five-deep chain (`concurrently` → `pnpm --filter` → `sh -c` →
`tsx watch` → node) and **nothing in it forwards a signal reliably**, so
killing or losing anything above `tsx watch` re-parents the supervisor to
init where it survives indefinitely, holding its port, its child and its
file watchers. Measured once: ten stacked launches, 21 orphans, the
oldest 12.3 hours, one child at 1.6 GB. The preflight cannot stop an
orphan being made; it stops orphans **accumulating**.

It never kills on the strength of a port alone — a process must also be
inside a Saxonberg checkout. A foreign holder of 2010/5173 is reported
and the launch aborts rather than starting into `EADDRINUSE`.

### Build / Test / Quality

```bash
pnpm build            # pnpm -r build
pnpm test             # all tests (Vitest) — ~15 MIN. ONE full run per build
pnpm test:near        # only the tests beside what you changed (fast loop)
pnpm test:gym         # the balance benches — NOT in `test`; own CI job
pnpm lint             # ESLint across all packages
pnpm format           # Prettier
pnpm gen:schema       # regenerate Collections / the two policy tables
                      #   from packages/server/src/schema/*.yaml
```

⚠⚠ **`pnpm test` runs at exactly TWO moments in a build cycle:**

1. **at code-complete** — alongside review, never ahead of it (the MR
   opens READY first; see [workflow.md](./docs/workflow.md) § *The
   user's time comes first*);
2. **at `/finalize`** — the pre-merge sweep.

Everything in between — every review round, every merge from master,
every restructure **however large** — is gated by `pnpm test:near` +
every touched pack's own vitest + the lint family. ⭐ The exemption that
keeps getting invented is *"but this change is big / structural / a
merge"*. **Size is not the trigger; the moment in the cycle is.** A
149-reference namespace rename is still a review-round change, and the
lints are what actually catch a namespace break — not a twenty-minute
rerun of the client suite.

⚠ **Never start it in the background "while waiting."** It cannot be
seen starting and cannot be caught every time; a background run is worse
than a foreground one, not better.

⚠⚠ **And a green run stays valid until a SOURCE file changes.** Before
starting one, check — do not assume that "about to commit" is a reason:

```bash
git status --short | grep -vE '^.. (docs/|CLAUDE\.md|.*\.md$|packages/content/)'
```

Empty means the last run still stands: cite its number and move on.
`pnpm test:near` stays reflexive — it is the full suite that is
expensive, not the habit of checking. And a narrowed run is not a full
run: never report `test:near` green as though the suite passed.

Per-package commands live in `packages/server/` and `packages/client/`
(`pnpm dev`, `pnpm build`, `pnpm test`, `pnpm clean`, `pnpm preview`).

[docs/testing.md](./docs/testing.md) — the **two tiers** (wire =
flows over the real socket, `packages/wire`, `pnpm wire`; render =
Playwright in `e2e/`) and when to write which; the boot cost; plus the
suite's cost model: `pnpm
bench` + the measurement history, the ±6% noise floor (nothing under
10% is a real win), how often to run the full suite, why `isolate:
false` stays declined, and the one rule for a new test — anything
touching the wired runtime imports `test-bootstrap`
(`pnpm lint:test-bootstrap` enforces it).

### Documentation

API reference is generated from TSDoc comments by TypeDoc. Scope is
**server-only** for now (the engine surface content authoring touches);
client + `@saxonberg/types` are platform-level and not yet wired in.

```bash
pnpm docs                # docs:server THEN docs:project
pnpm docs:server         # TypeDoc over packages/server -> HTML + JSON
pnpm docs:project        # three-tier author-surface projection over api-model.json
pnpm docs:clean          # remove generated output
```

Config lives in `packages/server/typedoc.json`. It documents
**module -> exports -> public + protected members**, excluding private,
`#`-hard-private, and `@internal`-tagged symbols. Two artifacts land in
`packages/server/docs/api/` (gitignored, regenerated on demand):

- `html/` — the browsable static site (the eventual pre-auth web view).
- `api-model.json` — the canonical machine-readable model. The in-game
  `help api` browser (`HelpController`) is scaffolded to consume this.

TypeDoc's `validation` block doubles as the doc-content audit: it warns
on undocumented exports and broken `{@link}`s. Warnings are not
build-breaking today.

### The author-surface projection (three tiers)

`pnpm docs:project` (`packages/server/scripts/project-author-surface.ts`)
reads `api-model.json` and emits `author-surface.json` — the model the
in-game `help api` browser / web view will read — partitioned into the
three tiers that realize the **`callable == visible == cared-about`**
invariant:

- **consumer** — what an author *calls*: public `static` methods of
  `*Api` classes + public instance *methods* of author-facing
  Stuff/mixin classes (fields and accessor pairs excluded — the
  inter-stuff "methods are the contract" rule as a doc filter).
- **extension** — what an author *implements* and the framework
  *invokes*: members carrying the **`@hook`** TSDoc block tag (added to
  `typedoc.json`'s `blockTags`), rendered with their override contract.
  Override hooks (`onDestruct`, `canDestruct`, `postRegister`,
  `aroundSave`/`aroundDelete`, `onLinkdead`, the Hydrator `apply<Field>`
  appliers) are public + ungated + **ungateable** (a subclass's
  `super.onDestruct()` is author code, so a framework gate would deny
  the super-chain) — so they need the human-placed `@hook` marker, not a
  policy. The `@hook` contract is authored **once** on the canonical
  declaration; the ~190 override sites are matched **by name** in the
  projection (TypeDoc's `overwrites` link carries no resolvable id), not
  re-tagged at every site.
- **internal** — `@internal` reflections (every logic singleton, every
  framework-primitive Api) — already dropped by TypeDoc
  (`excludeInternal: true`); the projection drops any stragglers.

The "types" tier is *computed*: the transitive closure of I/O types in
the consumer + extension signatures, wherever they physically live —
which is why home-finding for a type is decoupled from its
discoverability.

### The lint family

The build-time gates that keep the conventions above from being merely
written down. **Full roster + per-gate rationale:
[docs/lint-family.md](./docs/lint-family.md).**

⭐⭐ **The roster is DERIVED and runs as one gate.**

```bash
pnpm -C packages/server lint:family          # every gate, all failures
pnpm -C packages/server lint:family --list   # the roster
```

`lint:family` reads `package.json` and runs every `lint:*` script but
itself, so **adding a gate makes it run in CI, in the sweep and locally
with no list to edit.** The lint family walks every pack's
`source/` as well as the kernel tree (`scripts/pack-roots.ts` is the shared
reader): a pack namespace root resolves into that pack's `source/`, never
the kernel.

⚠ **Why derived (2026-09-03).** The enumerated lists had drifted: **25
gates existed, CI ran 19, this file documented 13, `/finalize` named
3**, and four gates this file called *"CI-gating"* — `lint:gates`,
`lint:boundary`, `lint:census`, `lint:locations` — were in no pipeline
at all. All passed when run, so nothing was broken; it was
**unenforced**, which is the same class as *gates ship broken and
silently pass*. Enumeration rotted, so enumeration was removed.

⭐ **The pattern worth copying: census, then ratchet.** The strongest
gates began as a burn-down meter and became a ratchet —
`lint:object-verbs` counted 338 Api statics whose first parameter was a
world object, the sweep drove it to 0, and the gate holds it there (each
static a mandate keeps has a line and a reason of its own). For
any antipattern worth removing: write the census, **gate today's count
as the ceiling** (it may fall, never rise), and a later refactor flips
it to zero. Step 2 is what makes stopping the growth affordable before
anyone has time to fix it.

⛔⛔ **A ceiling RISE wants a CALLER AUDIT, not a doctrine quotation.**
Name every caller of the thing and ask whether any of them is the
surface the gate protects — and then **put it where it belongs**: a
lookup on its family's **catalogue singleton** reached through the Api, a
computation about the world on a **logic singleton**, construction and
guards on the value class. ⛔⛔ **`@internal` is never the answer to a
ceiling** — tagging a static to drop it from the count is the escape the
ratchet exists to stop (235 such statics on 75 classes by 2026-12-11). Every
tagged static counts now, and a tag must say why. ⚠ A legitimacy argument is not a growth argument: *this
member is the right shape for this class* says it may EXIST, and says
nothing about whether the population may grow while the sweep runs.
⭐ And when a gate's own prose supplies the justification, **fix the
prose** — five `lint:lib-statics` rises landed on one branch out of a
sentence in its own header that turned out to be false. Worked example
and the general lesson: [lint-family.md](./docs/lint-family.md)
§ ratchet lesson 4.

⭐ **A rise is a commit of its own that quotes the owner**, and every number or
list in a gate's script is a limit unless `ceiling-rises-data.txt` names it. **A
gate that reads nothing fails.** ⭐ Before adding a member to a class, run the
**interface-shape test** (eleven methods that go together and one that does not):
[lint-family.md](./docs/lint-family.md) § The sweep-2 gates.

⚠ **CI's validate stage is behind a manual `gate` job** — the pipeline
starts blocked and lint/test/build do not run until someone clicks ▶.
That is deliberate (intermediate pushes burn no minutes) but it means
**the gates only run if somebody starts them**; enabling *Settings →
Merge requests → "Pipelines must succeed"* is what would make the
pre-merge pass actually forced.

- **Sealed-subdir isolation** (`.eslintrc.js`, `no-restricted-imports`,
  error) — only `api/<x>.ts` may import from `api/<x>/**` (`mql`, `mml`
  today). An ESLint rule, not a `lint:*` gate.

## Tech Stack

- **Server**: Node.js + Express, `ws` for WebSockets, MongoDB native
  driver, Passport (`passport-google-oauth20`), `tsx` for dev with
  watch.
- **Client**: React 18 + Vite, Zustand for state, styled-components.
- **Shared**: `@saxonberg/types` package.
- **Testing**: Vitest. Tests are colocated in `__tests__/` siblings.

## Environment Variables

Server requires `.env` in `packages/server/`:

```
MONGODB_URI=mongodb://...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_CALLBACK_URL=http://localhost:2010/auth/google/callback
SESSION_SECRET=...
```

## Ports

- Client dev server: `http://localhost:5173` (Vite default)
- Server: `http://localhost:2010`

## TypeScript Configuration

`tsconfig.base.json` — Target ES2022, Module NodeNext, strict mode,
`experimentalDecorators` + `emitDecoratorMetadata`,
`noUncheckedIndexedAccess`.

## Code Style

From `.prettierrc.js`:

- 80 character line width
- 2 spaces for indentation
- Double quotes for strings
- Semicolons required
- Trailing commas (ES5 style)
- LF line endings

From `.eslintrc.js`:

- React import not required in JSX (React 17+)
- Unused variables warning (allow `_` prefix)
- TypeScript recommended rules

## Module Scope Declares; Lifecycles Initialize

No free-standing executable statements at module scope in
`src/mud/**` — imports/exports, class/function/type declarations, and
`const`/`let` declarations (pure value construction included) only.
Initialization goes through a runtime lifecycle: capture-at-use,
`postRegister`, `BootstrapManager.installFrameworkWiring()`, or a lazy
first-use initializer. **Two sanctioned module-scope exceptions** (in the
lint allowlist): the five branch files' `Stuff._registerTopLevelBranch`,
and an `*Api` facade's trailing `SecurityApi.decorateApiClass(FooApi)`
(an Api class is a non-HMR-able interface — the module tail is its
registration). Enforced by `pnpm lint:module-scope` (CI-gating). Pattern
table: [architecture.md § Module scope declares; lifecycles
initialize](./docs/architecture.md).

## Import Statement Style

**NEVER use `.js` extensions in import statements.** TypeScript with
`NodeNext` module resolution handles extensions automatically.

```typescript
// CORRECT
import { Stuff } from '../stuff/Stuff';
import { Location } from './Location';

// WRONG
import { Stuff } from '../stuff/Stuff.js';
import { Location } from './Location.js';
```

## Module Categories — DO NOT INVENT NEW ONES

Saxonberg has a fixed taxonomy of module types. Every TypeScript file
in `packages/server/src/mud/` falls into one of these — **and so does
every file in a pack's `source/`** (`packages/content/<pack>/source/`):
the branches (`thing/`, `idea/`, `agent/`, `location/`), controllers at
`idea/cmd/<category>/`, brains at `behavior/`, **`lib/` for substrate
that is only ever inherited** (mixin factories, value objects — the
kernel's own `lib/` rule applied to a pack), tests; **no Api, no logic
singleton, no free helper functions** (a pack that needs any of those
needs a kernel MR). A pack imports the kernel **only by
package specifier** (`@saxonberg/server/mud/lib/…`, the server's
`exports` map) and writes absolute `FromModule` gates.
⭐ **Substrate goes to the KERNEL when its composers have no common pack
ancestor** — that is the test for `lib/` here versus a kernel MR, and a
third pack wanting a mixin without depending on its owner is the signal
to promote it. The headline invariant is untouched: *nothing instances
`/lib/`* is checked against **template paths** starting `/lib/`, and a
pack mixin (`/system/arcana/lib/ManaPowered`) has no template row at
all. **If a new
file you're considering doesn't fit, STOP and discuss with the user
before creating it.** The `Api` is the dev-facing surface — a thin,
typed, gated forwarding shell; protection-needing internal logic is
`Stuff`-shaped (the `platform/idea/api/<X>Logic.ts` logic singleton). Do not
create free-floating helper modules.

| Category | Where | Filename | Purpose |
|---|---|---|---|
| Stuff class | `platform/<branch>/` if **instanceable**, `lib/<subsystem>/` if **only inherited** | `PascalCase.ts` | Runtime classes extending Stuff/Idea/Thing/etc. See "Instanceable lives in obj/" below. |
| Mixin | `lib/<subsystem>/` | `PascalCase.ts` (no `Mixin` suffix) | Class-factory mixin; export `FooMixin`, marker `_mixinName = 'FooMixin'`. |
| Brain | `lib/behavior/` | lowercase `verb.ts` | Path-resolved stateless strategy module for NPC behavior. Sole export `export const brain = class {…}` (a **named class-expression** so the HMR registry retains it), statics `label`/`claims`/`requiresFree`/`act`, plus the declaration set a `candidate` spec needs (`kind`/`summary`/`discipline`/`urgency`/`interruptibleBy`). No class name, no registry; re-resolved per invocation for HMR. See [behavior.md](./docs/subsystems/behavior.md). |
| Named value-object / vocabulary / registry | `lib/<subsystem>/` (or top-level `lib/`) | `PascalCase.ts` / lowercase | A substrate primitive that isn't an instanceable Stuff but IS the module's one concept: value class (`Light`, `Quantity`), enum-like vocabulary + its validation array, or a platform registry (`lib/mixin.ts`, `lib/paths.ts`). The home that kills the `types.ts` reflex. |
| Api | `api/` | lowercase `feature.ts` | Static `FeatureApi` — a thin, typed, gated **forwarding shell**; ends with `SecurityApi.decorateApiClass(FeatureApi)`. Exports only the class + its call-shape types (nothing instanceable). |
| Api logic singleton | `platform/idea/api/` | `PascalCaseLogic.ts` | Stateless `Stuff` (`extends ApiLogic`, which extends `Idea`; no `PostRegistrationMixin`) holding a convertible Api's logic + protected internals; `@internal` on the class, methods gated `FromModule('/api/<feature>#<Feature>Api')`; HMR-able at `/platform/idea/api/<feature>`. The `FooApi` statics forward here. (`ApiLogic` is the shared base that makes every logic singleton residency-exempt — see [residency.md](./docs/subsystems/residency.md).) |
| Controller | `platform/idea/cmd/<category>/[<sub-area>/][<verb>/]` | `PascalCaseController.ts` | Command controller (MVC pair with a YAML view in the platform pack's `documents/cmd/<category>/`). A verb with 3+ controllers gets a verb folder; a category over 25 splits into sub-areas (`lint:folders`). |
| Command YAML | `packages/content/platform/documents/cmd/<category>/[<sub-area>/]` | `verb.command-view.yaml` | The view side of a command — **content** (the `command-view` document kind), not kernel source. |
| Hook | `platform/idea/hooks/` | `PascalCaseHook.ts` | PM `aroundSave` / `aroundDelete` hooks. |
| Decorator | `lib/security/` | `decorators.ts` / `PascalCase.ts` | Decorator factories (`CallSecurity`, `Unshadowable`, `Final`, `Shadowing`, `ShadowSecurity`, `RequiresActive`). A decorator is a function by nature — these files are the only home where `export function` is the *concept*, not a stray helper. |
| Law decorator | `lib/governance/` | `LawBinding.ts` | A decorator that binds code to the clause of law it enforces (`@law(LawClause.X)`, the typed `LawClause` ids beside it) — inert, imports `SecurityApi` alone, the gate notes a bound call for draw (`lint:laws`). Not a security concern, so not `lib/security/` (owner sign-off; standing W8). |

"Pure helper functions that don't need security" is NOT a reason to
dodge the Api pattern — Apis hold static utility methods perfectly
well, and the security decoration is cheap. Same for refactor splits:
extracting helpers into a new free-floating file is the same anti-
pattern as inventing one from scratch.

**The governing invariant: `callable == visible == cared-about`.** An
author can call exactly what they can see in the generated docs, and
nothing else — the call-security policy *is* the doc-visibility policy.
The author surface is three tiers: **consumer** (public Api statics +
public Stuff/mixin *methods* + the closure of their I/O types — fields
and accessor pairs excluded), **extension** (framework-invoked override
hooks, marked `@hook` because they're public-and-ungateable so the gate
can't classify them), and **internal** (`@internal`, hidden — every
logic singleton, every framework-primitive Api). See
[architecture.md § The Api ↔ logic-singleton split](./docs/architecture.md)
and [call-security.md](./docs/subsystems/call-security.md).

### Export discipline — classes & types only

The surface is **normalized**: every module exports the one concept it
defines (a class) plus the types and constants its surface speaks.
**No free-floating exported helper functions** — a would-be helper folds
into an `Api` static method, the owning class, or a value-object. Three
kinds of exported function are *recognized categories*, not loopholes:
**mixin factories** (`export function FooMixin`), **decorators**
(`lib/security/decorators.ts` + `RequiresActive.ts`), and **sealed-subdir
pipeline internals** (`api/mql/**`, `api/mml/**`). Enforced by two
ESLint rules (`no-restricted-syntax` on `api/*.ts` and `lib/**/*.ts`).

A handful of genuine **ad-hoc exceptions** exist (test-only white-box
exports; backend→mudlib DI seams). Each is marked at its site with
`eslint-disable-next-line no-restricted-syntax -- <reason>` — those
markers are the live registry; the full catalog + rationale lives in
[architecture.md § Export discipline & the sanctioned-exception
registry](./docs/architecture.md).

**Ask first before adding any new exception.** Introducing a fresh
`eslint-disable no-restricted-syntax`, or any file that doesn't fit the
[Module Categories](#module-categories--do-not-invent-new-ones) above, is
drift by definition. **STOP and get the user's explicit sign-off before
creating it** — do not add the disable / new module autonomously. The
lint failing on a new exported helper is the intended tripwire that
forces this conversation; the answer is almost always "fold it in," not
"add an exception." Once approved, record it in the registry with its
reason.

## File Naming Conventions

- **Mixin files**: `Propertied.ts`, `Detailed.ts`, `Visible.ts` (NO
  `Mixin` suffix in the filename). The exported function is still
  named `PropertiedMixin()`. The internal class name marker is still
  `_mixinName = 'PropertiedMixin'`. Test files match:
  `Propertied.test.ts`.
- **Mixin placement**: Mixins live in the `lib/<subsystem>/` folder
  that owns the concern they model. **DO NOT create a `lib/mixins/`
  folder** — "mixin" is an implementation technique, not a subsystem.
  If a new mixin doesn't fit an existing subsystem, propose a new
  subsystem folder for it. Shared mixin infrastructure (types, name
  registry) lives in `lib/mixin.ts`.
- **Class files**: match the class name (`Avatar.ts`, `Player.ts`,
  `Thing.ts`, `Location.ts`).
- **Api files**: lowercase with `.ts` (`stuff.ts`, `player.ts`,
  `mixin.ts`, `containment.ts`, `message.ts`).
- **Command YAML views**: engine verbs in the **platform content pack**,
  `packages/content/platform/documents/cmd/<category>/`, lowercase
  (`perception/look.command-view.yaml`) — served store-first by
  `CommandApi`; **domain-local verbs** (a verb that only exists where a locality's content is) in
  `world/<sphere>/<locality>/cmd/` with their controllers in the sibling
  `world/<sphere>/<locality>/idea/cmd/` (the University Avenue `blow`/
  `tally` bundle and the Duncan Hall `provision`/
  `unprovision`/`remodel` bundle are the exemplars — see
  [command-spec.md](./docs/subsystems/command-spec.md)). The platform
  pack's `documents/cmd/` and `mud/platform/idea/cmd/` are the **core** trees —
  nothing content-specific belongs there; a verb that hardcodes one piece of content lives at that
  content's own address, its controller template a row of the same pack
  (`content/…/idea/cmd/<Name>Controller.yaml`). A spec's
  `controller:` value is a **path**, resolved by one rule (no domain
  special-case): absolute (`/platform/idea/cmd/<cat>/<Name>Controller`) or
  relative-to-the-spec (`../command/<Name>Controller`); a
  `commandContributions` entry references a domain view by its `domain/`-
  prefixed key (`world/<sphere>/<locality>/cmd/<verb>.yaml`, no leading
  slash). Content commands are **afforded by content** (the owning
  NPC/fixture's `commandContributions`), never by a core mixin. Categories:
  perception, social, movement, posture, inventory, boundary, bulk, shell,
  author, system, charactergen, crafting, banking, governance, civics
  (the FICTION's governments — `government`; the meta `committee` verb
  stays under `system`, the jargon standard's layer split; so does
  `testharness`, test-world scaffolding withheld everywhere else — see
  [testing.md § The soak lane](./docs/testing.md)), stream, tpa,
  medical, combat, magic (`cast`/`spells` — the casting core; arcana's
  `recite`), work (the labor market — `job` with `post`/`claim`/`fulfill`/
  `apply`/`quit`/…; `charter`), employment (`clock`/`tip`/`collect`),
  banking (`bank`, `wallet`, `pay`, and `house` with
  `appoint`/`dismiss`/`draw`/`par`/`stock`/…), retail
  (`buy`/`sell`/`rent`/`menu`/`order`, `shelf consign|reclaim`,
  `rack check|reclaim`), harbor (the transport pack's `berth`), device
  ("operating a built object or mechanism" —
  `wind`/`adjust`/`switch`/`fold`/`unfold`/`disarm`/`pump`/`bail`/`damper`/`rake` — one bucket over any lift source, the drilling pack's view retired; `lock`/`unlock`
  stay under `boundary`), mining (the metal chain's cutting acts —
  `hew`/`drift`/`sink`/`raise`/`shore`/`stake`; `drive` is the
  vehicle's), fuel (`char`), smelting
  (`smelt`), forestry (`fell` — a standard or a planted tree; a bole is `cut`;
  the coppice cut is the platform's `harvest` told its tool by the
  plant), ground and custody (platform), energy, and one category per
  trade pack (`farming`, `fishing`, `sericulture`, `glass`, …). ⭐ **Every view states its `category:`,
  equal to its directory, and `help` lists by it** (`lint:command-views`).
  The concealment build added `search` (perception),
  `sneak`/`run` (movement), and `disarm` (device); parcel and ship-share
  transfers are `title transfer` (civics). ⭐⭐ **One view, one word**
  (controllers-are-io, 2026-11): a view names exactly one verb, and the
  only other words are removable default player aliases on the view
  (`defaultAliases:` — `l`, `i`, `h`, `?`, `'`; `lint:one-word`); every synonym word
  (`examine`, `pick`, `grind`, `melt`, `hurl`, …) was deleted, and an
  institution transaction is a subcommand of its noun (`house appoint`,
  `job apply`, `shelf consign`, `title transfer`). The ladder's first
  rung is still **unify behind an interface** — a trade does not get a
  second verb because one of its inputs has no dial or needs warming
  up. ⛔ `tailor` was reverted outright rather
  than aliased: it belonged to a discipline whose own design had already
  decided the question. ⭐ **A verb lives with the pack whose content
  affords it**: platform keeps the verbs any trade's instrument confers
  (`pour`/`stir`/`knead`/`heat`/`dry`/`paste`/`repair`/`salvage`/`wash`/`dip`) and
  `retail/menu`+`order`, and `do` (shell) runs a script you `def`ined; a trade's own steps ship in its capability pack
  (`trade-hospitality`: `muddle`/`strain`/`garnish`/`mix`/`serve`;
  `trade-cooking`: `cook`/`plate`/`cure`/`smoke`/`butcher`; `trade-dairying`: `churn`; `trade-drilling`: `spud`/`bore`;
  `trade-smithing`:
  `forge`/`hammer`/`quench`/`sharpen`; `trade-mining`:
  `hew`/`drift`/`sink`/`raise`/`shore`/`stake`; `trade-fuel`:
  `char`; `trade-smelting`: `smelt`; `trade-forestry`: `fell`;
  `trade-tanning`: `tan`) under `documents/cmd/` +
  `source/idea/cmd/`. The libations build added `wash`/`muddle`
  (crafting), `job quit` (work), `house par`/`house stock` (banking) and
  `watch … on <screen>` (stream). The controller-liquidity build added
  `paste` (crafting), `rake` (device), `outfit` (inventory),
  `fight assess` (combat), `client-layout`/`client-card`/`client-shelf`/
  `client-style` (shell), `stream-rotation` (stream; folded into `rodney
  pin|skip|unpin` by stream arrival), `churn`, `spud`, and the
  `rooms`/`paint` readings (`analyze rooms`, `measure paint`); it retired
  `survey`, `equip set`, `char <n>` (`damper`) and `heat <pot>` (`put <pot> on
  <hearth>`). ⚠ The metal chain's acts are a `mining`
  CATEGORY of their own, and its survey channels are `Reading` ROWS the
  trade ships (`measure strike`/`dip`, `analyze ground`) — the platform's
  `measure`/`analyze` are flat verbs over a channel any pack can add, so
  a trade adds a reading with no platform file changed and no new verb.
  See [instrumentation.md](./docs/subsystems/instrumentation.md).
- **Command controllers**: in `mud/platform/idea/cmd/<category>/`, e.g.
  `perception/LookController.ts`, `movement/GoController.ts` (content
  controllers live under `world/<sphere>/<locality>/idea/cmd/`, above).
- **Backing-class path mirrors template path** (convention, not
  enforced). A Stuff's source file should sit at the path that mirrors
  its clone-namespace template path, so you can find one from the other
  by path alone. The two call-security identities are now the **same
  `/`-absolute, mud-rooted shape** — a **module-id** (code provenance,
  `resolveModuleId`: `/platform/idea/cmd/governance/OfficeListController`) and a
  **template path** (clone lineage, `getTemplatePath`:
  `/platform/idea/cmd/governance/OfficeListController`). They're told apart by
  *which policy reads which* (`FromModule` → module-id, `FromTemplate` →
  template path), NOT by string shape — so for a controller/singleton
  whose source mirrors its template, both are literally the same string,
  and `FromModule('/platform/…')` alone gates a cloned instance (it matches by
  class provenance). Holds today for content classes, singletons
  (`platform/idea/registry/OfficeRegistry.ts` → `/platform/idea/registry/OfficeRegistry`), and controllers.
  **The one deliberate exception is the `*Logic` singletons**: the
  template is named for the feature while the class is named for the
  logic — `platform/idea/api/PartyLogic.ts` registers at `/platform/idea/api/party` (same
  directory, different leaf; module-id `/platform/idea/api/PartyLogic` ≠ template
  `/platform/idea/api/party`). New code should follow the mirror unless it's an
  Api/logic singleton.

## Instanceable Lives in `platform/<branch>/`; `lib/` Is Substrate Only

The governing rule for where a Stuff class goes, on **both** axes —
where the `.ts` file sits, and where its templates live:

> **`/platform/<branch>/` holds anything instanceable** — anything a
> template's `class:` resolves to, *including* classes that are further
> specialized — where `<branch>` is the Stuff branch the class descends
> from: `thing` · `idea` · `agent` · `location` (`shadow` has no
> instanceable class). **`/lib/` holds substrate that is only ever
> inherited**: abstract roots, mixins, value objects, and framework
> attachments. Template rows follow the same pattern under a ROOT the
> pack decides: the platform pack's rows at `/platform/<branch>/…`,
> every other pack's at `/stuff/<branch>/…` (the commons), an industry's
> at `/trade/<industry>/<branch>/…`, a pack of goods' at `/goods/<pack>/<branch>/…`, and a **system**'s at
> `/system/<system>/<branch>/…`. A controller is an `Idea` at
> `<root>/idea/cmd/<category>/<Name>Controller`; its view is the document
> at `<root>/cmd/<category>/<verb>` (a `cmd` dir is views unless its
> parent is `idea`).

The invariant, and it is literal: **nothing instances `/lib/`.** No
template's `class:` may name a `/lib/` module, and no template path may
start `/lib/`. Enforced by `pnpm lint:instanceable`, not by convention.

⭐ **A capability pack has a `lib/` of its own, under its root** —
`/system/arcana/lib/ManaPowered`, `/trade/mining/lib/Working` — holding
the same thing the kernel's does and nothing else: substrate that is
only ever inherited. It does not start `/lib/`, so the headline
invariant never fires; `classFileOf` resolves it by longest prefix like
any other pack path. The ban on a pack `lib/` was lifted by the TPA
reform (P2a) because it made a pack-owned mixin **unrepresentable** — a
mixin is not instanceable, so no branch folder is honest for it, and
promoting it to the kernel is wrong for substrate only that pack
composes. **Still the kernel's, always:** an Api, a logic singleton, a
free helper function.

### ⭐ The seven namespace axes — which root a pack takes

Every top-level root answers exactly one question, and a pack's root is
decided by which question it answers:

| axis | root | what it holds |
|---|---|---|
| the engine itself | `/platform` | the kernel's own classes + rows |
| **what is there** | `/nature` | living things, materials nobody has to make, air and weather, smells |
| the commons | `/stuff` | what belongs to no pack: the reference world's rivers, lanes and ships |
| **where** | `/world/<place>` | localities and their rooms |
| **who makes · who owns** | `/trade/<industry>` · `/corpo/<firm>` · `/guild/<name>` · `/religion/<name>` | industries, firms, guilds and faiths |
| **what you get** | `/goods/<pack>` | goods and their recipes, with the small class a row may need (`cuisine`, `arms`, `clothing`, `furniture`, `tools`, `tableware`): it depends on the trades, never a trade on it. A substance has one owner, the pack whose process makes or grows it; goods made of it are anybody's |
| **how the world works** | **`/system/<system>`** | a named system other packs' content sits on |
| what is written down | `/home` `/studio` `/wiki` `/compact` `/blueprints` `/expression` `/morality` `/culture` | document trees; **no classes** |

⭐ **The test for `/system/`** is that *a system is true whether or not
anyone is participating in it*. A trade is practiced by somebody and can
be quit; a place can be walked to; a thing can be picked up. But rivers
flow with nobody employed by them, magic obeys its laws with nobody
casting, and tenure exists with nobody renting. Members today:
`/system/arcana` · `/system/residence` · `/system/water`.

⚠ **A system's classes are the pack's; its instances are the realm's.**
`/system/water/idea/Watercourse` is the mechanism and belongs to the
water pack; `/stuff/idea/Watercourse/kestrel` is a river in somebody's
world and belongs to the commons, where the realm's own pack can edit
it. Same split as `Locality` and `Government`.

A capability pack **must** hold a namespace root of its own — this is
structural, not stylistic: `classFileOf` resolves a class path into the
owning pack's `source/` by longest prefix, so a class at `/stuff/idea/X`
would resolve to the **kernel** tree instead.

Inheritance alone does NOT pull a class into `lib/` — `platform/thing/Furniture →
platform/thing/FoldingFurniture` is ordinary OO and correct. Only classes that are
*never* instanced belong in `lib/`.

**When a substrate class is also cloned generically, split it.** The
abstract base stays in `lib/`; a thin concrete subclass in `platform/`
absorbs the clones, and templates name that. Seventeen exist. **Thirteen
deliberately share their base's name** (the import aliases it as
`<Name>Base`; the module registry keys on class identity, not name):
`platform/thing/Thing`, `platform/thing/Good`, `platform/thing/Vessel`,
`platform/idea/modalities/Modality`,
`platform/place/Location`,
`platform/place/Locale`, `platform/idea/Exit`,
`platform/idea/material/Material`, `platform/idea/Biome`,
`platform/idea/Structure`, `platform/idea/Building`, `platform/thing/Firebox`
(a fire in a box; `lib/fire/Hob` is the second rung `Oven` and `Hearth` sit on),
`platform/thing/Boundary`
(a way's curtain or grating; `Door` and `Window` extend it) (`Ship` extends the
`lib/structure/Structure` base directly). **Four are
real renames because they are real concepts**: ⭐ `platform/thing/Corpse`
(← `Creature`), which is also the one twin that changed BRANCH — a corpse
has lost its agency and never gets it back, so it is Matter, not an Agent
(2026-10-05); ⭐ `platform/agent/Extra` + `platform/agent/Cast`,
where the concrete twin **split into two things** — `lib/npc/NPC`'s two
identity rungs, a role and a person (`platform/agent/NPC` retired; see
[docs/subsystems/identity.md](./docs/subsystems/identity.md)); and
⭐ `platform/agent/PrimaryAvatar` (← abstract `lib/character/Avatar`),
the body of record among three named bodies — the root keeps `Avatar`
because the identity namespace `/platform/agent/Avatar/<playerId>` is
the FAMILY's (see
[docs/subsystems/connection.md](./docs/subsystems/connection.md)).
⭐ Sharing the name is the DEFAULT — a twin that renames is claiming to
be a different thing, and had better be one.
`platform/thing/Thing` was called `Prop` until 2026-09-03, which named
nothing (there is no prop concept anywhere in the tree) and read as
"generic object nobody cares about" — so nobody defended it, and a
spoilage gauge got hung on it to serve four rows that belonged on
`Provision`.

⭐⭐ **A class name that is an ADJECTIVE is the same mistake.** Every
`-able`/`-ible` name in the kernel is a mixin, except `Workable`, which
is an interface — so the suffix *means* mixin-or-interface and a class
wearing one reads as a category error. The base-class narrowing shipped
`Movable` and `Animate` for one build each before this was noticed, and
`Movable` was also FALSE: it composed nothing that makes a thing
movable (`fixedInPlace` is `Containable`'s, on the parent), and `Chair`
(now `Furniture`) and `Fitting` are both fixed-in-place `Movable`s. They are
`Good` and `Actor` now. ⭐ **Name a class for what it IS, and check the
prose you already wrote** — every docstring about that rung said *"a
good"* and none said *"a movable"*. Two prefixes name a variant:
`Singleton<Base>` is a one-instance variant cited by its path, and
`Kept<Base>` is one that also keeps its contents across a restart
(`KeptGardenBed`, `KeptRearingTray`; see templates.md).

**Placement within `platform/<branch>/`:** flat at `platform/<branch>/<Name>.ts` by default. A
`platform/<branch>/<cluster>/` directory only where 3+ cohesive classes land together
— today `equipment/`, `modalities/`, `location/`, `species/`, `magic/`, `zone/`, the `/platform/idea` role folders (`registry/`, `catalogue/`, `source/`, `warden/`, `standings/`),
`corpo/`, `persistence/`, `sandbox/`, `material/`, plus the pre-existing
`instrument/`. ⚠ **No cluster is load-bearing — `material/` included.**
Materials load per row by their doors (a holder's constituent field, an
act's `ensure`, a restoring setter's `ensureCited` — never at boot); the
roster's readers are async `MaterialApi.all()` / `findByTag()`, which
select by **template-path infix** (`/idea/material/`, every root's
subtree) and keep a row whose **`class` extends `Material` wherever it
lives** — *never an allowlist of roots*, which is exactly how a pack's
`/system/arcana/idea/material/PotionMaterial` qualifies. **The kernel
directory is NOT the filter.**

Lowercase content-tree roots under `/stuff/<branch>/` (`gear/`,
`exits/`, `material/`, `biome/`) are template namespaces whose backing
classes live elsewhere — that is fine and pre-existing.

**Two named `lib/` residents that are instanced but never stamped**
— `SandboxCrossingExit`, `LightningStrike` — stay (`BoundaryAnchor` retired
with the boundary build).
The test is *does an instance carry a template-path stamp*, not *is it
ever `new`'d*. `Shadow` stays for a different reason: it is a framework
attachment, riding any Stuff, never template-backed. ⚠ `ExitableVessel`
was *"deferred until a consumer needs a concrete class"* — the coach is
that consumer and has been since the transport pack shipped; it is a
`lib/` resident with a row-bearing subclass now, not a deferral.
⭐ `lib/stuff/Holder` and `lib/creature/Actor` are the two rungs the
base-class narrowing added with NO twin, deliberately: nothing should
clone a bare holder or a bare acting body, and `lint:instanceable`
invariant 1 holds by construction.

⛔ **`hydratorClass:` is RETIRED (2026-10-01).** It had ONE value across
1,528 rows for the project's life, no row ever used the opt-out, and
forgetting it **silently discarded the row's whole `data:` block.** A row
with `data:` now gets its data, automatically, via the `TemplateApplier`;
`lint:instanceable` invariant 13 refuses the key. See
[templates.md](./docs/subsystems/templates.md).

## Member Privacy: `#` vs TypeScript Modifiers

Two privacy mechanisms with different threat-model semantics. They
are NOT interchangeable.

- **TypeScript modifiers** (`private`, `protected`, `public`) —
  compile-time only. The fields are public properties at runtime:
  reachable via bracket access, reflection, `JSON.stringify`, Proxy
  traps, subclasses that override-and-super.
- **ECMAScript hard-private** (`#name`) — runtime-enforced. Cannot be
  reached by bracket access, reflection, Proxy traps, subclasses, or
  replaced prototype methods. Lexically bound to the class body.

Convention is **layer-based**:

- **Mediator/trusted-surface code** — `packages/server/src/backend/`
  and `packages/server/src/mud/api/` — defaults to `#`. These layers
  mediate access for everything else and benefit from the stronger
  runtime guarantee. `#` ensures internal slots are invisible to a
  wrapping Proxy.
- **Domain code** — `packages/server/src/mud/lib/`, `mud/platform/` —
  defaults to TypeScript modifiers. Persistent fields
  must be public for the `Hydrator` to reflect into. Use `protected`
  for subclass extension points (`prepareDestroy()`-style hooks),
  `private` for class-internal helpers and caches.

**Special cases** where `#` is appropriate inside `lib/` or `platform/`:

1. A reentry guard or invariant-critical flag where a malicious
   subclass overriding a method could corrupt state.
2. An internal slot that must be deliberately shielded from the
   Proxy-based permissions framework.
3. A field whose only legitimate access is the class itself and where
   forcing tests to use a deliberate observation seam is the desired
   outcome.

Caches, helpers, and ordinary internal state do NOT qualify. When
introducing `#` in domain code, leave a one-line comment explaining
which case applies.

**Hard constraints**: two things rule out `#` regardless of which
layer the file lives in:

1. **Persistent fields** — the `Hydrator` reflects into them by name,
   and `#` slots aren't reachable from outside the class body. Use
   public (or TypeScript `private` if the persistence layer were
   refactored to use a friend-class hatch, which it isn't today).
2. **Mixin instance state on Stuff hosts** — every Stuff is wrapped
   in the call-security `Proxy`, and instance method dispatch goes
   through `method.apply(proxy, args)`. Inside the method, `this` is
   the proxy. `#`-private slots live on the raw target only, so any
   `this.#foo` access from a method called through the proxy throws
   `Cannot read private member from an object whose class did not
   declare it`. Use TypeScript `private` (with a `_` prefix when the
   field is part of a sealed-mutation surface a sibling Api needs to
   reach via cast). The seal comes from `@Final @Unshadowable` on
   the methods that own the field, NOT from `#`.

   **Static fields on Api classes are fine with `#`** — Api methods
   are static, so there's no instance proxy receiver in play.

The "domain code defaults to TypeScript modifiers" rule is a
consequence of (2) — even if `#` were tempting for a mixin's
internal cache, the proxy makes it unworkable.

## Inter-Stuff Contract: Methods Only

Privacy modifiers say what the *compiler* enforces. The **inter-stuff
contract** says what *external code* may use. The two are related but
not the same — even `public` fields are off-limits when the reader is
another `Stuff`.

The rule:

- **Methods are the contract surface between Stuff objects.** Other
  Stuff reads and writes via `obj.getFoo()` / `obj.setFoo(x)`, never
  `obj.foo`.
- **Fields and accessor pairs are host-internal.** Internal class
  code touches `this._foo` (or `this.foo` if the accessor lives on
  the same name) directly — that's not the contract.
- **Hydrator is the framework carve-out.** It reflects into persistent
  fields by name to populate them from storage. Nothing else
  outside the host's class body does the same.

### Why methods

The shadow framework dispatches **methods only**. Reading `obj.foo`
where `foo` is a field bypasses the proxy entirely; reading an
accessor pair runs the security gate but never finds a shadow because
accessors are filtered out of the intercept set; setters have no
proxy trap at all. Buffs, polymorph effects, hood/disguise shadows,
audit interceptors — none of them see field-shaped access. Methods
are the only stable extension point.

The corollary: when an invariant has to fire on every write, the
accessor pair (`get foo()` / `set foo()`) is still the right tool —
it's just not external surface. The public `setFoo()` method
delegates to the accessor; outside callers never see the accessor
form.

### What this means in practice

| Sense | Inside the class body | Other Stuff |
|---|---|---|
| Read | `this._foo` (or `this.foo` if accessor-shaped) | `other.getFoo()` |
| Write | `this._foo = v` (or `this.foo = v` to fire the accessor) | `other.setFoo(v)` |
| Persistence (Hydrator) | n/a | `instance['foo'] = stored` (framework carve-out) |

Test code is treated like other Stuff: tests that need to inspect
internals should reach for the host's public method surface, not
field/accessor access. When a test genuinely needs raw state, the
seam is `Stuff.RAW_TARGET` plus a comment explaining why.

For mixins that own collections (a `Set`, a keyed `Map`, an ordered
list), the canonical method surface — `addX` / `removeX` / `hasX` /
`getXs` and the variations — is documented in
[collections.md](./docs/subsystems/collections.md). Pick the shape
that fits the underlying storage and stick to its surface.

This is a graduated rule. The current codebase still has `obj.field`-
style call sites; migration is mechanical and lands as a separate
sweep. New code goes on the new pattern.

## Go Through the API Layer

Several recurring rules collapse into one principle: **never call into
internal mechanism directly when an Api method exists for the same
job**. The Api layer threads through the security gate; direct calls
bypass it.

The complement (the 2026-07 antipattern sweep): an Api method exists to
**orchestrate** — movement, lifecycle, cross-object dispatch. A read or
mutation that belongs to ONE object lives on that object, and other
Stuff call it directly with their own local `MixinApi.isX` narrowing
(`container.getContents()`, `victim.afflict(...)`, `organism.isAlive()`).
Don't add a thin Api wrapper around a single object method, and don't
gate an object mutator `ApiOnly` when a **participant contract** says who
the legitimate caller actually is (`FromClass`/`FromMixin` + relational
`where` — see call-security.md § Participant contracts). But the
`XApi`↔`XLogic` split is **mandatory** and separate from all of this: the
Api is the non-HMR interface, the logic singleton at `/platform/idea/api/<x>` is
the hot-reload boundary — never collapse it (deleting empty *surface
predicates* is a method-level cut, never a tier-level one). Common
orchestration cases: 

| Don't | Do |
|---|---|
| `obj.destroy()` | `StuffApi.destruct(obj)` |
| `new SomeStuff()` | `await StuffApi.create(() => new SomeStuff())` or `await StuffApi.clone(path)` |
| `item.setContainer(c); c.addContainable(item)` | `ContainmentApi.move(item, c)` |
| `ContainmentApi.move(item, room); item._setPlacement(desk, 'on')` (manual placement) | `ContainmentApi.move(item, desk[, 'on'])` — the ONE movement primitive: a placing destination resolves its environment, runs `canPlace`, moves, stamps the pair and restamps a Thermal item; custody and a fresh good's title are DERIVED in it (no `place`, no `land`, no hand-called `followCustody`). The other layer is `MobileMixin`'s `traverse`. `_setPlacement` is `FromContainmentApi`-gated. See [spatial.md](./docs/subsystems/spatial.md). |
| `ContainmentApi.looseContents(items)` | `container.getLooseContents(items?)` — it reads one container's own list, so it is a method. ⭐ And MQL may not own it: [architecture.md § MQL is a VIEW over the model](./docs/architecture.md) — anything expressible in MQL must also be expressible by function call. |
| `typeof obj.getContents === 'function'` | `MixinApi.isContainer(obj)` (narrow) or `MixinApi.hasMixin(ctor, Mixins.Container)` (introspect) |
| `obj.fullName ?? obj.name ?? 'something'` | `obj.getPresentation()` |
| `creature.move(loc)` (raw containment) | `LocomotionApi.go(body, exit, mode?)` — ⭐ THE ACT, a body crossing under its own power: every gate (the exit's `canTraverse` is async and reads whatever moves) → the mover's `beforeTraverse` (flee) → the mount's own act for a rider → engagement + exertion → the place left's `canExit` → the bare crossing; `mode` defaults to the body's own. It RETURNS a `TraversalGuard` (never throws a refusal). A body something ELSE moves through a way (a rider, the bum-rush, the water) is the bare crossing `mobile.traverse(exit, mode?, { cause, by } \| { silent })` — the way's say, the far side's, the move and its lines, nothing about who acts (#375). See [antipatterns.md § Movement Hierarchy](./docs/antipatterns.md). |
| `LocomotionApi.canTraverseExit(…)` then `engageAround(actor, mode, exit, () => …)` from a caller | `LocomotionApi.go(actor, exit, mode)` alone — the act gates and engages ITSELF; a caller that pre-gates or wraps it doubles the work and makes a rider exert. A controller picks the exit and mode and renders the guard. `mobile.traverse` is the bare crossing the act ends in, never the act. |
| `resolveSetting(actor, 'movement.defaultMode') ?? 'walk'` | `LocomotionApi.defaultModeFor(actor)` — three-tier chain: explicit setting → bodyplan default → universe 'walk' (the raw resolveSetting skips the bodyplan layer for NPCs) |
| `avatar.questStarted = true` (direct field assignment for dynamic state) | `avatar.setProp(Property.of<boolean>('quest_started'), true)` (PropertiedMixin). ⚠ A prop is for a slot whose **key is computed at runtime** (`circleProp(corpoKey)`, `Property.of(eventName)` — the only two production call sites). Anything **authored in YAML** or **narrowed on** is a mixin field, because the Hydrator reflects into fields and `MixinApi.isX` threads the type. ⚠⚠ **Money is neither** — it lives in `bank_ledger` behind the sealed `postTransaction` chokepoint. |
| `(stuff as unknown as { templatePath? }).templatePath` | `stuff.getTemplatePath()` (runtime stamp). For `Template` docs use `template.path` — the two are distinct. |
| `person.getTemplatePath()` as a durable PERSON key (an account owner, a contract party, a grant subject) | `person.getIdentityPath()`. ⚠⚠ **Every player Avatar shares one `templatePath`** — D17 stamps lineage and identity separately, so keying on lineage collapses every player into one. It cost a SHARED BANK ACCOUNT and a dead labor market, invisibly to the suite. `getIdentityPath()` falls back to `getTemplatePath()` for anything with no minted identity, so it is safe everywhere. See [antipatterns.md § Keying a PERSON on `getTemplatePath()`](./docs/antipatterns.md). |
| `(stuff as { templatePath? }).templatePath = path` | `stuff.setTemplatePath(path)` (ApiOnly-gated, re-keys `byTemplatePath`). The slot is hard-private (`#templatePath`); bracket-writes are runtime no-ops. Clone-pipeline pre-register stamps use the caller-allowlisted `Stuff._stampTemplatePath` seam. |
| `(stuff as { zone? }).zone = z` | `stuff.setZone(z)` (gated by `FromSpatialZone` — only `SpatialZone` subclasses may call). Slot is hard-private (`#zone`); bracket-writes are runtime no-ops. Clone-pipeline pre-register stamps use the caller-allowlisted `Stuff._stampZone` seam. |
| `other.foo` / `other.foo = x` from another Stuff | `other.getFoo()` / `other.setFoo(x)` — see "Inter-Stuff Contract" above |
| `return { success: false, summary: 'foo' }` — or a wording `switch`, or a bespoke `XRefused` class — from a controller | `if (!answer.ok) return this.refuse(context, answer);` — the object answers `{ ok: false, reason, facts }` (or throws `Refusal` from `lib/errors.ts`) and the reason's ROW (`<root>/reasons/<code>.yaml`) words it at emit; controllers return `void`. See [response-envelope.md § `refused`](./docs/subsystems/response-envelope.md). |
| `new CommandContext({ ... })` / `createCommandContext({ ... })` | `CommandApi.createCommandContext({ ... })` — tests + dispatcher use the same factory; the constructor + accumulator state are not external surface |
| `door.setIsOpen(true)` / `door.getIsOpen()` | `door.setOpen(true)` / `door.isOpen()` — boolean fields use the noun form on field/setter/YAML, predicate form on the getter |
| `ZoneApi.resolveZoneField(zone, 'foo')` | `zone.lookupField<T>('foo')` — the inheritance walk is an instance method on Zone so subclasses can override `lookupAncestorField` for barrier behavior |
| `setInterval(fn, ms)` / `setTimeout(fn, ms)` from domain or Api code | `ScheduleApi.recurring(ms, fn, opts?)` / `ScheduleApi.schedule(ms, fn, opts?)` — wraps the callback in `ExecutionContextApi.runRoot` so composed frames have a well-defined Root + propagated `causingCommandId` attribution; returns a `ScheduleHandle` cancellable via `ScheduleApi.cancel(handle)`. Bare Node timers skip the execution-context layer and leak raw handles. |
| Raw hydration or a bespoke snapshot to persist a live host's runtime state | `PersistableApi.capture(host)` / `PersistableApi.materialize(host)` — the universal self-persistence spine. A host composes `PersistableMixin` (singleton, keyed by `templatePath`); capture/restore is per-mixin-composed and routed through call-security as the owning principal, into `holder_snapshots`. `Avatar.save()` → `capture`, `Avatar.restore()` → `materialize`. `restoreFromTemplate` is NOT this — it re-hydrates a live clone from an edited *template* (CMS/Pack content go-live); `snapshotToTemplate` was retired. See [persistence.md](./docs/subsystems/persistence.md). |
| Authoring `container:` on a row so every clone lands somewhere (retired 2026-10-15) | Stuff clones into null and is placed by itself or its creator: a place's `props:`/`cast:`, a TPA console's `seatIn:`, a producer stock's `stockLines`, or the verb that minted it. `clone` places post-clone (`--into` → `--here` → self-placement → giver fallback). `lint:instanceable` refuses `container:`. See [spatial.md](./docs/subsystems/spatial.md). |
| `await GroupApi.isMember(playerId, ref)` inside a controller to gate a staff verb | `await AccessApi.can(giver, action, resource)` — resolves title via `ParcelApi.ownerOf` (parcel registry, longest-prefix) then dispatches on owner kind (group / player / organization); untitled → `null` → **denied**. See [access.md](./docs/subsystems/access.md) + [parcel.md](./docs/subsystems/parcel.md). |
| Hard-coded "is this player an admin?" check | `await AccessApi.can(giver, action, resource)` (resource-targeted), or `AccessApi.canMutateZone(giver, zone)` for Zone-Template targets, `AccessApi.canAtPath(giver, action, path)` for the path-addressed trees, `AccessApi.heldExtents(giver)` for a within-your-extent listing (there is no author tier), `AccessApi.isWizard(giver)` is the orthogonal axis for **authoring TypeScript only** — asked solely by `AccessApi.sourceWriteRefusal` (a code-file write) and `eval`; a new `isWizard` check anywhere else is wrong by shape (`lint:wizard-axis`; see [access.md](./docs/subsystems/access.md)), `AccessApi.isArchwizard(giver)` for the wizard-conferral axis. |
| Reaching `AccessRegistry` directly via `StuffApi.findByTemplatePath('/platform/idea/registry/AccessRegistry')` and calling its methods | `AccessApi` — the Registry's public methods carry `@CallSecurity(FromModule('/api/access#AccessApi'))` and throw on any other caller. The facade is the only legitimate path. |
| A walk of every loaded thing, every kept entry or a whole tracker to answer a narrow question | A tracker declared by the class that answers it, read through `TrackedApi` — see [tracked-collections.md](./docs/subsystems/tracked-collections.md). Enforced by `pnpm lint:set-scans`. |
| A queue of a logic's own to order writes to one record, or a bare read → await → `save()` | `row.amend((fresh) => …)` / `row.inTurn(…)` for a row; `DocumentApi.keptTurns(kind).run(path, …)` for a saved document. Enforced by `pnpm lint:turns`. |
| A catalogue's whole cache handed to `GrammarApi.nameAmong` | A `NameIndex` (`lib/collections/`) the catalogue keeps, which hands the rule only what a name could mean |
| `static collectionName = 'users'` (or a module constant holding the literal) | `static collectionName = Collections.Users` — a literal names a collection the vocabulary cannot see, so it gets no schema doc, no index, no sandbox policy and no help topic, silently. Enforced by `pnpm lint:schema`; `__tests__` fixtures are the one exemption. |
| `import { readFileSync } from 'fs'` (or `path`/`url`/`yaml`/`../backend/…`) anywhere in the mudlib | Only `api/**` + `platform/idea/api/**` import outside `src/mud/`. To load an authored data file: `SourceTreeApi.readYamlResource(import.meta.url, '…/file.yaml')` (`import.meta.url` is a language construct, not an import). Also `readResource` / `readJsonResource` / `listResource` (a directory of authored files) / `parseYaml` / `toMudPath` / `resolveFrom`. Enforced by `pnpm lint:imports`. |

Full list with examples: [docs/antipatterns.md](./docs/antipatterns.md).

Some specific reminders worth keeping in front of mind:

- **Destroy via `StuffApi.destruct(obj)`** — never override `destroy()`.
  Use the `onDestruct()` witness for cleanup, `canDestruct()` to veto.
  Enforced at runtime by
  `@CallSecurity(SecurityPolicies.ApiOnly)` + `@Final` + `@Unshadowable`
  on `Stuff.destroy()`. `Stuff.onDestruct()` ships a no-op terminal
  so subclasses can `super.onDestruct()` without ceremony — see
  [antipatterns.md § Cast-Chain to `super`](./docs/antipatterns.md).
- **`ContainmentApi.move()`** takes typed `Stuff & Containable` /
  `Stuff & Container` parameters and returns `void`. Programmatic
  contract violations throw; there are no boolean success flags.
  YAML-level validators handle user-input failures separately.
- **Per-field invariants belong on setters**, not in `normalize()`-style
  post-hydrate hooks. The **`TemplateApplier`**'s phase-1 dispatch prefers
  a `set<Field>` method and falls back to bracket-assign through any
  accessor pair on the prototype; instruction fields use the
  `apply<Field>` phase-2 dispatch, and `seed`-marked fields phase 3.
  Cross-field invariants go in the host's own `onCreate` — see
  [templates.md § Where a cross-field rule goes](./docs/subsystems/templates.md#where-a-cross-field-rule-goes).
- **`Mixins` registry constants** in `lib/mixin.ts` — use
  `Mixins.X` instead of string literals when calling
  `MixinApi.hasMixin()`.

## Authentication Flow (Brief)

Google OAuth2 via Passport. Sequence: `/auth/google` → Google →
`/auth/google/callback` → the passport verify (`Backend`) →
`Application.findOrCreateUserFromProvider` (creates/updates
`User` + its `account_links` row — one record for every outside account; characters are minted at enroll — identity path `/platform/agent/Avatar/<playerId>` with NO per-player template row, snapshot-backed via the persistence spine)
→ session cookie → client redirected with `auth=success`. WebSocket
upgrade reuses the express-session middleware.

Full connection lifecycle (login flow, character selection,
multiplexing, disconnect): see
[docs/subsystems/state-model.md](./docs/subsystems/state-model.md) and
[docs/subsystems/lifecycle.md](./docs/subsystems/lifecycle.md).

## CORS / WebSocket Auth

- `Backend` configures CORS for the client origin in dev.
- WebSocket upgrade runs the same session middleware as HTTP. Validates
  `request.session.passport.user.id`; rejects unauthenticated
  connections immediately.

## MongoDB Collections

**Every collection has one authored doc at
`packages/server/src/schema/<collection>.yaml`** — what it is for, what
is true of every row, why each index exists, the class that writes it,
and the subsystem doc that owns the concept. 43 files, one per
collection. Read the one you need; `ls packages/server/src/schema/` is
the index, and `Collections.ts` carries every summary line.

⭐ **Decided by this build (2026-08-31): the 28-line orientation list
that used to live here is gone, not grown to match.** It covered 28 of 48
and was therefore already misleading by omission; every collection now
has a full description in its own file, a summary line on its
`Collections` enum member, and a help topic (`help bank_ledger`). A
partial list in the file that is always in context is the worst place
for it.

The three machine-readable tables — `Collections`, `COLLECTION_POLICIES`,
`RESET_DISPOSITIONS` — are **generated** from those docs by
`pnpm gen:schema` and carry a do-not-edit banner. Indexes are loaded from
them at boot. `pnpm lint:schema` gates that the docs, the generated
tables, the record classes and the subsystem docs all agree.

See [persistence.md § Collections](./docs/subsystems/persistence.md).

## Session Notes for Claude

- This is a TypeScript-strict codebase. `noUncheckedIndexedAccess` is
  on. Don't reach for `any` without justification.
- Use `MixinApi.isX(obj)` type predicates when narrowing — they thread
  the mixin's public interface into TypeScript's control-flow narrowing.
- Tests live next to the source under `__tests__/`. Vitest.
- New Apis end with `SecurityApi.decorateApiClass(XApi)`. The four
  bootstrap-special Apis (`ExecutionContextApi`, `ModuleApi`,
  `SecurityApi`, `ProxyApi`) deliberately don't self-decorate — see
  [docs/subsystems/call-security.md](./docs/subsystems/call-security.md).
- **A row or document sits in its family's folder, 25 files at most** (`lint:folders`; templates.md).
- **A content row states only what is its own**: extend a kind, never
  copy a neighbor row's lines, and choose the per-individual fields (name,
  species, words, dossier — for a thing, what it measures, is made of,
  holds and costs) for each one. A value every row of a class states is the
  class's property initializer. `lint:row-repeats` enforces it;
  the rule is [templates.md § A row states only what is its
  own](./docs/subsystems/templates.md), and the bar's staff rows are the
  reference.
- The `Mixins` constants object is the single source of truth for
  **kernel** mixin names. Add new kernel mixins there — `lint:mixin-names`
  refuses one that is missing. ⚠ A **capability pack's** mixin does NOT
  go there and cannot: the const is kernel source. Since the 2026-09-14
  federation a pack's `static _mixinName` is registered at pack discovery
  and is nameable by `requires:` like any other; the pack owns its name
  constant and its `static _mixinRefusal`. See
  [mixins.md](./docs/subsystems/mixins.md).
