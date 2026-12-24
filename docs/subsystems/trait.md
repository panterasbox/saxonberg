# Traits — the personality layer

The **trait substrate**: CK3-style opposed-pair dispositions modeled as
*competence for dispositions* — a character's personality is a **derived
aggregate over a ledger of disposition-valenced acts**, never an assigned
stat. Traits are the personality **input the NPC brains read** and the
**innate baseline for `regard`**. This is the trait analogue of the
[advancement](./advancement.md) measurement substrate, applied to
*character* instead of *skill*; the two share one authored `ActSignature`.

Home: `lib/trait/` (value-objects + the ledger Document), `api/trait.ts`
the owner face on `DispositionedMixin` (`lib/trait/Dispositioned.ts` — the Api OO sweep retired `TraitApi`/`TraitLogic`).

Scope of this build: the substrate + two read-only consumers (behavior +
regard baseline). **Stress / composure (job 3)** — the equanimity Reserve,
the break condition, the cope-drinking→tolerance spiral — is a deliberate
follow-on (the `traits-stress` build); see [reserve.md](./reserve.md).

## The model — derive-don't-track

A trait is **never stored**. The durable state is the append-only
`DispositionEntry` ledger; a character's position on each axis is **derived
on read** over it, exactly as `Competence` derives over the Transcript.
Re-tuning the estimator re-derives who someone is without rewriting a row.
There is **no stored trait field** — `DispositionedMixin` owns no fields; it
reads the owner-keyed ledger, mirroring how competence is read from the
owner-keyed Transcript.

### The roster — `lib/trait/Disposition.ts`

19 opposed-pair axes: CK3's *personality* core (13 direct keepers), 3
reframed for this world (`boldness` ← Brave/Craven; `fairness` ←
Just/Arbitrary; `worldview` ← Cynical/Zealous, recast idealistic/cynical
with no faith hook), and 3 native additions — `curiosity`
(Curious/Incurious, central to a learning game), plus `candor`
(Candid/Guarded) and `warmth` (Warm/Aloof), **added 2026-09-04 because
content had already authored them and the roster was silently dropping
them.** Candor is not honesty (truth vs lie, against forthcoming vs
withholding — a guarded person tells you nothing and lies about none of
it); warmth is neither sociability (how much company you seek) nor
compassion (how you answer suffering). Everything CK3 handled via its *other* trait
categories is left to Saxonberg's own systems (education → advancement,
congenital → race, health → vitals). Each axis has a durable `key` and two
pole labels; `DISPOSITION_KEYS` is the validation array. **Polarity:** a
positive valence drives toward the `positive` pole.

### The ledger — `lib/trait/DispositionEntry.ts`

A plain `Document` (one row per disposition sub-check) in the
`disposition_events` collection, indexed on `owner`. The **sibling** of
advancement's `TranscriptEntry` (the renown↔regard / transcript↔chronicle
"sibling, not child" pattern): the `deed`/`claim` provenance *concept* is
reused, but the schema is `{disposition, valence}` (an opposed-pair axis +
a signed magnitude). `owner` is keyed on `templatePath`; `disposition` is
the durable axis `key` (not its templatePath), so a roster re-path leaves
evidence valid. Two ledgers, one authored signature — "instrument once."

### The estimator — `lib/trait/TraitPosition.ts` + `TraitBand.ts`

A pure static-method value-object (no state, no instances) — simpler than
advancement's BKT. Per axis:

- **position** = `baseline +` the signed Σ of `valence · decay(now − when)`,
  clamped to `[-100, +100]` (the regard range). The baseline is zero for a
  person and the kind's temperament for an animal (§ *A kind's
  temperament*) — a resting point, not evidence: it adds no mass. Sign picks the pole; magnitude is how
  pronounced.
- **mass** = Σ of `|valence| · decay(...)` — the accumulated evidence
  weight, which drives the **`TraitBand`** lifecycle: `unformed` →
  `defined` → `entrenched`. A strongly Generous and a strongly Greedy
  character are both *entrenched* on `generosity`, at opposite poles.

