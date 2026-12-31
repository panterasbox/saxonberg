/**
 * Shared infrastructure for the mixin suite.
 *
 * Scope: things genuinely global to the suite as a whole — the base
 * constructor type and the registry of mixin names. Individual mixin
 * interfaces (Named, Container, Visible, etc.) live with their mixin
 * module, not here.
 */

/**
 * Mixin constructor type.
 * A mixin is a function that takes a base class and returns an extended class.
 * Supports both concrete and abstract constructors.
 */
// `any[]` constructor args are intrinsic to the TS mixin pattern: a
// mixin extends an arbitrary base and forwards `super(...args)`, which
// `unknown[]`/`never[]` can't type. This is the canonical exception
// (see the TypeScript handbook's mixin section), so it's the one place
// the rule is deliberately suppressed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type MixinConstructor<T = object> = (new (...args: any[]) => T) | (abstract new (...args: any[]) => T);

/**
 * ⭐ The constraint for a mixin that NESTS another mixin call — `class
 * SoilableMixin extends WashableMixin(Base)` — or that `override`s a member
 * its base declares. One construct signature (the handbook's mixin
 * constraint), not {@link MixinConstructor}'s union: when the outer `TBase` is the union,
 * TypeScript drops the inner mixin's members from the class and refuses
 * every `override` ("does not extend another class") — the W7c Creature
 * chain collapsed on it. ⚠ Its base must be a concrete class (every host
 * of these is). ⚠ `super` is then typed as the
 * constraint: a member only a deeper base has is reached through
 * `Base.prototype` (controller-liquidity W7, build).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type NestingConstructor<T = object> = new (...args: any[]) => T;

/**
 * What ONE field declares about itself.
 *
 * `static fieldMeta` inverts the old arrangement. Field metadata used to
 * live in four parallel statics — `persistentFields`, `fieldMarshallers`,
 * `instructionFields`, `stackIdentityFields` — each keyed by field name,
 * so answering "what is true of this field?" meant consulting four
 * places and adding a fifth concern meant adding a fifth static. Here
 * each field is a key and everything about it is its value.
 *
 * Declared per class body and collected up the prototype chain by
 * {@link MixinApi.getAllFieldMeta}, own-property only, concrete class
 * first. **The merge is PROPERTY-level, not field-level**: a subclass
 * declaring `{ marshaller }` for a field its base declares
 * `{ persistent: true }` for gets both. Field-level shadowing would
 * silently drop the base's declaration — `Weapon`/`Tangible` `mass` is
 * the live case, and it would have stopped persisting.
 *
 * Lives here rather than in `api/` so 200+ `lib/` mixins can annotate a
 * static without importing out of the Api tier.
 */
export interface FieldMetaEntry {
  /** Round-trips through persistence. Was `static persistentFields`. */
  persistent?: true;
  /**
   * TemplatePath of the Marshaller that converts this field to and from
   * stored form. Was `static fieldMarshallers`.
   */
  marshaller?: string;
  /**
   * Applied by an `apply<Field>` method at hydrate Phase 2 rather than
   * assigned. Was `static instructionFields`.
   */
  instruction?: true;
  /**
   * ⭐ **The instruction fields this one is applied AFTER** at Phase 2,
   * when the row authors them. Phase 2 otherwise runs in the chain's
   * field order, which no author can see. `props:` names `costume`: a
   * person is dressed before it is handed what it carries, so a prop
   * routes into the satchel it wears (size and carrying, finalize run 16).
   */
  appliedAfter?: readonly string[];
  /**
   * Participates in stack stack identity — two stacks merge only when
   * every such field is equal. Was `static stackIdentityFields`.
   */
  stackIdentity?: true;

  /**
   * ⭐ **Seeded once, at mint, by a `seed<Field>` method** — the template
   * applier's third phase. The row authors a *history* (a prologue, a
   * disposition set, a renown claim) and the applier hands it to the
   * owner, which writes it into the ledger that owns the truth.
   *
   * A seed field is **also** a property field when it declares
   * {@link persistent}: phase 1 still puts the authored value on the
   * instance (so `getRenownClaims()` et al. can read it back), and
   * `seed: true` adds phase 3 on top. It does not replace phase 1.
   *
   * ⚠ Phase 3 runs at **mint only** — never at go-live, never at
   * restore. Re-seeding a live object would double its history. A
   * re-clone after a destruct IS a new mint, so idempotence against the
   * ledger's own contents stays the applier's job: only the ledger knows
   * the history is already there.
   *
   * A seed key with no `seed<Field>` method throws, naming the field —
   * the same rule {@link instruction} has, for the same reason.
   */
  seed?: true;

  /**
   * ⭐ **Phase 3 runs at mint even when the row states nothing** (species
   * W4): `seed<Field>` is called with the host's own value of the field
   * (its class initializer). For a seed whose history is partly what the
   * host IS rather than only what its row says — a person's people's
   * temperament rides `dispositions` this way, so every NPC person gets
   * its seed whether or not the row authors a dossier. Requires `seed`.
   */
  seedWhenAbsent?: true;

  /**
   * ⭐⭐ **Applied when the instance is MINTED, never pushed by go-live.**
   *
   * The hazard this names is value-bearing authored state. A row authors
   * `quantity: 1` on a coin; the authored number is the right starting
   * point for a newly-minted stack and is **catastrophically wrong** for
   * a live one, because a CMS save or a `pack sync` re-applies every
   * authored field to every live instance at that path — which would
   * reset every coin stack in the world to one. Money has a conservation
   * chokepoint precisely so that nothing mints or burns outside the
   * ledger, and go-live hydration was a hole straight through it.
   *
   * Declared by the field's OWNER (`Stackable.quantity`), not per row:
   * the hazard is a property of the field wherever it is authored — a
   * scrip's quantity, a crate of limes' — and a row-level switch would
   * have to be remembered on every row that authors a stack.
   *
   * ⚠ Restore is NOT go-live: `PersistableApi.materialize` replays a
   * record of what this instance actually had, so it applies birth-only
   * fields like any other. Only the authored push skips them.
   */
  birthOnly?: true;

  /**
   * **How this field merges when a template row `extends` another.**
   *
   * Declared by the field's OWNER, which is the whole point: a pack's
   * field (`routes`) and every `Biome` field state their own rule with
   * no edit to `Template`, which holds no list of field names.
   *
   * - `replace` (the default) — the child's value wins whole; absent
   *   falls through to the parent's. A stated `null` IS null.
   * - `by-key` — an object merged key by key, the child winning per
   *   key. `Detailed.details`.
   * - `by-entry` — a list merged by ENTRY IDENTITY (`as`, else
   *   `template`, else the bare string): the parent's entries in order,
   *   one the child names substituted in place, the child's new keys
   *   appended. The four designation lists.
   *   ⭐⭐ Entry identity is the PRECONDITION for this rule, not a
   *   nicety — append and replace are each right about half the time
   *   and the wrong one fails silently (a doubled jacket, a missing
   *   pair of shoes).
   * - `never` — the parent's value is not copied at all; only what the
   *   child states. `exits` (neighbours are not inherited) and every
   *   `Biome` field (biome resolves per READ by its own walk, so a
   *   clone-time merge would put the value on the child and make
   *   `trace atmosphere` name the wrong ancestor).
   */
  inherit?: 'replace' | 'by-key' | 'by-entry' | 'never';

  /**
   * For a `by-entry` list of OBJECTS: the property that names an entry's
   * identity when it states no `as`. Default `template`, which is the
   * four designation lists' key; `behaviors` declares `brain`. Declared
   * by the field's owner, like `inherit` itself.
   *
   * ⭐ A child's entry `{ remove: <key>, why: <text> }` drops the
   * inherited entry with that key (templates.md § Inheritance).
   */
  entryKey?: string;

  /**
   * **Axis 1** — what this field points at when it points at other
   * Stuff.
   *
   * `instance` stores a live ref ("this particular object") and is never
   * persistable, because `stuffId` does not survive a reboot.
   *
   * `identity:*` stores a templatePath, is persistable, and re-resolves
   * on read, so it cannot dangle. ⭐⭐ Since the scan sweep (2026-10-14)
   * an identity ref must say WHICH KIND it is, because the kind decides
   * when the target loads — and loading by reference, never by search or
   * boot, is the rule:
   *
   * - `identity:constituent` — what the holder is MADE OF (its material,
   *   biome, species). Loaded WITH the holder: the applier awaits
   *   `StuffApi.ensureConstituent` for every path before phase 1 sets
   *   the field, on mint, go-live and restore, because questions about
   *   the holder are answered synchronously. Must be `persistent`.
   * - `identity:relation` — something the holder POINTS AT (a treasury,
   *   an organization, its premises). Nothing loads at hydration; the act
   *   that follows it resolves it then, with `StuffApi.singleton`.
   * - `identity:kind` — a path to a row that is not a singleton (what a
   *   harvest yields). Nothing loads; minting from it is an act.
   * - `identity:provenance` — a historical claim (`sampledAt`). Never
   *   resolved; the census does not require the row to exist.
   *
   * Bare `identity` is refused by `lint:field-meta`.
   *
   * The discriminator is **the holder's meaning, not a property of the
   * target** — "the room I am in" is an instance ref even though rooms
   * have unique paths. That is why it is declared and not inferred.
   */
  ref?:
    | 'instance'
    | 'identity:constituent'
    | 'identity:relation'
    | 'identity:kind'
    | 'identity:provenance';
  /**
   * **Axis 2** — what happens to the target when this holder destructs.
   * Instance refs only; an identity ref re-resolves and cannot dangle.
   *
   * Read-side self-heal is the DEFAULT for every single instance ref, so
   * this names only the *destruct-side* rule: `weak` means "none",
   * `symmetric` clears the named {@link inverse} on the other side, and
   * `owned` destructs the target.
   *
   * `owned` is the dangerous one — it means "this has no existence
   * without me", NOT "I hold it". `Container.contents` looks exactly
   * like the shipped `owned` exemplars and must never be declared one.
   */
  lifetime?: 'weak' | 'symmetric' | 'owned';
  /** The reciprocal field on the other side. Required for `symmetric`. */
  inverse?: string;

