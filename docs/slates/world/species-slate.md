# Species slate — making species play differently, without ranking them

> **Status: PARTIAL** — the species decomposition (base + capabilities + classes, `lint:species-classes`), the basic kit (eight playable, half species retired, binomials renamed, four new peoples, sizes and anatomy), hearing and touch as a kind's, the species temperament, identifying a creature to a rung (marks, folk names, `known-by-sight`, natural history, `point`), no species on a channel, and the image genealogy's data half shipped (species build, !889, 2026-12) → [race.md](../../subsystems/race.md)
> **Left:** every actual difference between peoples — the ectotherm · scent-based recognition · cannot-metabolise-a-staple · equipment incompatibility · no speech organs (aether only) · illegible emotes · the promoted eight's mechanics (two pools and a ratchet) · the form/culture split (lineage) · what a constructed person suffers · trades counting for their own kinds (G10) · marks for the trade packs' species
> **Size:** a build
> **Maturity:** designed · 2026-12-17 (the decomposition, the kit, identification and the image data half built; the differences themselves remain)

**Captured 2026-08-02**, as a tangent off the physiology slate's blood-type
question. The prompt was direct:

> **User: "I've been wanting to do things to make each species play
> different. like the aether attuned species is the only one that's really
> special."**

The finding is the same shape as the physiology audit:

> ⭐⭐⭐ **The species layer is HALF-READ too. There are eight
> differentiating axes already shipped and we have used ONE.**

Related: [race.md](../../subsystems/race.md),
[vitals.md](../../subsystems/vitals.md),
[respiration.md](../../subsystems/respiration.md),
[thermal.md](../../subsystems/thermal.md),
[metabolism.md](../../subsystems/metabolism.md),
[senses.md](../../subsystems/senses.md),
[belief.md](../../subsystems/belief.md),
[locomotion.md](../../subsystems/locomotion.md),
[embodiment.md](../../subsystems/embodiment.md),
[materials-response.md](../../subsystems/materials-response.md),
[combat-hooks.md](../../subsystems/combat-hooks.md) (the species
vocabulary hook), [char-gen.md](../../subsystems/char-gen.md) (the species
dossier), [physiology-slate](../engine/physiology-slate.md) (the worked example).

---

## The governing rules

