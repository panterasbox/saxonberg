# Surgery-specialty slate (working doc)

> **Status: UNBUILT** — the clinical-medicine build shipped the surgical
> TRUNK: `operate` as a durative, blood-costing, interruptible act over a
> data `Operation` catalogue (5 rows), gated on posture/competence/kit/
> anaesthesia, with the biology in `applyTreatment`/`severPart`. A second
> operation is a ROW, so the extensible spine is done. This slate is the
> RICHNESS the trunk was deliberately kept thin of.
> **Left:** ⚠ **`operate` writes no accountability event** (a go-live item, § 3 below) · the operations-demand audit (which ops, and is there demand) ·
> the harm-profile / violent-engagement gap check · the theatre (a room
> that matters) · the surgical team (anaesthetist + assistant) · asepsis
> as a system · instrument grade (the `gradeConditionScale(kit)` hook left
> at 1.0) · complications (an op that CAUSES a new problem) · elective vs
> only-when-unsalvageable amputation. · ⭐ **One non-therapeutic consumer
> worth knowing about**: the post-mortem examination is an `Operation` row
> with the danger parameters zeroed (no anaesthesia, no blood cost) whose
> stake is the **evidence** rather than the patient — so *instrument grade*
> and *complications*, the two items above that decide how badly an op can
> go, are the hooks it reads → [autopsy-slate](./autopsy-slate.md).
> **Size:** a build (the richness over the shipped surgical trunk).

## ⭐ The two audits this build owes (user direction, 2026-09-24)

The user's framing when reviewing the clinical-medicine MR: *"we'll want a
whole surgery build and actually talk about all the different operations
we want to support and what there's demand for, and if there's any gaps in
our harm profiles and violent engagements."* Two concrete audits lead this
build:

1. **The operations catalogue vs. DEMAND.** The shipped 5 (bleed-control,
   extraction, rupture-repair, compound-fracture setting, amputation) were
   chosen because combat + the delve produce their wounds today. Before
   adding rows, ask the vocations question (`docs/vocations.md`): *what
   wound exists that no operation answers, and who is producing it?* An
   operation with no wound-source is `feel`/`taste` shipping unrun.

2. **The harm profile vs. the catalogue — the gap check.** Walk every
   `TraumaType` and every violent-engagement producer (combat, ranged,
   hazards, fire, electricity, caustic, the delve) and ask which leave a
   wound only surgery should resolve, and whether the catalogue answers
   it. Today `rupture` → surgery and `foreign-body` → extraction are the
   two surgical-only wounds; a burn, a caustic, a frostbite all resolve
   without surgery. Is that right, or is there (e.g.) a debridement op a
   deep burn should want? This is where the harm model and the surgery
   model are reconciled — a gap in one is a gap in the other.

3. ⚠ **`operate` writes nothing to the harm-consent ledger.** Found
   2026-11-22 by the organism-biology plan audit. An operation on a person
   (amputation today; castration once organism biology ships it as an
   operation file) cuts a body and records **no `AccountabilityEvent`**:
   nothing says who cut whom, on what terms, or whether the patient
   consented. The only consent mechanism is the patient hold in
   `OperationEngagement.ts`, where a conscious patient can end the
   operation. An unconscious or restrained patient has no such voice, and
   [accountability.md](../../subsystems/accountability.md) exists to answer
   exactly *"who harmed whom, on what terms, and did the victim consent?"*.
   ⚠ This matters before strangers are on a live instance that no longer
   wipes nightly. Decide:
   - which operations are harms (an amputation is; a bleed control is
     arguably care);
   - what consent looks like for an operation (the patient's own act, a
     guardian, the implied consent of the dying);
   - that the event is written by the operation's resolution, from the
     operator to the patient's identity, like every other producer
     ("producers, not a chokepoint");
   - whether `crime`/`blame` should read an unconsented operation the way
     it reads an unconsented blow.

   No special case for animals or people: the same rule for every body,
   with the ledger's consumers deciding what matters.

## The specialty richness (each its own leg)

