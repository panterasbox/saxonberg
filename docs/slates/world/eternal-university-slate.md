# Eternal University (campus) slate (working doc)

> **Status: PARTIAL** — Duncan Hall shipped (steps · lobby · corridors ·
> dorm room · cistern · Katie · the stairwell + room assignment) over the
> holding ladder → [residence.md](../../subsystems/residence.md) +
> [holding.md](../../subsystems/holding.md); the campus farm/field landed
> with the farmstead build; the surround is Terminus, and the locked campus
> gate on University Avenue is its boundary. *(Cluster pass 2026-09-21:
> the first-login route is
> [acquisition-slate](../society/acquisition-slate.md)'s and the academic hall is
> [campus-grounds-slate](./campus-grounds-slate.md)'s — both dropped from
> `Left` here.)*
> **Left:** the arrival gate · the Quad + the walkway spine (the EC road
> names) · Student Services (registrar + housing office) · the Health
> Center clinic · the Campus Store · the closed-choice campus-services
> pattern as campus content ·
> the campus terminals (arrival + the lobby) · Duncan Hall's amenities, the
> elevator, the vacancy purge + roommate pairing · the campus-grounds biome
> leaf · the prose discipline over the EC mood-board · ⭐ (2026-11-18, at the end) the campus as the
> ladder — a zone per rung around the College of Magic at the hub, one home per subject, every node a
> home on day one, the academic layer across the zones
> **Size:** a build

Working slate for **Eternal University** — the campus new players walk
into after char-gen + the lounge. It's where the deferred char-gen
choices get made (you visit campus **services** to set them), where the
first-login onboarding journey happens, and where the freshman dorm
(Duncan Hall) lives. It is the **first authored place the player ever
inhabits**, so its *feel* is the single most load-bearing content brief in
the game.

The load-bearing decisions:

1. **A real-feeling college campus that's obviously not a real place.**
   The *campus-ness* is real (recognizable forms, feel, and functions —
   you instantly know it's a campus); the *place-ness* is not (nowhere on
   Earth, strange-textured, plainly built). "Except for the real part."

2. **Un-genred, not multi-genre.** The thing loved about Eternal City
   wasn't a sci-fi zone beside a horror zone — *nothing* in it was cleanly
   any genre. It's a zany assortment of unplaceable patterns; the one
   thing held perfectly consistent is the **refusal to commit**. The canon
   is that nothing is canon-bound to a genre.

3. **Strangeness is a finish, not a structure.** The weirdness lives in
   **texture, materials, setting, and roads** — *never* in the buildings
   or their functions. The registrar is a registrar; the dorm is a dorm.
   The roads can glow pink; the registrar's office stays a registrar's
   office.

4. **Decentralized and walkable — no kill-zone Heart.** Eternal City's
   central Heart funneled everyone and became a PvP kill-zone. Our
   **lounge already owns "everyone passes through"** (it's its own
   universe), so the campus is freed from needing a deadly center. It's a
   walkable place with a **sparse 2–3 terminals** at high-traffic anchors;
   everything else is on foot.

5. **Build it all together.** The defer-your-choices model makes the
   **services load-bearing**: if char-gen sends you to the registrar to
   set things later, the registrar must exist at launch. So entry + Quad +
   services + Duncan Hall + the journey are **one drop** — which moves
   services out of char-gen's "Wave 2" into the first campus build.

6. **Why this is the most load-bearing why in the game.** Un-genre-ness is
   the *aesthetic form* of two pillars at once (below): the **obvious
   fabrication** (the educational mission made diegetic) and **vertical-
   agnosticism** (the universal stage). The campus's refusal to pick a
   genre is what the whole platform thesis rests on — and it's the first
   thing a player feels.

See also:

- [docs/slates/lounge-slate.md](./lounge-slate.md) — the disconnected
  social **landing you arrive from**; its TPA terminal drops you at campus
  arrival. (Its own universe — which is why the campus needs no central
  funnel.)
- [docs/slates/onboarding-slate.md](../client/onboarding-slate.md) — the
  **first-login journey** (signs + greeter + demo-augment + learn-by-doing)
  *happens on this campus*; the dorm + scoped-authoring payoff is its
  climax. Onboarding owns the journey mechanics; this slate owns the place.
