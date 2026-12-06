# Mind — requirements

**Kind:** feature
**Leads from:** kernel. First consumers: people in `/world/testbed` (the drive), Dave's Bar (a liked drink and
company restore), the Sunken Delve (the dark and its trap frighten), `morality-commons` (a story that writes against
your lean spends), and every Cast NPC (Liston's spectator: a person who sees a death can faint).
**Scope estimate:** about 6 waves · 18 blocking-drive steps · packs: platform, species-and-names, arcana,
morality-commons, trade-hospitality, newbie-wilds (the Delve), trade-apiculture and trade-sericulture (one `mind: none` line each), test-fixtures · ⚠ **shared mechanisms change**: the body's recovery chain (mana
already rides it), combat sharpness, magic composure, how long acts end, and species rows. So the plan owes a consumer
census, and the drive touches each one.
**Sequencing:** ⚠ this build waits for **idea-rows** (build-2) to merge. That build moves body facts onto the kind rows,
and "this has a mind" belongs on those kinds. Planning can start now; the build waits for idea-rows to land.

Every mind has **one meter, equanimity**: how steady you are, the mental twin of physical endurance.
- **What drains it:** fear and shock spend it. Acting against your own traits spends it too, but only where a moral
  pack writes traits.
- **What slows its recovery:** hunger, thirst, tiredness, pain, cold and filth.
- **What restores it:** sleep, food or drink you like, and company.
- **How the owner perceives it:** as a word you feel, like *drowsy*. Never a number, and never seen by anyone else.
- **What reads it:**
  - your edge in a fight, and your composure in magic;
  - how fast mana returns;
  - how long you can keep at a long act;
  - the relief a drink gives, and what that drink costs your night.
- **The bottom:** a big enough shock on an empty mind is **the break**, the mental faint.

This is tier 1 of [mind-slate](../slates/engine/mind-slate.md), the equilibrium everyone lives in, scoped by its
§ *The build, scoped* (M1–M5). Conditions (tiers 2 and 3) are content on this system later. Two of the slate's five
readers (emotes as evidence, and regard read from a baseline you know) are the follow-on build. The reuse ledger is in
the slate (§ *Reuse ledger for the plan*).

## What already exists

- **Pain** — the felt pain band (`sore · hurting · agony`) on the BODY row, from the pain build ([harm.md](../subsystems/harm.md) § Pain).
- **Tiredness** — sleep pressure with its own clock and a felt word (`drowsy · weary · exhausted`), for every body that
  sleeps; it already slows the body's recovery ([sleep.md](../subsystems/sleep.md)).
- **Thirst** already slows recovery. **Hunger** is only a word (`hungry · starving`); it slows nothing yet.
- **Cold** — shivering and core temperature against the body's own setpoint ([thermal.md](../subsystems/thermal.md)).
  ⚠ The slate's "comfort range on the species row" was retired for a heat budget; cold is read from the body's own
  state, which is the same thing done honestly.
- **Filth** — body soil by part ([cleanliness.md](../subsystems/cleanliness.md)); no felt word for the owner.
- **Liking** — a signed, per-person liking of what you **eat**, scaled by hunger (the smell and taste build). ⚠ `drink` reads no liking today; this build gives drinking the same liking read and the same liking line eating already gives.
- **Alcohol** — blood alcohol and the banded `intoxicated` condition; an `alcohol-tolerance` stock nothing reads.
- **Mana** recovers through the body's recovery chain, so hunger and tiredness already slow it.
- **Magic composure** — a caster's resistance to being patterned (the Reeve Line), from the species faculty band and
  how full the mana is ([magic.md](../subsystems/magic.md)).
- **Combat sharpness** — `f(competence)·g(composure)`, with `g` an unused input fixed at 1 ([combat.md](../subsystems/combat.md)).
  Combat **morale** (resolute · shaken · breaking) is a separate, derived "should I still be in this fight" read, and
  stays that.