- **The theatre** — a `theatre` capability on a Location that buys
  duration / efficacy / asepsis. Today an op is as good in a ditch as in a
  ward; the room should matter. (The catalogue row's `instrument` +
  `anaesthesia` fields are the dials; a room bonus is the new axis.)
- **The team** — a dedicated anaesthetist (so the surgeon is not also
  managing the drug and the patient's consciousness) and an
  instrument-passing assistant. The two-role clinical scene shipped; a
  three-role operating scene is the extension.
- **Asepsis as a system** — the dirty-hands sepsis seed exists
  (`applyTreatment` inoculates on a filthy hand); a real sterile-field
  discipline (scrub-in, a sterile instrument, contamination of the field)
  is its own mechanic.
- **Instrument grade** — `OperateController`'s duration/efficacy formula
  has a `gradeConditionScale(kit)` hook left at 1.0. A finer/keener kit
  should operate faster and cleaner (the `Grade`/`Durable` axis the
  crafting trades already carry).
- **Complications** — an operation can be interrupted or go poorly, but
  cannot yet CAUSE a new problem (a nicked vessel → a new bleed, a
  post-op infection beyond the generic sepsis clock). Complications are
  what make surgery a skill with stakes rather than a timed button.

## ⭐⭐⭐ Surgery is assembly work on a body — driven through the cases the game wants (owner, 2026-11-28) **[DECIDED]**

The owner: *"I'd like to explore it with specific surgeries I know the game wants right now … we also
liked surgery to be a sort of body-based crafting or assembly like any of our other recipe-based stuff
works."* Held in the same sitting as the biome, bestiary, foraging and pharma designs
([pharma-slate](./pharma-slate.md) § *How medicine works*), against what ships since the
organism-biology rebuild ([body.md](../../subsystems/body.md)).

### S1 · A body is an assembly

- **Its modules are its parts** — the body-module documents a plan composes (gonads, an udder, a brain,
  the legs).
- ⭐ **Nerves and blood supply are its joints** — each module entry already names what innervates and
  what supplies it, and that is what decides whether a cut-off part can go back on, as a joint's
  reversibility decides salvage ([assembly.md](../../subsystems/assembly.md)).
- **The body's delta is its parts record** — a part missing (when, whether sealed) and its own wounds.
- **Surgery's three kinds are assembly's three verbs:** **remove** (sever, excise — castration,
  amputation, extraction) · **add** (fit — an implant, a prosthetic, a graft) · **repair** (mend —
  rupture repair, fracture setting, bleed control).

### S2 · Every operation opens, works, and closes

- **Opening is a deliberate wound** with the surgeons' wound class from what is opened — clean ·
  clean-contaminated · contaminated · dirty (open the gut and its contents come in). Castration already
  leaves an open cut.
- **Closing is its own act** — `suture` ships (a kit); how well it is closed decides healing,
  infection and the scar. A wound left open heals slowly and goes bad.
- **The close can be delegated** — the team, and where an apprentice starts.

### S3 · Surgery is its own Discipline, learned up a ladder of responsibility

- Surgery was learned by apprenticeship in the barber-surgeons' guild (seven years), by dissecting
  cadavers, by watching in teaching theaters, and under Halsted's *see one, do one, teach one*
  (1890s): hold the retractors → close → simple operations → complex.
- ⭐ **`surgery` is a Discipline of its own, beside `medicine`** — medicine diagnoses and treats; surgery
  is the hand. Today every operation gates on medicine; the physician–surgeon split is a real rivalry
  worth having.
- **Each operation's band places it on the ladder** — closing low; castration novice (where farmers
  learn); opening the belly high. **Practice comes from animals and cadavers.**

### S4 · The cases

- **Castration** (ships, and is the template) — names a healthy part, any cutting tool, the animal
  standing, no anesthesia; severs the gonads module; *neutered* derived; a cow refused by the body.
  Removal of a module. ⭐ **Banding** — a rubber ring cuts the blood supply, a bloodless castration from
  the rubber pack.
