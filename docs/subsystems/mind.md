# Mind — equanimity

Every mind carries **one meter, equanimity**: how steady it is, the mental twin of endurance. Fear spends it, the
body slows its recovery, sleep, company and a liked mouthful restore it, and four readers feel it. A person feels it as
a word; nobody else ever sees it, and only a smartwatch on the person's own wrist gives it as a number, to them
(`measure calm`, [timepieces.md](./timepieces.md)). Built by the mind build (2026-12); its design is
[mind-slate](../slates/engine/mind-slate.md) (tier 1), and tiers 2–3 (conditions) are content on this later.

⭐ **Every input and reader below was walked through the lenses as content, one at a time, with the owner (the content
review, 2026-12-05).** They are the examples later work will copy, so each says *why* it is shaped the way it is. The
rule that runs through the fear inputs is **surprise**: what you did not see coming frightens; what you chose or
expected frightens less, or not at all.

## Who has a mind

`EquanimityMixin` (`lib/mind/Equanimity.ts`) composes on exactly the classes whose instances are a mind: `Avatar`
(all three bodies), inside `CastMixin`, `Mercenary`, `Beast` (so `DraftAnimal`) and `KeptAnimal`. Never `Creature`
(corpses, silkworms, ranched stock) and never `NPC` (every `Extra` — a role is a mask that never changes; an Extra's
words still count toward somebody else's company). `Equanimity.hosts.test.ts` pins the set.

Whether a body **has** a mind is its species' answer — whether its class composes the `Mind` capability (species build,
2026-12; [race.md](./race.md) § *The species decomposition*). `mind:` on the row is the body states that feed it, from
`hunger · thirst · tiredness · pain · cold · heat · filth` (`MIND_FEEDS`, `lib/mind/MindFeed.ts`). A plant, a fungus
and an insect (the bee, the silkworm) compose no `Mind` — absent is absent; the retired `mind: none` sentinel is a
`lint:species-classes` finding. The `Animal` class's initializer is `hunger, thirst, tiredness, pain, cold, heat`, so
every animal has it; `kind/hominid` adds `filth` (a person minds being filthy; a pig in mud does not); the `Mind`
default `[]` is a mind with no body to feed it (the shade, the constructed people). An unknown word throws at apply.
The same capability carries the kind's `temperament` ([trait.md](./trait.md)).

