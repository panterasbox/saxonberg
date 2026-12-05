# Mind — equanimity

Every mind carries **one meter, equanimity**: how steady it is, the mental twin of endurance. Fear spends it, the
body slows its recovery, sleep, company and a liked mouthful restore it, and four readers feel it. A person feels it as
a word; nobody else ever sees it, and nothing shows a number. Built by the mind build (2026-12); its design is
[mind-slate](../slates/engine/mind-slate.md) (tier 1), and tiers 2–3 (conditions) are content on this later.

## Who has a mind

`EquanimityMixin` (`lib/mind/Equanimity.ts`) composes on exactly the classes whose instances are a mind: `Avatar`
(all three bodies), inside `CastMixin`, `Mercenary`, `Beast` (so `DraftAnimal`) and `KeptAnimal`. Never `Creature`
(corpses, silkworms, ranched stock) and never `NPC` (every `Extra` — a role is a mask that never changes).
`Equanimity.hosts.test.ts` pins the set.

Whether a body **has** a mind is its species' answer — `mind:` on the row (`Species.mind`), the body states that feed
it: `hunger · thirst · tiredness · pain · cold · filth` (`MIND_FEEDS`, `lib/mind/MindFeed.ts`). The class default is
no mind (plants, fungi); `kind/animal` states the six and every animal and people inherits them; `[]` is a mind with
no body to feed it (the shade, a construct before the construct build); `none` turns off an inherited list (the bee,
the silkworm). An unknown word throws at apply.

