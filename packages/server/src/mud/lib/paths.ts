/**
 * Platform template-path index.
 *
 * The canonical `/lib/` and `/platform/` template paths the engine's TypeScript
 * looks up at runtime — singleton registries, catalogues, persistence
 * infra, class refs, and path-family prefixes. Centralized because a
 * template path is *data*: the templates live in the (one) database, and a
 * path is just a string key into it, so the TS-side index of those keys
 * belongs in one place too — not scattered as a per-file `const` in every
 * Api and class.
 *
 * **Platform only.** Authored content under `/world/` references its own
 * paths in its seeds (and, for spawn/evacuation, in app config). That's
 * content, not platform, and does not belong here.
 *
 * Cross-cutting infra; sits at `lib/` root alongside `events.ts` /
 * `mixin.ts` / `errors.ts` / `quantity.ts`.
 */


/** Exact platform template paths — direct singleton / class lookups. */
export const TemplatePaths = {
  /**
   * ⭐ The ONE authored row every played body is cloned from.
   *
   * Lives here rather than on the class because it is a PATH, and
   * because `lib/paths.ts` is a leaf: `Login` and `EmbodyController`
   * read it, and statically importing the concrete `PrimaryAvatar`
   * from either of them closes a module cycle through the abstract
   * root (`Class extends value undefined`). `PlayerLogic` lazy-imports
   * the class for the same reason.
   *
   * ⚠⚠ It was `/platform/agent/Avatar/seed` until 2026-10-01 — a
   * fossil twice over. A signup used to FORK this row into a real
   * per-player row at `/platform/agent/Avatar/<playerId>`, so the
   * namespace held rows and `seed` was a reserved fake playerId
   * guarding against colliding with a real one. Nothing forks anything
   * now (state is `holder_snapshots` via the persistence spine), so
   * `/platform/agent/Avatar/` holds no rows at all and is purely the
   * identity namespace.
   */
  primaryAvatar: "/platform/agent/PrimaryAvatar",

  // Singleton registries.
  accessRegistry: "/platform/idea/registry/AccessRegistry",
  parcelRegistry: "/platform/idea/registry/ParcelRegistry",
  chattelRegistry: "/platform/idea/registry/ChattelRegistry",
  officeRegistry: "/platform/idea/registry/OfficeRegistry",
  addressRegistry: "/platform/idea/registry/AddressRegistry",
  groupRegistry: "/platform/idea/registry/GroupRegistry",
  schedulerRegistry: "/platform/idea/registry/SchedulerRegistry",
  worldClockRegistry: "/platform/idea/registry/WorldClockRegistry",
  mqlSubscriptionRegistry: "/platform/idea/registry/MqlSubscriptionRegistry",
  forumSubscriptionRegistry: "/platform/idea/registry/ForumSubscriptionRegistry",
  subscriptionRegistry: "/platform/idea/registry/SubscriptionRegistry",
  reactionRegistry: "/platform/idea/registry/ReactionRegistry",
  /** The wiki's page/revision state + mutations (docs/subsystems/wiki.md). */
  wikiRegistry: "/platform/idea/registry/WikiRegistry",
  /** The wiki's article render pipeline — and its ONE reveal gate. */
  wikiRenderer: "/platform/idea/WikiRenderer",

  // Singleton catalogues.
  channelCatalogue: "/platform/idea/catalogue/ChannelCatalogue",
  subjectCatalogue: "/platform/idea/catalogue/SubjectCatalogue",
  soulCatalogue: "/platform/idea/catalogue/SoulCatalogue",
  disciplineCatalogue: "/platform/idea/catalogue/DisciplineCatalogue",
  corpoCatalogue: "/platform/idea/catalogue/CorpoCatalogue",
  conditionCatalogue: "/platform/idea/catalogue/ConditionCatalogue",
  materialCatalogue: "/platform/idea/catalogue/MaterialCatalogue",
  governmentCatalogue: "/platform/idea/catalogue/GovernmentCatalogue",
  spellCatalogue: "/platform/idea/catalogue/SpellCatalogue",
  recipeCatalogue: "/platform/idea/catalogue/RecipeCatalogue",
  helpCatalogue: "/platform/idea/catalogue/HelpCatalogue",
  // The reading + meter-keeper roster (instrumentation.md) — a lit place
  // asks it for the power meter keeper (light.md § a place's own lights).
  readingCatalogue: "/platform/idea/catalogue/ReadingCatalogue",
  pressBoard: "/platform/idea/PressBoard",

  /**
   * ⭐ The content step — what a ROW says, put onto the instance. Called
   * `persistentHydrator` at `/platform/idea/persistence/PersistentHydrator`
   * until 2026-10-01; *hydration* is reserved now for filling an instance
   * from what the world REMEMBERED about it.
   */
  templateApplier: "/platform/idea/TemplateApplier",

  // Persistence infra (declared as `static templatePath` on these classes).
  quantityMarshaller: "/platform/idea/persistence/QuantityMarshaller",
  encryptedStringMarshaller: "/platform/idea/persistence/EncryptedStringMarshaller",

  // Exit kinds — every exit in the world is a clone of a ROW.
  /**
   * ⭐ The default exit kind: a bare passage, no authored prose. Every
   * `exits:` entry that names no `kind:` clones this, so there is ONE
   * path from a row to an exit and `new Exit(...)` is gone from the
   * tree. A missing row throws at the first exit, loudly.
   */
  defaultExitKind: "/platform/idea/exits/passage",
  /** A vessel's own doorway, in and out — pre-minted at `onCreate`. */
  vesselInExit: "/platform/idea/exits/vessel-in",
  vesselOutExit: "/platform/idea/exits/vessel-out",
  /** The sandbox's two crossings (into a circle, and the way back). */
  sandboxCrossingExit: "/platform/idea/exits/sandbox-crossing",
  sandboxReturnExit: "/platform/idea/exits/sandbox-return",

  // Class refs / defaults.
  idea: "/lib/stuff/Idea",
  folderZone: "/platform/idea/zone/FolderZone",
  rootBiome: "/stuff/idea/biome/universe",
  aetherImplant: "/stuff/thing/AetherImplant",
  // The two bases a mixture with no substance of its own is made under: a
  // drink and a plate. What it really is rides its payload (`BlendLabel`).
  genericBlend: "/platform/idea/material/blend",
  genericCooked: "/platform/idea/material/cooked",
  tasteModality: "/platform/idea/modalities/taste",
  // What a cure is packed in, and what a cured piece brings to a dish.
  salt: "/stuff/idea/material/mineral/salt",
  // The one species every shade is (aether-devices): tuned by nature.
  shadeSpecies: "/stuff/idea/species/shade",

  // Apps (aether hosting relation) — incorporeal Ideas a host installs by
  // row path (`installApp`); the key is the last segment.
  messagesApp: "/platform/idea/app/messages",
  forumsApp: "/platform/idea/app/forums",
  rodneyApp: "/platform/idea/app/rodney",
  calendarApp: "/platform/idea/app/calendar",
  // The unified credential wallet app — one hosted holder for every
  // credential kind (payment, travel, …).
  walletApp: "/platform/idea/app/wallet",

  // Payment card template — cloned per issue (a bearer instrument, 1:1
  // with one account); the reissue path after a report-lost freeze.
  paymentCard: "/stuff/thing/PaymentCard",

  // Physical key template — cloned per issue (a bearer instrument holding a
  // keychain credential); the durable form of dorm/lock access.
  key: "/stuff/thing/Key",

  // ⭐ A cast of a FACE (ceramics M9): a likeness, never a disguise — the
  // kind a mould casts when the impression was taken of a living body.
  likeness: "/stuff/thing/likeness",

  // ⭐ The floor every Location gets when it authors none — cloned once per
  // room by `Location.ensureFloor` at `onCreate`. Named here because
  // the kernel mints it: before the ground build nothing attached this row
  // at all, and `lint:census` resolves template-path fields but not a
  // constant, so `Location.floor.test.ts` asserts it resolves.
  defaultFloor: "/stuff/thing/surface/default-floor",
  /** ⭐ A pool's floor: the water's surface (storage-and-ice D12). */
  waterSurface: "/stuff/thing/surface/water-surface",
  /**
   * ⭐ The water column under every deep water (underwater D5) — the water
   * pack's singleton, found by path and narrowed by `isWaterColumn`, so the
   * kernel never imports it (the `WaterSource` seam's shape).
   */
  waterColumn: "/system/water/idea/ColumnWarren",

  // Metabolism cascade conditions — the `floorEffect`-named `Condition`
  // Ideas the reconcile spawns/clears off a floored biological reserve.
  metabolismStarvation: "/platform/idea/Condition/metabolism/starvation",
  metabolismDehydration: "/platform/idea/Condition/metabolism/dehydration",
  metabolismCollapse: "/platform/idea/Condition/metabolism/collapse",
  /**
   * ⚠ The floor effect of `flesh`, and deliberately **not lethal**.
   * Starvation is what kills you in a day; emaciation is what months of
   * living below maintenance leave behind, and an emaciated animal is a
   * sick animal rather than a dying one. It reaches the death seam only
   * through the acute conditions it makes more likely.
   */
  metabolismEmaciation: "/platform/idea/Condition/metabolism/emaciation",
  /**
   * The floor effect of `vitamin-c` — the years clock's one shipped
   * deficiency. Not lethal; resolved by food, like emaciation, and it
   * takes an orange rather than a season.
   */
  metabolismScurvy: "/platform/idea/Condition/metabolism/scurvy",
  /** The body a player's death leaves behind (mortality.md). */
  mortalityCorpse: "/stuff/thing/Corpse",
  /** ⭐ Sleep (sleep D1) — the wakeable state of consciousness. */
  dormancyAsleep: "/platform/idea/Condition/dormancy/asleep",
  /** What coming back the cheap way costs you (mortality.md). */
  mortalityRecovering: "/platform/idea/Condition/mortality/recovering",

  // Thermal cascade conditions — spawned/cleared by the thermoregulation
  // reconcile when driven `coreTemperature` crosses the survivable band.
  /** Hypovolemic shock — the circulation derive's affliction (harm). */
  circulationHypovolemicShock:
    "/platform/idea/Condition/circulation/hypovolemic-shock",
  /** The incompatible-transfusion reaction (blood build D3). */
  circulationTransfusionReaction:
    "/platform/idea/Condition/circulation/transfusion-reaction",
  thermalHypothermia: "/platform/idea/Condition/thermal/hypothermia",
  thermalHyperthermia: "/platform/idea/Condition/thermal/hyperthermia",
  thermalTorpor: "/platform/idea/Condition/thermal/torpor",
  thermalSluggish: "/platform/idea/Condition/thermal/sluggish",

  /** A tongue burnt on food eaten too hot (food-and-drink G9). */
  metabolismBurntTongue: "/platform/idea/Condition/metabolism/burnt-tongue",

  // Respiration anoxia condition — the affliction the drain accrues
  // dwell-time on toward the death seam (asphyxiation: drowning/vacuum).
  respirationAsphyxiation: "/platform/idea/Condition/respiration/asphyxiation",
  /** Water in the lungs after a blackout under water (underwater D10). */
  respirationAspiration: "/platform/idea/Condition/respiration/aspiration",
  /** Pain in the ears from an unequalized descent (underwater D15). */
  respirationSqueeze: "/platform/idea/Condition/respiration/squeeze",
  /** A burst eardrum: vertigo (underwater D15). */
  respirationBurstEardrum: "/platform/idea/Condition/respiration/burst-eardrum",
  /** The bends — coming up too fast from a supplied dive (underwater D27). */
  respirationDecompression: "/platform/idea/Condition/respiration/decompression-sickness",
} as const;