**The person half** — the word, the break, the stretch, the trait weights — applies only where the body is a
person (`isPersonMind` = has a mind **and** `isPerson()`). An animal carries the body half (inputs, fear, a liked feed, its keeper's company) and is read only by its
edge in a fight; it never faints and has no word.

## The stock and the word

The `equanimity` reserve, 0–100 %, theme `mind`, installed full and lazily (at the first read and on restore — a
body's species is not known at construction). Read **stored**. Bands: steady ≥ 75 · unsettled ≥ 50 · frayed ≥ 25 ·
ragged; a band is left upward only `mind.bandHysteresisPct` (2) past its line.

The word rides `bodyState().mind` onto the BODY row (after sleepiness, only below steady) and speaks on `self.body`
through a `FeltLadder` built `{ everyStep: true }`, seeded from the stored level before any change: each worsening
once (*You feel unsettled.* · *Your nerves are fraying.* · *You are ragged, worn down to the last of yourself.*), each
step back (*You feel a little more yourself.* · *You feel less on edge.*), and *You feel steady again.* at the top.
While watched and below steady, a game-clock alarm reads the mind inside the hour so an idle person hears it lift.

## What spends it — `jolt(size, cause)`

The one spend. `start · fright · shock` spend 10 · 30 · 60 (dials), × the boldness weight (bold ×0.6 … cautious ×1.4;
1 with no traits). Ignored unless conscious. A second jolt in the same game second spends only its excess and says
nothing more (a dart is a trap and a wound). Each says its line (*You start.* · *Your heart is hammering.* · *A cold
shock goes through you.*). Producers narrow (`MixinApi.isEquanimity`) and call `jolt` or `joltSoon` (fire-and-forget,
reported, never thrown):

| producer | where | size | why (the content review) |
|---|---|---|---|
| a wound | the mixin's `afflict` override, a `trauma` record | by severity on the harm scale's own lines (a start below `CLOT_SEVERITY` — a wound that clots by itself — a fright below `AVULSION_SEVERITY_FLOOR`, a shock past it), then by **surprise**: none for harm you consented to (held for an operation; a non-lethal bout you opened), one size smaller in any other fight you are in, full otherwise and for a defender caught unawares | what rattles people is harm they did not see coming |
| a trap | `HazardMixin`'s resolvers, beside the spring | the hazard's `frightens`, else fright; **one size smaller if you had found it or set it** (read before the spring reveals it) | searching first makes the Delve less frightening as well as less painful |
| an ambush | the combatant's `onSessionEntered`, reading the fight's `ambushed` flag | fright to the target; **a start to every mind in the place that did not perceive the attacker** | being jumped startles the whole camp; whoever saw it coming is not startled |
| a death seen | `ConditionLogic`'s die, before the split | shock, when the dead was a person — **only for those who perceive it**; **the killer takes a fright** | witnessing death is the worst ordinary shock; the killer knew it was coming |
| your companion dying | the same | shock (one jolt), for the animal that chose you or **anyone you hold in high regard** (`mind.companionRegard`) — never party membership alone; must perceive it | grief scales with closeness, and regard is the honest measure of it |
| an authored sight | `behold(sight)` — arriving (`onMoved`), `look` | the row's `frightens:`, **worn down by exposure** | familiarity calms |
| against the grain | `NarrativeLogic`, after the telling | silent; **a start for a defined lean crossed, a fright for an entrenched one** | character has inertia |

**`frightens: start | fright | shock`** is a `VisibleMixin` field — a property of a sight. A meeting counts at most
once a game day; each day's meeting takes a size off (`frightSeen`, persisted on the body's record: `steps` and the
last meeting), down to nothing, and `mind.habituationRecoverySec` (a week) away gives one size back.

⭐⭐ **Authors: `frightens:` is for the rare, genuinely unsettling sight** — a gallows, a bone pit, the Delve's black
doorway — never atmosphere. A fright everywhere is a fright nowhere, and keeps every visitor frayed. A dungeon is not
twenty marked rooms; it is one, at the threshold.

⭐ **Against the grain is SYMMETRIC by design.** A greedy person acting generously is as unsettled as a generous one
acting greedily: the story is *this isn't like you*, not guilt. The kernel holds no moral opinion; a reading that only
"bad" acts cost belongs in a moral pack, never here. It fires only where a pack writes traits.

## The break

A **shock** on a mind already **ragged**, a person's, conscious and not dying: the faint. It afflicts
`/platform/idea/Condition/mind/faint` (`sedation` — the body reads `unconscious`), lies the body down, and says *Your
nerve goes. The room tips, and the floor comes up to meet you.* — the room sees *Ana's eyes roll back and she drops to
the floor.* After `mind.faintSec` (45) game seconds the mixin's alarm (or the first read past `faintUntilS`, so a
restart mid-faint comes round) relieves it: *You come round on the floor, shaking.* / *Ana comes round, shaking.* The
spend still lands; they come round ragged. Ordinary strain bottoms out at ragged.