**The person half** — the word, the break, the span, the trait weights — applies only where the species is
`sentient`. An animal carries the body half (inputs, fear, a liked feed, its keeper's company) and is read only by its
edge in a fight; it never faints and has no word.

## The stock and the word

The `equanimity` reserve, 0–100 %, theme `mind`, installed full and lazily (at the first read and on restore — a
body's species is not known at construction). Read **stored**. Bands: steady ≥ 75 · unsettled ≥ 50 · frayed ≥ 25 ·
ragged; a band is left upward only `mind.bandHysteresisPct` (2) past its line.

The word rides `bodyState().mind` onto the BODY row (after sleepiness, only below steady) and speaks on `self.body`
through a `FeltLadder` built `{ everyStep: true }`: each worsening once (*You feel unsettled.* · *Your nerves are
fraying.* · *You are ragged, worn down to the last of yourself.*), each step back (*You feel a little more yourself.*
· *You feel less on edge.*), and *You feel steady again.* at the top. While watched and below steady, a game-clock
alarm reads the mind inside the hour so an idle person hears it lift.

## What spends it — `jolt(size, cause)`

The one spend. `start · fright · shock` spend 10 · 30 · 60 (dials), × the boldness weight (bold ×0.6 … cautious ×1.4;
1 with no traits). Ignored unless conscious. A second jolt in the same game second spends only its excess and says
nothing more (a dart is a trap and a wound). Each says its line (*You start.* · *Your heart is hammering.* · *A cold
shock goes through you.*). Producers narrow (`MixinApi.isEquanimity`) and call `jolt` or `joltSoon` (fire-and-forget,
reported, never thrown):

| producer | where | size |
|---|---|---|
| a wound | the mixin's `afflict` override, a `trauma` record | severity < 0.2 start · < 0.5 fright · else shock |
| a trap | `HazardMixin.narrateSpring` | the hazard's `frightens`, else fright |
| an ambush | `CombatLogic`, where the ambushed defender's poise erodes | fright |
| a death seen | `ConditionLogic`'s die, before the split | shock, when the dead was a person |
| your animal or companion dying | the same | shock (once) |
| an authored sight | `behold(sight)` — arriving (`onMoved`), `look` | the row's `frightens:` |
| against the grain | `NarrativeLogic`, after the telling | fright, silent (the telling is the line) |

**`frightens: start | fright | shock`** is a `VisibleMixin` field — a property of a sight. A mind is frightened by one
sight at most once a game day: `frightSeen` (persisted, on the body's record, pruned at each write).

## The break

A **shock** on a mind already **ragged**, sentient, conscious and not dying: the faint. It afflicts
`/platform/idea/Condition/mind/faint` (`sedation` — the body reads `unconscious`), lies the body down, and says *Your
nerve goes. The room tips, and the floor comes up to meet you.* — the room sees *Ana's eyes roll back and she drops to
the floor.* After `mind.faintSec` (45) game seconds the mixin's alarm (or the first read past `faintUntilS`, so a
restart mid-faint comes round) relieves it: *You come round on the floor, shaking.* / *Ana comes round, shaking.* The
spend still lands; they come round ragged. Never lethal. Ordinary strain bottoms out at ragged.

## What restores it

- **The recovery chain.** Equanimity is one more `CoupledConsumer` (metabolism.md): the chain supplies posture, the
  rest read (a bed beats rough ground), thirst and tiredness; the consumer's own `throttle` carries the mind's feeds —
  hungry ¾ · starving ½ · sore 0.9 · hurting ¾ · agony ½ · shivering ¾ · filthy all over 0.9 (multiplied) — and a
  night asleep drunk (×½, *You wake, but the sleep did you less good than it should have.*). It costs no satiation or
  hydration: starving halves recovery, never stops it. Seeded at 9.4 %/h seated at rest quality 1.
- **A bodiless mind** (the shade — `!isLivingBody()`, so the chain never runs) recovers on the mixin's own clock at the
  reference rate, unthrottled.
- **Company.** Whoever speaks or emotes in a place (`Vocal`'s emit, `Soul`'s room emote) calls `noteExchange()`, which
  stamps both sides with every conscious mind there; an animal counts only the keeper it chose. For `mind.companySec`
  (30 game minutes) after an exchange, while both are still here and conscious, it credits `mind.companyPctPerH` ×
  the sociability weight (shy ×0.5 … gregarious ×1.5). Runtime only; moving clears it.
- **A liked mouthful.** `Palate.takeMouthful` (the read `eat` and `drink` share) — a positive liking sets an afterglow
  of the liking × need (×1.5 hungry) for 30 minutes, never stacked.
- **A drink's relief.** Each swallow of ethanol credits `mind.reliefPerGram` × (1 − tolerance) and says *The gin takes
  the edge off.* (after the verb's own line).

Absence is a night (sleep.md): `equanimityStampS` is a `clock: 's'` field, and the night's chain restores at the
place's rest quality.

## The readers

`equanimityFactor(reader)` — 1 at steady and for a body with no mind:

| | unsettled | frayed | ragged |
|---|---|---|---|
| fight sharpness (`Sharpness`'s `g(composure)`, memoized per fight) | 0.95 | 0.85 | 0.7 |
| magic composure (`Caster.getComposureFactor`) | 0.95 | 0.85 | 0.7 |
| mana recovery (mana's consumer `throttle`) | ¾ | ¾ | ½ |

**The long act.** `longActSpanS()` — none at steady and unsettled, an hour frayed, a quarter hour ragged (a person
only). At `start`, the scheduler gives a **work** engagement (one that declares `ExerciseActivity`, even with
`exercise: null`) a second clock at the span when it is sustained, or durative and longer than `mind.longActSec` and
the span; it ends with the framework reason **`lost-the-thread`** and *You lose the thread and stop.* Not in
`OWN_ENDINGS`, so no abandoned work is recorded; exertion is pro-rated. Nothing is resumable — the act keeps what it
keeps for any interruption, and starting it again starts it. Declared work: `ManualBuildStep` (every planned act),
`CastActivity`, `StudyActivity`, `OperationEngagement`, `TendingEngagement`, transport's `Journey`, trade-cordage's
`WheelEngagement`. A fight, a conversation, walking, belaying and a shift are not work.

## One meter per person

- **Primary body:** on its `holder_snapshots` record (the reserve, `equanimityStampS`, `faintUntilS`, `frightSeen`).
- **Shade:** `mintShadeFrom`'s fork carries `forkSlice_Equanimity` in. Back: on every word change and at
  `ShadeAvatar.onDestruct` (re-embody, sign-out) the shade writes its level to the person's stored body with
  **`PersistableApi.storeField`** — the write twin of `storedField`, gated to the mixin; `reembodyImpl` also applies it
  in memory before its save. A restart while dead loses only drift inside one word.
- **Circle body:** the crossing forks the slice in; `Equanimity` is not in the sandbox's merge allowlist, so nothing
  follows you out.

## Staging

`testharness mind <body> [<word>|<0–100>]` (a word stages its middle) and `testharness reserve <body> <key> <pct>`;
`testharness body` reports `mind` (level, word, edge, mana factor, span, fainted).

## Deferred

Emotes as evidence and the baseline read (*mind-is-read*); morale reading the meter; constructs' feeds; how a frightened
animal breaks (pets-slate); dependence and withdrawal (intoxication-slate); work done well as a restorer; a resilience
stock; a shared "body states as bands" read for `NPC.discomfort` and the mind's throttle (api-normalization Part 8).