Decay is **game-time** (the renown clock, not participation's real time):
character forms over an in-world lifetime. Each axis is independent this
build; cross-axis propagation is deferred.

**Entrenchment resists drift, emergently** (the resolved design decision):
because position is the *raw clamped sum*, an entrenched axis whose
consistent evidence has pinned it at the rail barely moves under more
same-direction evidence, while an unformed axis moves the full amount. The
clamp is the inertia — there is no explicit damping term. *Consequence /
limitation:* drift in the **opposite** direction (a reversal) is not
specially resisted; a normalized/bounded-by-construction position with
explicit inertia is the deferred richer model.

The dials are AppSettings-driven (`traits.decayHalfLifeDays`,
`traits.definedThreshold`, `traits.entrenchedThreshold`,
`traits.pronouncedThreshold`, `traits.compatibilityScale`), read in
`TraitLogic` and passed into the pure value-objects; fixed fallbacks serve
the unwarmed (unit-test / pre-boot) path.

## The owner face — `DispositionedMixin`

The Api OO sweep retired `TraitApi`/`TraitLogic`: the family lives ON
`DispositionedMixin` (composed into **`Actor`** since the species build,
2026-12 — every acting body, an animal included, has a character derived from
evidence; it was `Character`'s), P4-named per ledger — ⭐ `imprintFromTrope` (the ONE write door since
tropes build 1, gated to the trope matcher; every deed row cites its
`trope`, `actId` and, for per-other repetition, `counterparty` — see
[narrative.md](./narrative.md)) /
`dispositionEntries` / `traitPositions` / `traitPosition` /
`pronouncedTraits` / `compatibilityWith` / `regardBaselineToward` /
`seedTraitClaims` / `seedSpeciesTemperament`. Writers are `SelfOnly`-gated and sealed (`@Final
@Unshadowable`); reads are ungated; callers narrow with
`MixinApi.isDispositioned`. The estimator + mint path formerly hosted
in the hot-reloadable `TraitLogic` singleton at `/platform/idea/api/trait`, gated
`FromModule("/api/trait#DispositionedMixin")`. Internals are module-private free
functions (no intra-singleton `this.x()` to trip the gate). Surface:

- `recordSignature(owner, signature, opts)` / `recordDeed(owner, subcheck,
  opts)` — append: fan **only** the `dispositionValence` channel of a
  shared `ActSignature` into rows (the `discipline` channel is
  advancement's). No-op without a durable owner key, a connection, or any
  disposition-valence on the act.
- `entriesFor(owner, disposition?)` — the owner-scoped reader.
- `positionsFor(owner)` / `positionFor(owner, axis)` / `pronouncedFor(owner)`
  — derive-on-read; `pronouncedFor` returns the *defining* axes the
  self-view and brains consume (most pronounced first).
- `compatibility(a, b)` — the trait-compatibility scalar (below).
- `regardBaseline(viewer, subject)` — the regard baseline (below).
- `seedClaims(owner, seeds)` — seed `claim`-kind evidence (below).

**Layering:** the trait layer depends on advancement (the `ActSignature`
*type* only — no runtime edge) and on belief's `BeliefStoreMixin (the regard face)` (one-way).
Neither advancement nor belief gains any dependency on the trait layer.
**Gated-API actor-from-context:** `owner` is the *subject of the act*
(established by the recording call site), never a spoofable actor param.

## Compatibility → the regard baseline (Job 2)

`compatibility(a, b)` is the scaled dot product of the two characters'
shared-axis positions: same pole on an axis contributes positively, opposed
poles negatively, a neutral side ~0; divided by `traits.compatibilityScale`
and clamped to the regard range. It is symmetric and derive-on-read.

`regardBaseline(viewer, subject)` is the trait-layer baseline: a stored
interaction-driven regard row **governs** once it exists (even at value 0 —
presence of a row means interaction has spoken); absent one, the innate
compatibility is the starting regard ("sets the *starting* regard…
interaction moves it from there"). It is **derive-on-read — nothing is
written to belief**, and belief never reads the trait layer. Consumers
(brains, future dialogue warmth) call `viewer.regardBaselineToward(subject)`.

## Behavior (Job 1) — the demonstrator brain

`lib/behavior/converses.ts` is the demonstrator: a trait-aware chatter
brain that reads `host.traitPosition("sociability")` and modulates
its speech — a Gregarious host holds court (warm `chatty` pool); a Shy host
mostly stays quiet, speaking tersely on the rare turn. This is the first
brain to read the trait layer, establishing the allowed **behavior → trait**
read edge (brains may read traits; the trait layer never reads behavior).
Wired onto the cast when it shipped (the bar's first crew): a gregarious,
loud bartender contrasted with reserved, near-silent ones. The 2026-12 cast
(culture-language W8) carries no `converses` pool yet: Tolla's idle and
chatter lines are her own, and the other four wait for their profiles. Broad trait-awareness across the brain set is left
to the dialogue / follow-on builds (light touch by design).

## Cast personality at spawn — seeded `claim` evidence

Authored NPCs need their defining character *immediately*, but
derive-don't-track means a fresh ledger is near-neutral. The resolution
(mirroring char-gen's chronicle/transcript claim-seeding): seed disposition
**evidence**, not a stat. `BehavedMixin` carries a declarative
`dispositions: ClaimSeed[]` field; at `onCreate` it seeds those as
`claim`-kind rows via the host's own `seedTraitClaims` — **once** (idempotent across
re-clone / CMS go-live: it skips if any `claim` row already exists). So
Tolla Ninthall derives shy, honest & temperate, Bev Castellane gregarious, etc. — personality that
came from a seeded history, not a slider. (This is the deliberate
behavior → trait edge the demonstrator brain also establishes.)

⭐ `dispositions` is `seed: true, seedWhenAbsent: true` (species build): a
`FieldMeta` flag that makes the applier's phase 3 call `seed<Field>` at mint
**even when the row states none**, so every NPC person gets its people's seed
(below) whether or not its row authors a dossier. The dossier guard ignores
`archetype: 'species'` claims.

## ⭐ A kind's temperament (species build, 2026-12)

A species with `Mind` carries a `temperament` — `ClaimSeed[]`, an axis and a
signed valence (the sign is the pole, the size the weight); an unknown axis, a
zero, a weight over 100 or an axis twice throws at the setter. What it MEANS is
decided by the species' other capability, never a flag
([race.md](./race.md) § *A species temperament*):

- **Without `Personhood` — a resting point.** `DispositionedMixin` passes the
  temperament as the estimator's baseline, so evidence displaces the position
  and it decays back to the breed's leaning, not to zero. Every minded animal
  row rests at **±30** (over `traits.pronouncedThreshold` 25, so the lean is
  named at rest; band `unformed`; about five unit acts of fresh contrary
  evidence take it under the line). The five fish read theirs through
  `kind/fish`.
- **With `Personhood` — a light seed.** The baseline is zero, and
  `seedSpeciesTemperament()` writes the people's values once as `claim` rows,
  `archetype: 'species'` (idempotent on that archetype), at char-gen's confirm
  and at `BehavedMixin`'s NPC seed. Weight **±3**: below every band, heavier
  than nothing, and a week of contrary acts outweighs it — it never prints
  a trait on a minute-old character, and player traits stay hidden as
  before. A per-process settled set means an Extra's copies cost one ledger
  read. ⭐ **A people's seed comes from the body only** (owner, 2026-12-17), on
  the six temperament axes — patience from lifespan, boldness from size and
  predation, sociability from social ecology, curiosity from the senses,
  temperance from metabolism, composure from physiology; every other axis is
  learned, and is culture's to seed (below). The human (the baseline)
  and the tiefling (a human body) seed nothing, nor do ghoul, satyr and the
  shade. The table is species-slate § *The kit's seeds*.

## ⭐ A culture's seed (culture-language, 2026-12)

A culture row's `seed:` (`[{ disposition, valence, expresses }]`, every line
citing the culture claim it comes from) is laid by the person's
`PersonaMixin.raiseIn` — once, when no claim stamped **`archetype:
'culture'`** exists — through the same `seedTraitClaims` door, beside the
species seed. It fades like any claim as the person acts. Callers are
`embody`'s commit (every player, raised in Terminus, whose row seeds
nothing) and a `Cast` row's `upbringing:`. Ninefold Hold seeds `constancy`
+30 (*stone keeps*) and `candor` +30 (*a trading people lives by the stated
word*), the valences as authored on the row. ⛔ The seed is the only trait
effect a culture has: nothing reads a person's culture afterward
(`lint:no-degree`). See [culture.md § The upbringing](./culture.md).

⚠ Trope evidence now reaches an animal that acts in a trope, but only when the
ledger key names that body alone (`getDurableHandle() === getIdentityPath()`):
generic clones share a path and would pool evidence across a herd, so the
write is skipped for them — and for Extras, which stopped pooling too.
`Equanimity`'s temper read keeps its person gate (an animal's temper weights
are not designed).

## The self-view — `traits`

`cmd/charactergen/traits.yaml` + `platform/idea/cmd/charactergen/TraitsController.ts`
— a zero-arg, self-only, read-only verb (the `chronicle` / `competence`
shape), Persona-afforded via `Persona.commandContributions.self`. It renders
each pronounced axis as **pole label + band** ("Gregarious — entrenched"),
never the raw signed magnitude — the same honesty firewall competence keeps.

## Layering diagram

```
behavior (converses brain, BehavedMixin seeding)
   │  reads / seeds
   ▼
trait  (DispositionedMixin / lib/trait)
   │  reads ActSignature type            │  reads (one-way)
   ▼                                      ▼
advancement (ActSignature)            belief (BeliefStoreMixin (the regard face))
```

## Deferred

Stress / composure + the break condition + cope-drinking→tolerance (the
`traits-stress` follow-on); cross-axis evidence propagation; a richer
compatibility kernel (CK3-style cross-axis attraction); explicit
drift-inertia (the normalized-position variant); full-surface
disposition-valence authoring (only a starter set rides authored
`ActSignature`s today); npc-dialogue voice-from-traits (consumes the
readable trait-position).

⚠ **Superseded (tropes build 1, 2026-11):** the valence channel, its graft
and `imprintSignature`/`imprintDeed` are gone; the blood gift is a `give`
beat the roster's *The Gift of Blood* / *Answering the Call* read. The
history below is kept for the record.

⭐ **The channel is CONNECTED (blood-economy build, 2026-10-04).** For a
year `dispositionValence` was *read-but-ignored* — it appeared in no
authored YAML and `imprintSignature`/`imprintDeed` had no production
caller. The blood gift is the first live consumer: `AdvancementMixin.
creditSignature` now grafts the valence channel onto the host's trait
ledger (`if (isDispositioned(this) && signature.dispositionValence?.length)
this.imprintSignature(...)` — a self-call from the host's own frame, which
`SelfOnly` allows), and `donate` credits a player's own-blood gift with
`BLOOD_GIFT_SIGNATURE` (generosity always, compassion when the lot was
short). So a donor's `traits`/`score` now print a generosity band derived
from deeds, not an empty ledger. The intended writer remains **authored
moments**, not reactive inference ([narration-slate](../slates/engine/narration-slate.md));
full-surface valence authoring (beyond the gift) is still the deferred
work above.


## The standing witness

After each append is persisted, the ledger calls
**`SubscriptionApi.poke(SUBSCRIPTION_SOURCES.mql, null, { durableSubject: subject })`** — a direct method
call on the one consumer that cares.

Every standing here derives on read, which works fine for a verb (you
ask, it computes) and not at all for a **live figure on a client**,
which has to learn its number changed without asking. This is that seam.

⚠ **It is deliberately NOT an `EventApi` broadcast.** The bus is for
genuinely global signals with unknown consumers; this has exactly one
known consumer, so it is a method call. An earlier cut of this build did
mint a bus event per ledger — six classes — and they were not merely
redundant, they were **wired to nothing**: the dependency index cannot
match a durable `templatePath` through a `ChangeSource`. See
[mql-subscription.md](./mql-subscription.md).

⚠ **After the write, never before.** A consumer that recomputes must not
read a ledger missing the row it was just told about.

## ⚠ Trait position and the live dashboard

Trait position is **not** a subscribable standing figure, and that is a
design constraint rather than an oversight — see
[mql-subscription.md](./mql-subscription.md) and
`docs/slates/society/psychology-slate.md`. The vocation rests on
**self-other asymmetry**: you cannot read yourself, another person can,
which is *why the profession exists*.

⚠ **The `traits` and `score` verbs do self-report today.** That predates
the psychology slate's framing and contradicts its stated premise that
"the engine derives `TraitPosition` and shows nobody, so privacy is
free." Whether those verbs keep self-reporting is a **product decision
the psychology build has to make**; it is called out here so it is
found deliberately rather than rediscovered.

## The identity build (2026-09)

Two things landed here from `design/dossier` (MR !248):

- ⭐ **`lint:dispositions`** — an authored `dispositions:` seed naming an
  axis that does not exist is written, read back, matched against
  nothing, and contributes to no trait position, **silently**. Five
  authored valences across four rows were landing nowhere; two were real
  vocabulary gaps (`candor`, `warmth`, added), two were renames (`greed` →
  `generosity: -N`, `gregariousness` → `sociability`). The gate also
  catches an **out-of-band valence**, which the estimator clamps — so an
  authored 500 reads as 100 and nothing says so.

  ⚠ It is a **move, not an invention**: `lib/npc/tree.ts` already
  validated `trait:<key>` dialogue guards against `DISPOSITION_AXES`, for
  one consumer at one seam. The gate applies the same vocabulary to the
  **seeding** path, at build time, across every shipped pack.

- ⭐⭐ **`DispositionEntry.archetype`** — which archetype minted a claim
  row. `kind` separates *authored* from *earned*; it does not separate an
  **archetype claim** from a **deviation claim**, and
  `deviation = current derived − archetype baseline` is uncomputable
  without knowing the baseline. ⚠ One field now, **unrecoverable later**.
  See [identity.md](./identity.md).

⚠ `dispositions:` stays on **`BehavedMixin`**, deliberately: both
identity rungs have brains, and *a role-filler still has a personality* —
it simply never changes. A role is a mask, not a life.

