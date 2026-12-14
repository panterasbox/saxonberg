# Species — requirements

**Kind:** refactor/sweep · **Leads from:** kernel (first consumers: the launch roster in char-gen, the lounge cast, and
the realm's everyday animals — the first creatures a new player can fail to name)

**Scope estimate:** ~7 waves · ~16 blocking-drive steps · packs: species-and-names, platform, saxonberg-lounge, the trade
packs whose animals carry species fields (ranching, dairying, fishing, apiculture, sericulture, forestry) · ⚠ a shared
mechanism changes — every reader of a species field (combat, crime, the mind, sleep, pets, taps, fishing, senses, char-gen,
the handle) — so the plan owes a consumer census and the drive touches each.

A species is **the kind of body** a thing has: what it weighs, what it can sense, whether it has a mind, whether it can suffer,
whether it is a person, and where a newborn's temperament starts. Today all of that is one long list on every species, used in
part by each. This build gives a species **only what is true of it**, as capabilities — as the materials were given theirs —
and on that footing ships the launch roster, honest bodies for the kit, all five senses, a species temperament, **identifying a
creature** as a skill, and the data the image pipeline will need. Seeding slate: [species-slate](../slates/world/species-slate.md)
(designed, 2026-12-13); identification and temperament are its §§ *Identifying a creature* and *Species temperament*; the image
half is [image-provenance-slate](../slates/platform/image-provenance-slate.md) § 9.

## What already exists

- **The roster.** Sixteen `Homo` rows (ten playable: human, elf, dwarf, halfling, half-orc, tiefling, dragonborn, gnome, half-elf,
  orc; six persons: troll, ghoul, ogre, kobold, satyr, attuned-born) and one construct (the tutor-bot). Six rows have no size and
  read as human-sized. Every person row carries a portrait (the 2026-12-12 set); the attuned-born reuses the human's.
- **Char-gen's picker** reads a roster list beside the starting outfit; its portrait is the species' own illustration.
- **One flag for three things.** `sentient` decides surrender, the cull, the crime rule, slaughter, butchery, witnesses'
  shock, senescence and the mind meter's felt word — some of which are about suffering, some about personhood, some about having
  a mind.
- **Senses.** All five verbs ship (`look`, `listen`, `smell`, `feel`, `taste`, and `sense`). Species state how well they see,
  smell and taste; nobody states how well they hear (one threshold for everyone) or feel.
- **Naming.** Everyone sees every creature's true species, in the room and on a channel: an anonymous post by a player is
  signed with their species (*"a human says…"*). Identification exists for items only, and as a spell.
- **Disciplines.** Horticulture (plants) and stockmanship (livestock) exist; nothing for knowing creatures in general.
- **Traits** are seeded per NPC by its author; no species says anything about temperament.
- **Images.** A thing's illustration is a key; the client gets the key alone; the generation record keeps a prompt string. No
  record of what an image depicts or what made it.
- **In flight:** alpha-places (!870) adds a species' own movement words (*the adder slithers*) — one more field the
  decomposition must place.

**Therefore what is genuinely new here is:** the capabilities in place of the flag and the list; the roster switch; hearing and
touch as things a kind does well or badly; a species temperament; the rung you identify a creature to, with familiarity, being
told, and a natural history Discipline; no species on a channel; and an image's subject and recipe as data. The reuse ledger is
the slate's (§ *Reuse ledger for the plan*, written with the plan).

## Goals

- A species carries **only the capabilities true of it**; a peace lily has no sleep, no senses and no mind, and nothing asks it.
- **Mind, Sentience and Personhood are three properties**: a wolf has a mind and can suffer and is not a person; a construct is a
  person whose suffering is not pain. Every rule that read the old flag reads the property it meant.
- The **launch roster** is the basic kit: eight playable, eight people waiting for promotion, ghoul and satyr outside it.
- **Every body in the kit is honest**: a size of its own; the tails, horns, hooves and scales its portrait shows.
- **All five senses are a kind's**: how keenly it sees, hears, smells, feels and tastes.
- **A species has a temperament**: an animal rests at its breed's; a person starts near their people's and moves by what they do.
- **You name a creature only as far as you can identify it**, by what you live among, what you've been told, and how much
  natural history you know — and you can be wrong.
- **An anonymous post never names a species**, and a plain post introduces you to the channel unless you turn it off.
- **Every image says what it depicts and how it was made**, so the pipeline (go-live #5) builds on data that exists.

## Non-goals

- **Char-gen's lineage** (parents, household, gallery) → [lineage-slate](../slates/society/lineage-slate.md), later.
- **The cultures list** and telling cultures apart → lineage-slate; the culture axis of identification waits on it.
- **The promoted eight's mechanics** (dragonborn's breath, the ectotherm's day, catfolk night vision, the construct's body, the
  centaur's plan) → each at its promotion ([species-slate](../slates/world/species-slate.md) § *Two pools and a ratchet*).
- **What a construct suffers instead of pain** → undesigned, named in species-slate § *A constructed person suffers*; nowhere yet.
- **The image pipeline** (commissioning in the engine, the provider key, the media store, pen rows, the CMS card and set, the
  label shown) → go-live #5.
- **Splitting natural history** into zoology, botany and mycology → when a trade needs the depth.
- **The front door, the new char-gen design, the starting outfit** → go-live #3.
- **Marks for every animal and plant in every trade pack** → each trade, as its rows are next touched; this build writes them for
  the kit, the lounge's creatures and the realm's everyday animals (below).

## Placement

- **The kernel** owns the species, its capabilities, identification and the handle rule: any copy of the game has bodies and
  needs them told apart.
- **species-and-names** owns the rows: the kit, the sizes, the anatomy, the temperaments, the marks, the folk names along the
  tree.
- **Natural history** is a platform Discipline (it is knowledge, not a trade).
- **The trade packs** keep their animals; their rows move to the capabilities they use, values unchanged.
- **A second species needs no code** — a row on its kind; a new capability needs a kernel change, as with materials.

## Collisions

- **Augie** (the lounge) is a half-orc. He is recast as an **orc** — the nearest body, and his lines carry no species (lens 2:
  the nearest pattern).
- **Mara** (the lounge) is a dwarf; she follows the rename with no change of her own.
- **Katie** (troll) and **Dr. Vance** (ghoul) keep their species; trolls become playable, so Katie stops being the only one.
- **Pilot** (Dave's lambret) is not in the world yet (go-live #4); this build lets his row and portrait inherit from the lambret's.
- **Stew** and the tutor-bot (constructs) lose sleep, metabolism and pain-as-suffering by having no such capabilities, not by
  flags.
- **The anonymous channels** (the lounge's and every `--anon` channel) change what they sign posts with.
- **Every animal** in ranching, dairying, fishing, apiculture, sericulture and forestry: their rows are rewritten, their behavior
  must not change.

## The surface

### The command sheet

**No new verbs, no new options.** What changes is what existing verbs answer:

| verb | change |
|---|---|
| `introduce <creature or plant>` · `label <plant or thing>` | telling and marking — below |
| `look <creature>` · the room's list | names a creature at the **rung you identify it to** — *a lambret*, *something like a cat*, *some small animal* |
| `listen` · `feel` · `taste` | read **your kind's** hearing, touch and taste (an elf hears what a human cannot; a troll's coarse hands feel less) |
| `say`/`chat` with `--anon` | signs a post **without a species**: authored keyword → job → *someone* |
| `competence` | lists **natural history** with your other Disciplines |
| `wiki <species>` | the species' page shows its portrait — and is where the client's **species chip** leads |
| `embody species <x>` (char-gen) | offers the eight playable |

**Telling and marking** (the owner, 2026-12-13: *"yeah extend introduce, label for plants and things"* — reverses Q1's
*content only*):

| verb | change |
|---|---|
| `introduce <creature or plant>` | extends today's `introduce <someone>` from persons to any living thing: everyone who perceives you is told **what you believe it is** — its name if it has one, and its kind at your rung. The listener holds a **told** belief, sourced to you; nothing checks how you know, and a wrong name travels as a wrong name. Telling teaches the name, not natural history |
| `label <plant or thing> <text>` | unchanged verb; ⭐ **every plant and thing you can reach takes a label** (today things and a plant in a field). A label **replaces the name** for everyone, as it does today (*rose*) — a sign someone wrote, not knowledge |

**Introducing yourself on a channel** (the owner, 2026-12-13: *"we need to extend the 'introduce' setting so you automatically
introduce yourself on channels as well as when you walk into a room … different settings but they both function similarly"*;
defaults and the record: *"channel on, room off, one record"*):

| setting | default | does |
|---|---|---|
| `social.autoIntroduce` | off (unchanged) | arriving somewhere new introduces you to whoever there does not know you |
| `social.autoIntroduceChannels` *(new)* | **on** | your first plain post on a channel introduces you to each reader who does not know you yet |

- On a channel that permits anonymity, a reader who does not know you, and whom you have not introduced yourself to, reads a
  plain post the way an anonymous one reads: your job, else *someone* — never your species.
- `--anon` never introduces. A channel that forbids anonymity names you to everyone, as today.
- **One record:** a name learned on a channel is the same knowing as one learned face to face — meet Bobalu in a room after
  chatting, and you know him.
- ⭐ **The record notes how a name was learned** — face to face, told by someone, or on a channel (the owner, 2026-12-13:
  *"yeah record how it was learned"*). Naming reads the same whichever it was. But **attention rules** (`notify`'s *strangers*)
  still treat someone you only received a channel introduction from as a stranger — until you meet them in person, introduce
  yourself back, or add them to your contacts. Otherwise one post on a big channel would lift every reader's stranger rules for
  the poster.
- Only readers who **received** the line are introduced (a muted or blocking reader learns nothing); a deleted post does not
  un-introduce, as a spoken word does not.

### How a person gets the verb

Unchanged: every verb above is innate (or char-gen's). Identification is not a verb — **every `look` is an identification**.

### The transcript

```
> look                                   (a newcomer, at the bar, an unfamiliar animal under a table)
Dave's Bar. … A troll is wiping down the bar. Something like a cat is curled under a table.

> look cat
Something like a cat — sleek and long-bodied, a tail ringed in faintly glowing bands.

  [Dave, if present] Dave says, "That's Pilot. He's a lambret — keeps the cellar clear."

> introduce cat                          (you, to Iffy beside you)
You point to the cat under the table. "That's Pilot — he's a lambret."
                                         (Iffy sees: "Bobalu points to the cat under the table. "That's Pilot — he's a lambret."")

> label bush rose
You tie a label to the bush: "rose".
                                         (anyone looking: "rose" — a label replaces the name, as for things)

> look cat
Pilot, a lambret, is curled under a table. …

> look                                   (a natural historian, never told, first time in)
… A lambret is curled under a table.

> look                                   (the same room, lights out)
… Some small animal is curled under a table.

> chat lounge Is the bar open?             (first plain post; social.autoIntroduceChannels on, the default)
[lounge] Bobalu: Is the bar open?        (every reader now knows Bobalu — in chat and in person)
                                         (the setting off, to a reader who does not know him: "[lounge] Someone: Is the bar open?")

> chat lounge --anon Anyone know when the TPA reopens?
[lounge] Someone: Anyone know when the TPA reopens?
                                         (an NPC weaver posting anonymously: "A weaver says, …")

> competence
… Natural history — novice. You know the realm's peoples and its everyday animals by sight.
```

**Being wrong** (Q2 — the owner: *"fine"*): A wrong identification is **a belief, shown as fact** (*"A ringtail is curled
under a table"* when it is a lambret) — the fiction never marks it wrong; you learn it from being told, the Discipline, or a
closer look. Refusals: none new.

### What others see

- A bystander's lines name a creature at **each reader's** rung (two people at one table can read *a lambret* and *something like a
  cat*).
- An anonymous post reads the same to everyone: no species.
- The client: a creature with **its own** portrait shows it; one without shows **no picture and a species chip** at the rung you
  know (the porter: *troll*); the chip opens that species' page with its portrait.

### Names

- Binomials: elf ***Homo longaevus***, dwarf ***Homo robustus***, halfling ***Homo parvus*** (were *eldarinus*, *khazadicus*,
  *periannath*).
- New peoples: **lizardfolk**, **catfolk**, **centaur**, **constructed people** (common names); binomials chosen for the body, as
  above.
- The Discipline: **natural history**.
- The rungs' folk names: *an animal*, *a bird*, *a mammal*, *something like a cat*, *some kind of lizard* — each rung's row carries
  its own.
- The properties as a person reads them, wherever they surface (the wiki's species page): *has a mind* · *can suffer* · *a person*.

### Defaults and settings

- **Familiarity at alpha:** everyone knows **all the realm's peoples and its everyday animals** by sight (cats, dogs, horses,
  cattle, goats, chickens, pigeons, rats, the common fish). Everything else starts unfamiliar.
- **A species with no hearing or touch of its own** perceives as a human does.
- **A person's temperament seed fades** like any evidence; an animal's resting point holds for life.

**The peoples' temperaments** (Q3 — the owner: *"b"*): **a light seed for each of the sixteen**, approved by the owner
(2026-12-13: *"thats fine"*) — one or two lateral leanings each, never a vice pole, fading like any evidence. The
table: species-slate § *The kit's seeds*.

### Costs and who may

- **The playable list** is one line per people in char-gen's roster file, held by the executive (the PM at alpha).
- **Species rows** are the species pack's, under its pen; a new species is a row anyone holding a pen may add.
- Identification costs nothing but attention; natural history grows by identifying unfamiliar creatures (capacity — it never fades on a clock).

### What happens on its own

- **Familiarity grows by encounter**: meet enough of a kind and you know it.
- **An animal's temperament** pulls its traits back toward its breed's over time; a person's seed fades.

### The law's notes

None — no institution, office or body is touched. (Personhood is what the crime rule reads; the rule itself is unchanged.)

### The author's surface

- **A species row** states its kind and only the capabilities it has; absent is absent (no `sleeps: false`).
- **Field marks** are authored on the rung they belong to (the ringed tail on the lambret, *a tail* on the cat family), each
  naming the sense that reads it and when (close, in good light, heard, smelled).
- **A temperament** is authored on the species: a resting point for a breed, a light fading seed for a people.
- **An image's recipe** extends its parent's: Pilot's portrait states only its marks and its home's pen.

### Who carries it

| state | player | Cast | Extra | animal | construct |
|---|---|---|---|---|---|
| what you know by sight (familiarity, told) | ✓ | ✓ | ✓ | — animals do not name species | ✓ |
| natural history | ✓ | ✓ | ✓ | — | ✓ |
| temperament | fading seed | fading seed | fading seed | resting point | fading seed |
| the five senses | by species | by species | by species | by species | by its row (a construct may lack smell and taste) |

### The examples it ships

| consumer | the story it tells | lens |
|---|---|---|
| the lambret's marks + Pilot's row inheriting them | a rare creature you can't name until someone tells you — how folk knowledge spreads | 1 · 3b |
| Augie as an orc | the half species are gone; a cast member moves to the nearest body | 2 |
| elf hearing, troll touch | the kit's "one idea" made felt in a sense, not a stat | 1 |
| a construct with no Sleep, Taste or Smell | absent is absent: a body without, not a body switched off | 2 |
| the everyday animals' familiarity | nobody needs zoology to know a dog | 3a |
| the human portrait's recipe | the first image that knows what made it | 5 |

### The screen

The creature card (one inspection card): **its own portrait, or no picture and a species chip** naming the rung the viewer knows;
the chip runs `wiki <species>`. The char-gen picker is unchanged apart from its eight entries.

### The plan's gaps, ruled (2026-12-13)

The owner: *"accept all, label replaces, binomials fine"* — the full list is the plan's § *Product gaps*. In short: a pet's
name stays public and its kind reads at your rung · the known-by-sight list is every animal and crop with a row plus all
eighteen peoples · familiar after 3 encounters on different days · a people's seed is outweighed by a week of contrary acts
and stays hidden · only the lambret gets a resting point now · `competence` unchanged · `introduce` says *"That's a lambret."*,
*"That's a rose."*, *"That's some kind of lizard."* · a label replaces the name · natural history never fades · the chip opens
the nearest rung with a page · size words: tiny < 1 kg, small < 20 kg, large to 1 t, huge beyond · binomials: lizardfolk
*Saurus apricus*, catfolk *Felis nyctops*, centaur *Hippanthropus*, constructed people *Constructa sapiens*.

## Surface decisions

All recorded in [species-slate](../slates/world/species-slate.md), 2026-12-13: the sixteen as the basic kit, ghoul and satyr
outside it · the decomposition (Mind its own capability) · model the image data now · identification by rung, familiarity, being
told and the Discipline · one natural history Discipline for now · no species on a channel · the three binomials · the char-gen
list as the playable seam · diversity, not fairness (race.md) · every sense a capability, sizes and anatomy in, the eight's
mechanics at promotion.

## Lens pass

1. **Pedagogy** — taxonomy, field marks and observing conditions are real natural history; the rung is derived from marks, light
   and knowledge, never looked up. Suffering, mind and personhood are three different things, as in law and biology.
2. **Expression** — a species is a row naming its kind; a creature is identifiable by writing its marks, and its ancestors'
   marks come free. A new sense or capability is the only kernel change.
3. **Immersion / participation** — the fiction never names what you could not know, and never marks your mistake; a channel
   cannot see a body, so it names none. The naturalist becomes a role (guide, appraiser); a player tells with `introduce`.
4. **Values** — diversity, not fairness: bodies differ by physics and pay for it. Personality as biology is refused: a people's
   seed is light, lateral, never a vice, and fades — you become what you do.
5. **Continuity** — a body, its senses and its marks hold in every epoch; instruments are higher rungs of the same reading.
6. **Economy** — knowing a rare kind is worth something to whoever can tell (appraisal, guiding); a big body eats and pays more.
7. **Governance** — the playable list is one executive decision; species rows are under the species pack's pen.

## The drive

### Blocking drive

| # | step | pace | how |
|---|---|---|---|
| 1 | A new account's char-gen offers human, elf, dwarf, halfling, gnome, orc, tiefling, troll — and no half-elf, half-orc or dragonborn | instant | player |
| 2 | Pick troll; arrive in the lounge; `look` at yourself and Katie — both read troll-sized (heavier and taller than a human) | instant | player |
| 3 | `look` at Augie: an orc; Mara: a dwarf (*Homo robustus* on her species page) | instant | player |
| 4 | `look` at the lounge cat (or an everyday animal): named outright — familiar to everyone | instant | player |
| 5 | Stage a lambret in the bar; a newcomer `look`s: *something like a cat* | instant | staged |
| 6 | Dave (or a staged NPC line) tells; `look` again: *Pilot, a lambret* | instant | staged |
| 6b | The told player `introduce`s the cat to a second newcomer, who then reads *Pilot, a lambret*; `label` a bush *rose* and a third player reads the label | instant | player |
| 7 | A second newcomer with natural history raised (staged) `look`s: *a lambret*, untold | instant | staged |
| 8 | Lights out: the same `look` drops to *some small animal* | instant | player |
| 9 | Identifying unfamiliar creatures raises natural history in `competence` | short | player |
| 10 | `chat --anon` as a player: *Someone:*; as a staged NPC weaver: *A weaver:* | instant | staged |
| 10b | A player's first plain post introduces them to a stranger reader (default on), who then recognizes them in a room; with the setting off, the stranger reads *Someone* | instant | player |
| 10c | The reader has a *strangers can't reach me* rule: the poster, known only from the channel, is still held by it; after the reader introduces themself back, it no longer applies | instant | player |
| 11 | An elf and a human `listen` at a staged distant sound: the elf hears it | instant | staged |
| 12 | A construct (Stew) never sleeps, and `taste` answers it has no sense of taste | short | player |
| 13 | Fight a staged wolf to the end: it is culled; fight a staged person: defeated, not killed — the crime rule unchanged | instant | staged |
| 14 | The trades' animals still answer: milk a cow, fish a reach, `stay` a dog — values unchanged | short | staged |
| 15 | The client: the porter's card shows no picture and a **troll** chip; the chip opens the troll page with its portrait; Katie's card shows her own (if she has one) | instant | player |
| 16 | **Restart** the world: what you were told and your natural history survive; the lambret still reads *Pilot, a lambret* | instant | player |

### Soak drive

| # | step | pace |
|---|---|---|
| S1 | An animal's traits drift and return to its breed's temperament over weeks | span (twin: staged resting point read in step 14's animals) |
| S3 | Familiarity grows from repeated encounters with an unfamiliar kind | span (twin: step 6's telling) |

## Acceptance criteria

- A new player can choose exactly the eight playable peoples, and no half species appears anywhere in the world.
- Every person in the kit has a size of its own, and its portrait matches its row (tails, horns, hooves, scales).
- No one sees a creature named beyond what they could identify; in the dark they see less; told once, they remember after a
  restart.
- A natural historian names creatures a newcomer cannot, and their competence shows it.
- No channel post names a species; a plain post introduces its speaker to readers by default, and that name holds face to face.
- An elf hears what a human does not; a construct neither sleeps nor tastes.
- A wolf is culled and a person defeated exactly as before; every trade animal behaves as before.
- A creature without its own portrait shows none, and its species chip leads to the species' portrait.
- Every species portrait's record says what it depicts and how it was made.

## Cross-references

- [species-slate](../slates/world/species-slate.md) — the roster, the decomposition, temperament, identification, the rulings
- [image-provenance-slate](../slates/platform/image-provenance-slate.md) § 9 — the image genealogy
- [bestiary-slate](../slates/world/bestiary-slate.md) § 1 — sentience and personhood
- [trait-slate](../slates/engine/trait-slate.md) § *Species, culture, and personality*
- [race.md](../subsystems/race.md) · [senses.md](../subsystems/senses.md) · [presentation.md](../subsystems/presentation.md) ·
  [belief.md](../subsystems/belief.md) · [mind.md](../subsystems/mind.md) · [trait.md](../subsystems/trait.md) ·
  [char-gen.md](../subsystems/char-gen.md) · [media.md](../subsystems/media.md)