- **The moral pack** — `morality-commons` tropes write traits, and the matcher already notices when a write runs
  **against your current lean** and tells you so (*against the grain*).
- **Unconsciousness** — the body can be out (dying, sedated, blood loss, a head blow). No faint exists.
- **Absence is sleep** — a logged-out body sleeps through its time away at its place's rest quality (sleep.md).
- **The felt-word cue** — a word is spoken once as it worsens and once as it recovers; the BODY row shows breath first,
  then pain and sleepiness only when present.
- **The three named bodies** — the primary body, the shade (the dead) and the circle body share one identity; the circle
  forks a copy of some per-person slices.

**Missing:** the meter itself, fear as an event, a read of company, a hunger throttle, a felt filth read, the break.
**No verb shows your mind**, and none is needed: the word sits where the other felt words already sit.

**Therefore what is genuinely new here is:** one meter on every mind, its three kinds of input (things that spend it,
things that slow its recovery, things that restore it), fear as an event and company as a restorer, the word, the break,
and four readers wired to seams that already exist.

## Goals

- Every person and every animal carries one equanimity meter. Its inputs are **declared on the species row**, never
  coded for one kind of body.
- A person feels the meter as a word, which appears only when they are below steady and is spoken as it changes.
- Fear and shock spend it, and how much depends on the fright and on how bold you are. Sleep, food and drink you like,
  and company restore it; company counts more for the gregarious. Body states slow its recovery while they last.
- Acting against your own traits spends it, but only when a moral pack is installed.
- Low equanimity **changes what is easy, never what is possible**:
  - your edge in a fight dulls;
  - your composure against patterning weakens;
  - mana comes back slower;
  - a long act runs a shorter span before you lose the thread.

  Nothing is ever refused.
- A big shock on a low mind is the break: a faint lasting under a minute, which others see. It never kills.
- A drink brings relief now and costs you later: drunken sleep restores less, and the relief shrinks as tolerance grows.
- The meter is the person's: the shade carries the same one; the circle carries a copy that is thrown away when you
  leave; and it survives logout and restart.

## Non-goals

