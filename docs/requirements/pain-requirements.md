# Pain — requirements

**Kind:** feature
**Leads from:** kernel (first consumer: the shipped wounds, the Delve's traps,
willow tea from the infirmary garden, and `operate` on a conscious patient —
all in the world today, all in this build's drive)

Pain is the body telling you **where it is damaged and how badly**. Nothing in
the game computes it today: wounds are rich (ten types, a site, a severity, a
nerve-supply path), willow tea ships a `relief` that one verb reads as a
yes/no, and an injury inside you reads only *"something is wrong inside; you
cannot tell what."* This build makes pain a **derived read** — nothing stored —
that a person **feels** (a word, a place, a character) and others **read** (a
wince a medic can place). It is **felt and read only**: pain never takes a
capability away, because wounds already do (owner, 2026-11-29).

It is the first of three: **pain → sleep → mind.** The mind's equanimity meter
needs pain and tiredness as real inputs rather than stand-ins.

Seeding slate: [physiology-slate](../slates/engine/physiology-slate.md) Part 4
(*pain is a READER, not an organ*) and its masking sections; reuse ledger at
[physiology-slate § Reuse ledger for the plan — pain](../slates/engine/physiology-slate.md#reuse-ledger-for-the-plan--pain).

## What already exists

- **Wounds** ([harm.md](../subsystems/harm.md)): laceration, puncture,
  contusion, fracture, burn, avulsion, rupture (interior), caustic, frostbite,
  foreign body — each on a body part, with a severity that heals on read.
  Interior wounds are invisible and undressable; a competent stranger names
  them, you do not. The function axis already costs capacity (grip,
  locomotion); combat's poise ceiling and morale already read wounds.
- **The nerve supply** — the body plan already says which parts lose function
  when a nerve path is cut (paraplegia).
- **Treatments** — `treat` (dressings), `splint`, `operate`, rewarming a
  frostbite, cooling a burn.
- **Willow tea** — physic willow in the infirmary garden, steeped; it declares
  `relief: 0.6`. Its only reader is `operate`, as a flat yes/no; the
  *"the pain is dulled"* line its docs promise does not exist.
- **Conditions that hurt** — venom already lists `pain` as a sign; the
  diving squeeze already says *"a stab of pain"*.
- **The felt-word pattern** ([exertion.md](../subsystems/exertion.md)) — the
  breath, hunger and thirst ladders on the BODY row, cue-on-crossing rules, no
  meters.
- **Disciplines** — medicine (assess, treat, operate) reads at banded
  competence.
- **Slates** — physiology Part 4 (and masking, Parts 5–7), vitals Q6 (*derive
  it; promote only if analgesia content earns it* — it now has), mind and
  wellbeing (pain as an input), intoxication and the bar (*a drink dulls
  pain*), pharma (opium, ether, later), surgery-specialty (anaesthesia,
  Liston), senses Q7 (touch). No in-flight build touches pain
  (cast-in-winter reworks cold but not frostbite).

**Therefore what is genuinely new here is** the read itself — the felt pain of
a body, from its wounds and its hurting conditions, through its nerves, under
its relief — and its four readers: your BODY row and cues, your own look, the
sign others and a medic read, and the conscious patient on the table.

## Goals

- A hurt body **feels** it: a word on the BODY row, a cue naming the place,
  the character of each hurt when you look at yourself.
- **An injury inside is no longer silent**: it hurts in a region, and that is
  how you learn to go and see someone.
- **Painkillers do what they are for, and what they hide is real**: relief
  lowers what you feel and what others see, never the wound.
- **Treatment is felt**: a splint and a dressing ease pain as well as speed
  healing.
- **Others can see pain, and a medic can place it**: a wince anyone sees; where
  it is, read by competence.
- **A conscious operation goes as hard as the patient's pain**, eased by
  whatever relief they have taken.
- **A new hurting illness or painkiller is a row**, not code.

## Non-goals

- **Pain as a penalty** (poise, skill, effort, fainting from pain) —
  *nowhere, deliberately*: wounds already cost capability; blood loss already
  faints you through the dying arc.
- **Pain's effect on what you bring yourself to do** → the
  [mind build](../slates/engine/mind-slate.md) (equanimity's recovery throttle).
- **Pain on use** (a break hurts most when moved), **neuropathic pain**,
  **chronic or scar pain**, **referred pain** → [physiology-slate](../slates/engine/physiology-slate.md) Part 4.
- **Tolerance to painkillers** → [pharma-slate](../slates/trades/pharma-slate.md)
  (with the opiates).
- **Local numbing** (cocaine, a numb spell on one part) → pharma-slate and
  [magic](../subsystems/magic.md)'s `numb`.
- **NPCs and animals acting on their pain** (limping off, fleeing, guarding in
  a fight) → [npc-behavior-slate](../slates/engine/npc-behavior-slate.md). Their
  pain is read like anyone's and shows as a sign; their brains do not change.
- **Reopening self-assess fidelity** (*you read your own surface wounds at full
  fidelity*) → stays as shipped; the physiology slate keeps the note.
- **New painkillers** (opium, laudanum, ether) → pharma-slate.

## Placement

**Kernel**, on every body: pain is a fact of anatomy, true in every epoch and
every pack, so it cannot be a trade's. The **content** it reads stays where it
lives: wound types' weights and characters on the platform's wound data;
`relief` on the platform's analgesia and alcohol conditions; a hurting
condition's pain on its own row (venom); the operations in `trade-medicine`.
⭐ **A second instance needs no code**: a new illness that hurts and a new
painkiller are rows. (A new wound *type* is engine vocabulary and already
needs code; its pain weight is declared beside its behavior.)

## Collisions

- **The infirmary** (Terminus, Counting-House Row) — the physician, the nurse,
  the physic garden's willow. Their acts gain a felt payoff; nothing of theirs
  changes shape.
- **The Delve** (newbie-wilds) — its traps (the step-dart) are the ordinary
  way a new player gets hurt; they now hurt.
- **Dave's Bar** — a drink's *dulled pain* (daves-bar-slate) becomes true
  through the alcohol condition's relief; nothing at the bar changes.
- **The diving squeeze and venom** — their existing pain lines become part of
  the one read.
- **Combat** — untouched: poise and morale keep reading wounds, not pain.

## Surface decisions

Each decided by the lens named ([design-lenses.md](../design-lenses.md)).

### S1 · Felt and read, never a penalty — *owner*
Pain changes what you are told, what others see, how a conscious operation
goes, and what a painkiller is for. It never lowers a capability: wounds
already cost capability, and a second charge would count every injury twice
(lens 1, honest model; the soft-limits doctrine).

### S2 · The worst source sets the feeling — *owner, lens 1*
A strong pain suppresses weaker ones (conditioned pain modulation): the worst
source decides the word, and more sources push it up only a little. Pain
follows healing — it fades as the wound mends, and a scar does not hurt.

### S3 · Two sources: wounds and conditions that hurt — *owner, lens 2*
Pain reads wounds by type and severity, and any condition whose row says it
hurts. A future colic or kidney stone hurts by content alone.

### S4 · Where: a surface wound names its place, an interior one a region — *owner, lens 1*
*"Your left hand is hurting."* — *"Something deep in your belly is
hurting."* Naming the organ stays the medic's skill; the region is the honest
clue that sends you to one. A condition names the place its row gives.

### S5 · Each wound type has a weight and a character, declared with its behavior — *owner, lens 1*
Burn and caustic *burning*, high · fracture *sharp, deep*, high · avulsion
*tearing*, high · rupture *a deep ache*, high and regional · laceration and
puncture *stinging*, moderate · foreign body *stabbing*, moderate, until it is
out · contusion *aching*, low · **frostbite numb while frozen, burning once
`warm`ed** — the honest trap. A **splint** removes most of a fracture's pain;
a **dressing** eases a little.

### S6 · Nerves decide whether it can hurt — *lens 1*
A part cut off from its nerve supply feels nothing — the shipped nerve path
already says which. Unconscious (sedated, collapsed, asleep under
anaesthesia) feels nothing.

### S7 · The word: sore · hurting · in agony — *lens 1 (the exertion precedent)*
Three rungs and silence below them, like thirst; finer would be a meter. On
the BODY row only when there is pain. Cue once on crossing into a worse band
than any since you last recovered, naming the place; silent on a session's
first read; one line when it ends — *"The pain has eased."*

### S8 · Relief lowers what you feel, not what is wrong — *lens 1 + 3a*
Felt pain is scaled by one minus the strongest relief you have (sources do not
stack — the strongest governs). The cue *"The pain is dulled."* fires once as
it takes hold. The BODY row shows the dulled word; the wound is unchanged and
`assess` still reports it — so a dulled ruptured spleen keeps bleeding while
you feel better (physiology: *a later, bigger problem*).

### S9 · A drink dulls pain — *lens 1 + 3a*
The alcohol condition's deeper bands carry a relief, so being drunk dulls pain
the way it does in life and the bar's *dulled pain* is true. Data on a shipped
row; no new rule.

### S10 · Others see a wince; a medic places it — *lens 1 + 3a*
Pain shows to anyone looking, in their light: *wincing* (hurting), *in agony*
(agony); sore does not show. A medic's read (`assess`, `analyze patient`)
places it — a surface hurt by its site, an interior one by region, sharper
with competence. **Masking hides the sign too**: a dulled patient looks fine,
which is how a painkiller blinds the diagnosis as well as the patient.

### S11 · Pain works in the dark — *lens 3a*
Felt, not seen: you feel a wound you cannot see, and the cue fires in a
pitch-dark corridor. Others' wince needs light like any look.

### S12 · A conscious operation costs by the patient's pain — *lens 1*
The conscious-patient cost (slower, less effective) is eased in proportion to
the patient's relief, as willow tea's row has always promised, instead of the
shipped flat yes/no. An unconscious patient pays nothing, as today.

### S13 · Everybody has it — *lens 1, 3a*
Every body — player, NPC, animal — reads pain the same way and shows the same
sign. Only what a brain *does* about it is deferred (non-goals).

### S14 · The docs are made true — *lens 3a*
The analgesia lines the docs promise (look, assess, relief scaling) are what
this build delivers; harm.md's *frostbite is reserved* line is corrected (it
ships, and is rewarmed).

## Lens pass

1. **Pedagogy** — physiology and medicine: pain as signal (where, how bad),
   masking as the classic clinical trap, visceral pain's vagueness as a
   diagnostic clue, frostbite's numbness, immobilization as pain relief. All
   derivable from the wound model, nothing tabled per case.
2. **Creative expression** — the ordinary case is no work: every wound already
   hurts. The bespoke case is rows: an author's new illness or painkiller,
   with no code.
3. **a Immersion** — felt in words, never a number; it works in the dark; a
   dulled patient looks fine. **b Participation** — a polity could ban willow
   tea and get more suffering and fewer hidden bleeds (physiology's own
   example); nothing here forbids it.
4. **Values** — none undecidable here: S1 (felt, never a penalty) was the one
   fork, and the owner decided it.
5. **Continuity** — the same read in every epoch; willow bark → laudanum →
   aspirin → morphine → a numb spell are relief values on rows, each a supply
   chain.
6. **Economy** — the infirmary garden's willow gains a felt demand; the
   herbalist and the physician gain a reason; the opiate trade later
   (pharma-slate) has a market waiting. No producer consumes nothing.
7. **Governance** — judges no person. *Gap noted, not this build's:* a
   painkiller ban is a polity's act with no Compact surface yet.

## The drive

Paces: `instant` · `short` · `staged` · `span`. Assertion: `player` (player
verbs and tools only) or `staged` (wizard setup).

### Blocking drive

1. **A trap hurts.** A new player walks into the Delve and sets off the
   step-dart. The BODY row gains *hurting* (or *sore*, by severity); one cue
   names the place — *"Your left foot is hurting."* `instant · player`
2. **In the dark.** In the dark stretch of the Delve the player cannot see the
   wound, and the pain word and cue are unchanged. `instant · player`
3. **Look at yourself.** `look me` lists the hurt with its character —
   *"your left foot stings."* `instant · player`
4. **An injury inside.** A second character is given a blunt blow that
   ruptures an organ (staged inflict). Nothing shows on their surface; their
   own `assess` says *"something is wrong inside"*; their BODY row says
   *hurting* and the cue names a region — *"Something deep in your belly is
   hurting."* `instant · staged`
5. **The wince.** The first player looks at the second in the lit infirmary
   and sees *wincing*; a character with no pain shows nothing. `instant · player`
6. **The medic places it.** A competent medic `assess`es the second character
   and reads the region and the rupture; an incompetent one reads only that
   they are in pain, in the belly. `instant · staged`
7. **Willow tea.** The first player harvests physic willow in the infirmary
   garden, steeps it and drinks: *"The pain is dulled."* — once; the BODY row
   drops a band; `assess` still shows the dart wound unchanged. `short · player`
8. **The mask hides the sign.** The second character drinks willow tea; the
   first player looks again and the wince is gone, while the medic's `assess`
   still finds the rupture bleeding. `short · staged`
9. **A splint.** A character with a staged fracture reads *in agony*; after
   `splint` the BODY row reads *sore* or *hurting*. `instant · staged`
10. **Frostbite's trap.** A character with a staged frostbitten hand has no
    pain word for it; after rewarming, the hand *burns* — *in agony*.
    `instant · staged`
11. **Nerves.** A character with a staged cut nerve path takes a wound below
    it and feels nothing from it. `instant · staged`
12. **A drink.** A character drinks at Dave's Bar until drunk; their pain is
    dulled the same way. `short · player`
13. **On the table.** The physician (or a player medic) operates on a
    conscious patient with a rupture twice: once undulled, once after willow
    tea. The dulled operation goes measurably easier, by the relief.
    `short · staged`
14. **A venom.** A character bitten by a venomous creature (staged) hurts at
    the bite with no wound-type pain of its own beyond the condition's.
    `instant · staged`
15. **Restart.** The world restarts; the hurt characters log back in to the
    same pain words, with willow tea's relief still in force if its condition
    has not run out — nothing about pain was stored, so it comes back from the
    wounds. `short · staged`
16. **It eases.** A staged twin of healing: a wound's severity is lowered to
    mended; the BODY row's pain word goes and *"The pain has eased."* fires
    once. `instant · staged`
17. **Relief wears off.** The willow tea's condition runs its course; the pain
    word climbs back without a new *"dulled"* cue, and the crossing cue fires
    only if the band is now worse than any since recovery. `short · player`

### Soak drive

1. **A wound heals by itself.** A puncture left alone over game days: the pain
   word steps down as it mends and *"The pain has eased."* fires once at the
   end. `span · player`
2. **An untreated rupture.** A dulled, untreated internal bleed over a game
   day: the patient feels little while their condition worsens through the
   dying arc — the mask's cost, end to end. `span · staged`

## Acceptance criteria

1. A hurt character sees a pain word on their BODY row, and a cue naming where,
   once per worsening.
2. An internal injury that shows nothing on the surface hurts, in a region.
3. `look` at yourself lists each hurt with its character.
4. Others see a wince on a character in pain, in light; a medic's read places
   it, better with competence.
5. Willow tea dulls the felt pain and the visible wince, says so once, and
   leaves the wound and its `assess` unchanged.
6. A splint eases a fracture's pain; rewarming makes a numb frostbite burn; a
   part with no nerve supply does not hurt.
7. Being drunk dulls pain.
8. A conscious operation goes easier on a dulled patient, by its relief.
9. A condition authored to hurt (venom) hurts, with no code for it.
10. Pain comes back the same after a restart.
11. When a wound mends, its pain goes and says so once.
12. No capability changes because of pain: grip, walking, poise, morale and
    effort read the same with and without it.

## Cross-references

- [physiology-slate](../slates/engine/physiology-slate.md) Parts 4–7 (seed;
  reuse ledger)
- [harm.md](../subsystems/harm.md) · [exertion.md](../subsystems/exertion.md) ·
  [metabolism.md](../subsystems/metabolism.md) (analgesia, alcohol) ·
  [vitals.md](../subsystems/vitals.md) · [senses.md](../subsystems/senses.md)
- [vitals-slate](../slates/engine/vitals-slate.md) Q6 ·
  [mind-slate](../slates/engine/mind-slate.md) · [wellbeing-slate](../slates/engine/wellbeing-slate.md) ·
  [intoxication-slate](../slates/engine/intoxication-slate.md) ·
  [pharma-slate](../slates/trades/pharma-slate.md) ·
  [surgery-specialty-slate](../slates/trades/surgery-specialty-slate.md) ·
  [daves-bar-slate](../slates/world/daves-bar-slate.md)
- Next in sequence: [sleep-slate](../slates/engine/sleep-slate.md), then the mind.