**Never where going down would itself kill** (the owner's ruling): immersed past the surface, the shock spends and
says its line and nobody faints. (A climb is a crossing, not a held state, so no body is mid-climb when a shock
lands.) **In a fight the faint is honest** — the fight's own rules (subdue or lethal, mercy) decide what a downed
person's foe may do.

## What restores it

- **The recovery chain.** Equanimity is one more `CoupledConsumer` (metabolism.md): the chain supplies posture, the
  rest read (a bed beats rough ground), thirst and tiredness; the consumer's own `throttle` carries the mind's feeds —
  hungry ¾ · starving ½ · sore 0.9 · hurting ¾ · agony ½ · shivering ¾ · overheating ¾ · filthy all over 0.9
  (multiplied) — and a night asleep drunk (×½, *You wake, but the sleep did you less good than it should have.*). It
  costs no satiation or hydration: starving halves recovery, never stops it. Seeded at 9.4 %/h seated at rest quality
  1, and **asleep at `mind.sleepFactor` (2) times that** — sleep is what resets you; lying awake still counts, less.
- **A bodiless mind** (the shade — `!isLivingBody()`, so the chain never runs) recovers on the mixin's own clock at the
  reference rate, unthrottled.
- **Company — a two-way exchange.** Whoever speaks or emotes in a place (`Vocal`'s emit, `Soul`'s room emote) — a
  player, a Cast member, an Extra with no meter — calls `noteUtterance(speaker)` on every mind there. A mind that speaks
  marks who was there to hear it; a mind that hears marks who spoke, **unless it holds the speaker in negative regard**
  (an argument does not comfort). Someone is company once each has spoken while the other was there, within
  `mind.companySec` (30 game minutes), both still here and awake; it credits `mind.companyPctPerH` × sociability (shy
  ×0.5 … gregarious ×1.5), never stacked. Sitting silent among chatter is not company — you have to engage. An animal's
  company is its chosen keeper speaking. Runtime only; moving clears it.
- **A liked mouthful.** `Palate.takeMouthful` (the read `eat` and `drink` share) — a positive liking sets an afterglow
  of the liking × need (×1.5 hungry) for 30 minutes, never stacked. A disliked one costs nothing: disgust is not fear.
- **A drink's relief.** Each swallow of ethanol credits `mind.reliefPerGram` × (1 − tolerance), **tapered by the blood
  alcohol it brings you to** — full sober, nothing by `mind.reliefNoneBac` (0.08 g/dL), integrated over the dose — so a
  drink or two helps and a bottle is just drunk. *The gin takes the edge off.* is said **once a bout**, until sober.

Absence is a night (sleep.md): `equanimityStampS` is a `clock: 's'` field, and the night's chain restores at the
place's rest quality, asleep.

## The readers

`equanimityFactor(reader)` — 1 at steady and for a body with no mind:

| | unsettled | frayed | ragged |
|---|---|---|---|
| fight sharpness (`Combatant.fightComposure()`, `Sharpness`'s `g(composure)`, set at the fight's start) | 0.95 | 0.85 | 0.7 |
| magic composure — **in the Reeve Line's slope, never its floor**: `C = C_band · (f + (1 − f) · m · e)` | 0.95 | 0.85 | 0.7 |
| mana recovery (mana's consumer `throttle`; the field calls the rate *Serenity*) | 0.9 | 0.75 | 0.5 |

**The long act.** `longActStretch()` — 1 at steady and unsettled, ×1.5 frayed, ×2 ragged (a person only). At
`start` the scheduler stretches a **work** engagement (declares `ExerciseActivity`, even with `exercise: null`) that is
durative and longer than `mind.longActSec`: its completion clock, its progress and the client's duration all read the
stretched length, and it says *You can't settle to it; this will take longer.* Nothing is lost, refused or endangered;
exertion is the act's own. Declared work: `ManualBuildStep`, `CastActivity`, `StudyActivity`, `OperationEngagement`.

## One meter per person

- **Primary body:** on its `holder_snapshots` record (the reserve, `equanimityStampS`, `faintUntilS`, `frightSeen`).
- **Shade:** `mintShadeFrom`'s fork carries `forkSlice_Equanimity` in. Back: on every word change and at
  `ShadeAvatar.onDestruct` (re-embody, sign-out) the shade writes its level to the person's stored body with
  **`PersistableApi.storeReserveLevel`** — one entry's level, inside the record's write queue, gated to a shade writing its own person's equanimity; `reembodyImpl` also applies it
  in memory before its save. A restart while dead loses only drift inside one word.
- **Circle body:** the crossing forks the slice in; `Equanimity` is not in the sandbox's merge allowlist, so nothing
  follows you out.

## Staging

`testharness mind <body> [<word>|<0–100>]` (a word stages its middle), `testharness pool <body> <key> <pct>` (any
reserve) and `testharness trait <body> <axis> <valence>` (a lean, as a `claim`); `testharness body` reports `mind`
(level, word, edge, mana factor, stretch, fainted) and the body's `id`.

## The urge (sanitation, 2026-12)

`mindThrottle()` takes one more branch: a body at *need to go* recovers ×0.9 (`mind.urgeNeedRecovery`), at *need to go
now* ×0.75 (`mind.urgeNowRecovery`); going lifts it. A shade is untouched (it produces nothing). See
[sanitation.md](./sanitation.md).

## Deferred and open

Emotes as evidence and the baseline read (*mind-is-read*); morale reading the meter; constructs' feeds; how a frightened
animal breaks (pets-slate); dependence, withdrawal and the hangover (intoxication-slate); work done well as a restorer;
a resilience stock (the veteran who stops flinching); sleeping somewhere frightening; a sight that frightens only in
the dark; NPC brains that read their own word; a shared "body states as bands" read for `NPC.discomfort` and the mind's
throttle (api-normalization Part 8); a work shift under the long act (a shift is state, not an engagement — mind-slate
with employment); ranched stock that comes to act gains the meter by becoming a class that composes it, never by a
flag. Resumable work is deliberately nowhere: the stretch is a tilt, not new substrate. ⚠ Mana rides the body's recovery chain (food, water, hunger) while arcane-science
says refilling mana costs the body nothing — pre-existing, a magic-slate item.