- ⭐⭐ **The implant — surgery that adds a part.** Today `Avatar.installDefaultLoadout` seats an implant
  in every new player's cranial slot, and getting one *"waits for a cool process and the surgery slate"*
  ([aether-devices-slate](../engine/aether-devices-slate.md)). Decided: **new characters arrive with a
  phone** (that slate's starting-kit row); **an implant surgeon fits the implant** into the cranial slot
  as an add operation — anesthesia, a clean field, competence; taking it out is a removal; **the
  hardware is corpo-made**, its brand its quality. ⚠ **Guests keep a forced implant** (the owner's
  ruling, against phones leaking into the economy).
- **Amputation** (ships for an unsalvageable limb; the part lands as a thing) — **prosthetics are an
  add**: a peg or a hook fitted to the stump returns part of what the part gave (legs average their
  share of the gait). Elective-or-unsalvageable stays open (above).
- ⭐ **Butchery and surgery are one way of cutting a body** — butchery already cuts by modules (what
  comes off each, joint against trim); **whether the body is alive is the difference** — a living one
  bleeds and must survive, a dead one only yields. (Answers [autopsy-slate](./autopsy-slate.md) open
  question 3: one act, different questions.)

### S5 · Cadavers and the medical examiner

- **The autopsy is an operation row with the danger zeroed and the evidence as its stake** (autopsy
  slate, decided); `analyze postmortem`, the readability clock and `forensics` ship. The office confers
  whose attestation is official, never access (autopsy slate).
- **Coroner or medical examiner is the polity's choice** — historically an elected office often not a
  doctor, or an appointed physician; an office judging how a person died (lens 7: its criterion and
  appeal).
- ⭐ **Where cadavers come from is a story** — unclaimed bodies, the executed, grave-robbing
  *resurrection men*, Burke and Hare, then the Anatomy Act (1832). Anatomy schools need a supply, and
  whoever controls it decides who can learn surgery (S3).
- **The morgue is cold storage**, because the readability clock runs.

### S6 · Reembodiment is an operation on a shade

`reembody` is the whole engine involvement today; content decides where, at what cost, and what is kept
([mortality.md](../../subsystems/mortality.md)). **It joins the operation catalogue without being surgery
on flesh: the catalogue is any act performed on a body — living, animal, dead or bodiless.** A row whose
subject is a shade, performed by a practitioner (magic competence, in a temple or a clinic), resolving
to the return; its stake is the quality of that return. The passage floor stays for anyone.

### S7 · Lens 2 — the famous surgeons, and whether we can tell them **[recorded — the owner pinned it, 2026-11-28]**

| story | verdict |
|---|---|
| **Robert Liston** — a leg off in under three minutes before anesthesia; the legendary *300% mortality* (patient, assistant, a spectator dead of fright) | tellable: speed as the pre-anesthesia skill, complications from haste, the paying audience; ⚠ the fright needs the mind slate |
| **Ignaz Semmelweis** — doctors from the autopsy room to the maternity ward; childbed fever; two clinics compared; ridiculed | tellable: contamination carried on hands (spoilage's hidden population; the dirty-hands seed), comparison as outcome statistics, resistance as tropes and regard; ⛔ **childbirth is a gap** (pregnancy for persons, again) |
| **Joseph Lister** — carbolic acid, already used on sewage, sprayed in surgery | tellable: coal-tar chemistry (pharma P6), the contamination kill, the epoch shift |
| **Ambroise Paré** — out of boiling oil for gunshot wounds, a salve of egg yolk, rose oil and turpentine did better; ligature over cautery; barber-surgeon to royal surgeon | tellable: boiling oil a caused complication (a burn), the accidental trial as statistics, S3's rise |
| **Burke and Hare** — sixteen murdered and sold to Dr. Knox's anatomy school; his students knew some faces | tellable: the cadaver economy (S5), murder found by forensics, the Anatomy Act — ⭐ **regulation born from scandal**, pharma's pattern again |
| **Frankenstein** — a body built from robbed graves and animated | tellable as making something **new** (S1's assembly, the cadaver supply, animation a binding — the bestiary's *made*); ⭐ **a body built from corpse parts is a new creature, never the people its parts came from** — the corpse rule's point, and Shelley's ([afterlife-slate](../world/afterlife-slate.md) § 2) |
| **the ripperdoc** (Cyberpunk 2077, Shadowrun's street docs) — black-market implants in a back alley | tellable: S4's implant surgery, corpo hardware, pharma's corrected illicit rule (no institution to check, so the surgeon decides the quality) — a genre remix that just works |
| **Fullmetal Alchemist's automail** — prosthetics an engineer fits, maintains and repairs | tellable: S4's prosthetic as an add, plus assembly's wear and repair ladder — the engineer a vocation |
| **Phineas Gage** — an iron bar through the skull; survived, *no longer Gage* | ⚠ **open — the Gage question**: traits change only through tropes (characterization, an optional pack), but brain damage changing who someone is is physiology. Lean: the injury changes **the mind's state** (the mind slate, fed by the brain module's damage), never traits directly — unruled |
| **Walter Freeman's road-trip lobotomies** | partly: surgery on the brain module (S1); what it does waits on the mind slate; consent is lens 4 — the story's point |
| **the first heart transplant** (Barnard, 1967) — 18 days, then rejection and infection | partly: a donor's module added; blood typing ships, the transfusion reaction is the precedent; ⛔ **gap: tissue rejection beyond blood type** |
| **Sweeney Todd** — the barber's razor, Mrs. Lovett's pies | tellable **if butchery takes a person's corpse** — no rule found either way; ⚠ to confirm in code. A realm's culture decides whether it is allowed |
| **M\*A\*S\*H** — triage under fire, meatball surgery, the toll | tellable with field medicine's designed pieces; the toll waits on the mind slate |
| **resurrection at a price** (the cleric's diamond) | tellable: S6, the price content's |

**Findings:** a body from corpse parts is a new creature · the illicit rule holds for surgery ·
prosthetics are assemblies with upkeep · regulation from scandal · the accidental trial as proof.
**Gaps:** childbirth and pregnancy for persons (twice now) · the mind (fright, lobotomy, war's toll) ·
tissue rejection beyond blood type · whether butchery takes a person's corpse. **Open:** the Gage
question.

### Raised in the sitting, not ruled

- **The three killers as the spine** — pain and shock (anesthesia: ether 1846, chloroform; before it,
  speed — Liston), bleeding (ligature, cautery, transfusion after 1901 typing), infection (Lister's
  carbolic 1867, the sterile field, the autoclave, antibiotics) — each an existing system; ⭐ **epochs
  decide which operations are survivable**, never levels.
- **The room matters through what it reports** — light (an unlit room is pitch black; old theaters had
  skylights), cleanliness (the cleanliness subsystem's dirt by site), temperature — rather than the
  *theatre* flag proposed above.
- **Complications have causes, never rolls** — competence against difficulty (a nicked vessel),
  instrument grade (the `gradeConditionScale` hook), light, dirt, anesthetic depth (too deep stops the
  breathing; too light and they wake), and the wound class of what is opened.
- **An operation is a named row defined as a sequence of surgical acts on anatomy** (incise, tie off,
  cauterize, excise, repair, set, drain, graft, close), each act carrying its own risk; classed by body
  system first (pharma P2), then urgency, purpose and wound class.
- **On bound beasts the binding wins** — operating on a troll is futile without fire (the sealed stump).
- **Institutions** — barber-surgeons against physicians, licensing (the College of Physic), teaching
  theaters with paying audiences, war surgery, malpractice in the courts.

## Cross-references

- [clinical-medicine-slate](./clinical-medicine-slate.md) — the umbrella;
  where the surgical trunk shipped.
- `docs/subsystems/harm.md` — the ten trauma behaviors + the operation
  catalogue; the surgical-only resolutions (`surgery`, `extraction`).
- [health-vertical-slate](./health-vertical-slate.md) — the College of
  Physic (who may cut), the teaching theatre.
- `docs/vocations.md` — the demand test the operations audit runs.