  /**
   * ⛔ **No row may state this field.** The applier refuses a row that does, at
   * the mint and at go-live, and says so to the row's author; a record coming
   * back keeps what it was. For a value the engine stamps that NAMES
   * somebody — who left the glass a stranger was cut on — which an author
   * could otherwise write against anyone.
   */
  neverAuthored?: true;

  /** Author-editable in the Studio. Was the `@authorable` TSDoc tag. */
  authorable?: true;
  /** Studio picker type for an authorable ref. Was `@authorable ref:<T>`. */
  authorPicker?: string;
  /**
   * ⭐ **This field is a game-time instant** (game seconds) — the stamp a
   * derive-on-read clock reconciles from, a birth, a deadline, a wake
   * (cast-in-winter D7). `'s'`: out of the story is out of time, so when
   * the thing comes back the move shifts this field by the time it spent
   * away — a place's too: a place never leaves the story, so it never
   * shifts. `false`: NOT a game-time instant at all (a real-time stamp, a
   * record's history, a field that only ends in `At`), and the entry says
   * why. `lint:clock-fields` asks every persistent stamp-named field on a
   * thing to say which.
   */
  clock?: 's' | false;

  /**
   * Engine-written rather than author-editable. Was `@runtimeState`.
   * A **subset** of `persistent`, not a contradiction with it.
   */
  runtimeState?: true;

  /**
   * **Reveal level of this field's VALUE wherever it surfaces.**
   *
   * A derived panel emits live field values, and some of those are
   * spoilers — a species' resistances, a hazard's trigger, a creature's
   * weakness. Authored prose carries page defaults and inline tags;
   * derived fields carry nothing, so without this a composition panel
   * is a hole straight through the reveal model.
   *
   * ⭐ **Declared on the field, not in the component**, because the
   * same field is a spoiler *wherever* it surfaces — a wiki panel, the
   * Studio, help, a future codex. A policy table owned by the wiki
   * would be wrong the moment anything else rendered the same value.
   *
   * ⚠ **Absent means level 0 — OPEN.** This is a reveal system
   * defaulting to reveal, so the reasoning is worth stating: the
   * alternative empties every panel until several hundred mundane
   * fields are tagged, and trains authors to tag reflexively rather
   * than thoughtfully.
   *
   * ⭐ **The line the sweep settled on: collapse what the WORLD
   * measures; never collapse what the PLAYER operates.** A material's
   * density, a biome's temperature, a species' natural attacks, a
   * recipe's inputs, a condition's cure — all level 1, because a
   * reader may want to meet those in play and can open any of them in
   * one click. A locomotion mode's speed and a combat formation's
   * roles stay open: those are the player's own controls, and hiding
   * how your own legs work teaches nothing.
   *
   * (This note used to say "density and hardness are not spoilers".
   * They are now level 1 — a deliberate reversal, not drift. What
   * makes it coherent is the **reader rung**: level 1 is collapsed by
   * default rather than forbidden, so tagging a measurement costs a
   * reader one click instead of locking them out. Before that rung
   * existed, level 1 meant "no ordinary player, ever", and under those
   * semantics the old advice was right.)
   *
   * The cost is real and is not being papered over — a newly-added
   * spoilery field is visible until somebody tags it. It is covered
   * the way the sandbox boundary exemptions are: **by enumeration, not
   * inference.** A snapshot test lists every field a panel can surface
   * with its level, so introducing a spoiler without a tag shows up as
   * a diff in review rather than as a leak in production.
   */
  spoiler?: 0 | 1 | 2 | 3;

  /**
   * **Reveal level of this field's NAME** — the level at which a
   * reader learns the field *exists at all*. Defaults to
   * {@link spoiler}, which is the whole-row behaviour: on a creature
   * whose `fireVulnerability` is a spoiler, knowing it HAS one is most
   * of the information, so name and value hide together.
   *
   * ⭐ Declare it lower than `spoiler` where **the existence is schema
   * and only the measurement is content**. "This material has a
   * density" is not a secret — it is what `help` and the generated API
   * docs publish. `750 kg/m³` is the thing worth working for. So
   * `Material`'s measured properties carry `spoilerName: 0` beside
   * `spoiler: 1`, and a reader sees the property list with the numbers
   * collapsed rather than a table of blanks.
   *
   * ⚠ Splitting them is **opting into a redaction marker**, which the
   * reveal model refuses everywhere else. That is coherent only
   * because the marker reveals nothing here: the name was already
   * public. Do not split a field whose existence is the reveal — the
   * empty cell would announce exactly what the level was protecting.
   */
  spoilerName?: 0 | 1 | 2 | 3;
}

/** One class body's field declarations, keyed by instance field name. */
export type FieldMeta = Record<string, FieldMetaEntry>;

/**
 * Mixin name constants.
 * Use these constants instead of string literals when checking for mixins.
 */