- [docs/subsystems/char-gen.md](../../subsystems/char-gen.md) — the **services**
  here are where char-gen's deferred choices get made (registrar / clinic /
  housing / outfitter); intake hands off to the lounge → here.
- [docs/slates/fast-travel-slate.md](../engine/fast-travel-slate.md) — the **2–3
  terminals** (arrival, Duncan Hall lobby, optional Quad) are this
  network's campus nodes; last-mile on foot is the rule.
- [docs/slates/augmentation-slate.md](../engine/augmentation-slate.md) — the
  **Health Center** issues the demo augment on the journey and handles
  ongoing implant changes.
- [docs/slates/scoped-authoring-slate.md](../platform/scoped-authoring-slate.md) —
  the **Duncan Hall** room-customization on-ramp (authoring your own
  space) is the journey's climax.
- [docs/design-philosophy.md](../../design-philosophy.md) — liberal diegesis
  (the maker/God reading of the fabrication); the **un-genred /
  obvious-fabrication stance is a design-philosophy-level claim** that
  should be elevated there as a principle (see open questions). And the
  vertical-neutral engine thesis it serves.
- [the EotL Eternal City source (`~/play/eotl/mudlib/zone/null/eternal/`)](./eternal-university-drafts-slate.md) — the **legacy Eternal City LPC source**:
  the mood-board. Borrow its *spirit* (named roads, material paving, the
  service-as-place pattern, the Guide wristcomp), **not** its prose verbatim.

---

## Principle

1. **A real campus that's obviously unreal** — campus-ness real,
   place-ness fabricated.
2. **Un-genred** — defined by its refusal to commit to a genre.
3. **Strangeness is a finish, not a structure** — weird texture, legible
   forms.
4. **Walkable + decentralized** — no funnel, sparse terminals, the place
   is *traversed*.
5. **Services are load-bearing** — built with the campus, not after.
6. **First content carries the thesis** — the fabrication is the mission
   made diegetic; the un-genre-ness is the universal stage.

---

## The north-star — why Eternal City (previously undocumented)

The design brief for the *feel* of the campus, drawn from why the old
Eternal City is loved:

**Genre-spanning, but *un-genred*.** EotL let authors bring laser guns and
anti-grav boots to Middle Earth, and wove it together through **solid
design + social reinforcement**, not genre walls. But the genres
themselves were never well-defined — the well-defined thing was that *they
aren't*. The silver street isn't "futuristic"; the pink spongy lane isn't
"medieval"; they're just **strange** — evocative patterns that suggest
possibility without committing to a reality.

**The obvious fabrication is a feature.** For all the real units and real
education the platform does, there is **no real place like Eternal City** —
it's a complete and obvious fabrication. No city would emerge like this; it
must have been *designed*, maybe by a God. That artificiality is honest
(this *is* a built thing, made to teach you anything) and is exactly what
grants the **"you're in for anything"** license.

### The two pillars un-genre-ness serves

This is why it's load-bearing, not just vibe:

1. **Un-genre-ness is the aesthetic form of the obvious fabrication.** No
   real place is built from unplaceable patterns — so the strangeness *is*
   the maker's fingerprint. Liberal diegesis: the meta-truth "someone built
   this platform to teach you" wears the fiction-coat "the world was made
   on purpose, maybe by a God."

2. **Un-genre-ness is the aesthetic form of vertical-agnosticism.** Because
   the world commits to no genre, **every vertical's narrative drapes over
   it without clashing** — a nursing scenario, a Middle-Earth quest, a
   cyberpunk heist all feel at home. The campus's refusal to pick a genre
   is what makes it the **universal stage** — the engine thesis (swap the
   narrative, not the engine) made visible.

### The synthesis: legible institution, unplaceable finish