- **Emotes as evidence, and regard read from a baseline you know** (the bartender who notices you've gone quiet) →
  the follow-on build, **mind-is-read**, seeded from mind-slate's mechanism 2 and § Discovery.
- **Dependence and withdrawal** (the cope spiral past its first turn) → the intoxication build
  ([intoxication-slate](../slates/engine/intoxication-slate.md)). Dependence makes sense without a mind (R3).
- **Tiers 2 and 3** (grief, burnout, the cyclic, constant and triggered conditions) → mind-slate, as content on this
  system later.
- **The dials** (transition cost, sensory load, procedural vs improvisational, depth of interest) → mind-slate § *the dials*.
- **Work done well as a restorer** (M6: the diligent are restored by good work) → mind-slate; it needs a definition of
  *done well*, and Stew is its first consumer.
- **Constructs' inputs** (charge, wear, heat) and the **pain-or-fault** ruling → the construct build (M6). Stew does not
  exist yet. This build only lets a construct row declare that it has a mind.
- **How a frightened animal breaks** (bolting, freezing, the spooked mount) → the animal fear gap in
  [pets-slate](../slates/engine/pets-slate.md) (fear, alarm and flight). In this build an animal's meter is read by its
  edge in a fight, and an animal never faints.
- **A resilience stock** (stress tolerance that grows with weathering, the way the body's conditioning grows) →
  mind-slate. A gap, named.
- **A Discipline for the mind** → nowhere, deliberately, for tier 1. The meter is a stock like endurance, not a skill.
- **Any readout to others, any number to the owner** → nowhere, deliberately (M3; the channel principle).

## Placement

- **Kernel**: the meter, its inputs and readers, the word, and the break. Equanimity is true whether or not anyone is
  participating, and every pack's people carry it.
- **species-and-names**: the declarations. Whether a kind has a mind, and which body states feed its meter, goes on the
  kind rows that idea-rows creates (`animal`, `hominid`, …). The shade and the construct state their own.
- **morality-commons**: nothing new. Its existing against-the-grain telling spends the meter. Without the pack, the
  meter still moves with body, food, company and fear (M1: the lounge's split).
- **Content** may mark a sight as frightening (see § the author's surface). The Delve's dark and its dart trap, and
  Dave's Bar's drinks, are the first.
- **Does a second instance need code?** A new species is rows. A new frightening place is a row line. A new restorer
  food is the liking that already exists. No.

## Collisions

- **Combat morale.** Morale stays the derived "should I still be in this fight" read, and the meter is not morale.
  Morale may read the meter as one input (a frayed fighter is closer to breaking), but it is never replaced by it.
- **"Composure" is already three things:**
  - a trait axis (Calm/Wrathful);
  - the species faculty band;
  - magic's resistance to patterning.

  So the meter is named *equanimity*, never "composure". It feeds magic's composure and combat's composure input.
- **reserve.md** calls mana "endurance's mirror". Equanimity is endurance's mental mirror, and mana is what a caster
  spends; the doc is corrected.
- **wellbeing-slate's guards:**
  - *"No refusals"* holds: nothing is refused.
  - *"No mental breaks"* is superseded by M1: the break is in, as a faint, never lethal and never caused by ordinary
    strain.
  - *"Freezes offline"* is superseded by the shipped rule that absence is sleep: nothing spends while you're away, and
    sleep restores.
- **The shade** has no body. Nothing slows its recovery; it moves with fear, company and the moral pack.
- **The circle.** Nothing that happens to the circle body's meter follows you out (the owner's ruling).
- **Extras carry no meter.** A role is a mask that never changes; its composure stays as authored.
- **idea-rows (build-2)** is reshaping the kind rows. The declarations land on its kinds, so this build waits.
- **Dave's Bar and the Pantera's Box Lounge.** Company and a liked drink now restore, which gives the lounge a reason
  that is physics. Nothing in the lounge changes.

## The surface

### The command sheet

**None.** No verb is added or changed. The word appears on the BODY row, where the other felt words are, and as a cue
(*self.body*) when it changes. `assess` on yourself leaves it to the row, as it does sleepiness. No verb reads another
person's equanimity.

### How a person gets the verb

None needed. Every mind feels its own word. A shade sees its word on its row. An animal's meter is felt by nobody, so it
has no word.

### The transcript

The word ladder, shown on the BODY row only below steady:

| equanimity | word on the row | cue as it worsens | cue as it recovers |
|---|---|---|---|
| steady | *(nothing)* | — | `You feel steady again.` |
| unsettled | `unsettled` | `You feel unsettled.` | `You feel less on edge.` |
| frayed | `frayed` | `Your nerves are fraying.` | `You feel a little more yourself.` |
| ragged | `ragged` | `You are ragged, worn down to the last of yourself.` | — |

The three sizes of fright each have a line, spoken as it lands:

| size | line |
|---|---|
| a start | `You start.` |
| a fright | `Your heart is hammering.` |
| a shock | `A cold shock goes through you.` |

A fright (a dart from the dark in the Delve):
```
> go north
A dart hisses out of the dark and catches you in the forearm.
Your heart is hammering.
You feel unsettled.
BODY  fresh · sore · unsettled
```

Recovery slowed by the body. Hungry and weary, an hour later:
```
BODY  fresh · hungry · weary · unsettled
```
*(It doesn't lift. The same person fed and rested would be steady again within the hour.)*

Restored at the bar:
```
> order whiskey
> drink whiskey
The whiskey is warm going down. You like it.
> say Long day, Dave.
Dave says, "They all are."
...an hour later...
You feel steady again.
```

A long act at *frayed* (a craft that would take two hours):
```
> carve bowl
You set to carving the bowl.
...about an hour later...
You lose the thread and stop.
> carve bowl
You set to carving the bowl.
```
*(Never a refusal. Losing the thread is an interruption like any other: the act keeps exactly what it already keeps when
anything else interrupts it, and you can start it again at once. Nothing new becomes resumable, and the line is the same
for every long act.)*

The break. Ragged, you see a man killed beside you:
```
Tam falls, and does not move.
Your nerve goes. The room tips, and the floor comes up to meet you.
...under a minute...
You come round on the floor, shaking.
BODY  winded · ragged
```

A drink's relief, and its cost:
```
> drink gin
The gin takes the edge off.
You feel less on edge.
> sleep
...morning...
You wake, but the sleep did you less good than it should have.
```

Against the grain (with `morality-commons`), a generous person who walked away from someone in need:
```
That isn't like you. It sits badly.
You feel unsettled.
```
*(The first line is the trope matcher's existing telling. The second is new. Without the pack, neither appears.)*

### What others see

- **The break only:** `Ana's eyes roll back and she drops to the floor.` Then, after she comes round:
  `Ana comes round, shaking.`
- Nothing else. No room line, card, chip or `look` phrase shows anyone's equanimity, and nothing is broadcast.
- A fight looks the same, but a frayed fighter's blows land as a duller fighter's would.

### Names

- **equanimity**: the meter's name, in help, the wiki and author docs. The player sees only the words.
- **steady · unsettled · frayed · ragged**: the felt words.
- **the break**: the faint, in help and the wiki. In play it is narrated, never named.
- **frightens**: the author's row line (below).

### Defaults and settings

These are the grain, and the plan tunes them against the drive:
- **A fresh mind is steady.** With nothing else happening, a rested, fed mind recovers on its own, from frayed to steady
  in about four game hours.
- **Body states slow recovery while they last** (equanimity's recovery only; endurance and mana recover as they do
  today):

  | body state | slows recovery to |
  |---|---|
  | hungry | ¾ |
  | starving | ½ |
  | thirst | the existing throttle |
  | weary | ¾ |
  | exhausted | ½ |
  | sore | 0.9 |
  | hurting | ¾ |
  | agony | ½ |
  | shivering | ¾ |
  | filthy, whole body | 0.9 |

  The throttles multiply.
- **Restorers:**
  - sleep (at the place's rest quality: a bed beats rough ground);
  - a liked meal or drink (by the liking and the need, with a short afterglow);
  - company: being in a place with another conscious person you have spoken or emoted with in the last half hour,
    player or NPC alike, weighted by sociability.
- **Spenders, in three sizes** (*a start · a fright · a shock*), scaled down for the bold and up for the cautious. An
  authored sight frightens a given person once per game day (habituation), never each time it is entered or looked at.
  "Your own pet or companion" is an animal bonded to you or a party member, dying where you are:
  - a wound landing on you (by its severity);
  - being ambushed;
  - a trap springing on you;
  - seeing someone die where you are;
  - your own pet or companion dying;
  - an authored fright;
  - against the grain, with the pack.
- **The floor:** ordinary strain (throttles, starts, frights) bottoms out at *ragged*. Only a **shock** can break you,
  and only from *ragged*. It never fires while you are dying or unconscious.
- **The readers' bite, by word:**

  | | unsettled | frayed | ragged |
  |---|---|---|---|
  | fight sharpness | 0.95 | 0.85 | 0.7 |
  | magic composure | 0.95 | 0.85 | 0.7 |
  | mana recovery | ¾ | ¾ | ½ |
  | how long a long act runs | no limit | about an hour | about a quarter hour |

  Your edge in a fight is set by your word when the fight begins; a fright in the middle of a fight does not re-dull it.
- **A long act** is any act you start that runs more than a few minutes of game time: crafting, building, a long haul,
  a long cast, tending, an operation. Walking, talking and fighting are not long acts, and neither is being on shift
  itself (the acts done on shift are).
- **Drink:** each swallow of alcohol gives relief, and the relief shrinks as tolerance grows. A night slept intoxicated
  restores equanimity at half its rest quality (the rest of the body's night is unchanged).
- **Animals that act** (wild animals, working beasts, kept pets): the body inputs, fear, a liked feed, and their
  keeper's company (for a bonded animal). No traits or moral input. Read by fight sharpness only; an animal never faints.
  Ranched stock, which does not act, carries no meter until it does.
- **The shade** has no body, so nothing slows its recovery: it recovers on its own, unthrottled, and moves with fear,
  company and the moral pack. What changes while you are dead comes back with you, whether you re-embody or disconnect.
- **Settings:** none for players. Authors have only the row declarations and the `frightens:` line. The numbers above
  are operator dials in the same way sleep's are.

### Costs and who may

Nothing costs money or needs permission. The restorers cost what they already cost: a drink, a bed, an hour with
someone.

### What happens on its own

- **The meter recovers and spends on its own** as your body and surroundings change, and is read when needed. Nothing
  runs on a tick.
- **The word's cue** is spoken once per change of word, never repeated.
- **A long act stops on its own** when its span runs out. Nothing else is retargeted or decided for you.
- **NPCs** carry the meter like anyone; an NPC's brain may read its own word. Cast NPCs and hired party members
  (mercenaries) can faint at a shock (Liston's spectator). Extras never do.

### The author's surface

- **On a species or kind row:** whether it has a mind (`mind:`; on the kinds, so plants, fungi and colonies say no and
  every animal and person says yes), and which body states feed the meter. A shade states none. A construct states none
  until the construct build gives it charge and wear.
- **On a place, a thing or a hazard:** `frightens: start | fright | shock`, spent when you enter, look at it, or when it
  springs (the Delve's dark entrance, its dart trap).
- **Restorers need no authoring.** A food's liking, a bed's rest quality and company already exist.
- **Tropes need no change.** The against-the-grain telling spends.

### The screen

The word is added to the BODY row, after sleepiness, only when it shows:
```
BODY  fresh · sore · weary · frayed
```
No new row, card or icon. ⚠ The icons-first doctrine wants an icon for each felt word; this build adds the word in the
same way pain and sleepiness were added, and the icon set follows them.

## Surface decisions

### One meter for every mind; its inputs on the row (slate M6 ruling 1)
- **Accepted** (lens 2: a new species is rows; one model to learn).
- "Has a mind" is its own declaration, not `sentient`: animals have minds and are not sentient persons.

### The meter is the person's (census rows 4, 5, 12; ruling 5)
- The shade carries the same meter.
- The circle body carries a **copy**; nothing that happens to it follows you out. This was the owner's ruling, against
  the slate's lean that a fright in the circle should count.
- Logout keeps it, and absence is sleep.

### Tilt, never refusal (the owner)
- Low equanimity shortens how long a long act runs before it stops; it never refuses a start. The owner chose this over
  a soft refusal at the bottom.
- The span is **deterministic**, never a roll (lens 1; [uncertainty.md](../uncertainty.md) bans rolling for what your
  action did), in the same shape as exertion's reach.

### The break is a faint (M1)
- What triggers it: from *ragged*, a shock (wellbeing's "no mental breaks" superseded).
- What it is: real fainting (vasovagal syncope, the faint at the sight of blood or death): you collapse, are out for
  under a minute, and come round shaken.
- It never kills. Liston's spectator who died of fright is not modeled (soft limits: misery is never lethal).

### The word, never a number (M3)
- The owner perceives a word (lens 3a, the no-gauge rule), shown only below steady, like sleepiness.
- Conditions (tiers 2 and 3) are never shown at all.

### Acting against yourself needs the moral pack (M1)
- The kernel holds no moral opinion.
- The spend rides the matcher's existing against-the-grain telling.

### Drink: the first turn of the cope spiral only (M2)
- **In this build:** relief now, a worse night, and relief shrinking with tolerance.
- **Not in this build:** dependence and withdrawal (the intoxication build).

### Animals carry the body half (the owner, ruling 6)
- **What feeds it:** body inputs, fear, a liked feed, and the keeper's company. No traits, no moral input.
- **What reads it:** only an animal's edge in a fight, for now.
- How a frightened animal breaks is the animal fear design's.

### The two readers that wait (the owner)
Emotes as evidence and the baseline read need stored history that does not exist, so they are the follow-on build.

## Content review — each example, through the lenses (owner, 2026-12-05)

The build's inputs and readers are the examples every later agent will copy, so each was walked through the lenses as
content, one at a time, after the MR opened. These rulings supersede anything above that they contradict.

1. **A wound frightens by surprise as well as severity.** Harm you consented to (a consented bout, an operation): none.
   A wound in a fight you are already in: one size smaller. Harm you did not see coming: as before. *(3a, 1)*
2. **A trap you had found, or set yourself, frightens one size smaller.** An unknown trap: its authored size. *(3a, 1)*
3. **An ambush startles the bystanders who did not see it coming** (did not perceive the attacker): a start. The target
   still takes a fright. *(3a)*
4. **A death shocks only those who perceive it** (sight or hearing, the room's own test). **The killer takes a fright**,
   not a shock. *(3a; the surprise rule)*
5. **Your companion is the animal that chose you, or anyone you hold in high regard** — party membership alone no
   longer counts — and you must perceive the death. *(3a)*
6. **An authored sight's fright wears off with exposure** — each later meeting one size smaller, down to nothing — and
   comes back one size after a week away. `frightens:` is for the rare, genuinely unsettling sight; the author docs
   say so. *(3a, 1; the copying risk)*
7. **Acting against your lean is sized by how settled the lean is** — a defined lean crossed is a start, an entrenched
   one a fright — and stays **symmetric** by design (the kernel holds no moral opinion: the story is "this isn't like
   you", not guilt). *(3a, 4)*
8. **A `heat` feed** — overheating slows recovery like shivering (¾). **Filth is a person's** — on the hominid kind, not
   every animal. *(3a)*
9. **Sleep doubles the mind's recovery** over resting awake; resting awake still counts. Sleeping somewhere frightening
   is a gap, named for later. *(3a, 1)*
10. **A liked mouthful** — kept as built. *(3a, 1, 6)*
11. **Company is a two-way exchange** — each has spoken or emoted while the other was there, within the half hour —
    **never from someone you hold in negative regard**, and **role NPCs (Extras) count** toward your company though
    they carry no meter. *(3b, 3a)*
12. **A drink's relief tapers with blood alcohol** — full sober, none by the second intoxication band — and its line is
    said **once per drinking bout**. Tolerance and the worse night as before. *(3a, 1)*
13. **The fight's edge** — kept as built. *(3a, 1)*
14. **The mind enters magic composure's slope, never its floor** (the Reeve Line: `C = C_band · (f + (1 − f) · m · e)`);
    the floor holds. *(1, arcane-science's binding rules)*
15. **Mana's recovery factor graduates**: 0.9 unsettled · 0.75 frayed · 0.5 ragged. *(1)*
16. **A long act started frayed takes longer instead of stopping** — ×1.5 frayed, ×2 ragged, set at the start. Nothing is
    lost, refused or endangered. The act says so as it begins: `You can't settle to it; this will take longer.`
    "Losing the thread" is withdrawn. *(3a, 1)*
17. **No faint where going down would itself kill you** — immersed past your depth, or on a climb or a rope: the shock
    spends and says its line, and that is all. **In a fight the faint is honest**; the fight's own rules decide what a
    downed person's foe may do. *(4 — the owner's ruling)*

## Lens pass

1. **Pedagogy.**
   - *What it teaches:* how stress behaves. Recovery is slowed by hunger, pain, cold and lost sleep; sleep, food you like
     and company restore it; a shock on an empty mind floors you.
   - *Derivable:* a tired, hungry person in the dark frays faster than one who ate at the bar, and a player can predict
     it.
   - *Gaps:* no Discipline is exercised (the meter is a stock, like endurance), and there is no resilience stock.
     *(invariant)*
2. **Expression.**
   - *Fixed by the engine:* the arithmetic.
   - *Left to authors:* what frightens, what restores (liking, places), and which body states feed a species.
   - *Named works:* Liston's theater can be made. *The Shining* can be made (throttles, and the absence of company). The
     regular whose bartender notices waits for the follow-on. *(grain)*
3. **3a Immersion.** A felt word and never a gauge; the break is a real faint with a line others see. *(invariant)*
4. **3b Participation.**
   - Company restores, and an NPC's counts like a player's, so the bar, the lodge and companions matter through physics.
   - Weak on whether the polity can surprise us: nothing here is governed. The follow-on is where the roles become real.
5. **Values.**
   - *Choices with no right answer:* push on frayed or rest; the drink's relief now or a better night; the field or the
     town.
   - The person always acts.
   - The moral reading lives only in the optional pack. *(invariant)*
6. **Continuity.** Every epoch has minds; only the row's inputs change. A construct is rows, never a second mind.
   *(invariant)*
7. **Economy.**
   - Bars, cooks and beds gain demand from a real reason.
   - The guard against "an inn justified by a sleep requirement" is the floor: neglect never breaks you or compels
     anything. Low equanimity costs edge, never a duty. *(grain)*
8. **Governance.** The meter judges nobody. The engine measures the subject for that subject alone; nothing gates on it,
   and no one else reads it. The arithmetic is tier B. *(invariant)*

## The drive

Paces: `instant` · `short` (hours, up to about a game day) · `staged` (a span's outcome set with wizard tools) · `span`.
How each step is asserted: `player` (player verbs only) or `staged` (wizard setup is allowed). Everything stands in
`/world/testbed` unless a content place is named.

### Blocking drive

1. **A fresh person is steady.** Log in and read the BODY row: no mind word. `instant` · `player`
2. **A fright unsettles.** Take a wound in a staged fight. The cue `You feel unsettled.` is spoken once, and the row
   shows `unsettled`. A bold twin, given the same wound, stays steady. `instant` · `staged`
3. **The body slows recovery.** Two unsettled people, one fed and rested, the other hungry and weary. An hour later the
   first is steady (`You feel steady again.`) and the second is still unsettled. `short` · `staged`
4. **Company and a liked drink restore.** At Dave's Bar, frayed (staged): `order` and `drink` a liked drink, talk with
   Dave. The word lifts within the hour, faster than the same person alone in their room. `short` · staged setup,
   `player` assertion
5. **A shy person is restored less by company.** The same as step 4 with a shy twin: it lifts more slowly.
   `short` · `staged`
6. **A long act runs short, and starts again.** Frayed, start a two-hour carve. It stops after about an hour with the
   lose-the-thread line, and `carve` again starts it. At steady the same carve runs to the end.
   `short` · `staged`
7. **The edge in a fight dulls.** Two matched fighters in the gym, one frayed: the frayed one's sharpness, read with the
   wizard tools, is lower. `instant` · `staged`
8. **Magic.** A ragged caster's mana comes back more slowly than a steady twin's over an hour (`spells` bands). A
   patterning working lands more easily on the ragged one. `short` · `staged`
9. **The break.** Ragged, a Cast NPC and a player both see a death in the room. Both faint; the room sees
   `… drops to the floor`; both come round within a minute and are still ragged. A steady witness only frays.
   `instant` · `staged`
10. **The break never fires while dying.** A dying, ragged person who sees a shock does not faint (and is not killed by
    it). `instant` · `staged`
11. **A drink's relief and its cost.** Frayed: a drink lifts the word now. Then two twins each sleep a night in a bed,
    one intoxicated and one sober; the drunk one wakes less restored, with the line. `short` · `staged`
12. **Tolerance.** A person with high alcohol tolerance gets less relief from the same drink. `instant` · `staged`
13. **Against the grain, with the pack.** With `morality-commons`, one of the pack's stories writes against the
    person's established lean: the matcher's telling plus `You feel unsettled.` In a world without the pack, the same act
    changes nothing.
    `instant` · `player`
14. **The shade.** A frayed person dies (staged). As a shade they are still frayed, hunger and cold slow nothing, and a
    disconnect while dead keeps what changed.
    Company with a visitor lifts the word. `short` · `staged`
15. **The circle.** Enter a circle and take a fright there: the circle body's word drops. Step out: the real word is
    unchanged. `instant` · `staged`
16. **An animal.** A frightened fighting animal fights at a lower sharpness than a calm twin (read with the wizard tools),
    and it never faints. `instant` · `staged`
17. **Logout is a night.** Frayed (staged), log out for eight game hours in a bed and log back in: steady. A twin who
    logs out on rough ground comes back less restored. `short` · staged setup, `player` assertion
18. **A restart keeps it.** Frayed, restart the world, log in: still frayed. `instant` · `staged`

**Content checks (the browser walk):** step 2 done for real in the Sunken Delve (its dark entrance and its dart, marked
`frightens:`), on a freshly booted world, and step 4 at Dave's Bar.
**Light:** no new places, so nothing to light.

### Soak drive

- **A week in the field holds at the floor.** A person living rough for a game week on field rations, sleeping on
  ground, sinks to ragged and **never breaks** (no shock). A twin in the lodge with meals and company holds steady.
  `span` · `staged` (the staged twin is blocking step 3 + step 9's floor.)

## Acceptance criteria

- A person with nothing wrong sees no mind word, and one who has been frightened sees one appear, spoken once.
- The same fright moves a cautious person more than a bold one.
- A hungry, tired or hurt person stays unsettled where a fed, rested one recovers.
- A liked drink and company at the bar bring the word back faster than being alone, and less so for a shy person.
- Frayed, a long act stops partway with an honest line and resumes on the next try. Nothing is ever refused.
- A frayed fighter's sharpness reads lower; a ragged caster's mana returns slower and they are easier to pattern.
- From ragged, seeing a death makes a person (player or Cast NPC) faint for under a minute, and the room sees it. It
  never fires while dying, never kills, and ordinary strain alone never causes it.
- A drink lifts the word now, and costs a worse night. A tolerant drinker gets less relief.
- With the moral pack, acting against your own lean spends equanimity. Without it, it does not.
- The shade keeps the person's word and has no body inputs. A fright in the circle does not follow you out.
- An animal's fear dulls its fighting, and it never faints.
- The word survives logout (as a night at the place's rest quality) and a restart.
- No one but the person ever sees their word, and nothing anywhere shows a number.

## Cross-references

- Seeding slate: [mind-slate](../slates/engine/mind-slate.md) (M1–M6, the census)
- [wellbeing-slate](../slates/engine/wellbeing-slate.md) · [intoxication-slate](../slates/engine/intoxication-slate.md) ·
  [pets-slate](../slates/engine/pets-slate.md) (animal fear) · [tropes-slate](../slates/engine/tropes-slate.md)
- Subsystems: [sleep.md](../subsystems/sleep.md) · [harm.md](../subsystems/harm.md) · [exertion.md](../subsystems/exertion.md) ·
  [metabolism.md](../subsystems/metabolism.md) · [combat.md](../subsystems/combat.md) · [magic.md](../subsystems/magic.md) ·
  [activity.md](../subsystems/activity.md) · [narrative.md](../subsystems/narrative.md) · [trait.md](../subsystems/trait.md) ·
  [reserve.md](../subsystems/reserve.md) · [sandbox.md](../subsystems/sandbox.md) · [identity.md](../subsystems/identity.md)
- In flight: idea-rows (build-2), which this build follows.