export const Mixins = {
  Named: 'NamedMixin',
  Gendered: 'GenderedMixin',
  Persona: 'PersonaMixin',
  /** ⭐ The languages a person knows (culture-language D3). */
  Linguist: 'LinguistMixin',
  /** ⭐ Keeps a map of the places it perceives (location-graph B3). */
  Cartographer: 'CartographerMixin',
  Dispositioned: 'DispositionedMixin',
  Advancement: 'AdvancementMixin',
  Container: 'ContainerMixin',
  Containable: 'ContainableMixin',
  /** ⭐ Has a size — form, box, bulk, fit; beside Containable (size and carrying W10g). */
  Shaped: 'ShapedMixin',
  Placing: 'PlacingMixin',
  /** ⭐ Declares and mints its own compartments (assembly D15). */
  Chambered: 'ChamberedMixin',
  Coolbox: 'CoolboxMixin',
  Visible: 'VisibleMixin',
  Sensor: 'SensorMixin',
  Vocal: 'VocalMixin',
  Aether: 'AetherMixin',
  AetherHost: 'AetherHostMixin',
  Battery: 'BatteryMixin',
  AetherHosted: 'AetherHostedMixin',
  // ⭐ The Exchange build: a person's line, and what shows it.
  HasLine: 'HasLineMixin',
  LineCarrier: 'LineCarrierMixin',
  Comms: 'CommsMixin',
  Forums: 'ForumsMixin',
  Calendar: 'CalendarMixin',
  Prescription: 'PrescriptionMixin',
  Perceptible: 'PerceptibleMixin',
  // Presence-concealment — "how hard is it to notice this is here?". One
  // level on every loose perceivable (Thing/Creature/Exit); subsumes the
  // old Exit.hidden boolean. Read by the detection gate (PerceptionApi).
  Concealable: 'ConcealableMixin',
  // The actor-side of concealment — a Character's dynamic `hide` state,
  // overriding getConcealment() with a derived level while hidden. Composed
  // outside Creature's ConcealableMixin. See lib/concealment/Hiding.
  Hiding: 'HidingMixin',
  // A self-resolving trap/hazard — state + delivery + its own resolution,
  // sprung at the traverse (Mobile) or an interact (OpenController). No Api.
  Hazard: 'HazardMixin',
  // A body that stands on the ground — its soles, its step, its fall.
  Footing: 'FootingMixin',
  Detailed: 'DetailedMixin',
  Propertied: 'PropertiedMixin',
  CommandGiver: 'CommandGiverMixin',
  Focused: 'FocusedMixin',
  Mobile: 'MobileMixin',
  CartesianCoordinates: 'CartesianCoordinatesMixin',
  SphericalCoordinates: 'SphericalCoordinatesMixin',
  Exitable: 'ExitableMixin',
  Sealable: 'SealableMixin',
  // ⭐ Opens BY AN AMOUNT and logs who set it — a headgate, a turnout
  // (water-supply D12). Composed on a Sealable host.
  Throttleable: 'ThrottleableMixin',
  Plumbed: 'PlumbedMixin',
  Irrigating: 'IrrigatingMixin',
  // Binary on/off — a lamppost, a beacon, a machine.
  Switchable: 'SwitchableMixin',
  // Binary locked/unlocked — composed onto Door beneath Sealable.
  Lockable: 'LockableMixin',
  // Binary folded/unfolded — a folding chair refuses its posture slots.
  Foldable: 'FoldableMixin',
  Tearable: 'TearableMixin',
  // Displays game-time — a pocket watch, a clock tower, a sundial.
  Timekeeping: 'TimekeepingMixin',
  // Keeps its own time, and so goes wrong — a watch, a clock tower with works.
  ClockDrifting: 'ClockDriftingMixin',
  // Runs down until it is wound — a watch, a music box.
  Windable: 'WindableMixin',
  // Goes off when what it was asked for comes due: a span run down, an hour come round.
  Reminding: 'RemindingMixin',
  // Counts up from a start.
  Stopwatch: 'StopwatchMixin',
  AroundSaveHook: 'AroundSaveHookMixin',
  AroundDeleteHook: 'AroundDeleteHookMixin',
  HasInteractive: 'HasInteractiveMixin',
  /** ⭐ A session's life on a played body — arrival, presence, the drop, the sign-out (sweep-2 D8). */
  Player: 'PlayerMixin',
  ClientState: 'ClientStateMixin',
  /** ⭐ The stream a played body is running (broadcast-ready D1, D17). */
  Broadcast: 'BroadcastMixin',
  /** ⭐ The record a broadcast keeps — its chapters, marks, cuts and signals (broadcast D1). */
  BroadcastRecord: 'BroadcastRecordMixin',
  SaxonbergClient: 'SaxonbergClientMixin',
  /** ⭐ A source behind the one subscription protocol (navigation-server D1). */
  SubscriptionSource: 'SubscriptionSourceMixin',
  Environment: 'EnvironmentMixin',
  /** A person's log of this session: how much of it prints. */
  Alias: 'AliasMixin',
  Singleton: 'SingletonMixin',
  // The room-holding half of a spatial zone (Cartesian/Spherical); a frame
  // like an Expanse is a SpatialZone that composes no Location half.
  LocationZone: 'LocationZoneMixin',
  // A geographic position in an Expanse — a node, a Structure, a boat.
  Positioned: 'PositionedMixin',
  LineFrame: 'LineFrameMixin',
  MovingPlace: 'MovingPlaceMixin',
  Moving: 'MovingMixin',
  FrameSited: 'FrameSitedMixin',
  MovingWater: 'MovingWaterMixin',
  SmallCraft: 'SmallCraftMixin',
  TetherEnd: 'TetherEndMixin',
  // ⭐ The water a hull holds — a ship's, a boat's.
  Bilge: 'BilgeMixin',
  // A landing somebody keeps a book for — a harbor quay.
  Berthing: 'BerthingMixin',
  // A place that answers a hail — a harbor office.
  Hailable: 'HailableMixin',
  // A thing that says what you owe — a harbor office's book.
  Payable: 'PayableMixin',
  // A thing let by the day — a hired boat.
  Hirable: 'HirableMixin',
  // A thing with something for sale — `buy`'s one protocol.
  ForSale: 'ForSaleMixin',
  Ringable: 'RingableMixin',
  MovingZone: 'MovingZoneMixin',
  // A craft that holds a course across an expanse (a ship, a boat).
  Voyaging: 'VoyagingMixin',
  // A written thing whose reading writes `charted` claims (a chart).
  Charted: 'ChartedMixin',
  Adornable: 'AdornableMixin',
  Adornment: 'AdornmentMixin',
  AmbientLit: 'AmbientLitMixin',
  LightSource: 'LightSourceMixin',
  SoundSource: 'SoundSourceMixin',
  // Discrete-event sound push — a whistle, a bell, an alarm, a chime.
  Audible: 'AudibleMixin',
  Augment: 'AugmentMixin',
  Perception: 'PerceptionMixin',
  Tangible: 'TangibleMixin',
  Organism: 'OrganismMixin',
  // ⭐ The species capabilities (species build, plan N2) — what a kind of
  // body HAS, composed by the species classes; a consumer asks
  // `MixinApi.has<X>(species)`, never the class (`lint:species-classes`).
  Personhood: 'PersonhoodMixin',
  Sentience: 'SentienceMixin',
  Mind: 'MindMixin',
  Senses: 'SensesMixin',
  Sleep: 'SleepMixin',
  // A kind whose bodies produce waste (sanitation N2) — a marker.
  Waste: 'WasteMixin',
  Tractability: 'TractabilityMixin',
  Habitat: 'HabitatMixin',
  Physiology: 'PhysiologyMixin',
  Phenology: 'PhenologyMixin',
  NaturalWeapons: 'NaturalWeaponsMixin',
  Gait: 'GaitMixin',
  // ⭐ The twelfth: what of a node of the living tree a sense can read —
  // composed by the species base and `Clade` (species W5, plan N5).
  FieldMarked: 'FieldMarkedMixin',
  Vitals: 'VitalsMixin',
  // Dirt by kind on the layer an act reached — garments, bodies (per
  // part), floors, panes, pots. No clock: only an act soils (cleanliness).
  Soilable: 'SoilableMixin',
  // A built-in fire's flue: it soots, and a foul one catches (cleanliness).
  Flued: 'FluedMixin',
  // What a body does after it stops: the decay clock, the forensic
  // readability curve, and the eviction veto that keeps a corpse in the
  // world long enough to be studied.
  Postmortem: 'PostmortemMixin',
  // Present, but unable to touch anything — the capability half of
  // function-over-form. Platform verbs ride the participant; embodied
  // verbs are refused by the `requiresEmbodied` validator.
  Incorporeal: 'IncorporealMixin',
  // First-aid dressing capability — any item that can dress a wound
  // (bandage / gauze / clean rag). The harm build's medic vertical.
  Dressing: 'DressingMixin',
  Reserved: 'ReservedMixin',
  Radioactivity: 'RadioactivityMixin',
  Odor: 'OdorMixin',
  // ⭐ The material capabilities (material decomposition, 2026-11) — each
  // named for the substance's physics, as a noun (D1).
  Combustion: 'CombustionMixin',
  Fusion: 'FusionMixin',
  Volatility: 'VolatilityMixin',
  Solidity: 'SolidityMixin',
  Porosity: 'PorosityMixin',
  // What breaks it down in its surroundings — rust, rot, mold, fade, frost (decomposition).
  Degradation: 'DegradationMixin',
  Edibility: 'EdibilityMixin',
  // It is felt in the mouth: a fizz, a dryness, a cool, a heat (food-and-drink D16).
  // It is added by the pinch: a seasoning (food-and-drink D32).
  Toxicity: 'ToxicityMixin',
  // What a wall of it gives what it holds — a leach, an aroma (matter-model-overlaps D11).
  Extraction: 'ExtractionMixin',
  Perishability: 'PerishabilityMixin',
  Acidity: 'AcidityMixin',
  Solution: 'SolutionMixin',
  Kinetic: 'KineticMixin',
  Shrinkage: 'ShrinkageMixin',
  Coating: 'CoatingMixin',
  Optics: 'OpticsMixin',
  Tissue: 'TissueMixin',
  Mixture: 'MixtureMixin',
  Element: 'ElementMixin',
  Compound: 'CompoundMixin',
  Olfactory: 'OlfactoryMixin',
  Muscle: 'MuscleMixin',
  Cut: 'CutMixin',
  // The form axis — a material worked into a Construction (materials-
  // response). Composed by armor (resist profile) and weapons (delivery).
  Constructed: 'ConstructedMixin',
  Dyed: 'DyedMixin',
  Branded: 'BrandedMixin',
  // Chattel — a movable good's durable per-instance identity, the key its
  // unspoofable ownership is stamped against (the parcel-title twin).
  // Composed at the Thing tier; refused on fungible stacks (Stackable).
  Chattel: 'ChattelMixin',
  // ⭐ Whose a MADE thing is, from what it was made of — carved off the
  // title at controllers-are-io: a good is made, a cow is not.
  MadeFrom: 'MadeFromMixin',
  // Estate — owner-based persistence: the goods a principal holds title to,
  // wherever they sit. The counterpart to the Container slice's skip rule.
  Estate: 'EstateMixin',
  // Commerce — the shared authored price-list (Law 1: worth on the offer,
  // not the good). Composed by the bar's Menu and the store's Stock.
  PricedOffer: 'PricedOfferMixin',
  // Commerce — a civic bank of donated units read BY LOT over a configured
  // store (the blood window). Kernel because its composers share no pack
  // ancestor (the same rationale taps gives ProducingMixin).
  DonationBank: 'DonationBankMixin',
  // Residency — the game-time reset (repop) sweep's consumer marker: an
  // object that restores itself on the sweep (the shop's Stock tops up).
  Resettable: 'ResettableMixin',
  // Held goods — the custody base (the coat check, whole): holds
  // player-owned goods in custody (owner-stamp stays put) + the reclaim
  // surface. A ConsignmentShelf is this plus a sale layer; a CheckRack is
  // just this.
  HeldGoodsShelf: 'HeldGoodsMixin',
  // Consignment — the store's brokerage shelf: the held-goods base plus the
  // sale layer (ask + listing cap + buy).
  ConsignmentShelf: 'ConsignmentShelfMixin',
  Workspace: 'WorkspaceMixin',
  Author: 'AuthorMixin',
  Perceiver: 'PerceiverMixin',
  Scryable: 'ScryableMixin',
  /** A weapon that stores its energy somewhere other than your arm. */
  Launcher: 'LauncherMixin',
  Slotted: 'SlottedMixin',
  // The body-plan half of `Slotted` — a host whose slot set is DERIVED
  // from its anatomy rather than authored. Registered here like every
  // other name: the const is the single source of truth, and a mixin
  // missing from it cannot be named by a `requires:` however real it is.
  BodyPlanSlots: 'BodyPlanSlotsMixin',
  Attired: 'AttiredMixin',
  // ⭐ The receiving act (size-and-carrying D11): the one way a thing comes
  // onto a body. `Creature` composes it, between Attired and LoadBearing.
  Carrying: 'CarryingMixin',
  Hygiene: 'HygieneMixin',
  Slottable: 'SlottableMixin',
  Wearable: 'WearableMixin',
  Wardrobe: 'WardrobeMixin',
  Wieldable: 'WieldableMixin',
  Postured: 'PosturedMixin',
  Posed: 'PosedMixin',
  // ⭐ The ground you stand on — the floor's own capability (keywords,
  // the canonical posture slot, the material ladder, the derived kind).
  // `platform/thing/Floor` is its only composer today; a vehicle deck
  // would be the second, with `onGrade: false`.
  Floor: 'FloorMixin',
  // *This Idea can say what the ground is made of at a spot and depth.*
  // The kernel declares the capability; `/system/ground`'s `Deposit` and
  // `GroundCharacter` implement it, which is how a floor asks the column
  // a question the kernel cannot import the answer to.
  GroundSource: 'GroundSourceMixin',
  // *This place is beside a named water* (maritime revision 3). Composed
  // only by the waterside Location classes — never a base.
  Shore: 'ShoreMixin',
  // ⭐⭐ *This place IS a water* (underwater D1) — water as a state of a
  // place: a cited water and the depth of the floor in it. Composed by
  // `Pool` and the water pack's column bands; never on a bank or a quay,
  // which are BESIDE water.
  WaterPlace: 'WaterPlaceMixin',
  // ⭐ Getting something out of a water by hand (`pull`) — carved off the
  // water at controllers-are-io; every water place composes both.
  HaulOut: 'HaulOutMixin',
  // *This Idea grows the column under a deep water* — the seam the water
  // pack's `ColumnWarren` implements (the WaterSource shape).
  WaterColumn: 'WaterColumnMixin',
  // *This Idea can read a named water for a place* — the seam the water
  // pack's reach catalogue and seas implement (the GroundSource shape).
  WaterSource: 'WaterSourceMixin',
  // *This Idea knows the realm's ways* — the seam the transport pack's lane
  // catalogue implements (controller-liquidity W21; the WaterSource shape).
  WayIndex: 'WayIndexMixin',
  // *This ground can be cleared, drained and limed — and it REVERTS.*
  // ⭐ Promoted out of `trade-farming` by the extraction build: you ditch
  // a road, a yard and a quarry, so improvement acts on GROUND and farming
  // is its first consumer rather than its owner. The host answers what it
  // owes through `improvementBill()`, so the kernel never imports a
  // seeded model out of a pack.
  Improvable: 'ImprovableMixin',
  Mountable: 'MountableMixin',
  Drivable: 'DrivableMixin',
  // Drivable from a seat you occupy — the cart's driver, not the reins.
  SeatedDrivable: 'SeatedDrivableMixin',
  Climbable: 'ClimbableMixin',
  Swimmable: 'SwimmableMixin',
  Flyable: 'FlyableMixin',
  Spawner: 'SpawnerMixin',
  Spawned: 'SpawnedMixin',
  /** `props:` alone — a place's set dressing, a person's loadout (Staged.ts). */
  Props: 'PropsMixin',
  Staged: 'StagedMixin',
  /** ⭐ The third designation beside `props:` and `cast:` — see Staged.ts. */
  Costumed: 'CostumedMixin',
  Persistable: 'PersistableMixin',
  Forkable: 'ForkableMixin',
  Stackable: 'StackableMixin',
  /** ⭐ Conserved bearer value — a stack that is money (lib/banking/Cash.ts). */
  Cash: 'CashMixin',
  /** Where a piece of matter was taken from — the provenance stamp. */
  Sampled: 'SampledMixin',
  Bulkable: 'BulkableMixin',
  VesselKind: 'VesselKindMixin',
  Cutlery: 'CutleryMixin',
  Serviceable: 'ServiceableMixin',
  UnboundedSource: 'UnboundedSourceMixin',
  Engaged: 'EngagedMixin',
  Atmospheric: 'AtmosphericMixin',
  Addressable: 'AddressableMixin',
  SkyExposed: 'SkyExposedMixin',
  Soul: 'SoulMixin',
  // Introductions and pointing out (species review, 2026-12-17).
  Acquaintance: 'AcquaintanceMixin',
  Contacts: 'ContactsMixin',
  NotifyPolicy: 'NotifyPolicyMixin',
  // What others may see about a person (privacy-holes D8).
  Privacy: 'PrivacyMixin',
  SubjectSubscriber: 'SubjectSubscriberMixin',
  WarrenMember: 'WarrenMemberMixin',
  // A warren that makes copies of a zone (zone-instancing D3).
  ZoneMinting: 'ZoneMintingMixin',
  Lounge: 'LoungeMixin',
  Fixture: 'FixtureMixin',
  // A screen: shows one source (a stream or a card) to everyone who can
  // see it. Pairing decides who drives it. See docs/subsystems/display.md.
  Display: 'DisplayMixin',
  LoadBearing: 'LoadBearingMixin',
  // ⭐ What the water makes of a body (displacement, net buoyancy) —
  // carved off the burden at controllers-are-io.
  Buoyant: 'BuoyantMixin',
  BeliefStore: 'BeliefStoreMixin',
  Disguisable: 'DisguisableMixin',
  DisguiseBearing: 'DisguiseBearingMixin',
  Status: 'StatusMixin',
  Identifiable: 'IdentifiableMixin',
  Metabolic: 'MetabolicMixin',
  // ⭐ What a digesting body puts out (sanitation N1): the bladder and the
  // bowel, filled on metabolism's slice; the urge in words.
  Elimination: 'EliminationMixin',
  // ⭐ The act of eating (`eat`), carved off digestion at controllers-are-io.
  Eating: 'EatingMixin',
  Dining: 'DiningMixin',
  NutritionLabel: 'NutritionLabelMixin',
  // The derived taste reading, projected through the taster's own
  // competence in the discipline that MADE the thing.
  Palate: 'PalateMixin',
  Patron: 'PatronMixin',
  Thermal: 'ThermalMixin',
  ThermalRegulation: 'ThermalRegulationMixin',
  // ⭐ Sleep pressure on the body's own clock (organism-sleep) — the
  // sibling of ThermalRegulation, composed on every body.
  SleepRegulation: 'SleepRegulationMixin',
  // ⭐ How steady a mind is (mind) — one meter on every mind, composed on
  // the classes whose instances are a mind (never Creature, never NPC).
  Equanimity: 'EquanimityMixin',
  // ⭐ Active cooling/heating of an Atmospheric interior toward a setpoint
  // while supplied — the one mixin a fridge (Thing) and a walk-in (Location)
  // both compose.
  ClimateControl: 'ClimateControlMixin',
  // ⭐ One exertion event, every producer — what working does to a body.
  Exerting: 'ExertingMixin',
  Respiration: 'RespirationMixin',
  // The cross-cutting wetness gauge — any Thing / body can be wet.
  Wet: 'WetMixin',
  // The cross-cutting spoilage gauge — any Thing can go off (inert until
  // its Material tabulates a spoilage activation energy).
  Fresh: 'FreshnessMixin',
  // ⭐ Reduce matter, then separate it — the grinding primitive. A mill
  // takes grain and yields flour plus bran; a stamp mill takes ore and
  // yields concentrate plus tailings, on the same three fields. Isn't a
  // recipe (there is no residue COUNT — the split is continuous) and
  // isn't a tool capability (it is what the instrument DOES with one).
  Comminuting: 'ComminutingMixin',
  // ⭐ The DONENESS gauge — how much cooking a food has had, integrated
  // over time and temperature. Not the spoilage gauge and not re-based on
  // it: the kill's Arrhenius and browning's decade interval are different
  // physics. Isn't a "cooked" flag, and isn't the fire — it is what the
  // food accumulated, including after the working ended.
  ThermalDose: 'ThermalDoseMixin',
  // The per-instance water state — drying and curing, the levers that
  // move a thing's effective water activity off its Material's tabulated
  // base. NOT the spoilage gauge: this is the matter, that is the
  // population living in it.
  Moist: 'MoistureMixin',
  // ⭐ The per-instance MINOR CONSTITUENTS of a piece of metal — what is
  // dissolved in THIS bar, in the same {materialPath, fraction}
  // vocabulary Material.composition speaks. A Material is a singleton,
  // so it can say what steel IS and cannot say how yours came out; this
  // is the half that can. Metal stock only (Ingot, Casting, Bloom) — a
  // blade's metal is its Material ROW, and carbon on a blade would make
  // every mint guard for it.
  Alloyed: 'AlloyedMixin',
  // The two halves of Alloyed, split 2026-10-17: COMPOSITION is what is
  // dissolved in a piece (true of a glass or ice lump, which is why the
  // generic Casting composes it alone); TEMPER is what a heat treatment
  // left (true of metal only). Alloyed is the two together.
  // ⭐ One record since ceramics re-plan R1: `makeup`, by mass fraction,
  // is ALSO what a discrete food is made of (it absorbed `Composed`), so
  // Provision composes it — a loaf's bran and a bar's carbon are the same
  // record read the same way.
  Composition: 'CompositionMixin',
  Tempered: 'TemperedMixin',
  // ⭐ STORAGE (storage-and-ice D1): a holder whose contents are a LEDGER
  // — goods held as an amount by grade, one real exemplar (the face) per
  // line — and the good's own declaration of how it pools.
  Store: 'StoreMixin',
  Poolable: 'PoolableMixin',
  // The house's book — the instrument that affords deposit/withdraw.
  StoreBook: 'StoreBookMixin',
  // The SECOND population — event-seeded, silent, and carried between
  // objects rather than grown from nothing. Not the spoilage gauge: that
  // is a clock, this is a consequence.
  Contaminable: 'ContaminableMixin',
  // The living-world growth model — a cultivated thing that grows.
  Growing: 'GrowingMixin',
  // Soil that keeps its own time: a moisture + nutrient reserve, a
  // reconcile window, and the sky edge that credits rain. Host constraint
  // is `Stuff & Reserved` alone, so a LOCATION composes it — which is why
  // it is not part of Cultivable.
  Soil: 'SoilMixin',
  // How easy an animal is to work with — earned by contact, lost by
  // neglect, and a SAFETY mechanic before it is an efficiency one. In
  // the kernel because pets will want it and pets is not ranching.
  Handling: 'HandlingMixin',
  // ⭐ A living thing with TAPS — a renewable yield its species authors,
  // drawn by an act that resets the neglect clock. In the kernel because
  // its composers have no common pack ancestor: a cow (ranching), a hive
  // (apiculture) and a sap-bearing tree (forestry).
  Producing: 'ProducingMixin',
  // ⭐ An animal that can be won over: regard × handling, plus where home
  // is and how home moves. NOT on Creature — a wolf must be able to not
  // apply, which is what the nullable species dials are for.
  Bonded: 'BondedMixin',
  // A vessel an animal feeds from. A pure carrier over the shipped
  // vessel shape: the concept a brain can look for and a gate can name.
  Feeder: 'FeederMixin',
  // Ground that holds plants: soil + N plant slots. A pot is this at N = 1;
  // a garden bed is the same surface with a bigger N.
  Cultivable: 'CultivableMixin',
  // A thing that can be put in the ground and grows into something —
  // a seed, and equally a cutting / tuber / bulb once those exist.
  Plantable: 'PlantableMixin',
  // The durative ferment — a VESSEL whose contents convert over
  // game-time (growth accretes, fermentation converts).
  Maturing: 'MaturingMixin',
  // ⭐ The ORDERED yield — a host whose interior is not one liquid and
  // gives up fractions in sequence as it is drawn. Maturing's sibling,
  // driven by volume drawn rather than by a clock.
  Fractionating: 'FractionatingMixin',
  // ⭐ A vessel that decides the SHAPE of what sets in it, and keeps it —
  // a cheese hoop, an ingot mould, an ice pan (dairy D9).
  Mould: 'MouldMixin',
  // ⭐ A porous SOLID a liquid seeps down through, carrying something out
  // of it — a clayed sugar loaf, later the lye hopper's ash (sugar D3).
  Percolating: 'PercolatingMixin',
  // ⭐ A SOLID that converts on a shelf by its own temperature — a wheel
  // of cheese. Maturing's discrete twin (dairy D9).
  Ripening: 'RipeningMixin',
  // ⭐ A displacement machine that moves a fluid — a hand pump, a force
  // pump, the city intake. The bellows implements the PROTOCOL
  // (`lib/pump/Pumpable`), not this capability.
  Pumping: 'PumpingMixin',
  Behaved: 'BehavedMixin',
  Attended: 'AttendedMixin',
  Graded: 'GradedMixin',
  // A physical thing that wears out with use (the condition/wear gauge).
  // Composed by tools, weapons, and armor alike — durability is not "tool".
  Durable: 'DurableMixin',
  Integrity: 'IntegrityMixin',
  /** ⭐ Carries flaws — a crack, a hole — and what they let through (matter-model-overlaps D5). */
  Flawed: 'FlawedMixin',
  /** ⭐ Made of parts that keep their identity (assembly D3). */
  Assembled: 'AssembledMixin',
  /** ⭐ Converted wood that dries at its species' rate (assembly D2). */
  Seasoning: 'SeasoningMixin',
  // The working-surface (edge) wear axis — Durable's fast-cycling sibling.
  Keen: 'KeenMixin',
  Tool: 'ToolMixin',
  Crafted: 'CraftedMixin',
  ManualBuild: 'ManualBuildMixin',
  // A solute that gives up an extract when steeped in a solvent — the
  // general infusion substrate (`steep`).
  Steepable: 'SteepableMixin',
  Bank: 'BankMixin',
  // The unified credential holder — one keyed store of credentials-as-data,
  // composed on the born-with wallet app and on the physical cards.
  CredentialWallet: 'CredentialWalletMixin',
  // Haulage — a dragged container (cart) and the creature that pulls it.
  Haulable: 'HaulableMixin',
  // ⭐ *A thing on the end of a line you take in* — a protocol mixin
  // (underwater review): no state, a name; each host answers `pull`.
  Pullable: 'PullableMixin',
  // ⭐ *A thing thrown TO someone, to be caught* — a protocol mixin; the
  // host answers `throw … to`.
  Tossable: 'TossableMixin',
  // ⭐ *A thing whose end is made fast to something* — a protocol mixin
  // (cordage D8); the host answers `tie`/`untie` (a rope, a line's end, a bag).
  Tieable: 'TieableMixin',
  // ⭐ *A thing you splice* — a protocol mixin (cordage D9): two ropes into
  // one, a cut feeder line made whole.
  Spliceable: 'SpliceableMixin',
  // ⭐ *A thing in the water holding ANOTHER up* — a protocol mixin the
  // sinking rule asks (an air bag lashed to an anchor).
  Buoy: 'BuoyMixin',
  Hauler: 'HaulerMixin',
  // ⭐ Protocol mixins (`_mixinKind = 'protocol'`, controllers-are-io D8a):
  // the shapes a platform verb talks to, each earned by three implementers.
  Pumpable: 'PumpableMixin',
  Splittable: 'SplittableMixin',
  TravelNode: 'TravelNodeMixin',
  // ⭐ A seat's `issuedBy` names it: hands a new hire something (alpha-places W11).
  SeatIssuer: 'SeatIssuerMixin',
  AppWorks: 'AppWorksMixin',
  Cuttable: 'CuttableMixin',
  // ⭐ *A whole food made to be divided* (food-and-drink D28): a pizza, a loaf, a cheese.
  Portioned: 'PortionedMixin',
  CutPlanner: 'CutPlannerMixin',
  // ⭐ The cutting acts that are not `cut` (controller-liquidity D14).
  Rivable: 'RivableMixin',
  Butcherable: 'ButcherableMixin',
  // ⭐ A thing you can read — screens, marks, books (controller-liquidity W8).
  Readable: 'ReadableMixin',
  // ⭐ Water in reach (controller-liquidity W8; the way into it is
  // `Shore.wayIntoWater` since W17).
  WaterDrawable: 'WaterDrawableMixin',
  // ⭐ A craft that lets go an anchor, and water a boat is launched into or
  // recovered from — protocols (controller-liquidity W8).
  Anchoring: 'AnchoringMixin',
  Launchable: 'LaunchableMixin',
  // ⭐ The acts behind `heat`, `wash` and `sweep` — protocols, one act each
  // over several hosts (controller-liquidity W7c; `stir`'s `Agitated`
  // retired in W18 — one host, so a method on the build).
  Heated: 'HeatedMixin',
  Washable: 'WashableMixin',
  // ⭐ A brush goes over it: the dirt and the decay together — `brush`
  // (decomposition W4, D9).
  Brushable: 'BrushableMixin',
  Sweepable: 'SweepableMixin',
  // ⭐ A piece can be taken from it — `sample` (controller-liquidity W7c).
  Sampleable: 'SampleableMixin',
  // Markers a pack's reader narrows on (controllers-are-io D7a): the supply
  // a thing draws, the generator that makes it, who may write a name.
  Powered: 'PoweredMixin',
  WaterPowered: 'WaterPoweredMixin',
  // ⭐ A source a grid carries, at a posted rate (power-utility D1).
  PowerSource: 'PowerSourceMixin',
  // ⭐ Where a premises' waste goes — a sewer, a reclaimer, a midden
  // (sanitation N3, a protocol).
  WasteSink: 'WasteSinkMixin',
  // ⭐ Draws on its premises' water supply — a tap, a toilet's cistern
  // (sanitation N5).
  Supplied: 'SuppliedMixin',
  // ⭐ Keeps premises' meters for one utility kind — what the platform's
  // `power` verb asks (power-utility S17, D15).
  MeterKeeper: 'MeterKeeperMixin',
  NameTaking: 'NameTakingMixin',
  LiftSource: 'LiftSourceMixin',
  PumpSource: 'PumpSourceMixin',
  // Employment — the org chart (positions + holders + the appointing
  // authority), the Business that trades on top of it, and an actor's
  // employment relationships (an on-shift Position confers its duties via
  // augments). A ministry is an organization that does not trade.
  Organization: 'OrganizationMixin',
  Business: 'BusinessMixin',
  // ⭐ *Who comes over* — the house's call rule (`call: regulars | rota`),
  // carved off the chart at controllers-are-io: a business answers it, a
  // government does not.
  OnCall: 'OnCallMixin',
  // ⭐ A table of owners and their units — who holds a business, and so
  // who appoints its managing position (the institutions slate's cap
  // table; ships are its first consumer).
  CapTable: 'CapTableMixin',
  // ⭐ `EmployedMixin` also carries "who answers for you"
  // (`institutionPath`) — the standing party that fields an actor, which
  // is NOT the episodic `directedBy`: a guard acting for the watch was
  // not ordered by the watch on this occasion.
  Employed: 'EmployedMixin',
  // Cast — the IDENTITY rung. A character who is somebody (a name, or the
  // definite article) rather than a role anybody could fill. Carries
  // `SingletonMixin` (one live instance per row: the throw at the second
  // clone IS the enforcement) plus the authored dossier.
  Cast: 'CastMixin',
  // Press — an organization that publishes: the realm it speaks in, the
  // reach of what it publishes, its feed branch, and which of its
  // positions may publish through it.
  Publisher: 'PublisherMixin',
  Registrar: 'RegistrarMixin',
  Relating: 'RelatingMixin',
  // Attendant — the universal storefront-attention substrate: a service-point
  // fixture holding the queue + being-attended leases (a server's attention).
  Attendant: 'AttendantMixin',
  // Combat — "I can fight": combat verb affordances + the innate-attack
  // hook. All fight state is session-scoped, never on the Creature.
  Combatant: 'CombatantMixin',
  // Combat-reactive — the instrument dynamics seam: the marker the combat
  // engine scans for, whose hooks fire at fixed beat-lifecycle points.
  CombatReactive: 'CombatReactiveMixin',
  // Party — "I can belong to a party": the sparse active-party pointer on
  // Avatars + the hireable Mercenary NPC. Combat's friend/foe seam reads it.
  PartyMember: 'PartyMemberMixin',
  // ⭐ Citizen — a played body is a citizen of the Compact: it answers for
  // its account under moderation (moderation-go-live D2 — the one admission
  // question every producer of shared text asks of the speaker) and it has
  // the realm's verbs (court, office, committee, mod, conduct, government),
  // wherever it stands. Composed on `Avatar` only — an NPC has no account
  // (the court build merged `Moderated` into it).
  Citizen: 'CitizenMixin',
  // Electricity — "I am a source held at a potential": a live wire, a stun
  // baton, the deferred wall socket / Lightning bolt. Read by the
  // conduction walk (ElectricityApi) to impose a potential difference.
  Energized: 'EnergizedMixin',
  // Fire — "I can burn": flammable matter carrying a fuel reserve + a
  // Burning active state, driven past its (wetness-adjusted) ignition point
  // by the combustion driver (FireApi). Reads its material's
  // autoignitionTemperature / heatOfCombustion.
  Combustible: 'CombustibleMixin',
  // Phase change — "I can melt": a solid whose material melts past its
  // meltingPoint (a latent-heat plateau), flowing to a Bulkable liquid.
  // Driven by heat (the host reconcilePhase), not fire-specific.
  Meltable: 'MeltableMixin',
  // ⭐ Combining is one rule (ceramics R1) — "what is put in me becomes one
  // product, its makeup the inputs' by mass". The vessel names the product.
  Compounding: 'CompoundingMixin',
  // ⭐ A dip bath (ceramics review) — "I plan the dip of what is put in me":
  // the dip pot, a glaze tub, a pot of molten glass.
  DipBath: 'DipBathMixin',
  // ⭐ The crafting act protocols (ceramics review, 2026-10-28) — each the
  // thing an act is asked of, declared as what it IS:
  // "I plan a knead of what is in me" — a trough, a tub, a temper pit.
  KneadVessel: 'KneadVesselMixin',
  // "A hand can shape me" — a lump of clay coiled into a pot.
  Shapeable: 'ShapeableMixin',
  // "I plan being carved" — green ware, a mould's riser, pattern stock.
  Carvable: 'CarvableMixin',
  PourTarget: 'PourTargetMixin',
  // "Being stirred means something here" — a compound, a build, a liquid.
  StirTarget: 'StirTargetMixin',
  // "My fabric is kept by `maintain`" — a building's plaster, a ship's seams.
  Maintainable: 'MaintainableMixin',
  // "A pattern pressed into me leaves something" — green ware, a sand flask.
  Impressible: 'ImpressibleMixin',
  // "I am worked by turning" — a screw press.
  Turnable: 'TurnableMixin',
  // "My charge is worked by hand, not built" — a butter churn.
  HandWorked: 'HandWorkedMixin',
  // "A blank struck on me takes my shape" — a striking die.
  StrikingDie: 'StrikingDieMixin',
  // ⭐ Forming (ceramics D14/D16, made general in review) — "I shape a plastic
  // mass into a form a word names": the wheel, the brick table, the blowpipe.
  Forming: 'FormingMixin',
  // ⭐⭐ Faces and coats (ceramics M6) — "I have an outside, and a vessel an
  // inside; each carries coats, outermost first" — and the outside's
  // coats thin where the weather reaches them (paint D5). On every Good.
  Faced: 'FacedMixin',
  // ⭐⭐ SelfHeating (paint D15, promoted from trade-farming) — "I make my own
  // heat faster than I lose it, until I catch": the hay rick, the oily rags.
  SelfHeating: 'SelfHeatingMixin',
  // ⭐⭐ Green ware (ceramics M4) — "I am unfired clay, and my water decides
  // whether I can be trimmed, fired, or ruined by the weather".
  Greenware: 'GreenwareMixin',
  // Burner — a Combustible-fuelled sustained heat source (forge/kiln/oven/
  // campfire): pinned hot while lit + fuelled, bellows-boosted, heats the
  // Meltables in its scope. Generalizes the Campfire pin.
  Burner: 'BurnerMixin',
  // ⭐⭐ SpaceHeating — "this fire exists to warm where you stand". The
  // hearth / stove / brazier half of the fire family, and deliberately
  // NOT on `BurnerMixin`: a forge heats what you put IN it, and that
  // rule is kept by composition rather than by a guard asking what
  // something is. The envelope reads it off a room's contents.
  SpaceHeating: 'SpaceHeatingMixin',
  // ⭐⭐ Lighting — "this place has fixed lights". A PROPERTY of the place
  // and prose beside it; nothing is minted. Nobody binds a ceiling light or
  // a street lamp, and every act that matters happens at place granularity.
  Lighting: 'LightingMixin',
  // ⭐⭐ PublicLighting — "the town runs this place's lights": a street's,
  // lit after dusk while its extent pays (over `Lighting`'s spec).
  PublicLighting: 'PublicLightingMixin',
  // Magic — the anatomical casting faculty (mana reserve + serenity
  // recovery + composure read + overchannel strain). Composed on
  // Character, gated: active only when the Species intrinsically confers
  // it (innateMixins) or an augment does. See docs/subsystems/magic.md.
  Caster: 'CasterMixin',
  // Arcane — "I produce magic-tagged effects, and here is my grid
  // footprint". The one shared declaration suppression, dispel, rarity
  // and the census all read. Sits BELOW distribution (Circulating reads
  // it, never declares it) and is named for the property, not the object
  // kind, so traps and NPC powers can wear it later. See D35.
  Arcane: 'ArcaneMixin',
  // Consumable — a discrete item packaging ONE act, which spends itself
  // performing it (scrolls, single-use wands). Deliberately NOT composed
  // with Bulkable: potions have volume and ride bulk instead (D4), which
  // keeps this concept small rather than universal.
  Consumable: 'ConsumableMixin',
  // Potable — a LIQUID that carries a working. Composes onto the
  // Material, not the flask, so the magic travels with the substance:
  // decanting, dilution, splitting and spilling are all real for free.
  Potable: 'PotableMixin',
  // Marked — a thing that bears marks (scroll, book, label, signpost),
  // carrying the modality they can be taken in through. `read` =
  // perceive + decode, and an embossed text reads in the dark. See D33.
  Marked: 'MarkedMixin',
  // Charged — a BATTERY: supplies energy AND specification, spends on
  // use, and LEAKS. The decay is load-bearing, not flavour: without it
  // stock grows without bound at any inflow throttle; with it, stock
  // settles at S* = inflow/d. The item is its own endpoint, so recoil
  // and waste heat land on it. See D5/D6/D7.
  Charged: 'ChargedMixin',
  Conduit: 'ConduitMixin',
  // Focus — supplies SPECIFICATION only; the user pays the energy and
  // is therefore the endpoint. Perishes by pattern rot on a much slower
  // schedule than charge: a binding is a state held away from
  // equilibrium. "Magic perishes, matter doesn't." See D9.
  // Blessable — the blessed/uncursed/cursed axis, as a potency level on
  // the item's OWN effect axis (never a hidden alignment tag). Opt-in
  // per template. The paradigm hidden-state axis, so also the paradigm
  // leak risk: stack identity keys on the per-viewer BUCKET, never the
  // true band. Cursed sticks — and a cursed CHARGED item discharges into
  // whoever is wearing it. See D11.
  Blessable: 'BlessableMixin',
  // Labelled — a player-written name on a thing. General annotation, not
  // a potions feature: it serves storage, shops and gifts too. It is the
  // fix for derived appearance's one cost — descriptors rotate, labels
  // do not, so a careful stash survives a turnover. See D28.
  Labelled: 'LabelledMixin',
  // Memorized — the specifications a mind is currently HOLDING. Claim
  // lives in the chronicle (append-only, right for "I read of this");
  // sharpness lives here, because it decays. Competence never fades;
  // specifications do. No slot count — interference is the limiter, so
  // Vancian preparation emerges instead of being imposed. See D15.
  Memorized: 'MemorizedMixin',
  // Circulating — "this is part of the world's stock, and here is how to
  // count it". Carries MATERIAL tags (place affinity) and a census key;
  // READS its effect tags from Arcane rather than declaring them, so a
  // ward never has to consult the distribution subsystem. See D21/D35.
  Circulating: 'CirculatingMixin',
} as const;