> **Graduated** to [race.md § Why species differ without ranking](../../subsystems/race.md#why-species-differ--diversity-not-fairness)
> — difference that costs vs. difference that ranks · incomparability ·
> the quality criterion · interdependence · prejudice lives in the beholder.

---

## ⚠ The worked example: blood type, and a rule restated

**(From [physiology-slate](../engine/physiology-slate.md) § Part 7e. User: *"giving
a species its own blood type could be cool so that species has to get
blood from its kin unlike the others."*)**

That slate had first written **"blood type is independent of species"** to
avoid a purity note. The proposal looks like a violation. **It is not** —
look at what it does to the species that has it:

> **A species with its own blood type is not PURER. It is more FRAGILE.**

Smaller donor pool; in trouble far from home; dependent on its own
community in a way nobody else is. Not a supremacy note — **a minority
medical burden**, which is a real phenomenon with a real consequence:
**those communities run their own donor drives.**

> ⭐⭐⭐⭐ **A species that must organise its own blood supply is a diaspora
> practising MUTUAL AID** — true, specific, and exactly the register the
> defamiliarized-prejudice thread wants. *The burden falls on the
> minority; the answer is solidarity.*

**The rule was aimed at the right hazard and stated wrong.** Corrected
form is § *Difference that costs is character*, above. The physiology
slate's "independent of species" line stands as the **default**; a single
authored exception that imposes a **burden** is exactly the good case.

---

## The landscape — eight axes, all shipped

| System | Knob | Example difference |
|---|---|---|
| **respiration** | `breathableMedia` | breathes water · tolerates thin air · **chokes on smoke** |
| **thermal** | ectotherm / bands | **capability varies with ambient temperature** |
| **metabolism** | digestible tags, toxin tolerance | digests bark or carrion · **cannot process alcohol** · works the swamp |
| **senses** | `sensoryPorts` | lateral eyes (wide field, poor depth) · dark-adapted · **scent-dominant** |
| **locomotion** | `locomotionModes` | climbs natively · **cannot swim** · burrows |
| **slots / anatomy** | `slots`, tissue masses | **cannot wear standard boots** · a slot nobody else has · denser bone |
| **vitals** | `vitalProfile`, dying windows | bleeds out slower · **takes longer to die of cold** |
| **comms** | Vocal vs Aether | **no speech organs — aether only** |
| **emotes** | SoulMixin vocabulary | **body language others cannot read** |
| **magic** | faculty siting, suppression | attunement — *the one we have used* |
| **reserves** | capacity | sprints longer · recovers slower |
| **combat** | the species-vocabulary hook | natural weapons — ⚠ **worse than a real weapon, so it is convenience not power** |

**None of these is a stat bonus. They are different PHYSICS for the same
rules.**

## The candidates worth chasing

### ⭐⭐⭐ The ectotherm — and it already ships

> ⚠ **The heading and the first sentence are FALSE, verified
> 2026-09-19 and again 2026-09-23.** `thermalStrategy` and
> `ThermalRegulationMixin`'s ecto/endo branch are real and shipped, but
> **no species row anywhere in `packages/content` authors an
> ectotherm** — the bullfrog defaults to `endotherm` like every other
> body plan, and the only ectotherm artifact in content is the `torpor`
> condition row. The *design* below is unbuilt and still wanted; what is
> not true is that a worked example exists to build from. Left in place
> rather than rewritten (the sentence is the slate's, not a compaction
> agent's, to reword) — but flagged here, not only in the ledger, so a
> requirements pass cannot inherit the premise by reading the body.

The bullfrog is authored as an ectotherm with distinct bands. A
cold-blooded **playable** species means **capability varies by biome and
by hour** — sluggish at dawn, sharp at noon, in real trouble in the north.

> **A species whose play changes with WEATHER and TIME**, which nothing
> else in the game does — and **zero new machinery.**

### ⭐⭐⭐⭐ Scent-based recognition

Belief is **per-viewer**, so a species that identifies people by smell
**defeats visual disguise.**

- a reason to **bring one along** when impostors matter;
- **real counterplay** for disguise;
- **an entire subsystem behaves differently for one group without
  touching a number.**

### ⭐⭐⭐ Cannot metabolise a staple

**One toxin row** and a species **cannot drink with you at the bar.**
Social, daily, felt, completely un-rankable — the kind of small thing that
makes a species read as **a people** rather than a stat block.

### ⭐⭐⭐ Equipment incompatibility

Digitigrade legs, an odd torso, a tail — so standard boots and mail do not
fit. Their gear is **bespoke**.

> **Their ECONOMICS differ without their POWER differing.**

Ties into crafting and retail, and it is **a burden the community
answers** — the same shape as the blood.

### ⭐⭐ No speech organs — aether only

Interacts with the sleep/comms work (physiology § Part 7d): **implant
damage is catastrophic for them specifically**, and a whole species
depends on infrastructure others take for granted.

### ⭐⭐ Illegible emotes

**You genuinely cannot tell if they are angry.** Social friction with zero
mechanics — it earns the misunderstandings the allegory wants **without
anyone being written as unfriendly.**

---

## ⚠ What to refuse

> **Graduated** to [race.md § Why species differ without ranking](../../subsystems/race.md#why-species-differ--diversity-not-fairness)
> (the refusal table + *a synergy is a tendency, a class is a prerequisite*).

## ⭐⭐⭐ The roster — two pools, a ratchet, and form apart from culture **[DECIDED in shape — the owner, 2026-11-17]**

Talked through with the owner while crafting the first-session cast (Dave's Bar, the crossing, the
station; [university-avenue-slate](./university-avenue-slate.md)), because naming those characters
needed their species first.

### What ships today

- **Playable** (char-gen's roster, 10): human, elf, dwarf, halfling, half-orc, tiefling,
  dragonborn, gnome, half-elf, orc. Essentially D&D's Player's Handbook list, plus orc.
- **Persons, not playable** (6): attuned-born (`sensitivus`), troll (Katie in Duncan Hall is one),
  ghoul, kobold, ogre, satyr. Constructs too: the tutor-bot is a person.
- **⚠ Owned names:** three binomials are built on Tolkien's words: *eldarinus* (Eldar),
  *khazadicus* (Khazad), *periannath* (Periannath). They are renamed. Tiefling and dragonborn are
  fine: D&D's System Reference Document 5.1 is CC-BY 4.0 and includes both, used with attribution
  ([bestiary-slate § 3](./bestiary-slate.md)).

### The owner's direction

- **Half species go.** Half-elf and half-orc are retired.
- **⭐ Diversity is the priority; fairness is not.** *"I'm okay with some asymmetry between the
  species. I don't really care if some are 'worse' than others. I'd question the qualifying criteria
  there, because some species are just 'cool', and how do you measure that? Also we have a wide range
  of trades and not all of them call for the same kind of specialization. Players may find synergies
  that even we haven't anticipated."* ⚠ This revisits the graduated rule *"without ranking"*
  ([race.md § Why species differ without ranking](../../subsystems/race.md#why-species-differ--diversity-not-fairness));
  reconcile it at the build.
- **Mass gives real advantages.** *"A certain body mass will probably give some species a real
  advantage over others, at least for some tasks that require strength or reach."* Already the plan:
  organism-biology derives *strength from muscle share × mass*
  ([organism-biology-slate § 0](../engine/organism-biology-slate.md)), and size-and-carrying
  shipped mass-scaled fists and carrying capacity. The same physics charges for it: the big eat
  more, warm and cool slowly, hide and fit worse, gear is harder to fit, and **the TPA fare is by
  mass** ([fast-travel-slate § Carriers, tickets and mass](../engine/fast-travel-slate.md)).
- **The variable that matters is how often you meet your own kind**, because it flavors everything
  species touches: name cultures, enclaves, blood types, households, recognition by scent. That
  depends on how many peoples there are, how unevenly they are spread (a long tail, never equal
  shares), and where they gather.
- **Two populations, two biases, judged separately.** *"The selection bias for players vs content
  authors crafting NPCs is totally different, and we want both to be a source of diversity even if we
  may judge them independently."* Players pick for fantasy and bunch on favorites; in the lounge
  (players only) the odds of meeting your kind are the players' spread, and the world reflects it.
  Authors pick for story and place; outside the lounge the authored population sets the baseline.

### ⭐ Two pools and a ratchet

*"Keep the playable pool on the small side and then convert non-playable to playable as you start to
grow the player base and can accommodate more diversity."* Each pool spans **network TV to prestige
streaming**: *"some core D&D archetypes that are familiar to everyone and then also some more niche
species that hopefully have committed diehard audiences that will choose them just because of the
niche they're capturing."* NPCs draw from both pools (authors choose for theme).

**⭐ The order is complexity.** *"The initial roster I would want to keep very basic and easy to
learn. The ones we introduce later would introduce mechanics that are more complicated for more
experienced players. This kind of meets the audience where they are."*

**Playable at launch: basic bodies, one idea each**

| | people | the one idea |
|---|---|---|
| 1 | human | the baseline |
| 2 | elf | long-lived, keen senses |
| 3 | dwarf | dense: strength in a small frame |
| 4 | halfling | small |
| 5 | gnome | small, clever (the owner's NetHack mines; a gnome-town is culture, bestiary § 14a) |
| 6 | orc | large, strong |
| 7 | tiefling | the infernal lineage: looks, little else |
| 8 | troll | big: the simplest way to show mass matters (Katie) |

**Promoted later, in order of what they ask of a player**

1. **dragonborn:** one organ (breath is a gland, organism-biology § 12.5).
2. **kobold** and **ogre:** the extremes of mass, tiny and huge.
3. **lizardfolk:** the ectotherm (this slate's top candidate, and the thermal model already supports
   it): a day governed by temperature.
4. **catfolk:** senses (night vision, scent).
5. **attuned-born:** the aether, once the device layer exists.
6. **constructed people:** no metabolism, no blood (the tutor-bot's line): a different relationship
   with food, healing and death.
7. **centaur:** a different body plan, the module grammar's showcase: stairs, saddles and doorways
   change.

Each promotion teaches a system the player has had time to learn: mass, then an organ, then
temperature, then the senses, then the aether, then the body itself. Folklore or generic names where
D&D's are owned (*catfolk*, *lizardfolk*).

**Left out of the core sixteen:** satyr (folklore; free for any author); ghoul (the bestiary treats
vampires and zombies as conditions on any body, § 15, so a "ghoul people" may belong there).

### The attuned-born — native speakers of the aether **[LEAN]**

The story bible: ordinary mortals in whom a sensitivity surfaces, *"born touching the medium everyone
else needs an implant to reach,"* until the University mass-produced the implant (*"the wonder
becomes a clinic visit"*); the phone is now the default carrier and the implant elective
([off-grid-slate](../engine/off-grid-slate.md)). The owner: *"the aether sensitive species is weird
because it actually makes the game easier arguably … it's also something that doesn't quite have a
real life metaphor to draw from."*

- **Later, not at launch:** their difference is defined against phones, implants, coverage and
  power, none of which is built yet.
- **The metaphor: native speakers, against everyone else's translation device.** Fluent, no device,
  no battery, catching nuance a device misses (Sloane "sees everything": she reads presence). **But
  you cannot stop understanding a language you are native in**: no airplane mode, the busiest
  crossing in the city is loud to them, and in a space an author has deliberately shut the aether
  off, a phone loses signal while they feel the silence. The bible's allegory is the social cost: a
  natural talent technology made ordinary (people who calculated by hand once calculators arrived;
  traditional navigators once GPS did).
- **Sloane stays attuned-born as an NPC at launch.** Being one of the few is part of who she is.

### ⭐ Form apart from culture

The owner compared the roster to Age of Wonders 4's, grown through expansions. As I recall that
design, a people is split into a **form** (the body) and a **culture** (how its society works), and
its expansions grew both lists. That is the model the owner set for names: *"most names come from
cultures that identified with a specific species,"* a melting pot like Terminus has no naming culture
of its own (as America has none: its names are origin names, sometimes Americanized), and *"I don't
want to limit culture in the game to just culture-via-species; your culture comes from lots of places
in real life, so should the game."*

- **This roster is the form list:** bodies, mass, physiology.
- **Cultures are a separate list:** naming, customs, how a people organizes itself. Some grew up
  around one species, some are shared, some are regional or religious and have nothing to do with
  species.
- **Name banks follow culture, not form.** *"Some species want their own bank and some want to share
  and some don't even need representation along that axis."* A dwarf raised by a Terminus family
  draws from that family's culture; a dwarf from a mountain hold, from the hold's.
- **Both lists ratchet**, independently: a new form or a new culture arrives when the world is ready.
- **The peoples conversation becomes two:** which bodies (drafted here) and which cultures (not
  started). The place-names slate waits on the second
  ([place-names-slate](./place-names-slate.md)).

### ⭐ The basic kit — sixteen, and room for more **[DECIDED — the owner, 2026-12-13]**

✅ **Built** by the species build (!889, 2026-12) — [race.md](../../subsystems/race.md).

The sixteen above (eight playable, eight promoted later) are **the basic kit**, not a cap. The owner:
*"the more the merrier. I don't mind if there's more species I just want these 16 as our basic kit
right now."*

- **Ghoul and satyr stay** as NPC-only species outside the kit — Dr. Vance stays a ghoul, the satyr
  stays bar texture. Any author may add more.
- **Half-elf and half-orc retire.** Dragonborn leaves the playable list for the promotion ladder;
  troll joins it.
- **New rows:** lizardfolk, catfolk, centaur, and constructed people (from the tutor-bot's construct).

### ⭐⭐ Species temperament — a resting point for animals, a fading seed for persons (2026-12-13) **[DECIDED — the owner: *"this sounds right"*]**

✅ **Built** by the species build (!889, 2026-12) — [race.md](../../subsystems/race.md).

The owner: *"we talk about phenotypes having traits and we don't really have that here … individual actors would still have
their own trait, but if I remember traits move towards an equilibrium, and maybe that equilibrium should start from wherever the
species trait is."*

Today a trait's position is the sum of fading evidence, so everyone **drifts back toward neutral** ([trait.md](../../subsystems/trait.md)).
A species baseline can enter two ways, and they differ: as a **resting point** (fading pulls you back toward the species, for life)
or as a **starting seed** (a claim at birth that fades like any evidence while your own choices take over).

1. **Animals — a resting point.** A breed's temperament is real, heritable biology; the lambret's kind is sociable and curious, and
   each animal's own seeded history sits on top. ⚠ Decay toward a baseline instead of toward zero is a kernel change (build work).
2. **Persons — a starting seed at most, never a resting point.** A person's character is theirs: what they chose, not what they
   were born as. Player traits are hidden (the therapy design), so a lifelong species pull would let a char-gen choice shape the
   mirror forever. The 19 axes are axes, not virtues, so a lean is no moral claim — but a pull that never ends is the essentialism
   the owner was wary of. The seed row carries **`archetype: species`** (the field ships), so *how far a person has moved from
   where their people start* stays computable. Uses shipped seeding machinery.
3. **Animal versus person keys on the personhood flag** — today's `sentient` on the species row, which in practice means *person*
   (you can bargain with it, it can be blamed). ⚠ The bestiary renames it: real sentience is the capacity to suffer, which a
   tiger has without being a person ([bestiary-slate](./bestiary-slate.md) § 1). The line is clear in the data; only its name is
   wrong until the sweep.
4. **The values are content** — on the species row, whoever holds its pen (the species pack today, tier B).

#### The kit's seeds — from the body only **[DECIDED — the owner, 2026-12-17; supersedes the 2026-12-13 table]**

⭐ **The rule.** A species' temperament seed comes from the **body only**, on the six temperament axes, each derived from
something physical:

| axis | from |
|---|---|
| patience | lifespan |
| boldness | size and predation |
| sociability | social ecology |
| curiosity | senses |
| temperance | metabolism |
| composure | physiology |

Every other axis (candor, constancy, ambition, warmth, worldview, honesty, …) is **learned**, and is seeded by **culture**
(the culture slate, in design on `design/2026-12-17-bar-staff`). A person's starting seed is their species seed plus their upbringing culture's
seed, and both fade. A vice pole is allowed where the body explains it (the dragonborn's breath gland is wired to arousal; an ogre's
body wants feeding). Animals are not part of this rule: their temperament is a resting point, as before.

| people | seed (valence 3; − is the negative pole) | from the body |
|---|---|---|
| human | none | the baseline the others lean from |
| elf | patience + · curiosity + | a long life; keen senses |
| dwarf | patience + · boldness + | long-lived and dense (Stubborn · Candid move to the hold culture) |
| halfling | boldness − · sociability + | small in a big world; safety in company |
| gnome | curiosity + · patience + | keen senses; long-lived |
| orc | boldness + · patience − | large and short-lived |
| tiefling | none | a human body; how people treat them is culture |
| troll | patience + · composure + | long-lived and slow to rouse |
| dragonborn | boldness + · composure − | big, and a breath gland wired to arousal |
| kobold | boldness − · sociability + | tiny prey; safe in numbers |
| ogre | composure + · temperance − | a huge, slow body that wants feeding |
| lizardfolk | patience + · temperance + | an ectotherm's slow day and small appetite |
| catfolk | curiosity + · sociability − | senses that pull them in; a solitary hunter's ecology |
| attuned-born | sociability − | a sense the crowd lacks, and a crowd's noise in it |
| constructed people | temperance + · composure + | no appetite; no glands |
| centaur | sociability + · boldness − | a herd animal that flees |

Ghoul and satyr are outside the kit and carry no seed; any author may add one.

### ⭐⭐⭐ Identifying a creature — a rung, from marks, perception and two kinds of knowing (2026-12-13) **[DECIDED in shape — the owner: *"yeah okay write this down. we'll want to do it with our other species work"*]**

✅ **Built** by the species build (!889, 2026-12) — [race.md](../../subsystems/race.md) § *A creature is named to the rung you can tell*. Still open here: trades counting for their own kinds (G10, a `discipline` on a `FieldMark`), familiarity by culture (lineage), and splitting natural history.

The owner: *"being able to recognize which species an organism is needs to be discipline bound. but we also need the species
themselves to have some sort of recognizable property … at some rungs of the living tree species blend together. none of this
variance is modelled, and we'll wanna let people get better or worse at identifying things by the species."* And the question
that completed it: *"why is it easy to know a troll is a troll … in this fantasy world different species walk around and everyone
knows who's a what, even if they can't tell a daisy from a rose or an owl from an eagle."*

**What ships:** the living tree is **already in the data** — every species row sits on its Linnaean path
(`/stuff/idea/species/animalia/chordata/mammalia/carnivora/procyonidae/…`), kingdom rows and family kinds along it; nothing reads
the rungs. Identification exists **for items only** and is binary (`IdentifiableMixin`; the belief store's `IDENTIFICATION` realm,
which can hold a **false** belief — `believedName`; [belief.md](../../subsystems/belief.md)). For creatures the handle chain names the
true species to everyone ([presentation.md](../../subsystems/presentation.md)). No Discipline covers it.

1. **Identifying yields a rung, not yes or no** — the deepest rung of the tree you can resolve: *an animal* → *a mammal* → *something
   like a cat* → *a ringtail* → *a lambret*. Each rung's row carries a **folk name** for its level.
2. **Every rung has field marks** (the birders' term) — its recognizable properties: diagnostic features as **data on the rung's
   row, inherited down** (the ringed tail; the glowing rings; tusks). Each mark names the **sense** that reads it and its
   **conditions** (seen close in good light; heard; smelled).
3. **Three things decide the rung:** **what the creature shows** (its marks); **what you can perceive now** (light, distance, your
   species' senses — the scent readers see more — concealment, disguise); **what you know** (below).
4. **Blending falls out of the marks** — when two species share every mark you can perceive at your knowledge and in these
   conditions, identification stops at their common ancestor. Sister species differ by one subtle mark only an expert sees, close, in
   good light. Derivable, never looked up (lens 1).
5. ⭐⭐ **Two ways of knowing — the deeper one decides:**
   - **Familiarity — what you live among.** Everyone knows a dog from a cat without studying zoology; in a world where trolls, orcs
     and elves share the streets, **everyone grows up knowing them** the same way. The cultural part: deep for what is common in your
     life (the peoples, pets, livestock, the city's pigeons), shallow for the rest (*a bird*, maybe *an owl*). **That is why a troll is
     easy** — no special case for peoples.
   - **Competence — the naturalist's skill**, a Discipline: it **generalizes**, identifying what you have **never seen** from its
     marks (the daisy against the rose, the owl against the eagle).
6. **Where familiarity comes from:**
   - **seeded by where you come from** — a culture or locality carries what its people know by sight: the peoples who live there,
     the common animals and plants. ⚠ Lineage (the cultures list) is undesigned, so **at alpha everyone starts with the city's
     common knowledge: all the realm's peoples and the everyday animals**. Someone from a remote hold, once lineage exists, may meet
     a centaur and see only *"a horse with a man's body"*;
   - **grown by encounters** — meet enough of a kind and you know it;
   - ⭐ **passed on by telling** — Dave says *"that's Pilot — he's a lambret"*, and now you know (the `tell` beat is in the narrative
     vocabulary — [narrative.md](../../subsystems/narrative.md)). Rare creatures become known in a community because someone who
     knew said so: how real folk knowledge spreads. ⭐ **A player tells with `introduce <creature or plant>`** — sharing what they *believe*, sourced to
     them, never their Discipline; **`label`** marks a plant or thing with a sign anyone reads (the owner, 2026-12-13: *"yeah
     extend introduce, label for plants and things"*).
7. **You get better and worse** — competence grows by identifying and fades with disuse (derive-on-read, as all competence); ⭐ **and
   you can be wrong**: an overconfident identification is a **false belief** (`believedName`), never a die roll — identification is
   epistemic ([uncertainty.md](../../uncertainty.md)).
8. **The Discipline: natural history** — the naturalist's, dominant for wild creatures; trades count for their own kinds (stockmanship
   for breeds, horticulture for plants, fishing for fish). *Lean:* one Discipline, split by branch (zoology, botany, mycology) when a
   trade needs the depth.
9. **It shows in the client** — the species chip (the porter's **troll** — [image-provenance-slate](../platform/image-provenance-slate.md)
   § 9) names **the rung you have identified** and opens that rung's card and its plate: the field guide's plates are the rungs'
   portraits, so identification and the image genealogy are one system.

**The culture axis — a sibling, designed with lineage.** Telling a German from a Swede is not the body (form) but **culture** — dress,
speech, names, manners. Same reading shape (a ladder of marks, familiarity and competence) over **cultures** instead of bodies; it
waits on the cultures list (§ *Form apart from culture*; [lineage-slate](../society/lineage-slate.md)).

**Lens pass.** *Pedagogy* — taxonomy, field marks and observation conditions are real natural history; derivable from marks and
conditions (invariant). *Expression* — a species is identifiable by writing its marks; inheritance gives the ancestors' free (grain).
*Immersion* — the fiction never names what you could not know. *Participation* — the naturalist becomes a vocation (guide, appraiser,
the field guide's authors). *Values* — being wrong is allowed and honest; an identification is never graded, only believed.
*Continuity* — marks and senses hold at every epoch; instruments (a lens, later a DNA test) are higher rungs of the reading ladder.
*Economy* — identification gates trade value (a rare kind is worth more to whoever can tell); appraisal and guiding become work.
*Governance* — ⚠ a doctrine conflict, below.

**Open:**
1. ~~⚠ **Presentation doctrine**~~ → **no species on a channel** (the owner, 2026-12-13: *"go with 3, no species on a
   channel"*). The perceptual forms (someone you can see) name the **viewer's rung**; the `handle` (an anonymous message on a
   channel) stays declarative and **drops species from its chain** — authored keyword → job → *someone*. A channel perceives no
   body, so it cannot name one (lens 1). Moderation does not read the handle, so nothing there changes.
2. ~~**One Discipline or several**~~ → **one, natural history, for now; split by branch later** (the owner, 2026-12-13: *"one discipline for now, split later"*).
3. **Each species' field marks** — written with the species work (the launch roster, sizes, missing anatomy).

**Built with the other species work** (the roster switch with the new char-gen designs — § *The roster*).

### ⭐⭐⭐ The species decomposition — capabilities, as materials did (2026-12-13) **[DECIDED in shape — the owner: *"slate it up … this needs to happen along with the other species stuff"*]**

✅ **Built** by the species build (!889, 2026-12) — [race.md](../../subsystems/race.md) § *The species decomposition*. `Binding` stays the bestiary's; `Production` was already on the body.

The owner: *"I'm actually wondering if that sentience thing should work as mixins on the species object … not all species are
sentient, but this is the pattern we use for materials."*

**The precedent — the material decomposition** ([race.md](../../subsystems/race.md) § *Material substrate*): the base class keeps
only what every material has; everything else is a **capability** — a mixin named as a noun with a `MixinApi.hasX` predicate;
**classes say what the substance is** by composing capabilities; **absent is absent** (no `edibility: false`); **consumers ask for
capabilities, never classes** (`lint:material-classes`). `Species` today is the opposite — one fat singleton with a boolean
`sentient`, sense profiles, sleep fields, the pets' dials, habitat and the taps all on one class.

**The base class keeps** what every species has: binomial, common names, description, body plan, kingdom, size.

**The capabilities** — nouns, composed only where true:

| capability | today | carries |
|---|---|---|
| ⭐ **`Sentience`** — it can suffer | *(missing)* | welfare: what harm means to it; what cruelty, the clean kill and game law read ([bestiary-slate](./bestiary-slate.md) § 1) |
| ⭐ **`Personhood`** — you can bargain with it | the `sentient: true` flag | name banks, the faculty profile, Compact eligibility, terms, consent, blame |
| ⭐ **`Mind`** — it has a mind | *(missing — the meter reads `sentient`)* | what the equanimity meter needs: whether fear and calm happen in it at all ([mind-slate](../engine/mind-slate.md)). Its own capability, not folded into `Sentience` (the owner, 2026-12-13: *"make Mind its own capability"*) — a wolf has one, a peace lily does not |
| ~~`Temperament`~~ → a field of **`Mind`** (consolidated below) | *(new — § Species temperament)* | where a kind's traits start or rest; with `Personhood` a fading seed, without it a resting point |
| **`Senses`** — one capability, five channels (vision · hearing · smell · touch · taste; consolidated below) | `visionProfile`, `olfactoryProfile`, `palate` | each present channel's profile; absent is absent |
| **`Scent`** — what its body smells of | race.md § *What a kind of body smells of* | the smell it gives off |
| **`Sleep`** | the sleep fields; the construct's `sleeps: false` | absent is absent — a construct has none |
| **`Handling`** | the pets' dials on `Species` ([pets.md](../../subsystems/pets.md)) | handling range, biddability |
| **`Production`** | `production[]` ([taps.md](../../subsystems/taps.md)) | what you can take from it on its schedule |
| **`Habitat`** | the water needs | what it needs of a place |
| **`Binding`** — what pays for its magic | *(new — the bestiary's rule, § 18a)* | the lambret's spring, the troll's food |

⭐ **Consolidated to twelve (the owner, 2026-12-13: *"yeah fold them, 12 is fine"*)** — the owner asked why species and the
agent needed different trait mixins: *"should there just be one mixin for traits."* So:
- **One trait mixin**, on the individual body (the evidence ledger). **`Temperament` is not a capability** — where a kind's
  traits start or rest is a field of **`Mind`** (only a thing with a mind has a temperament); Personhood decides resting point or
  fading seed.
- **One `Senses`** — the five channels (vision · hearing · smell · touch · taste) are one vocabulary already; a body lists the
  channels it has, absent is absent.
- **`Scent` folds into `Physiology`** — what a body smells of is a fact about the body.

The twelve: Personhood · Sentience · Mind · Senses · Sleep · Tractability · Habitat · Physiology · Phenology ·
NaturalWeapons · Gait · field marks (on every rung of the tree).

**Species classes say what the creature is** — kingdom-level (`Animal`, `Plant`, `Fungus`, `Construct`) and a **people** class
composing `Personhood`, `Sentience` and `Mind`; consumers still ask `MixinApi.hasPersonhood(species)`, never the class.

- ⭐ **The rename dissolves.** There is no flag to rename — two capabilities were folded into one boolean. A tiger composes
  `Sentience` without `Personhood`; every people composes both.
- **Field marks are not a species capability** — every **rung** has them (genus and family rows are not species), so they live on
  whatever the tree node is (§ *Identifying a creature*).
- **A schema change, not a key change** — it rewrites every species row's class and fields **without moving a path**.
- **Built with the species work** — build list #3, the first ten minutes ([go-live-slate](../platform/go-live-slate.md) § *The build
  list*): the launch-roster switch already touches every species row.

**⭐ A constructed person suffers — but not pain** (the owner, 2026-12-13: *"yes they suffer, but they only register pain, they
don't suffer it. suffering for them is something else"*). So `Sentience` is not one switch; **it says what a kind can suffer**:
- **pain is a signal every body may register** — damage detected, located, reported (a construct knows its arm is broken);
- **suffering is what reaches the mind** — in the [mind](../../subsystems/mind.md)'s terms, what drains **equanimity**. For the
  organic peoples and the sentient animals, pain does; **for a construct it does not** — pain registers and stops there;
- ⚠ **what a construct suffers instead is undesigned** — the owner's *"something else"*. Named here, not invented.
The construct composes `Sentience` (harming one is a deed the tropes read, not property damage alone) with its own suffering sources.

### ⭐⭐ Model the image data now, build the pipeline later (2026-12-13) **[DECIDED — the owner]**

✅ **Built** by the species build (!889, 2026-12) — [race.md](../../subsystems/race.md).

The owner: *"we do want to start thinking about image assets. I agree we build the pipeline separately but I just want to make
sure we're starting to model stuff we need for it with these architecture passes."*

The species build rewrites every species row, and the image genealogy
([image-provenance-slate](../platform/image-provenance-slate.md) § 9) hangs off exactly those rows. So the species work carries
the genealogy's **data half**:

- **`MediaAsset` gains `depicts`, a structured recipe, and the recipe's parent** — a recipe extends its parent like a row does
  (subject facts · marks · pen · references · model settings); until pens are rows, the pen is a field on the recipe.
- **The subject's facts are a read on the thing** — a species answers with its body, read off its capabilities.
- **The projection carries `{ key, depicts }`** — an inherited image is never shown as the thing's own (an Extra: no picture, a
  species chip).
- **The shipped portraits get their recipes** in the new shape, from the preserved scripts (`recipes/2026-12-13/`); the new kit
  species are painted as before and recorded the same way.

**The pipeline stays its own build** (go-live #5): commission and approve through the engine, the provider key, the media store,
pens as a document kind, the CMS card and set, the label shown.

**Char-gen's lineage is not in this work** — the parents, the household, the gallery (the owner: *"we're not doing lineage
yet"*, meaning the char-gen design). ⭐ **Identification is** — what you can recognize, by familiarity and by the Discipline
(§ *Identifying a creature*); the owner: *"that was also part of the species work … there's a discipline element to that too."*

### ⭐ What this build adds to the body (2026-12-13) **[DECIDED — the owner]**

✅ **Built** by the species build (!889, 2026-12) — [race.md](../../subsystems/race.md).

- **Every sense is a channel of `Senses`** — vision, hearing, smell, touch, taste (one capability since the fold). The owner: *"touch and taste in would be
  nice … we should handle all senses."* The five channels already exist ([senses.md](../../subsystems/senses.md) — `look`,
  `listen`, `smell`, `feel`, `taste`, each a channel any thing can carry a detail for); what a species lacks today is **how
  well its kind perceives on each**. taste absorbs today's `palate`; touch is new (how fine, how much cold, heat and pain it
  registers — a construct registers damage without suffering it, § *A constructed person suffers*).
- **Sizes for the six** that fall back to the human's.
- **The anatomy the marks point at** — tails, horns, hooves, scales — so field marks and portraits read the body, not a guess.
- **The promoted eight get rows now and their mechanics at promotion** — the breath gland, the ectotherm, night vision, the
  construct's body — each when that people becomes playable.

### Open, from the roster

1. **The cultures list:** which cultures exist, which forms they grew around, and their name banks.
2. ~~**The binomial renames**~~ → elf **_Homo longaevus_** (was *eldarinus*), dwarf **_Homo robustus_** (was *khazadicus*), halfling **_Homo parvus_** (was *periannath*) — named for the body's one idea, never for where a people lives (that is culture). The owner, 2026-12-13: *"go with longaevus, robustus, parvus."*
3. ~~**The playable seam**~~ → **the char-gen list stays the seam** — the `species:` list in char-gen's roster file (today kernel config beside the starting outfit, not a settings document — the survey corrected this); a promotion is one line there, decided by whoever holds that file (the executive, the PM at alpha). A species row carries no playable mark: the kit is one curated decision with one holder. The owner, 2026-12-13: *"keep the list."*
4. ~~**Reconciling race.md's "without ranking"**~~ → rewritten as **diversity, not fairness** (race.md § *Why species differ*; the owner, 2026-12-13: *"yeah rewrite it that way"*): difference comes from the physics, never a modifier; a species may be better at a task and pays elsewhere; refused — an authored bonus, personality as biology, a reputation stat, a task closed to a species its body could do.

## Reuse ledger for the plan

Written with the species plan (retired at the species build's sweep, 2026-12-17; what shipped is [race.md](../../subsystems/race.md) § *The species decomposition*), 2026-12-13, from a code survey (paths verified at plan time). ✅ **Built** — kept as the design record.
⚠ Two lines of this slate's own tables are corrected here: **`Production` is not a species capability** (taps already
live on body modules — `produces:` on a `BodyModule`, read through `Body.producers()`; no species row states
`production`), and **the living tree is NOT yet in the data** (four kingdom `Clade` rows exist; every intermediate
Linnaean folder is empty, and cat, wolf and the fish sit at no folder at all).

| concept | what does it today | this build |
|---|---|---|
| a kind of body, as a singleton Idea a body cites | `platform/idea/species/Species.ts` — one class, ~45 fields | **decompose**: the base moves to `lib/species/Species`, capabilities beside it, classes in `platform/idea/species/` |
| capability = a noun mixin + `MixinApi.has<X>`; class = what it is; absent is absent | the material decomposition — `lib/material/*`, `platform/idea/material/*`, `lint:material-classes` arms a–d | **reuse the pattern whole**, gate included (`lint:species-classes`) |
| family defaults rows inherit | the abstract kind rows (`/stuff/idea/species/kind/*`, `extends:`) | **reuse**; a kind names its class, a row may name a subclass |
| "is it a person" | `Species.sentient` + `SpeciesApi.isSentient` (11 callers, fails closed) | **replace** with `Personhood`; the flag and the static are deleted |
| "does it have a mind" | `Species.mind` (`MindFeed[] \| null`, the `none` sentinel), `EquanimityMixin.hasMind` | **move** to `Mind` (`feeds`); `none` goes — a mindless kind's class composes no `Mind` |
| "can it suffer" | nothing | **genuinely new** — `Sentience` (searched: sentien · suffer · welfare · cruel · pain) |
| how a kind sleeps | `sleeps` + five sleep fields + `circadianBand` → `SleepHabit` | **move** to `Sleep`; `sleeps: false` goes |
| sight · smell · taste | `visionProfile` (`Actor.getVisionProfile`) · `olfactoryProfile` (`Olfactory`, `Bonded`) · `palate` (`Palate`) | **move** to `Vision` · `Olfaction` · `Taste` |
| hearing | one constant, `Sound.DEFAULT_HEARING_THRESHOLD_DB` (two readers) | **generalize**: the constant becomes the fallback of the hearing channel's profile in `Senses` |
| touch | `TouchModality` / `Touch` bands; nothing about the feeler | **genuinely new** profile — the touch channel in `Senses` (searched: touch · tactile · feel · acuity) |
| what a body smells of | `Species.smells` (`SmellModality`) | **move** to `Scent` |
| the pets' dials | `handlingRange`, `biddability`, `feedingStyle` (`Handling`, `Bonded`, `HerdRegistry`) | **move** to `Handling` |
| what it needs of a water | `habitat`, `habitatByStage`, `fitIn`, `toleranceIn` | **move** to `Habitat` |
| what you take from it on its schedule | `produces:` on body modules (`Producing`) | **nothing** — already off the species |
| what pays for its magic | `Species.pays` (no row states it; `lint:scaling` + the dossier read it) | **left on the base**; `Binding` is the bestiary's, not this build's |
| a kind's own movement word | `movementVerbs` (alpha-places !870, in flight) | **place** on `Gait` when it merges |
| a trait baseline | none; position decays to zero (`TraitPosition`), seeds are `claim` rows with `archetype` (`DispositionedMixin.seedTraitClaims`, `BehavedMixin.dispositions`) | **reuse** claim seeding for persons (`archetype: species`); **generalize** the estimator with a baseline for animals |
| the tree's rungs | `Clade` (a `Zone` singleton; kingdoms only) and `Species.kingdom` (a path) | **generalize**: `Clade` gains a parent and the ranks below kingdom; `kingdom` becomes `clade` (the nearest rung) |
| a name a viewer holds, possibly false | the belief store's `IDENTIFICATION` realm (`typeKnown`, `believedName`), `RECOGNITION` (`knownAs`) | **reuse** both; records gain how the name was learned |
| what a viewer calls a thing | `Stuff.describeFor` → `RecognitionLogic` (`recognitionOf` → `renderForm`); `Stuff.presentationPhrase` rung 4 (the species) | **generalize** rung 4 to the viewer's rung; no second naming path |
| the anonymous handle | `Stuff.handlePhrase()` (keyword → job → species → stem) | **cut** the species rung |
| telling | `introduce` (`IntroduceController`, `SoulMixin.introduceSelf`, `BeliefStoreMixin.learnIdentityOf`), `social.autoIntroduce`, `Mobile.autoIntroduceOnArrival`, the `introduces` brain | **extend** to any living subject and to channels; one sink |
| marking | `label` + `LabelledMixin` (Garment, `Plant`, arcana's items) | **widen** the host |
| knowing creatures as a skill | Disciplines (`horticulture`, `stockmanship`), `AdvancementMixin`, derive-on-read bands | **reuse** — one new row, `natural-history` |
| the reading that competence deepens | instrumentation's ladder (*competence resolves detail, never access*) | **reuse the rule**; identification is the eye rung of it |
| an image's record | `MediaAsset` (`media_assets`: key, prompt, model, …), `tools/illustrate.ts` (`ILLUSTRATE_SKIP_IMAGE=1` backfill) | **extend** with `depicts`, a recipe and its parent |
| an image on the wire | `StuffDetailRecord.illustration` (a key) via `DETAIL_FIELDS` | **extend** to `{ key, depicts }` |
| the playable list | `config/char-gen.yaml` `species:` (`EmbodyController.loadConfig`) | **reuse** (the seam, per the owner) |
| staging a state | `testharness` (`species`, `trait`, `mind`, `daylight-pin`, `clock-advance`) | **reuse**; one subcommand owed (a competence band) |

**Genuinely new, in short:** `Sentience`, the hearing and touch profiles in `Senses`, the temperament field of `Mind`, field marks and folk
names on the tree's rungs, the rung read itself, the known-by-sight list, `depicts` and the recipe.

## Open questions (for requirements)

1. **How many differences per species?** *Leans few and legible* — one
   opening, one burden. The NetHack recognizability gate applies: a
   species you cannot summarise in a sentence is not a species, it is a
   spreadsheet.
2. **Where is this communicated?** The **species dossier** in char-gen
   already exists and is the obvious home — but a difference you only
   learn at creation is a difference you forget. What surfaces it in play?
3. **Do differences apply to NPCs of that species?** They must, or the
   world contradicts the rule — which raises cost, since every authored
   NPC inherits them.
4. **Does any of this touch the existing seven humanoids**, or does it
   arrive with new species? *Leans: retrofit the shipped roster* — the
   humanoids are currently interchangeable, which is the actual problem.
5. **The ectotherm is the strongest candidate and the biggest change.** Is
   a temperature-variable player character acceptable, or is that too much
   for someone's first character?

---

*(The consequence build's two salvaged seams (MR!254) are resolved: the
`Species` contest-band-for-beasts design note belongs to combat, not
race, and is handed off in the compaction ledger rather than kept here;
the unconsumed-`Species`-fields census is folded into
[race.md](../../subsystems/race.md) — `lifespanMin`/`Max`'s
inert-on-purpose status was already documented there, and
`_parentCladePath`/`lifecycleStates` are now documented alongside it.)*