A college campus is a recognizable real thing (grounding, purpose,
navigability); Eternal City's genius is the un-pinned surreality. The
campus resolves the tension by **grounding the forms and functions** (you
enroll, get housing, take classes — recognizable, low-friction, welcoming)
while **the finish is unplaceable** (strange materials, a sky that's wrong,
roads that glow). **Familiar function, strange form.** Grounding the
buildings isn't a compromise of the vision — it's *required* by onboarding:
new students must feel oriented immediately, and a campus of surreal
shrines would disorient the exact people we're welcoming.

### The authoring craft of un-genre-ness

Un-genre-ness is *hard* — it collapses into either bland abstraction or
accidental genre-commitment unless authored deliberately. The legacy's
techniques, applied **within the "finish not structure" rule**:

- **Strange materials** that suggest without naming (silver metal-plate
  paving, spongy pink ground, gem-like gravel).
- **Morphing / era-shifting** atmosphere (a setting that won't sit still in
  one time).
- **Impossible juxtaposition** (adjacencies no real place would have).
- **Whimsy as a genre-solvent** — the secret weapon. A high-fiving God, a
  statue named Bob: humor keeps anything from ever locking into serious
  genre.

All of it as **set dressing and texture** over recognizable campus forms,
never as a remodel of the registrar into a temple.

---

## Lore grounding (the deep history)

The campus's *feel* is the north-star above; its *backstory* now lives in
[story-bible.md](../../story-bible.md), and it grounds a few specifics. The
University was raised by the Mission clergy **on the ruins of the dead
Eternal City**, atop the **Sanctuary** (the sacred dead heart) — so the
campus literally sits on the old eternal core, which is *why* its finish is
impossibly strange (it seeps up from beneath). Two roster buildings carry
that history: the **Health Center** dispenses **attunement** because the
University is where attunement was *mastered* (it installs the TPA
implant-update on the onboarding journey — see
[onboarding-slate.md](../client/onboarding-slate.md)); and the **Chapel** is
the **Mission clergy's residue** — keepers of the old worship faded to
echoes (religion model: the bible + the
[alignment slate](../society/alignment-slate.md)).

---

## The surround — the city past the gates (deferred)

EU sits inside a city. The temptation is to make that city a revival of
the old Eternal City — but that **dilutes the aesthetic by splitting the
EotL influence across two places**, and neither ends up the strong one.
The decision is the opposite:

**EU holds the *entire* EotL homage.** All of it — the un-genred strange
finish, the named roads (Tanelorn), the impossible storefronts, the
deadpan whimsy — lives on campus. The campus is where we "blow our load,"
deliberately. The surround does **not** get EC canon, because the surround
is not EC.

**The surround is a deliberately distinct city, and the contrast is
*grounding*.** Step through the gate and the world gets more **real** —
lived-in, weighty, an ordinary sky overhead. This is the chosen
relationship (over "strange in a different register"), because:

- it makes the campus's strangeness *pop* — you only register the
  sourceless sky because the city outside has a normal one;