/**
 * Type for mixin names.
 */
export type MixinName = typeof Mixins[keyof typeof Mixins];

/**
 * How a mixin refuses, in the player's words.
 *
 * A command spec declares what a slot accepts with `requires:` (see
 * `FieldDefinition.requires`), and the framework synthesises the check.
 * The refusal sentence has to come from somewhere, and it belongs
 * **here** rather than on the arg: the phrase is a property of the
 * capability, not of the verb. `SealableMixin` means the same thing to
 * `open`, `close` and `knock`, and `VisibleMixin` is declared at 34 arg
 * sites — a per-arg phrase would be the same sentence copied 34 times,
 * drifting one edit at a time.
 *
 * ⭐ `{}` is the target's `getPresentation()`. It is a placeholder, not
 * a suffix rule, because the noun does not always land last: a thing
 * that can't be sealed reads `"a rock doesn't open and close"`, while
 * one with no visible face reads `"you can't see a rock"`. Both were
 * hand-written sentences before this map existed and both survive it
 * verbatim — the collapse was supposed to delete 34 files, not 34
 * carefully-worded refusals.
 *
 * ⚠ **Only kind refusals live here.** "Is this the kind of thing that
 * burns" belongs to the mixin; "is it currently alight", "is it within
 * reach", "do you own it" do not — those are the state and relation
 * axes, they change between one moment and the next, and they stay in
 * validators and controllers where they can. See
 * `docs/slates/client/affordance-suggestion-slate.md` § 3.
 *
 * ⚠⚠ **This map is PARTIAL, and that is the hole `lint:arg-kinds`
 * closes.** Most of the 200-odd mixins will never be named by a
 * `requires:`, so a total `Record` would be absurd — which means
 * nothing in the type system says *"you added a constraint but no words
 * for it"*. A spec author can name any mixin at all.
 *
 * So the two halves are split deliberately:
 *
 *   - **at runtime**, a missing phrase falls back to a generic
 *     sentence. Worse copy, never a broken verb.
 *   - **at build**, `pnpm lint:arg-kinds --lint` FAILS on any mixin a
 *     spec requires without a phrase here, and prints the line to add.
 *     A `requires:` is a refusal players will hit, and a refusal they
 *     cannot act on is a dead end — so shipping the generic sentence is
 *     shipping a dead end.
 *
 * The gate also *reports* the reverse — a phrase nothing requires — but
 * does not fail on it: dead copy is harmless, and it may be sitting
 * there for a constraint about to be written.
 *
 * ⭐ A capability more than one verb asks for, each wanting something else of
 * it, says so by the verb: a map from the view's verb to its sentence.
 */
