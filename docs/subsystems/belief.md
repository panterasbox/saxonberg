# belief — per-viewer identity memory (recognition & identification)

A **per-viewer memory of identity** — **recognition** (who is this
individual?), **identification** (what kind of thing is this?), **regard**
(how do I feel about them?) and **disguise** — and how the world's display
names bend around that knowledge. The same Bob renders as "Bob" to a friend, "a hooded figure"
to someone he's hiding from, "a tall stranger" to someone who's never met
him; the same vial reads "a blue potion" until identified, then "a potion
of healing."

Two **composable axes** of per-viewer knowledge, distinct but
co-applying, sharing one store, one persistence pattern, one masking
mechanism, and one compose seam:

- **Recognition** — *instance continuity*: "have I met this specific
  individual, and do I know who they are?" Keyed per individual.
- **Identification** — *type knowledge*: "do I know what kind of thing
  this is?" Keyed per class.

They dissociate (recognized-but-unidentified = "the stranger you keep
seeing"; identified-but-not-recognized = "a city guard") and compose
("Bob, a city guard"). A target gets, potentially, *both* lookups, woven
into one name.

## Three concerns that meet only at the naming step

- **Perception** (`docs/subsystems/perception.md`, unchanged) — *can V
  sense T at all?* Light, concealment, modality. Owns the visibility
  gate. This subsystem *calls into* it and otherwise leaves it alone.
- **Recognition / identification** (here) — *given V can sense T, what
  does V know about its identity?*
- **Self-presentation** (`Stuff.getPresentation()`) — *what does T call
  itself, viewer-blind?* The shared baseline the viewer-aware step builds
  on.

## The spine — `BeliefStoreMixin` (`lib/belief/BeliefStore.ts`)

A dumb, realm-namespaced keyed bag on `Character` (so every `Avatar` and
NPC carries it). Pure CRUD; all per-realm intelligence lives in consumers.

- Storage: `Map<string, BeliefRecord>` keyed `` `${realm}:${referent}` ``.
- Realms are string conventions, not a registry: `RECOGNITION`,
  `IDENTIFICATION`, `REGARD`, `DISCOVERY` exported consts.
- **Keyed on `referent.getIdentityPath()`**, never `stuffId` or a bare
  `templatePath` — `stuffId` is reboot-ephemeral and would imply the
  viewer "knows which runtime Stuff"; every player `Avatar` shares one
  `templatePath` (D17 stamps lineage and identity separately), so keying
  recognition on it would collapse every player into one shared record.
  `getIdentityPath()` is durable and falls back to the template path for
  anything with no minted identity, so the instance/type split still
  falls out for free: a minted identity (avatars, singleton NPCs) is a
  recognition referent; a shared template path (generic clones) is a
  type referent.
- Surface: `know(realm, referent, update?)` (coalescing upsert — only ever
  *raises* a name, never downgrades to null), `recall(realm, referent)`
  (O(1) point-get), `recallRealm(realm)`, `forget`, `forgetField`,
  `allBeliefs`, `loadBelief` (hydrate), `clearBeliefs` (evict).
- **The record spine** carries common fields (`realm`, `referent`,
  `knownAs`, `firstSeen`, `lastSeen`) plus a thin `payload`. **Payload
  rule: flag by default, value only for planned divergence.** `knownAs`
  is a *value* (faking/nicknames are planned). The identification realm
  stores a `typeKnown` *flag* — the type name is read live, never
  snapshotted.
- **Lazy liveness-GC**: `recall` drops a record whose referent no longer
  resolves to any live Stuff (`StuffApi.findAllByTemplatePath`). ⚠ Under
  load-on-use that includes a person who is merely NOT LOADED (offline, an
  unvisited zone), so a recall forgets them — slated
  ([belief-recall-forgets-the-absent-slate](../slates/tech-debt/belief-recall-forgets-the-absent-slate.md)).
  `knownNameOf(identityPath)` reads the recognition name without collecting
  (B106 — a maker's mark is known while the maker is away).
- `_beliefs` is **not** a persistent field of the host — records are their
  own Documents (see Persistence).

## The compose seam — `target.describeFor(viewer)` (the recognition face)

The viewer-aware naming step: `(viewer, target) → string`, called as an
instance method **on the target**. The consumer-intelligence layer over
the dumb store.

> **Home note.** The Api OO sweep retired `RecognitionApi` — the read
> surface (`describeFor(viewer, form)` / `perceivedKeywordsFor` /
> `kindFor`) now lives on the **`Stuff` base**
> (every thing can be asked what a viewer calls it; the no-face fallback
> is `getPresentation()`), forwarding to a **registered recognition
> face** — the `RecognitionLogic` singleton at
> `/platform/idea/api/recognition`, wired by
> `BootstrapManager.installFrameworkWiring` via
> `Stuff._registerRecognitionFace` (a lazy resolver, so the root `Stuff`
> module never imports perception). The write-sink (`learnIdentityOf`)
> lives on `BeliefStoreMixin` — the viewer's own memory.

Algorithm (per target):

1. Baseline = `target.getPresentation()` (viewer-blind).
2. Not a `Sensor & Perception` viewer → baseline. Can't *see* the target
   (`VisionModality.canSee`) → the maximally-obscured form ("someone" /
   "something"), never the true-name baseline. (A backstop — real
   visibility filtering happens upstream in `look`/scope-walk.)
3. Masked (disguise) → baseline (which already reads as the covering's
   `appearsAs`); the known name is withheld by not consulting recognition.
4. **Recognition** (instance, living beings only): `recall(RECOGNITION,
   templatePath)?.knownAs`. **Identification** (type, any `Identifiable`):
   the known type name. The two **compose** — `"Bob, a city guard"`; each
   applies alone; an unknown being renders the **bare stem** — its
   `shortDescription` ("a crossing guard"), else a species fallback —
   never its true name.
5. **`concise` is pure identity**: no worn-feature affix and no status.
   The two escalations are separate **forms** of the same call — the
   distinguishing worn-feature form ("… wearing a faded hi-vis vest") is
   `'distinguishing'`, which `perceivedKeywords` rides for *targeting*;
   the activity-status affix is `'presence'`. Keeping both off
   `concise` is what makes ambient act lines read "a crossing guard says
   …", not the whole life story.

   ⭐ The recognition behind a form — every perception gate and every
   recall — is worked out **once** and the forms are rendered from it
   (`RecognitionLogic`'s `recognitionOf` → `renderForm`). So
   `perceivedKeywords`, which wants `concise` and `distinguishing` for
   every candidate a walk visits, runs the sight gate once, not twice
   (call-security-performance, 2026-11). It lives for one call: a shadow
   can confer a sense between calls, so nothing is remembered across them.

   ⭐⭐ **They were separate METHODS until 2026-09-10**, and that shape
   was doing real damage: the only way to reach the richer two was to
   resolve a name eagerly for one known viewer, so a surface had to give
   up per-recipient naming to get them — and each had exactly **one
   caller**. Which form a sentence gets is the sentence's choice now.
   See [presentation.md](./presentation.md).

`describe` is **pure** — it runs for every perceived target × viewer on
every look / listing / MQL projection, so it never mutates memory. The
repeat-perception write fires on the perceive *controller* path, not here.

### Visibility gate — cycle avoidance

`describeFor` resolves `VisionModality.canSee` **lazily** via the
registered vision singleton's constructor (`StuffApi.findByTemplatePath`
→ `.constructor`), and the face itself is registered as a lazy resolver.
A *static* import of any perception module into the `Stuff` base would
drag the `Modality → Idea` subsystem into eval before `Idea` is ready
(recognition is reachable from the root `Stuff`/`Idea` graph via `Mml`
and the MQL projection), crashing boot. So `Stuff.ts` carries **zero
static perception imports** — the face arrives at wiring time.

## The prose path — one central `Mml` hook

`Mml.actor/thing/player/npc/location(stuff)` produce a **viewer-aware
lazy fragment** (`{ kind: 'ref' }`) whose display text is bound *late* at
`toString(viewer)` time, calling `stuff.describeFor(viewer)`
— falling back to `getPresentation()` when no viewer (logs, `refOf`).

⭐ **`Mml.actor` binds its TAG late at the same seam**, through
`stuff.kindFor(viewer)`, so a disguise hides not just a name but the
fact that a person is behind the figure. See
[messaging.md § The identity tags](./messaging.md).
Because `Scene.send` already materializes each frame body against its
recipient (`body.toString(recipient)`), **every scene line and look output
becomes per-recipient viewer-aware for free** — a broadcast names the same
target "Bob" to a friend and "a hooded figure" to a stranger, with no
change to the ~56 call sites. The client-data path
(`SubscriptionApi.projectFields`) applies the same routine to the
universal `displayName` field, so the inspection card and the scrollback
can't diverge.

## Recognition triggers — `introduce` + auto-introduce + repeat-perception

`viewer.learnIdentityOf(subject, name)` (`BeliefStoreMixin`) is the
single identity-learning sink (non-null name = introduction; null = a bare
sighting). All triggers funnel through it.

⭐ **It is gated to its writers** (species finalize): what a record says
beside the name — `learned`, `toldBy`, `believedKind` — is evidence, and
no script may forge it. The policy admits the viewer itself (a sighting in
`learnSurroundings`); a subject making ITSELF known (`FromMixin`
`AcquaintanceMixin` or `BondedMixin`, with `SelfSubject(0)` — an
introduction, a channel's, a kept animal named before witnesses); and the
two logic singletons that tell and observe (`RecognitionLogic`'s
`tellAround`, `PerceptionLogic`'s `observe`). `noteSeen` is gated to
`PerceptionLogic` alone, and the recognition face's `tellAround` to an
acquaintance telling as itself (`AllOf(FromMixin(AcquaintanceMixin),
SelfSubject(0))`). A test writes a record as the logic would:
`asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', …)`.

- **`introduce`** (`cmd/social/introduce.yaml` +
  `IntroduceController`): a social act, afforded by `AcquaintanceMixin` (on every
  Character; *making yourself, others and what you know known to
  others*), **NOT** `VocalMixin` — you can introduce yourself by speech,
  sign, or gesture, so it's modality-neutral and routes by perception, not
  earshot. `introduce` (self, `introduceSelf`) or `introduce <person>`
  (third-party, `introduceOther` — requires the actor already know the
  person's name; ⭐ **people only**: an animal is refused
  `introduce-not-a-person`, even one whose name you know). The body emits
  a public scene line on `act.deed` and, over the same recipient set
  (`MessageApi.getSensors(env)`), writes each recipient's record.
  **No content hook in the messaging substrate** — the body owns the
  write.
- ⭐ **`point <creature>`** (`cmd/perception/point.yaml` +
  `PointController`; species W6, D15, the 2026-12-17 ruling): telling
  what a creature IS. Introducing a person (who someone is) is social;
  telling what a creature is, is knowledge — **two verbs, one sink.**
  `AcquaintanceMixin.pointOut` says aloud what the teller believes (the recognition
  face's `tellingOf`: its name if it has one, its kind at the teller's rung
  — *"That's Pilot — he's a lambret."*, *"That's a lambret."*, *"That's
  some kind of lizard."*, *"That's Pilot."*), and every PERSON who
  perceives the teller holds a `told` record sourced to them
  (`learnIdentityOf(… { learned: 'told', toldBy, believedKind })`), true or
  not — an animal with a belief store hears it and learns nothing. ⭐ A
  told RUNG (*"That's something like a cat."*) teaches too: it is a floor
  under the listener's read, never dropped — a listener who could make out
  only *some small animal* now reads the told rung — and never a ceiling:
  one whose own read resolves a kind under it keeps their own. A told
  species is read as told (D12 step 2). The
  subject binds only a body that perceives (`requires: SensorMixin` — *the
  rose isn't a creature*); nothing to tell refuses `point-not-known`.
- **Auto-introduce** (the dialogue build's ambient trigger): the shared
  `AcquaintanceMixin.introduceSelf()` runs the same introduce act (scene +
  `learnIdentity` to all in range), gated by
  `viewer.recognizes(subject)` so it doesn't re-introduce
  to someone who already knows the actor. Fired on arrival by the
  `introduces` NPC brain (intrinsic — social NPCs name themselves to
  newcomers) and by `Mobile.autoIntroduceOnArrival` for players who set
  `social.autoIntroduce`. So you learn the bartender's name by walking in,
  and speech then renders it. See [npc-dialogue.md](./npc-dialogue.md).
- **A channel** (species W6 + the 2026-12-16 ruling): a plain post, a
  `chat join` (both ways) and a login (rejoining the channels you joined)
  call `AcquaintanceMixin.introduceOnChannel`, by each introducer's
  `social.autoIntroduceChannels`, sourced `learned: 'channel'` — never
  over a `met` or `told` record, and a reader who ignores or blocks the
  introducer learns nothing (a join or a login crosses no ignore or block
  in EITHER direction, and on a channel that permits anonymity introduces
  only people who have posted plainly there). A channel-only name still leaves the person a
  stranger to the *strangers* rule (`metInPerson`). Leaving a channel
  unlearns nothing. The rule and its costs: [chat.md](./chat.md)
  § Introductions.
- **Repeat-perception**: `LookController` fires `learnIdentity(actor,
  target, null)` for each perceived being on the look chokepoint (never in
  `describe`). First sight creates a null-`knownAs` stranger record; later
  sightings coalesce and advance `lastSeen`.

## Disguise — `Disguisable` + `getDisguise` (`lib/disguise/`)

- `DisguiseBearingMixin` (worn-side, on a `Garment` → `DisguiseGarment`)
  carries a `Disguise` descriptor `{ appearsAs, covers, masksIdentity }`.
- `DisguisableMixin` (on `Creature`) — a **viewer-blind** `getDisguise()`
  resolver over worn `DisguiseBearing` garments (live slot-scan) + one
  transient imposed slot (`setDisguise`/`clearDisguise`, active-effect, not
  persisted). Merge = union `covers`, broadest `appearsAs`, any
  `masksIdentity`.
- **`Stuff.getPresentation()` defers to `getDisguise()`** — masking lives
  at the baseline, NOT a shadow on the synthesizer. The viewer-relative
  half (withholding a *known* name) is `describe`'s job.
- v1 reveal gate is dumb: `masksIdentity` ⇒ withhold the known name, render
  the covering. Per-channel partial recognition is v2. Removal re-fires
  recognition for free (the worn-scan simply finds nothing).
- Ships one content item — a **hood** (`covers: [face]`, slot `head`).

## Viewer-relative targeting — the name-leak gate (`api/mql/scope-walk.ts`)

Keyword resolution shares the naming step's source. `candidateFor` builds
each candidate's `name` from `stuff.describeFor(viewer)` and
its `keywords` from `stuff.perceivedKeywordsFor(viewer)`
(tokens of the *perceived* name — `knownAs` if recognized, salient
features if not, the disguise's descriptors if masked; items keep their
ordinary keywords). The true name is never a keyword unless revealed, so
`look bob` resolves iff the room view shows the viewer "Bob".

- ⭐ **An ANIMAL keeps its authored keywords too** (pets build): a named
  cat is still a cat, so `pet cat` reaches Mouse. The gate is
  `isPersona`, not `isOrganism` — the same line as the naming step, where
  an animal's name is public and a person's is withheld. Found live: the
  moment she had a name, `look cat` found nothing.

- **Boundary**: the engine closes **direct** leaks (keyword resolution).
  It does NOT close **inferential** leaks (elimination, watching someone
  don a hood) — legitimate player reasoning.
- Ordinal disambiguation (`stranger:[2]`) is an index into the current
  candidate snapshot and carries no identity.

## `StatusMixin` (`lib/status/Status.ts`)

A settable activity-status line — "watching the empty road". Three
sources: the `status` verb, a runtime setter an NPC behavior pokes
(`setStatus`), and a static authored default (`authoredStatus`, the only
persisted field). Runtime overrides the default; clearing reverts to it.
Per-field invariant on the setter (collapse whitespace, reject over-long).
**Distinct from derived status-flags** (poisoned, glowing) — don't merge.

**A presence affix, not identity.** The status is *not* woven into
`getPresentation()` or the `concise` form (those are pure identity). It
rides `target.describeFor(viewer, 'presence')` — the presence-scan form,
asked for by the room occupant roll-call ("a crossing guard, watching
the empty road"), never by act-subject naming ("a crossing guard says
…") or the look-at header. That split is what keeps the status from
contradicting the act in flight; see [message-rendering.md] /
`SocialLogic.composeOccupants` for the one presence consumer.

## Identification — type axis, thin (`lib/identification/`)

- `IdentifiableMixin` marks an item whose **type** is hidden until
  identified. Its presentation (`shortDescription`) is the *unidentified*
  appearance ("a blue potion"); `identifiedName` ("a potion of healing")
  is revealed by `describe` only to a viewer who has identified it. This
  **inverts** the recognition direction (a creature's baseline is its true
  name and `describe` hides it; an item's baseline is the unidentified
  look and `describe` reveals the type).
- Keyed on the item's `templatePath` (v1 keys on templatePath only;
  appearance-keying — one template, many appearances — defers).
- **One thin trigger**: a scroll of identify (`IdentifyScroll`) *carries*
  the `identify <item>` verb (inventory-bucket contribution — the object
  affords it, not a mixin on the actor). On read, writes
  `know(IDENTIFICATION, templatePath, { typeKnown: true })`. Binary
  (unidentified ↔ identified); reusable (no consumption). The blue-vial
  demo row and its class were retired by the thing-rows build (no world
  placed it); the mixin's suite builds its own host. The masking mechanism supports item-identity *illusion* by design
  but no illusion content ships.
- **`payload.believedName` — a name the viewer holds and that may be
  FALSE.** The store is a record of what someone *thinks*, and until this
  existed nothing exercised that: every record was true-or-absent. A
  cursed identify plants one — a record indistinguishable from a real
  identification, naming a *different real thing*, so the lie is
  plausible. Absent ⇒ the referent's own `identifiedName`, i.e. the truth.

  Two consequences worth stating, because both are load-bearing:

  > ⚠ `know()` assigns `believedName` **unconditionally whenever
  > `typeKnown` is written**, rather than guarding it like its
  > neighbours. A type-learning act *replaces* what you believe the type
  > is, and an honest identification omits the field — so omitting it has
  > to CLEAR a planted name. Guarded, a curse would be permanent, and
  > finding out is the whole of how a holder recovers.

  > ⚠ It also gates the **prose**, via `viewer.knowsTrueTypeOf(target)`: a
  > misidentified item keeps its class's generic long description rather
  > than revealing the authored one, which would contradict the planted
  > name in the very next line. See
  > [magic-items.md](./magic-items.md) § *The class owns the
  > unidentified paragraph*.

## Regard — attitude axis, the third realm (`api/regard.ts`)

A **third belief realm** (`REGARD`), a sibling of recognition and
identification: the viewer's *attitude* toward a subject — how much it
likes / trusts / esteems them — stored as one **signed scalar**
(`payload.regard`, `-100..+100`; absent or `0` = no opinion) per directed
`(viewer → subject)` pair. Keyed by the subject's `templatePath`, exactly
like recognition — "the same Bob, three realms at one referent key": a
separate record from recognition's, not a field on it. Regard is the
per-viewer leg D&D charisma unbundles into (regard + renown +
susceptibility — see the reputation slate) and the *reciprocation /
social-embeddedness* primitive of the future reputation / Compact-
polity Sybil keystone.

- **Overwrite, not raise-only.** `know` *raises* `knownAs` and merges
  flags, but for `regard` it **overwrites** the scalar — the read-modify-
  write delta arithmetic and the normative clamp live in the consumer,
  never in the dumb store.
- **The regard face lives ON the viewer** (the Api OO sweep retired
  `BeliefStoreMixin (the regard face)`/`RegardLogic`): `viewer.regardFor(subject)` (absent → 0),
  `viewer.adjustRegard(subject, delta)` (the clamped accumulator, sealed
  `@Final @Unshadowable`), `viewer.setRegard`, `viewer.clearRegard`
  (`forgetField`), `viewer.regardsHeld()` (a `recallRealm(REGARD)`
  projection). The clamp + the eventual read-time decay (off `lastSeen`)
  live in `lib/belief/BeliefStore.ts` beside the store; callers narrow
  with `MixinApi.isBeliefStore`. The writers are ungated (parity with
  the retired Public statics — the trusted-relationship set spans
  principals no FromX policy can name); the seal owns the clamp.
- **Kind-agnostic edges.** The substrate stores no player/NPC marker and
  the same path serves player↔player, player↔NPC, NPC↔player, NPC↔NPC.
  The player/NPC distinction (trust-weighting, susceptibility) is a
  deferred *consumer* concern, never the edge's.
- **Orthogonal to `ContactsMixin`.** Contacts is *categorical* (which
  named list — `friends`/`foes`); regard is *scalar* (how much). Separate
  layers, bridgeable but not merged (a `foes` membership may later *seed*
  negative regard); see [contacts.md](./contacts.md).
- **Demo mutator.** `IntroduceController` warms each in-earshot recipient
  toward the introducee by a small bump — illustrative, riding a moment
  that already fires (the chronicle's demo-minter discipline). The real
  triggers (thanks / gifts / slights, NPC reactions) land with
  reputation / npc-behavior.
- **Deferred consumers (none built here).** Renown aggregation, per-circle
  vectoring, trust-weighting / eigenvector, social-graph display, NPC
  susceptibility, decay tuning, and verbs all project *from* this scalar
  later. The substrate ships designed-for-them but ships none of them.

## Discovery — the world-fact realm, the fourth realm (`DISCOVERY`)

A **fourth realm** (`DISCOVERY`), the belief store generalized from
*identity* memory to **world-facts** — "viewer V has found feature F." It
is the place-memory that belief.md long named as a future realm, shipped in
its **world-fact cut** (a found *feature* — a secret door, a hidden cache, a
trap — not room familiarity, still distinct). Added by the concealment build
(see [concealment.md](./concealment.md)):

- Payload is a bare `found?: boolean` flag (flag-by-default — no value
  divergence, unlike identification's `knownAs`).
- Keyed on the concealed thing's **discovery key** — a `Concealable`'s
  `getDiscoveryKey()`, defaulting to its `templatePath`, but an `Exit`
  (which carries none of its own) keys on a synthetic
  `` `${source.path}#exit:<dir>` `` handle so a secret door stays
  discovered across re-clones.
- Written only through `PerceptionApi.recordDiscovery` (`know(DISCOVERY,
  referent, { found: true })`) and read through `hasDiscovered`
  (`recall(...).payload.found`) — the presence face owns the sink, not
  the recognition face (the identity axis).
- **GC-exempt.** The lazy liveness-GC that reaps records whose referent is a
  dead Stuff is bypassed for `DISCOVERY` — its referent can be an `Exit`'s
  synthetic key with no live Stuff to resolve, so reaping it would forget a
  valid discovery. A found-flag is a cheap, durable, per-viewer world fact.
- Per-viewer isolation, no-inherit, and persistence (`beliefs` collection)
  are inherited from the store unchanged.

## Persistence — filled at mint, flushed at destruct (mixin-internal)

Module-private write-through in `lib/belief/BeliefStore.ts` (the Api OO
sweep retired `BeliefStoreApi`/`BeliefStoreLogic`; the mixin's own
`know`/`forget` drive it, and the session lifecycle is **the clone
pipeline's `hydrateFromSource`** on the way in and the `SelfOnly`
`viewer.evictAndFlushBeliefs()` on destruct — ⛔ `hydrateBeliefs()`
**retired 2026-10-02**, see below) over
`BeliefDocument extends Document` — a dedicated
**`beliefs`** collection, one document per `{viewerId, realm, referent}`,
indexed on `viewerId` **and** on `{realm, referent}` (both declared
centrally in `PersistenceManager.createIndexes`). The `viewerId` index
serves the forward direction (a viewer's fill + cleanup cascade);
the `{realm, referent}` index serves the **reverse** direction — "all
beliefs held *toward* subject X," the regard realm's renown / Sybil-
keystone data path (no consumer reads it yet). NOT one-big-doc-per-viewer
(the
`ContactsMixin` anti-precedent — 16MB cap, whole-array rewrites). Goes
through the `Document` wrapper (`find`/`save`/`delete`), not raw Mongo;
upsert keys on `{viewerId, realm, referent}` via a find-then-save (a read
on the *write* path — never the naming path, so the no-read constraint
holds; sequential single-viewer commands keep the race benign).

- **Filled once, by the clone pipeline**, through the declared
  `hydrationSource` — on every path that mints a body, with no call site
  in `Avatar`; **evict + final-flush** on `Avatar.onDestruct`;
  **per-record write-through** fired fire-and-forget from `know`/`forget`
  (inert when Mongo is closed — tests, pre-boot).
- **Write-through gate**: only a record that has *learned* something
  (`knownAs` set, or a payload flag) persists; bare null-`knownAs`
  strangers stay session-local.
- **No Mongo read on the naming path** — `recall` is pure in-memory; Mongo
  is touched only on fill + write-through.
- ⛔ **`hydrateBeliefs()` retired 2026-10-02 — one filler per path.** Once
  the clone pipeline drove the source (below), `Avatar.enter` read the map
  a second time per login; both loaded the same keyed map, so it was
  idempotent and invisible. ⚠ It was deleted on **proof, not argument**,
  because the failure mode if the map were ever unfilled is silent:
  `adjustRegard` is a read-modify-write with a write-through, so an empty
  map makes it **overwrite a stored opinion with the delta** rather than
  throw. Three separate facts are pinned in
  `lib/belief/__tests__/entryPoints.test.ts` — a body comes out of the
  pipeline already holding its stored opinion; a real `PrimaryAvatar` is a
  `viewerKey` row-2 host, so the source is driven rather than skipped; and
  the map is cleared only on destruct — plus a fourth test pinning the
  data-loss shape itself. The tests were sabotage-verified (stubbing
  `hydrateFromSource` to `'skipped'` turned 4 of 7 red) before the call
  was removed.
- **⭐ `viewerKey` — the four-viewer table (pets build, 2026-09-15).** A
  belief record is keyed under a **durable unique** key, or not at all:
  a `Persistable` viewer kept under a key of its own → its own `(scope, key)`
  record, carried as a `BeliefSlice` in `holder_snapshots` (a named animal); a
  minted identity (`getIdentityPath()` ≠ template — an Avatar, a `Cast`) → the
  `beliefs` collection under that identity; a singleton → `beliefs` under
  its template path; anything else → session-local. ⚠ Before this,
  `viewerKey` was `getIdentityPath()` unconditionally, which was correct
  only while every belief-holding NPC happened to be a singleton — two
  sentries from one row **shared one record**. And the then-`hydrateBeliefs()`
  had exactly one caller (`Avatar.enter`), so an NPC's opinion of you was
  written and never read — the rows piled up in Mongo while its regard
  reset on every restart.

  ⭐⭐ **Fixed 2026-10-01 by a DECLARATION rather than a hook.**
  `BeliefStoreMixin` declares
  `hydrationSource = { name: 'beliefs', required: false }`
  plus a `hydrateFromSource` static, and the CLONE PIPELINE drives it —
  **whether or not the host has a record.** That last clause is what
  makes it reach a singleton at all: the slice half (`hydrateSlice`) is
  driven by `PersistableLogic.restoreState` and only when a record
  carries this layer's slice, so a `Cast` was never driven. `Cast`'s own
  `onCreate` override is deleted.

  ⚠ `viewerKey(host) === null` is a SKIP covering two hosts for two
  different reasons: one that keeps its own record (reading here too
  would load its beliefs twice and let the copies diverge) and one with
  no durable identity (a stray's regard is session-local by design).
  ⭐ At mint a to-be-named animal is the second; naming it promotes it to
  the first, and `materialize` then fills it from its own record.
- ⭐⭐ **One store per person, whatever body they are in** (sweep-2 review). A
  player's body, a shade and a circle's body all answer the same identity, so
  all three read and write the same rows: a shade knows whom the person knew,
  and what it learns while dead is the person's when the body comes back. No
  copy is carried and nothing is merged. ⚠ From the pets build until then it was
  not so. A player's body files its record under its own identity, and that key
  is explicit, so the rule *keyed → its own record* took every player's memory
  into the body's snapshot, where no other body could read it. The rule now asks
  whether the key is the host's OWN, and not merely whether it is explicit.
- **Writes are in order, per person, and a read waits for them.** A death, a
  return and a sign-out each stand up a body moments after the last one wrote.
  The final flush writes only what has not landed.
- **A role holds no opinion.** `keepsPersonalRegard()` is a `@hook`,
  false on `platform/agent/Extra` (a role-filler) and true on `Cast`
  (a person): the shopkeeper-as-role remembers nobody, the named
  shopkeeper remembers you.
- **`learnedBeliefs()`** is the capture surface (never
  `allBeliefs().filter(...)` — `lint:whole-table`).
- **Cascade-ready, not cascade-owning**: owner-keyed + `viewerId`-indexed
  so a future account-deletion cleanup cascade (`deleteMany({viewerId})`
  on an account `aroundDelete`, plus a liveness-GC backstop — GDPR/erasure)
  can purge it. The cascade itself is the persistence layer's job; no
  account-deletion hook exists to wire today.

## ⛔ A cast of a face is a likeness, never a disguise (ceramics W7, M9)

A living body pressed into a mould (`impress <person> in plaster`) leaves a
**likeness** — `TangibleMixin.leaveImpression` answers the commons
`likeness` row and nothing else — and the cast is a mask of how they looked.
⚠⚠ It confers NOTHING to belief: no realm is written by the impression, the
cast, or anybody holding or wearing it, and a viewer's recognition of the
holder is untouched (`Mould.envelope.test.ts` asserts it). Disguise stays
`Disguisable`'s, and a likeness is not one. See [mould.md](./mould.md).

## Deferred tails

- **Aether id-aug + anonymity** (deferred) — an `AugmentMixin` broadcast over
  the aether to attuned receivers, calling the same `learnIdentity` sink,
  anonymity via an `identity.broadcast` setting. **Not built**: the design
  axes (reception attunement-vs-innate, disguise orthogonal-vs-pierce) are
  unresolved AND the augmentation substrate is itself being retooled. The
  explicit `introduce` verb is the shipped core trigger.
- Identification's **pedagogical instrument seam** (`analyze X with Y`,
  real Material-substrate chemistry), **partial identification**,
  experience-/social-ID verbs. (**Misidentification** is no longer
  deferred — `believedName` above ships the belief-vs-truth split and the
  cursed identify scroll plants one. Illusion *content* still doesn't
  ship, but the mechanism it would ride does.)
- **Place-memory** — the *feature-discovery* cut shipped as the `DISCOVERY`
  realm (above); *room-familiarity* place-memory is still a future realm,
  alongside the shipped recognition / identification / regard / discovery
  set. (Crowd verbosity — density-aware, similarity-grouped occupant
  collapsing — shipped instead as `composeOccupants` +
  [social-graph.md § Display lensing](./social-graph.md#display-lensing--the-per-viewer-occupant-block).)
  Player-set **nicknames**, memory **decay**, voice/scent recognition, MQL
  compound feature-handles (`talk to tall-stranger`).

> **Stale doc to correct (perception.md):** the `RecognitionShadow`
> example in `perception.md` (and the recognition-slate's
> `getPresentedIdentity`-shadow design) is superseded. Recognition is NOT a
> Shadow — it's the explicit `describeFor` entry point;
> disguise is NOT a shadow on the synthesizer — it's `getPresentation`
> deferring to `getDisguise`.

## Naming across the sandbox boundary

`describeFor` / `perceivedKeywordsFor` route through
`SecurityApi.projectAcross` (see
[call-security.md](./call-security.md)). `describeFor` is the one place
the engine answers "what does THIS viewer call THAT thing", and both
halves routinely sit on opposite sides of a circle: a channel post from
the field renders for a recipient inside one; `who` from inside renders
every field person for a viewer who isn't. The walk (perception, light,
disguise, belief) then reads the far object and the boundary denies it.

Naming is exactly what the doctrine already permits to cross — a pure
read yielding text — so the projection runs under an omni root when,
and only when, the two are on opposite sides.

One consequence worth carrying: **an unlit room makes its occupants
unnameable.** `canSee` fails at `pitch-black`, `describe` falls back to
"someone" / "something" for everyone present, and `dm <name>` cannot
resolve a target at all. See [sandbox.md](./sandbox.md).

---

## History

**2026-09-11 — the describe family collapsed to one call.** The read
surface was four methods (`describeFor` · `describeWithStatusFor` ·
`salientFeatures` · the viewer-blind baseline); it is now
`describeFor(viewer | undefined, form)` with six forms. ⭐ The shape was
doing real damage: the two richer faces had **one caller each**, because
the only way to reach them was to resolve a name eagerly for one known
viewer and give up per-recipient naming. See
[presentation.md](./presentation.md) (presentation build, MR !255).