/**
 * Platform template-path *prefixes* (trailing slash) — for path-family
 * matching (`startsWith`) or building per-instance child paths.
 */
/**
 * Rosters a catalogue scans by PREFIX that ship from more than one root —
 * the platform's own rows under `/platform/…` and other packs' under
 * `/stuff/…` (the pack decides the root; the class decides the branch).
 */
export const TemplatePathRosters = {
  government: ["/platform/idea/Government/", "/stuff/idea/Government/"],
} as const;

export const TemplatePathPrefixes = {
  avatar: "/platform/agent/Avatar/",
  // A guest's identity — the Avatar namespace with a `guest-` key
  // (`Login.mintRandomGuestAvatar`). Not a folder: the leaf's own prefix,
  // which is how a guest identity is told from a player's, and why it has
  // no home (`ParcelApi.homePathFor` answers null for it — owner, paths review).
  guestAvatar: "/platform/agent/Avatar/guest-",
  species: "/stuff/idea/species/",
  topic: "/platform/idea/Topic/",
  // Corpos — the megacorps' reference-identity leaf roster the
  // CorpoCatalogue scans at boot. (Their marks have no prefix: a mark lives
  // under its owner and is found by its class — paths W5.)
  corpo: "/stuff/idea/corpo/Corpo/",
  // Civics — the diegetic Government leaf roster the GovernmentCatalogue
  // scans at boot (governments are plural authored content — never the
  // Compact's face).
  government: "/platform/idea/Government/",
  perceptionModalities: "/platform/idea/modalities/",
  // ⭐ The locality tree (paths W11, D15): every Locality row sits at
  // `/address/<its address>`, whichever pack ships it, and its address is
  // the path below this root. The AddressRegistry walks it to build the
  // coverage index; the root's title is the Surveyor General's.
  address: "/address/",
  // Conditions — the whole authored roster, which `ConditionCatalogue`
  // stands up as live singletons (the sync resolve-on-read seams, e.g.
  // `Metabolic.resolveToxinBehavior`, cannot await).
  condition: "/platform/idea/Condition/",
  // Metabolism toxin conditions resolve by `<prefix><toxin-type>` (v1
  // keys the condition by the toxin tag, e.g. `…/conditions/alcohol`).
  metabolismCondition: "/platform/idea/Condition/metabolism/",
  /** The pathogen roster — a `Condition` row carrying a `pathogenBehavior`. */
  pathogenCondition: "/platform/idea/Condition/pathogen/",
  // Magic — authored condition seeds (dread, overchannel-strain). (The
  // spell and discipline rosters are warmed BY CLASS, not by prefix —
  // a pack ships them under its own root.)
  magicCondition: "/platform/idea/Condition/magic/",
} as const;