export const MixinRefusals: Partial<Record<MixinName, string | Readonly<Record<string, string>>>> = {
  OdorMixin: '{} has no smell of its own',
  OlfactoryMixin: '{} has no nose',
  PalateMixin: '{} has no palate',
  // ⭐ Ground, not a thing: the useful information is that the target had
  // to be a piece of ground somebody could work, which "{} is not
  // improvable" would not have said.
  ImprovableMixin: '{} is not ground anybody could improve',

  // Perception / substance — the two broadest, and the reason the
  // phrases are templates: neither of these reads well as a suffix.
  VisibleMixin: "you can't see {}",
  TangibleMixin: "{} isn't tangible",
  CashMixin: "{} isn't coin",

  // ⭐ A launcher — "you can't shoot with the loaf of bread" beats the
  // generic sentence, because the useful information is what a launcher
  // IS, not that this thing is not one.
  LauncherMixin: "{} doesn't shoot anything",
  // `fight assess` reads a combatant (controller-liquidity W15).
  CombatantMixin: "{} isn't someone you could fight",

  // Containment & placement.
  ContainerMixin: "{} isn't a place",
  ContainableMixin: "{} can't be carried",
  ShapedMixin: "{} has no size to measure",
  PlacingMixin: "{} isn't something you can put things on or in",
  PortionedMixin: "{} doesn't come in portions",
  ChamberedMixin: '{} has no compartments',
  CoolboxMixin: "{} isn't a cold box",
  HeldGoodsMixin: "{} isn't a shelf goods are held on",
  ConsignmentShelfMixin: "{} isn't a shelf you can trade from",
  SmallCraftMixin: "{} isn't a boat",

  // Reduction & separation — a mill, a stamp battery.
  ComminutingMixin: "{} isn't something that grinds",

  // ⭐ The refusal names what a still IS, not that this thing is not one
  // — the Launcher lesson. "the bucket doesn't come off in fractions" is
  // the useful sentence.
  FractionatingMixin: "{} doesn't come off in fractions",

  // A mould — the refusal names what one is for.
  MouldMixin: "{} isn't a mould",
  // Percolation — the refusal names what it needs.
  PercolatingMixin: "nothing soaks down through {}",
  RipeningMixin: "{} doesn't ripen",

  // A pump — the refusal names what one does.
  PumpingMixin: "{} doesn't pump anything",
  PayableMixin: "{} keeps no bills",
  ForSaleMixin: "{} has nothing for sale",
  CapTableMixin: "{} keeps no table of owners",

  // Construction & table — a butcher's blade is any EDGE, and cutlery is
  // what you eat with.
  ConstructedMixin: "{} isn't a made thing",
  CutleryMixin: "{} isn't something you eat with",

  // ⚠ Per-instance ownership. The refusal is about the THING, not about
  // whose it is: a fungible stack is owned by possession and has no
  // chattel id to check in or consign, which is a fact about the object
  // rather than a permission being denied.
  ChattelMixin: "{} isn't something that can be owned individually",

  // Boundaries & mechanisms.
  SealableMixin: "{} doesn't open and close",
  ThrottleableMixin: "{} opens or shuts — it has no setting between",
  PlumbedMixin: "{} is not a place water can be piped into",
  IrrigatingMixin: "{} doesn't water anything",
  BulkableMixin: "{} doesn't hold liquid to read",
  AdornmentMixin: "{} doesn't hang or mount there",
  // ⭐ Not "isn't a floor" — the useful information is that the thing
  // named is not the ground, which is what a player asked about.
  FloorMixin: "{} isn't the ground underfoot",
  GroundSourceMixin: "{} doesn't know what the ground is made of",
  ShoreMixin: "{} isn't beside any water",
  WaterPlaceMixin: "{} isn't a water you can be in",
  WaterColumnMixin: "{} doesn't grow a water column",
  WaterSourceMixin: "{} can't read a water",
  WayIndexMixin: "{} doesn't know the ways",
  LockableMixin: "{} doesn't lock",
  RemindingMixin: { timer: "{} doesn't count down", alarm: '{} has no alarm to set' },
  StopwatchMixin: "{} isn't a stopwatch",
  SwitchableMixin: "{} doesn't switch on and off",
  AetherHostMixin: "{} runs no apps",
  HasLineMixin: "{} has no line at the Exchange",
  LineCarrierMixin: "{} doesn't reach the aether",
  AppWorksMixin: "{} runs no app works",
  FoldableMixin: "{} doesn't fold",
  TearableMixin: "{} won't tear",
  HazardMixin: "{} isn't a trap",
  FootingMixin: "{} doesn't stand on anything",

  // Fire & heat. ⚠ `CombustibleMixin`'s phrase carries the whole
  // `CombustibleMixin|BurnerMixin` alternation `light` declares — an
  // alternation reports its FIRST member's phrase, and "won't burn" is
  // the true sentence for both halves.
  CombustibleMixin: "{} won't burn",
  // ⚠ Not "isn't a furnace" — the mixin was renamed from `Furnace` to
  // `Burner` precisely because a lamp, a candle and a campfire compose
  // it and none of them is a furnace. The refusal names what the
  // capability IS: a thing that holds a fire and burns fuel.
  BurnerMixin: "{} won't hold a fire",
  SpaceHeatingMixin: "{} doesn't warm a room",
  LightingMixin: "{} has no lights of its own",
  PublicLightingMixin: "{} isn't a street the town lights",
  // ⚠ A weak, general gate: nearly everything is Detailed, so this refusal
  // rarely fires — an object arg that also narrows by class (energy's
  // `sever`/`splice` on `reachable:[class.LineAccess]`) leans on the class
  // filter and carries this only so the binder has a phrase to speak.
  DetailedMixin: "{} isn't something you can make out",

  // Bodies & behavior.
  VitalsMixin: "{} isn't alive",
  SoilableMixin: "{} is not something you can wash",
  PrescriptionMixin: "{} isn't a prescription",
  PostmortemMixin: "{} is not a body you can examine",
  /*
   * ⚠ A measurement is taken off a BODY. `measure figure`, `cut --for`
   * and `alter --for` all read stature off the species and girth off the
   * instance's mass, and every one of them returns null for a thing. The
   * phrase names what the target would have to BE, because "isn't the
   * right kind of thing" tells nobody who to go and find.
   */
  OrganismMixin: "{} isn't a body you can measure",
  // Only a creature's body perceives (`Actor` composes it): `point`'s subject.
  SensorMixin: "{} isn't a creature",
  BehavedMixin: "{} has nothing to say",
  CastMixin: "{} is a role, not a person",
  PosturedMixin: "you can't change posture on {}",

  // Growing things.
  SlottableMixin: "{} doesn't sit in anything",
  SoilMixin: "{} has no soil in it",
  HandlingMixin: "{} isn't an animal you can work with",
  ProducingMixin: '{} does not give anything',
  BondedMixin: "{} isn't an animal that can be kept",
  DiningMixin: "{} isn't somebody who eats",
  FeederMixin: "{} isn't something an animal can feed from",
  CultivableMixin: "{} isn't ground you can plant in",
  GrowingMixin: "{} isn't growing",
  PlantableMixin: "{} isn't something you can plant",

  // Making & wear.
  //
  // ⚠ `ToolMixin` was missing and the gate was right to ask: `shore`
  // requires a Tool, so a live refusal was falling through to the
  // generic sentence — a dead end a player cannot act on. The phrase
  // says what the object would have to BE, which is the only thing that
  // tells somebody what to go and find.
  //
  // ⚠ `AdornmentMixin` was added on both sides of the fermentation merge
  // and lives up under *Boundaries & mechanisms*, which is the right
  // home: an adornment hangs on a boundary (a sign on a door), not on a
  // body.
  ToolMixin: "{} isn't a tool",
  ManualBuildMixin: "{} isn't a vessel you can work in",
  SteepableMixin: "{} isn't something you can steep",
  CraftedMixin: "{} isn't a made thing",
  DurableMixin: "{} doesn't wear out",
  IntegrityMixin: "{} isn't something that can crack or break",
  FlawedMixin: "{} has no flaws to speak of",
  AssembledMixin: "{} isn't made of parts",
  SeasoningMixin: "{} doesn't season",
  // ⚠ The phrase says the MATERIAL fact, not the mixin's name: what
  // `hammer` wants is a piece of metal stock, and "isn't metal stock
  // you can work" tells somebody what to go and find.
  AlloyedMixin: "{} isn't metal stock you can work",
  CompositionMixin: "{} has no make-up to read",
  StoreBookMixin: "{} isn't the book a store is kept in",
  StoreMixin: "{} isn't a store you could take stock of",
  TemperedMixin: "{} can't be tempered",
  KeenMixin: "{} doesn't take an edge",
  WearableMixin: "{} isn't something you can wear",
  /*
   * ⚠ Dyeing is a property of the FIBRE, not of the object — a stone
   * mug and a steel blade compose nothing that could take colour. The
   * phrase says the material fact rather than the mixin's name.
   */
  DyedMixin: "{} won't take a dye",
  WieldableMixin: "{} isn't something you can wield",

  // Stacks, charges, marks, labels.
  StackableMixin: "{} doesn't come in stacks",
  CompoundingMixin: "{} isn't something you compound in",
  DipBathMixin: "{} isn't something you can dip things in",
  KneadVesselMixin: "{} isn't something you could knead in",
  ShapeableMixin: "{} won't take a shape in your hands",
  CarvableMixin: "{} isn't something you could carve",
  RivableMixin: "{} isn't wood you could rive",
  ButcherableMixin: "{} isn't a carcass",
  ReadableMixin: "there is nothing written on {}",
  WaterDrawableMixin: "there is no water to be had from {}",
  AnchoringMixin: "{} has no anchor to let go",
  LaunchableMixin: "{} isn't water you could put a boat into",
  HeatedMixin: "{} isn't something you take to the fire — to warm it, set it on one (`put … on hearth`)",
  WashableMixin: "{} can't be washed",
  BrushableMixin: "{} isn't something a brush would do anything for",
  SweepableMixin: "{} isn't something you could sweep",
  SampleableMixin: "{} is not matter you could take a piece of",
  PourTargetMixin: "you can't pour anything into {}",
  StirTargetMixin: "there is nothing in {} you could stir",
  MaintainableMixin: "{} has no fabric a kit could keep up",
  ArcaneMixin: "there is nothing bound into {}",
  ImpressibleMixin: "{} is not soft enough to take an impression",
  TurnableMixin: "{} has nothing to turn",
  HandWorkedMixin: "{} isn't something you work by hand",
  StrikingDieMixin: "{} isn't a die you could strike a blank on",
  FormingMixin: "{} isn't something you shape things on",
  FacedMixin: "{} has no face you could lay a coat on",
  SelfHeatingMixin: "{} does not heat itself",
  GreenwareMixin: "{} isn't green clay",
  // ⭐ The refusal teaches the rule: a sample is a piece you TOOK and
  // NOTED, and what makes it evidence is the noting. A lump off the
  // floor is just a lump.
  SampledMixin: '{} is not a sample — take one with `sample`, so it says where it came from',
  ChargedMixin: "{} doesn't hold a charge",
  MarkedMixin: "{} doesn't carry a mark",
  ChartedMixin: "{} has nothing to tell you about the water",
  LabelledMixin: "{} can't be labelled",

  // Conveyance & haulage.
  MountableMixin: "you can't ride {}",
  DrivableMixin: "you can't drive {}",
  HaulableMixin: "{} isn't something you can hitch",
  PullableMixin: "{} isn't on a line you can pull",
  // ⭐ The protocol mixins (controllers-are-io D8a) — each refusal names
  // the verb the thing does not answer.
  PumpableMixin: "{} has nothing on it to pump",
  PumpSourceMixin: "{} has no pump set in it",
  LiftSourceMixin: "{} has nothing standing in it to bail",
  SplittableMixin: "{} does not come apart like that",
  TossableMixin: "{} isn't something anybody catches",
  TieableMixin: "{} has no end to tie",
  SpliceableMixin: "{} isn't something you splice",
  BuoyMixin: "{} doesn't hold anything up in the water",
  HaulerMixin: "{} can't pull a cart",

  // Storefronts.
  PricedOfferMixin: "{} isn't something with a price list",
  DonationBankMixin: "{} isn't a bank window",

  // Instruments — both of these sit on a slot that names the TOOL, not
  // the subject, so the phrase reads from the actor's side.
  ScryableMixin: "you can't scry with {}",
  CredentialWalletMixin: "{} isn't a card",
  DisplayMixin: "{} isn't a screen",
};