- it's honest: a campus *is* a bubble; the world outside it is the world;
- it gives the eventual city a *direction* without owing a feel now (it
  grounds, it doesn't out-weird the campus);
- it gives onboarding a graduation arc — start in the safe weird enclave,
  the bigger realer world waits past the gates.

*Superseded: the surround is Terminus, shipped with its streets; the
locked campus gate on University Avenue is the boundary, and the gatehouse
behind it is the stub the campus entry replaces →
[holding.md § The packaging](../../subsystems/holding.md#the-packaging).*

**The geography is a gradient** — worth reserving *structurally* now even
with the city's feel deferred: the **campus enclave** (its sourceless sky)
sits inside the **urban** city, and past the city is **wilderness**. In
biome terms: an `urban` baseline → { the city (deferred) ; the
`eternal-campus-grounds` leaf that overrides the sky } , with `wilderness`
→ forest / meadow / … as a sibling branch under `outdoor`. Locking the
gradient gives the biome model a real three-tier consumer and reserves the
right shape; the city's *contents* stay deferred.

*Resolved: the city is Terminus, and the campus fronts University Avenue
at `/world/terminus/university-avenue` — a Terminus street, the gate the
boundary, the campus a district at `terminus/city/campus` →
[holding.md § The packaging](../../subsystems/holding.md#the-packaging).*

---

## The model — the v1 campus

### Topology: walkable, decentralized, sparse terminals

Walking **is the point**, twice over: it's the sense of a navigable,
authored place you hold in your head (the EC love), and the first-login
journey *teaches movement by being walked* (onboarding). TP everywhere and
you erase both. So the campus is a walkable place; terminals are sparse
conveniences at high-traffic anchors, **2–3 tops**, pre-selected by what
fast-travel already needs:

- **Arrival** *(terminal #1)* — where the lounge TPA drops you (first-timers
  and returners). Mandatory; it's the lounge-exit's destination.
- **Duncan Hall lobby** *(terminal #2)* — your home-recall anchor; you TP to
  the lobby, then *walk* to your room.
- **The Quad** *(optional terminal #3)* — only if real traffic warrants;
  otherwise skip it.

No central funnel (the lounge owns "everyone passes through"); no kill-zone.

### The v1 roster — recognizable campus, strange finish

- **Arrival** — a campus gate / transit stop on the edge of the green. Its
  whole job is the first impression: unmistakably a campus, but the ground
  and sky announce "nowhere real." This is where "you're in for anything"
  lands first.
- **The Quad** — the walkable heart of campus life and the navigable spine
  (a *center to orient by*, not a funnel). Greens, walkways, benches, a
  landmark (the whimsical statue lives here). Strange paving; grounded
  layout.
- **Student Services / Admin** — the **registrar** (identity / rename) +
  the **housing office** (dorm assignment). The "go change your deferred
  choices" desk, as a normal admin building.
- **Health Center** — **implants / augments**: the demo-augment install on
  the journey, and ongoing implant changes. A campus clinic, not a
  body-shop.
- **Campus Store / Outfitter** — **appearance presets**, gear. A
  bookstore-ish shop.
- **An academic hall** — *the academic buildings are
  [campus-grounds-slate](./campus-grounds-slate.md)'s (Part 8 derives the
  lecture hall + seminar room from Magic 101's chapter list; this bullet's
  "texture + future hook, no lessons in v1" scoping is moved there verbatim,
  and whether lessons ship first is its Open Q 13).*
- **Duncan Hall** — the **freshman dorm**, itself a roster-persistent
  Warren (full treatment below): lobby terminal, rooms a walk away. The
  housing payoff + the **themed-customization** on-ramp.
- **Walkways / roads** — where the weirdness lives (EC-spirit strange
  materials, a named main path) and the route the onboarding journey walks
  (signs + greeter + the clinic stop).

(No big **student union** — the lounge already owns the social-hub role
from its own universe, so the Quad covers casual campus social and we stay
lean.)

### Campus services — the pattern

The deferred-choices model leans entirely on this: services are **places
you visit** that present **closed-choice dialogue + run existing mutation
verbs** — the registrar sets identity fields, the clinic issues augments,
housing assigns the dorm, the outfitter applies appearance presets. Per
char-gen, this is **content** (service NPCs / kiosks), **not a new
engine**. The same services handle **intake and ongoing change** — you
enroll through them and return to them to alter things. The legacy's
service-as-place locations (Temple of the Ages, the Oracle machine, Dr.
Frankenstein's Body Shop) are prior art for the **pattern**, rendered here
as **campus buildings**, not city-fantastical ones.

### Duncan Hall — the dorm (a roster-persistent Warren)

*Superseded by the code: `DormWarren` is dorm-when-empty — an empty room
captures and reaps, and the building reconstitutes from the durable slot
set →
[residence.md § Reap](../../subsystems/residence.md#reap-residency-dormancy).*

**What persists vs. regenerates.**

- **Durable singletons:** the **lobby** (the Warren host — holds the TPA
  terminal), the **amenities** (front desk, laundry, common room…), and the
  **dorm rooms** themselves (co-occupied, themed, persistent).

**Vertical circulation.** Multi-floor, so the topology is a vertical stack
(not the lounge's flat star): the lobby at ground, **stairs** linking
adjacent floors, and a **real elevator** — a **Vessel** (the conveyance
subsystem; a car that actually travels between floor-stops and gains a stop
each time a floor buds). First real Vessel consumer.

**Growth & vacancy.** Lazy growth — materialize a room when assigned, bud a
floor when the current one fills. Vacancies **refill preferentially**, and a
room left vacant too long is **purged** (the lounge's reap mechanic on a
much longer, *vacancy-keyed* grace — days, not a beat). Mostly-monotonic
with slow GC of dead rooms.

**Rooms, roommates, assignment.**

- Rooms are **shared, max two occupants**, both with **room-level write**.
  Roommate pairing taps the **lounge flavor tags** — matched by
  *compatibility* (you get along), with the *themes* carrying the
  genre-blend (compatible roommates still pick different themes).
- *Assignment via Katie — shipped →
  [residence.md § Provisioning](../../subsystems/residence.md#provisioning--the-stored-slot);
  rent stays a deferred money leg →
  [holding.md § Deferred seams](../../subsystems/holding.md#deferred-seams).*
- **Start-loc vs. terminal.** The TPA terminal is **public** (lobby only —
  no terminals in rooms); your **start-loc is personal** and *can* be your
  private room (a persistent singleton, so a valid start-loc resolving to
  itself — no walk forced). Different systems: public travel vs. personal
  spawn.

*Superseded by the code: the theme is picked per ROOM (one leaseholder),
prose-only, by vocation — "curated, not freeform" held →
[residence.md § The shell personalization](../../subsystems/residence.md#the-shell-personalization-theme-overlay);
the per-side / roommate design lives in
[dorm-warren-slate](./dorm-warren-slate.md).*

### Dorm-room customization — the Detail schema

*Superseded by the code: fixtures shipped as real Stuff (`Bed`, `Desk`,
`Footlocker` — `residence.md § History`), themes as prose bundles applied
by fixture role, `remodel` as a prompt wheel; no Detail tree, no kiosk →
[residence.md § The shell personalization](../../subsystems/residence.md#the-shell-personalization-theme-overlay).*

### Prose & the mood-board

The legacy descriptors are the **source to *update*, not replace** — we
**preserve the EC aesthetic and improve the language** (a faithful
modernization, *not* a from-scratch rewrite — don't lose the feel). The
roads come **from EC, names kept**: the real **Eternal Way / Tanelorn Road /
Silver Street / Limbo Lane / Glass Way / Infinity Way / Dimension Drive /
Old Road / Dark Alley** (per the legacy source + `~/play/eotl/mudlib/zone/null/eternal/MAP.TXT`),
each with its **original prose polished**, not invented. Keep the *spirit*:
material specificity, day/night atmospheric layering, readable sign/object
detail, and the **Guide wristcomp** — a carried object that gated
newbie-school progression — as strong prior art for an onboarding-gating
device. (The EC **map is not replicated** — its central kill-zone Heart is
rejected; the campus is its own layout, borrowing the road names + their
polished prose.)

---

## Worked scenario — first login onto campus

*Duplicate of the route's owner — cut. The current route is
[acquisition-slate § The first-login journey v2](../society/acquisition-slate.md)
(the crossing → the gate north → Eternal Way → the Quad → Limbo Lane →
Duncan; Gus absorbs the greeter role; the Health Center leaves the journey
and the demo augment is retired; Silver Street is visible and bypassed);
the walk's mechanics that are not the route — the wayfinding signs, Dr.
Limen, the scoped-authoring climax — are
[onboarding-slate](../client/onboarding-slate.md)'s. The place the walk crosses
stays this slate's (§ Topology, § The v1 roster).*

---

## Open questions / forks

1. *Resolved: the pack is `eternal-university`, root `/world/eternal`,
   locality `eternal-campus` → [content-packs.md](../../subsystems/content-packs.md).*
2. **Services roster in v1.** registrar + housing + clinic + outfitter —
   all four, or trim? Is the **academic hall** functional or pure
   set-dressing in v1? *Lean: registrar/housing/clinic functional;
   outfitter light; academic hall set-dressing + future hook.*
3. **The Quad as terminal #3** — include or skip? *Lean: skip until traffic
   warrants.*
4. **The main road name(s)** — which EC names to borrow in spirit.
5. **Onboarding-gating object** — adopt the **Guide wristcomp** prior art
   (a carried item that gates/teaches), or rely on signs + the greeter?
   *(Shared with onboarding-slate.)*
6. **Elevate the genre stance to `design-philosophy.md`?** The un-genred /
   obvious-fabrication / "strangeness is a finish" claims are world-wide,
   not campus-only. *Recommended: yes, a short principle.*
7. *Moved to [campus-grounds-slate](./campus-grounds-slate.md) Part 8
   (the teaching rooms + Open Q 13) — the academic hall is that slate's.*
8. **Tiered housing mapping** — v1 is the **freshman** tier (Duncan Hall);
   the upperclass homedir-as-room tier is later Eternal University housing
   content.
9. *Superseded: shipped as the theme overlay over real fixture Stuff →
   [residence.md § The shell personalization](../../subsystems/residence.md#the-shell-personalization-theme-overlay);
   custom prose is residence.md's deferred seam; the per-occupant half is
   [dorm-warren-slate](./dorm-warren-slate.md)'s roommate item; the
   footlocker IS a real container (`Vessel`).*
10. **A postal / address system** *(park — its own exploration)*. Locations
    getting real addresses + mail/delivery; bigger than room numbers, which
    suffice for the dorm meanwhile.
11. **Player-RAs from the tenant pool** *(park)*. RAs as a *player role*,
    exactly like working Dave's bar — a jobs/roles thread for its own
    treatment.

---

## Build order

**v1 — the whole first drop (all together).** Arrival + the Quad/spine +
**Student Services** (registrar + housing) + **Health Center** (clinic) +
**Campus Store** + **Duncan Hall** (a roster-persistent `DormWarren`:
lobby host + amenities + generated floors/hallways/stairs + the **elevator
Vessel** + room assignment via **Katie** + themed-per-side customization) +
the walkways + the **first-login journey** + the **campus-services
pattern** (closed-choice service NPCs/kiosks over existing mutation verbs). Recognizable campus, strange
finish. Services included — they're load-bearing for the deferred-choice
model. (This subsumes char-gen's "Wave 2 services" and onboarding's "Wave 2
campus journey" into one build.)

**Wave 2+ — depth.** The academic hall becomes a real education-vertical
content surface; richer services (outfitter presets, more identity edits);
the upperclass homedir-as-room **housing tier**; a fuller campus (more
buildings, more named roads); richer onboarding beats as content grows.

---

## What this slate does NOT cover

- **The lounge** → [lounge-slate.md](./lounge-slate.md). The disconnected
  landing you arrive *from*; the campus is downstream of its TPA exit.
- **The fast-travel network internals** → [fast-travel-slate.md](../engine/fast-travel-slate.md).
  The campus just *places* 2–3 terminals on it.
- **Char-gen intake internals** → [docs/subsystems/char-gen.md](../../subsystems/char-gen.md).
  The campus *hosts the services* its deferred choices point at.
- **The onboarding journey mechanics** (signs, greeter, demo augment,
  scoped authoring) → [onboarding-slate.md](../client/onboarding-slate.md). The
  campus is the *place* it happens.
- **Housing tiers / homedir-as-room** — Eternal University housing content;
  v1 uses the **Duncan Hall freshman tier**.
- **The education vertical's lesson content** — its own concern; the
  academic hall is a future hook.
- **The RPG stat/skill layer** — there isn't one; depth is earned
  (capability-magic, deferred).
- **The economy** — no fees on campus v1.

---

## Once shaped into formal requirements

This slate boils down to:

- The **north-star**: a real-feeling college campus that's obviously not a
  real place; **un-genred** (defined by refusal-to-commit); **strangeness
  is a finish, not a structure**; un-genre-ness as the aesthetic form of
  obvious-fabrication + vertical-agnosticism; the authoring craft
  (strange materials / morphing / juxtaposition / whimsy-as-solvent).
- The **decentralized walkable topology** (no kill-zone Heart; 2–3
  terminals at arrival + Duncan Hall lobby + optional Quad; everything else
  on foot).
- The **v1 roster** (Arrival, the Quad/spine, Student Services
  [registrar + housing], Health Center, Campus Store, an academic hall,
  Duncan Hall, the walkways) — recognizable forms, strange finish, no
  student union.
- The **campus-services pattern** (closed-choice service NPCs/kiosks over
  existing mutation verbs; intake **and** ongoing change), as content.
- **Built all together** (services are load-bearing), subsuming char-gen's
  service wave and onboarding's campus-journey wave.
- The **prose discipline** (legacy as mood-board, fresh better prose;
  borrow named roads / material paving / the Guide-wristcomp gating
  pattern).
- Tests (mostly content-shaped, but the gating ones): a first-login student
  arrives on campus and the first room reads as campus-but-unreal;
  following signs walks them to Duncan Hall; the demo augment installs at
  the Health Center; a player can visit the registrar to change a deferred
  choice; the dorm room hits the scoped-authoring on-ramp; only the two
  anchor hops are terminals (the rest is walked); returning players skip
  the journey but the services persist.

The education-vertical lessons, the upperclass housing tier, the fuller
campus, and the richer onboarding beats wait for later waves.

---

## ⭐⭐⭐ 2026-11-18 — the campus as the ladder, magic at the hub

Talked through with the owner, out of the [tech-tree-slate](../society/tech-tree-slate.md)
(*the university teaches the whole tree; every node has a bench where it runs*) and the campus
covenant that admits every rung and magic. The owner: *"I used to think about it in terms of a
standard campus … a school. But now I'm starting to think the fact that Terminus is industrial but the
campus is anything goes plus magic on the technology ladder, it's almost more like a Hogwarts or a
Disneyland than a traditional school. The future epoch is Tomorrowland … but I don't want to lose the
traditional academia theme either."*

### How the design got here — three rejections worth keeping

- **A land per rung with every subject in every land** — seven farms for seven rungs. The owner: *"it
  doesn't quite work unless the school is really, really big, and it's supposed to be situated inside
  the city."*
- **A walk-through of the ladder and corpo pavilions instead** — loses the whimsy; *"the carousel …
  has more of a museum feel than a theme park feel. I'd even just call it a museum"* → the
  [museum-slate](./museum-slate.md). Pavilions *"like stalls at a con … pretty bland."*
- ⛔ **The campus laid out as a map of the realm** — *"it means we have to design the entire realm before
  we can design the campus. That's exactly the opposite of the order we want to go in."* **The campus
  comes first, and the realm is designed against it, never the reverse.**

### ⭐⭐⭐ Zones by rung, each subject with one home **[DECIDED in shape — the owner]**

The hub and spokes: **a zone per rung around the College of Magic at the hub**, the duplication fixed —
**each subject has exactly one home, in the zone of its signature rung**, the rung where it is most
itself:

| zone | its signature homes |
|---|---|
| **Muscle** | fire, the forge and the bloomery, foraging |
| **Draft** | the teaching farm and its plow team — the campus farm that already shipped |
| **Wheel** | the mill |
| **Engine** | the engine house and its pump |
| **Electric** | the generator, the electrical lab |
| **Signal** | electronics, the radio station |
| **Future** | fusion, the fabricator, the automaton — the owner's Tomorrowland |
| ⭐ **the hub** | **the College of Magic** — the castle at the center of the Quad. Magic is a flag on every rung, not a rung, so it belongs where every spoke meets: it borrows from all of them |

- **One farm, one mill, one forge.** Teaching a subject at another rung (tractor farming, hand-milling)
  happens in **the general labs** — holodeck rooms that manifest any setting (the sandbox: what is made in
  a circle dies with it, so *the university only teaches* is a property of the room). **[OPEN — whether a
  circle holds a whole class with its instructor.]**
- **The walk from the forge to the farm to the mill to the engine house is a few minutes, and climbs the
  ladder** — the whimsy, and the introduction to the tech tree, with nothing duplicated.
- **Themed by what does the work, never by culture** (*no band is a culture* —
  [content-declaration-slate](../platform/content-declaration-slate.md) § 3.0): the Wheel zone is water
  and wind turning shafts, not a fake medieval village. The north star holds (*legible forms, strange
  finish*), and its *impossible juxtaposition* now happens on its own — a waterwheel beside a fusion
  torus.
- **It needs nothing from the realm** — the ladder is ours. A place, when built, declares its rung; the
  campus never changes for it. The realm preview is a museum ([museum-slate](./museum-slate.md)).

### ⭐⭐ Every node has a home on day one **[DECIDED — the owner's concern]**

*"My main concern is that we can represent the entire tech tree from day one."*

| kind of node | its home |
|---|---|
| **tied to a rung** (the waterwheel, the steam engine, the radio) | a bench in that rung's zone, beside its signature facility |
| **not tied to a rung** (cooling, optics, Beer–Lambert) | the general labs, manifested when taught |
| **the game's own rules and civics** (contract, the Compact, the record) | the academic halls — lecture rooms, the law school's moot court |
| **magic** (the arcane laws) | the hub |

Physically, **the campus shows the whole ladder** — seven zones and the hub, walkable on day one; **every
node** gets its bench in a lab when taught, so nothing is built per node. ⭐ **The Future rung's mechanics
land before launch** (the owner: *"we're gonna figure out sci-fi shit before we launch, don't worry about
that"* — [future-tech-slate](../trades/future-tech-slate.md)), so the Future zone runs on day one like the
rest.

### The academic layer, across the zones

The zones are the *what*; academia is the *who* and the *how*, crossing every zone:

- **Residential colleges** (Oxford and Cambridge) as the houses — you belong to one wherever you study;
  Duncan Hall is where it starts; **a house cup**, the prosocial competition of the corpos slate.
- **Ceremonies** — matriculation on enrolling; **commencement**, where degrees are conferred and guilds
  recruit ([guild-slate](../society/guild-slate.md) § *The university feeds the guild*).
- **The viva**; **the library and archive** (the canon — the guilds are the frontier); **the journal**.
- ⭐ **A student government** — a small Compact on the same machinery, the first place someone uses bills
  and seats (the guild slate's *ground zero*).
- **The student paper** — the fourth estate's junior edition.
- ⭐ **Secret societies** (the Skull and Bones tradition) — where the corpos' hidden hands recruit
  ([corpos-slate](../society/corpos-slate.md) § 2026-11-18). **[LEAN]**
- **Sports** — varsity, rivalries, the drill ground.

### Honest to the mandate

- **The university only teaches**: every facility is an exhibit or a lab, never a working trade — the
  fusion demo powers nothing you can buy; the mill grinds no flour for market.
- **Exhibits can be games** — the lounge machine's embedded web games ([lounge-slate](./lounge-slate.md))
  as a format for teaching one node.
- **Every exhibit explains itself** — the physics receipt, banded by what you know
  ([tech-tree-slate](../society/tech-tree-slate.md) § 6d).

### Open

1. **A circle that holds a class** — the holodeck lab's one technical check.
2. **Secret societies as the corpos' recruiting ground** — confirm.
3. **Which subjects have a physical home** beyond the signature list — the rest live in the general labs.

## The library (2026-12-27) **[DECIDED in direction — the owner]**

*"we're definitely going to have a library, maybe not in the alpha but by the beta for sure. it's where you learn most
spells that you're qualified to study because the spellbooks are there. plus we're also going to have museums which are
just relic libraries or art libraries or whatever."* And: *"Probably directories in the beginning that just list things in
the game, materials, biomes, anything else. The wiki does most of that work out of fiction but if you want that info in
fiction, put it in a book."*

- **The shelves:** spellbooks, directories (materials, biomes and the rest), and the launch religion's scripture
  ([scripture-slate](../society/scripture-slate.md)).
- **[ours] A directory could be printed from the game's own rows**, as an edition with a date, so it goes out of date as a
  real one does; the wiki stays current out of fiction. The Gazette's Terminus Directory is the shipped precedent for a
  printed directory. ⚠ Generating one from rows is not surveyed.
- **[LEAN, ours] The library could be the university's first stub**: one building, made as final content, that teaches
  with no faculty to write.