/**
 * ⭐ `/ops` — the platform's operations: every pen outside the game (an
 * account, a key, a bucket) as a titled document, read only by the seat
 * that holds it (archive plan D17, D18). Documents, never classes.
 */
export const OpsPaths = {
  /** The root; titled to the Prime Minister's seat (the executive). */
  Root: "/ops",
  /** The archive's off-box bucket. */
  Bucket: "/ops/archive/bucket",
  /** The Prime Minister's half of the archive key. */
  SharePm: "/ops/archive/share-pm",
  /** The Archivist's half; titled to the Archive (the Archivist's seat). */
  ShareArchivist: "/ops/archive/share-archivist",
} as const;

/**
 * Template-path prefixes RESERVED for engine runtime use — no authored
 * `domain`-collection Template may be saved under them. Enforced at the
 * domain-save chokepoint (`DomainHook.aroundSave` →
 * `TemplateApi.validateReservedPath`).
 *
 * `/platform/idea/api/` is owned by the surface-architecture logic singletons:
 * `StuffApi.singletonSync('/platform/idea/api/<feature>', …)` stamps a runtime
 * instance at that path (never a DB Template). A Template authored there
 * would be returned by `singletonSync`'s `byTemplatePath` lookup as the
 * (wrong-class) logic singleton, so the namespace must stay DB-free.
 */
export const ReservedTemplatePrefixes = ["/platform/idea/api/"] as const;

/**
 * The `content/` subdirs that are NOT the template kind and are not
 * document kinds either: settings, subjects, quantity.
 * ⭐ Every shipped document kind's dir is reserved by its DECLARATION
 * (`<root>/kinds/<kind>`'s `shipped.dir`) — the installer unions the two; a
 * runtime-only kind reserves nothing. Every OTHER top-level `content/` dir
 * is a template tree — and may carry a locality's / industry's own `cmd/`
 * views at any depth.
 */
export const NON_TEMPLATE_DIRS: ReadonlySet<string> = new Set([
  "settings",
  "subjects",
  "quantity",
]);
