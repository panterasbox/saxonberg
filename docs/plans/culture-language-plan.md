# Culture and language — implementation plan

Executes [culture-language-requirements](../requirements/culture-language-requirements.md). **Kind:** feature.
**Leads from:** content (Ninefold Hold and the bar's five bartenders are the consumers; the kernel gains what they
need). It builds the culture, language and script document kinds; an upbringing and known languages on every person;
names drawn by culture; `say --in`; scripts as rows; holidays on the game calendar; the Ministry of Culture; and the
restart of Dave's Bar's cast and roster.

Seeding slates: [culture-slate](../slates/world/culture-slate.md) (rulings 1–25, § Reuse ledger for the plan),
[language-slate](../slates/engine/language-slate.md) § What languages are for + § The hold tongue,
[daves-bar-slate](../slates/world/daves-bar-slate.md) § The bartenders, detailed § 1–5, § 7, § 8.

> **The build does not start until the owner has answered § Product gaps and the P2 flags in § Host placement.**

## ✅ Product gaps — ruled (owner, 2026-12-23)

**All sixteen taken as recommended** (the owner: G1–G4 *"take all four"*; G11 *"they read right"*; G5–G10, G12–G16
*"take them all"*). Host flags F1–F3 and the per-listener render in `Scene`: *"OK as planned."* The recommendations
below are now the surface, word for word; the requirements doc carries the same as rulings 26–28.

### The gaps as found

Perceivable things the build needs that the requirements' surface does not word, and two places the requirements
disagree with the shipped code. Each has a recommendation; none is decided here.

**Requirements that do not match the code**

- **G1 — Drive step 17 and the Collisions line "any Extra … named from a species bank is named from the city's
  names" have no subject.** An `Extra` carries no proper name by construction (`platform/agent/Extra.ts` header;
  `lint:identity` refuses one), and nothing mints an NPC name from a bank: the only readers of name banks are enroll
  and the guest login (§ Consumer census). *Recommend:* step 17 becomes "no species bank exists; a guest's surname comes
  from the city's bank; the Market Street cast keep their authored names; an Extra still takes the article."
- **G2 — The guest's name.** `Login.generateGuestName` draws *"Guest Mallow"* from the `common` bank's surnames
  (`platform/idea/Login.ts:183,350`). The requirements do not mention it. *Recommend:* the city bank's common-tier
  surnames, same shape.
- **G3 — The conditions vocabulary has no biome or anthrome rows to check against.** No anthrome exists anywhere in
  code or content (designed in biome-normalization-slate D9, unbuilt). Shipped biome rows are `universe`, `indoor`,
  `outdoor` (`meadow`, `woodland`, `open-water`), `water`; `underground` exists only as a test-fixture folder. Ruling
  25 needs *the biome underground* and *above: alpine pasture*. *Recommend:* until biome-normalization ships its rows,
  the gate carries the two lists itself — biomes: the shipped row leaves plus `underground` and `alpine`; anthromes:
  the slate's five (`dense-settlement`, `village`, `cropland`, `rangeland`, `wildland`) — and Ninefold reads
  `biome: underground`, `above: { biome: alpine, anthrome: rangeland }`. The owner confirms the words.
- **G4 — The Eternal City has no locality row** (the tree has `/address/market-street`, `/address/lounge`,
  `/address/saxonberg`). Ruling 23 says a city-raised upbringing names it. *Recommend:* the cultures pack ships
  `/address/eternal-city` (empty, display name *the city*) beside `/address/ninefold-hold`; or the owner names an
  existing locality to cite.

**Lines not worded**

- **G5 — A language's line to its target.** The transcript words the speaker, a knower and a bystander. *Recommend:*
  target who knows it: *Tolla Ninthall says to you in the hold tongue, "…"*; target who does not: *Tolla Ninthall
  says something to you in the hold tongue.*
- **G6 — What a knower hears when Tolla mutters or reads the count.** The transcript gives no words for either.
  *Recommend:* both ship as described acts, the same to everyone (*mutters something in the hold tongue.* / *reads a
  count aloud in the hold tongue.*); words can be authored later with no code.
- **G7 — The lamp at the end of her shift.** It "stays lit for the rest of her shift"; nothing says how it leaves.
  *Recommend:* *Tolla Ninthall puts out the lamp and takes it down.*
- **G8 — Tolla's ambient lines.** "Her idle and chatter lines move to her row" names none. *Recommend:* Mara's three
  idles and *"Mm."* plus the mutter; chatter *"What'll it be."* / *"Long day?"* (*"This one's on the house."* is gone,
  § 7); a stranger's greeting from Mara's three; a regular's greeting *"Dakk brund."* in the hold tongue.
- **G9 — The other four's ambient behavior.** The requirements give each a three-line tree only. *Recommend:* each
  keeps `introduces`, `frequents` (the predecessor's off-shift visits by shift: Remy→Ambrose, Sloane→Wren,
  Augie→Bev; Jory Friday evenings) and no idle, chatter or greeting pool until their profiles are written.
- **G10 — The choice lines a player picks in Tolla's tree.** The table gives what she answers, not what the wheel
  offers. *Recommend:* *"Looking for work?"* (shipped) · *"A drink, please."* · *"Tell me about the place."* · *"What
  happened to your hand?"* · *"Any chance of a free one?"* · *"That's all."*; the short trees: *"A drink, please."* ·
  *"That's all."*
- **G11 — Her story's deeper layers, drafted here as the requirements asked, for the owner's read.** Regard
  thresholds: trusted ≥ 50, inner circle ≥ 80 (regular is ≥ 20, stated). Trusted, four lines: *"My cutting partner
  said the face was sounded. He was my friend. He was to be my husband."* · *"He'd skipped it to make the hall's quota,
  and logged a count he never took."* · *"The elders heard us both. His hall held more of ours than we did. He stood
  by his count."* · *"The tally was empty where his taps should be. They believed me. It cost me the marriage, the
  friend and the work. So I came here."* Inner circle: *"He left the hold too, I'm told. I haven't looked."*
- **G12 — Does any choice in her tree move her regard?** § 7 lists what pleases and displeases her; § 6 (the house
  noticing) is out. *Recommend:* one effect only — asking for a free one, −2; nothing in a tree raises it.
- **G13 — The calendar's edges.** *"in 17 days"* is game days (every other span on that card is real time);
  singular reads *"in 1 day"*; two holidays on one day print a line each. *Recommend:* as stated.
- **G14 — The name tier weights.** "Mostly common, some uncommon, a few rare" needs numbers on the city's bank row.
  *Recommend:* 80 / 17 / 3.
- **G15 — What the upbringing line prints when culture and place differ** (a hold family's child raised in the
  city). No shipped case. *Recommend:* the line always prints the culture's name (*Raised in Ninefold Hold.*, *Raised
  in the city.*); the place is recorded, not printed.
- **G16 — New author-facing words.** The namespace root `/culture` for the canonical cultures (a document tree like
  `/expression`); the kind names `culture`, `language`, `script`. *Recommend:* as named.

## Grounding

Verified by opening the file, at `97553e5ed2`.

**Names.** `lib/species/NameBank.ts` is a flat value (`given`, `surname`, `style`) with a `static fromData`.
`platform/idea/catalogue/NameBankCatalogue.ts` extends `DocumentCatalogue`, kind `name-bank`
(`packages/content/platform/content/kinds/craft/name-bank.yaml`: `catalogued … load: per-path`, `shipped: { dir:
name-banks }`), and adds `resolve(paths)` (a union). Nine banks ship in
`packages/content/species-and-names/content/name-banks/`; `dwarvish.yaml` holds Bofur, Durin, Thrain. Seventeen
species rows state `nameBanks:`. `lib/species/Personhood.ts:86-140` holds the field, `suggestName(realName?)` and
`rerollName()`. `SpeciesApi.nameBanks()` and `SpeciesApi.resolveNamePools` (`api/species.ts:61,172`) →
`SpeciesLogic.resolveNamePools`. `EmbodyController.ts:335` makes the name field `applicable` only with a species;
`:347-352` are the two hints; `:586-598` `refreshSuggestion` returns early without a species. `PackLogic.ts:18` imports
`NameBank`. `scripts/check-template-census.ts:1156` maps the field `nameBanks` to the `name-banks` dir.

**Seeds and the chronicle.** `Dispositioned.seedSpeciesTemperament` (`lib/trait/Dispositioned.ts:485`) is idempotent
on `archetype: 'species'` and calls the `SelfOnly` `seedTraitClaims`. `DispositionedMixin` composes on `Actor`
(`lib/creature/Actor.ts:113`), so animals carry it. `PersonaMixin` (`lib/character/Persona.ts`) composes on `Character`
only and holds `recordDeed`, `recordChronicleOnce(key, fields)`, `hasDone`. `ChronicleEntry` has `where`, `tags`,
`key`, `archetype`; the `chronicles` collection resets `wipe`, as does `holder_snapshots`. `ChronicleController` prints
deeds as bare bullets sorted by `when`. `EmbodyController.commit` records *Embodied as …* and seeds the species
temperament at `:745-750`. `CastMixin.seedPrologue` (`lib/npc/Cast.ts:215`) is the phase-3 applier pattern: runs at
mint, guarded by the ledger.

**Who speaks.** `VocalMixin` composes on `Character` only (`lib/character/Character.ts:115`); an `Extra`, a `Cast`
and every Avatar are Characters; an animal is not. `Vocal.say(text, target?)` composes one `Scene` at `speech.vocal`
with `payload.text` shared by every audience (`lib/message/Vocal.ts:165-262`). `Scene.#render`
(`lib/message/Scene.ts:308-345`) already builds **a fresh frame per recipient**. `Sensor.filterMessage` is the
per-recipient shadowable filter. `say.yaml` has one option, `--to`/`-t`; `SayController` words a refusal with
`this.refuse(context, 'act.deed', out.line, out.reason)`.

**Reading.** `lib/description/Marked.ts`: `MARK_SCRIPTS` is a code constant (`common`, `braille`, `cipher`);
`setMarkScript` throws on any other word; `readFor` refuses `script-unknown` for anything but `common`.
`ReadController.ts:154` words that refusal in a `switch`. Two rows author the field: `dotted-slate.yaml`
(`braille`) and a test-fixture rate board (`common`).

**The calendar.** `CalendarController.dayAhead` builds reason rows (`calendar-now`, `-sunrise`/`-sunset`, `-place-*`,
`-empty`/`-entries`); rows live in `packages/content/platform/content/reasons/calendar/`. Only a `CalendarKeeping`
body (an Avatar) has an own calendar. `lib/time/DefaultCalendar.ts`: twelve 30-day months, `Brendarn` then `Ingot`.

**Offices.** Fifteen rows in `packages/content/platform/content/compact/offices/`; `minister-of-engineering.yaml`
and `compact/executive/organization/engineering.yaml` are the precedent. `OfficeListController.ts:23-30` already
prints *vacant · duties with the …*. `platform/pack.yaml:32-34` declares `/compact/committees/soul` with `holder: {
office: prime-minister }`; `expression/pack.yaml` titles `/expression` to that group. A group's holder may be an
office, an organization or a group (`PackLogic.ts:446-456`). An organization-held title admits its staff and its
appointing authority, the appointer while vacant (access.md). `offices-act.yaml:181-189` is S.12, *uncodified*.

**The bar.** `panterasbox-lounge/content/world/lounge/agent/{mara,remy,sloane,augie,dave,pilot}.yaml`;
`place/bar.yaml:191-199` casts them; `idea/business.yaml` has the seats `bartender` (headcount 5), `owner`,
`head-bartender` (`coveredBy: proprietor`) and the roster. `NPC.reconcileSeats` (`lib/npc/NPC.ts:343-400`) lends a
covered seat's shift duties while the proprietor is on shift and `!house.isSeatManned(key)`.
⚠ **`reconcileCover` (`EmploymentLogic.ts:1976-2032`) returns early when the proprietor holds any slot on his own
roster. Dave holds the `owner` slot, so today he never steps behind the rail**: the cover the bar slate calls "already
behaving this way" is dead for this house. An Employment is one record per house (`Employed.getEmployment(path)`), and
`endCover` deletes it.

**In flight.** `origin/build/sanitation` adds a `cleaner` seat, Stew (`agent/stew.yaml`, a `Cast`, a construct), two
par lines and a restroom to the lounge, and edits `Position.ts`, `NPC.ts` (+132) and `EmploymentLogic.ts`. It names no
bartender. `origin/build/forums` edits `api/mml*`, `api/message.ts` and `dm.yaml`; it does not touch `say.yaml`,
`Vocal.ts` or `Scene.ts` at this commit.

**The old cast's reach.** 103 files name Mara, Remy, Sloane or Augie as whole words (§ Consumer census).

## ⭐⭐ New substrate

Each line: the thing, its ledger row, then the per-item checks (P10 a document · P11 no caller branches on the
destination · P12 no synonym · P13 on the host its sentence fits · P17 audience).

| # | new | ledger row | checks |
|---|---|---|---|
| 1 | document kind `culture`, value `lib/culture/Culture.ts` (with `Holiday`), `CultureCatalogue` | *a culture row* — genuinely new (searched: `Corpo` ethos, `Discipline`, the shipped kind declarations) | P10 yes, a document · P11 n/a · P12 none · P13 n/a · P17 no event |
| 2 | document kind `language`, value `lib/culture/Language.ts`, `LanguageCatalogue` | *speech in a language* — genuinely new (the August `Language` singleton was never built) | P10 a document; limb 3 (an MQL link) does not hold: nobody queries through a language · P12 none |
| 3 | document kind `script`, value `lib/culture/Script.ts`, `ScriptCatalogue` | *knowing a script* — generalizes `MARK_SCRIPTS`, which is deleted | P10 a document replacing a code table (P25) |
| 4 | `name-bank` gains tiers, weights and `culture`; `NameBank.suggest` | *a name pool*, *suggesting a name* — generalized; `resolve`, `resolveNamePools`, `Personhood.nameBanks` deleted | P1 the specific one is gone |
| 5 | `CultureApi` (`api/culture.ts`), four catalogue doors | genuinely new: no Api owns peoples (`SpeciesApi` is the body's, and the build's premise is that names leave it) | P12: `nameBanks()` moves here, it is not copied |
| 6 | `LinguistMixin` (`lib/culture/Linguist.ts`) on `Character` | genuinely new: no mixin's sentence is *the languages a person knows* (`Vocal` is how a voice carries; reading is not speech) | P13 below; **P2 flag F1** |
| 7 | `PersonaMixin.raiseIn(culture, locality)`; `Cast.upbringing` + `seedUpbringing` applier | *an upbringing*, *a fading starting seed* — reuses `recordChronicleOnce` and `seedTraitClaims` | P12: no new seeding method · **P2 flag F2** |
| 8 | `Scene.inLanguage(language, unheard)`; `Vocal.say(text, target?, language?)` | *speech in a language* — the per-recipient frame `Scene` already builds | P17: same audience as `say`, narrowed per listener |
| 9 | brain `lib/behavior/observes.ts`; `greets` lines take a guard and a language | *a holiday* (the keeping half) — genuinely new; `greets` reuses `tree.ts`'s guard | P13 a brain is the category · P17 no event |
| 10 | `Organization.hasAbsentHolder(positionKey)` replacing `isSeatManned` in the cover gate | *the roster and cover* — changed meaning | P12 the old predicate is deleted if it has no other reader |
| 11 | gates `lint:cultures`, `lint:no-degree` | *claim validation*, *the no-degree gate* | the linter carries its own lists |
| 12 | `testharness beat <npc> <behavior>` (`TestHarnessApi.fireBehavior`, `@TestOnly`) | a tool this build owes (drive step 6) | test world only |

Rows, not substrate: the office and Ministry rows, twelve reason rows, four help topics, the cultures pack, the lamp,
the tally board, Tolla's things and clothes, five agent rows.

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | Api | gate | why not P1 / P12 |
|---|---|---|---|
| `cultures(): CultureCatalogue` | `CultureApi` | `@CallSecurity(SecurityPolicies.Public)` — a read door over shipped reference rows | the family's one door |
| `languages(): LanguageCatalogue` | `CultureApi` | `Public` | as above |
| `scripts(): ScriptCatalogue` | `CultureApi` | `Public` | as above |
| `nameBanks(): NameBankCatalogue` | `CultureApi` (moved from `SpeciesApi`) | `Public` (it was ungated; the move gates it) | moved, not added |
| `fireBehavior(npc, key)` | `TestHarnessApi` | `@TestOnly(…)` | the staged twin of waiting for an idle beat |

- No logic singleton: `CultureApi` holds doors only, as `SpeciesApi.nameBanks()` did; every computation is on a
  catalogue or a value. If a wave finds it needs logic, it adds `platform/idea/api/CultureLogic.ts` (B1), never a
  static with a body.
- **B6, answered for each `Public` door:** a catalogued kind is readable whatever its path's readers
  (document-store.md § The read gate). What a door returns is a culture, language, script or bank an author shipped
  or saved as reference data; none carries a person. `lint:api-gates` (1531) does not rise: every new static is
  gated.
- **Deleted:** `SpeciesApi.nameBanks`, `SpeciesApi.resolveNamePools`, `SpeciesLogic.resolveNamePools`.

### Catalogue methods (instance, on the singletons)

| method | catalogue | answers |
|---|---|---|
| `holidays(): Promise<Holiday[]>` | `CultureCatalogue` | every culture's holidays (`all()`, one `listOfKind`) |
| `nextHoliday(nowS): Promise<{ today: Holiday[]; next: Holiday \| null; inDays: number }>` | `CultureCatalogue` | the calendar's two lines; date arithmetic through `DefaultCalendar` |
| `byWord(handle)` (inherited; kind `keyworded: { keywords: handle, unique: true }`) | `LanguageCatalogue` | `hold` → the hold tongue |
| ~~`resolve(paths)`~~ | `NameBankCatalogue` | deleted; a caller `ensure`s one bank |

### Mixin methods

| method | mixin | hosts today | reason |
|---|---|---|---|
| `getLanguages()`, `setLanguages(paths)` (awaited: each path `ensure`d), `addLanguage(path)`, `knowsLanguage(language)`, `readsScript(scriptPath)` | **`LinguistMixin`** (new) | `Character` | one concern with one persisted field; `knowsLanguage` is the shadowable point a translation charm will take |
| `raiseIn(culturePath, localityPath)` | `PersonaMixin` | `Character` | the upbringing is a chronicle deed; gate `AnyOf(SelfOnly, FromModule(EmbodyController), FromModule(EmbodyConfirmController))`, as `seedSpeciesTemperament` |
| `seedUpbringing(value)` (phase-3 applier) | `CastMixin` | `Cast` | beside `seedPrologue`; calls `self.raiseIn` |
| `say(text, target?, language?: Language)` | `VocalMixin` | `Character` | one more argument on the one speech act |
| `readFor` (changed) | `MarkedMixin` | every marked thing | the decode step asks the reader |
| `hasAbsentHolder(positionKey)` | `OrganizationMixin` | every organization | the cover gate's question |

- `knowsLanguage(language)` is true when the language is `common` or its path is in the person's list.
  `readsScript(path)` is true when the script is `common` or a known language names it as its `script`. So nobody
  reads braille (as today), and a script is never known apart from a language. A script serving two languages is a
  deferred seam (`markLanguage`).
- `raiseIn` does three things, in this order, and is the **only** kernel read of a person's culture after name
  suggestion: (1) every call, idempotent: `addLanguage(culture.language)` when the culture has one; (2) once, by the
  ledger: `recordChronicleOnce('upbringing', { kind: 'deed', when: 0, text: 'Raised in <culture.name>.', where:
  localityPath, tags: ['upbringing', 'culture:<path>'] })`; (3) once, when no `archetype: 'culture'` claim exists:
  `seedTraitClaims(culture.seed → archetype 'culture')`. Step 1 runs at every mint because a `Cast` is re-minted at a
  restart and its languages are not otherwise restored.

### Protocols

None new. `Scene` asks a recipient `MixinApi.isLinguist(r) && r.knowsLanguage(language)`; a recipient that is not a
Linguist (an animal) does not know it.

### Value classes (constructed by their catalogue's `parse`; no statics, so `lint:lib-statics` does not rise)

| class | concept | pure computation it holds |
|---|---|---|
| `Culture` | a people's keyed claims | `hasClaim(key)` (`conditions.scarce.light`, `ethos.traditional`, `seed.candor`, `language.script`…), `holidays()` |
| `Holiday` | a day on the game calendar | `nextAfter(nowS, calendar)`, `isOn(nowS, calendar)`, `label()` → *First Cut (Ninefold Hold)* |
| `Language` | a people's sound | `fits(word)` (the phonology parse), `isSetPhrase(text)` (case and punctuation folded), `inWords()` → *the hold tongue* |
| `Script` | a symbol system | `described` (*carved tally script*; absent = cannot be named), `common` |
| `NameBank` (changed) | a tiered pool | `suggest(realName?)`, `reroll()` — tier by weight, then the shipped first-letter riff |

### Documents, kinds and catalogues

| kind | dir | traits | why a document |
|---|---|---|---|
| `culture` | `cultures` | `titled: { field: name }`, `catalogued: { by: …/CultureCatalogue, load: per-path }`, `shipped` | nothing writes it at runtime; read by path; no state; no query link |
| `language` | `languages` | as above + `keyworded: { keywords: handle, unique: true }` | a vocabulary read by path or by its handle |
| `script` | `scripts` | `titled`, `catalogued`, `shipped` | replaces a code table |
| `name-bank` | `name-banks` | unchanged traits; new `fields:` | shipped |

Kind declarations go in `packages/content/platform/content/kinds/people/` (a new family folder: `culture.yaml`,
`language.yaml`, `script.yaml`; `name-bank.yaml` moves there from `craft/`). Three new catalogues raise
`lint:boundary-roles`' `COMMONS_CEILING` 49 → 52 (re-read the number after W0). **Caller audit, to be written into the
ceiling's note:** `CultureCatalogue` — enroll's name suggestion, `raiseIn` at a person's mint, the `calendar` verb,
the `observes` brain, the guest login; `LanguageCatalogue` — every `say --in`, every Linguist's restore, every
`raiseIn`; `ScriptCatalogue` — every marked thing's `setMarkScript` and every `read`. All are reads any player's verb
makes inside any circle; no parcel holds title to *the hold tongue*.

**Row shapes** (the author's surface, as the requirements list it):

```yaml
# /culture/cultures/ninefold-hold
name: Ninefold Hold
homeland: /address/ninefold-hold
conditions:
  biome: underground
  scarce: [light, fuel, food-raw, housing, wood]        # needs, then a material
  abundant: [stone, ore, metal]
  above: { biome: alpine, anthrome: rangeland }           # G3
ethos: [{ pole: traditional, fiercely: true }, { pole: proprietary }]
seed:
  - { disposition: <the Stubborn axis>, valence: 3, expresses: conditions.abundant.stone }
  - { disposition: candor, valence: 3, expresses: ethos.proprietary }
naming:
  pattern: { given: bank, surname: halls }
  halls: [Firsthall, Secondhall, Thirdhall, Fourthhall, Fifthhall, Sixthhall, Seventhhall, Eighthhall, Ninthall]
  bank: /culture/name-banks/ninefold-hold
  tone: mostly ordinary
  ekenames: [a trade or deed name given by one's hall]
language: /culture/languages/hold
script: /culture/scripts/tally
holidays:
  - { name: First Cut, month: Ingot, day: 1, expresses: ethos.traditional }
relations: []
```

```yaml
# /culture/languages/hold
name: the hold tongue
handle: hold
culture: /culture/cultures/ninefold-hold
script: /culture/scripts/tally
sounds:
  consonants: [k, g, t, d, r, n, m, l, b, th]
  initialOnly: [h]
  vowels: [a, o, u, i]
  syllables: [CV, CVC]
  openings: [br, dr, gr, kr, tr, thr]
  doubled: [kk, dd, rr, tt]
  stress: first
words:      # the core; each { word, gloss, expresses }, optional loan/homage: <reason>
  - { word: utra, gloss: count, expresses: seed.candor }
  - { word: tarn, gloss: keeps, expresses: conditions.abundant.stone }
phrases:    # shown as words to everyone
  - { text: "Dakk brund.", gloss: true face, expresses: conditions.abundant.stone }
  - { text: "Gromm tarn.", gloss: stone keeps, expresses: conditions.abundant.stone }
```

```yaml
# /culture/name-banks/eternal-city
culture: /culture/cultures/eternal-city
weights: { common: 80, uncommon: 17, rare: 3 }            # G14
given:  { common: [...], uncommon: [...], rare: [Tolla, { name: Brennik, loan: a hold name }] }
surname: { common: [...], uncommon: [...], rare: [...] }
```

A tier entry is a string, or `{ name, homage | loan: <reason> }` (rare tier only). `/platform/languages/trade` is
`{ name: the trade tongue, handle: trade, common: true }` with no script. `/platform/scripts/{braille,cipher}` carry
no `described`, so they keep the shipped line. `/culture/scripts/tally` is `{ name: tally script, described: carved
tally script, culture: …, expresses: conditions.scarce.light }`.

### Fields, per host

| field | host | empty on |
|---|---|---|
| `languages: string[]` (persistent, authorable) | `LinguistMixin` → every Character | every row and every player at alpha except Tolla (set by `raiseIn`, not authored). Authored data; the capability (*knows the trade tongue*) answers yes on every host |
| `upbringing: { culture, locality }` (seed-marked) | `CastMixin` | all but two `Cast` rows (Tolla, Bev). Authored data (P2's ⚠) |
| `markScript` (now a `script` path; `''` = the common letters) | `MarkedMixin` | every marked row but the dotted slate and the tally board |
| `upbringing: { culture, locality }` | the char-gen config (`CharGenConfig`, `EmbodyController.ts:120`) | one value: the city |
| the upbringing deed | `chronicles` (reset `wipe`) | written for every player and two Cast |

**P6, the four things.** `languages` → `holder_snapshots` (`wipe`) for an Avatar, depending on nothing kept; a
`Cast`'s is rebuilt at mint by `raiseIn`. The deed → `chronicles` (`wipe`), the same rule as the snapshot it
describes. The rows → `documents`/`content` (`keep`), shipped. Nothing kept mirrors anything wiped.

### Retired

`MARK_SCRIPTS`, `MarkScript`, `COMMON_SCRIPT` (`Marked.ts`) · `Personhood.nameBanks`, `getNameBanks`,
`setNameBanks`, `suggestName`, `rerollName`, `SuggestedName`'s species home · `SpeciesApi.nameBanks`,
`resolveNamePools`, `SpeciesLogic.resolveNamePools`, `NamePools`, `NameBankCatalogue.resolve`, `NameBank.fromData` ·
`Login.GUEST_NAME_BANK` · `check-template-census`'s `nameBanks` entry · the nine species banks · `nameBanks:` on
seventeen species rows · `mara.yaml`, `remy.yaml`, `sloane.yaml`, `augie.yaml` · `Organization.isSeatManned` if
`hasAbsentHolder` leaves it no reader · the `script-unknown` arm of `ReadController`'s wording `switch` (a reason row
words it). No alias, no read-back of an old shape (P22): `content` and `documents` are `keep`, so **the MR notes a
content reset at deploy**.

### The command layer

| command | view | controller | change |
|---|---|---|---|
| `say` | `platform/cmd/social/speech/say.yaml` | `SayController` | option `in` (`short: i`, `type: string`, `field: language`); help text and one example. The controller resolves the word (`CultureApi.languages().byWord`), refuses `no-such-language` with the roster from `all()`, hands the `Language` to `speaker.say`, and renders its answer with `this.refuse(context, answer)`. `say` decides `language-not-spoken`. |
| `chronicle` | unchanged | `ChronicleController` | none: the deed is a deed |
| `calendar` | unchanged | `CalendarController` | `dayAhead` adds `holidayLines(now)` after the place line: rows `calendar-holiday-today` (one per holiday today) else `calendar-holiday-next` |
| `office` | unchanged | `OfficeListController` | none: a new row lists itself |
| `embody` | unchanged | `EmbodyController` | the name field's `applicable` becomes always true; the hint is one string; `refreshSuggestion` reads the config's upbringing culture's bank; `commit` calls `avatar.raiseIn(cfg.upbringing…)` after the species seed. A species change no longer wipes the name (the comment at `:324-331` goes) |
| `read` | unchanged | `ReadController` | renders `script-named` and `script-unknown` from rows |
| `help` | topics `languages`, `hold tongue`, `tally script`, `culture` | — | rows; wording follows the requirements' definitions, added to G-list only if a sentence is not in the requirements |
| `testharness beat` | `testharness.yaml` subcommand | `TestHarnessBeatController` | test worlds only |

Reason rows (new folder `reasons/language/`): `language-not-spoken` (*You don't speak {{ language }}.*),
`no-such-language` (*There's no language called "{{ word }}". Languages: {{ roster }}.*), `script-named` (*The marks on
{{ it }} are {{ described }}, which you can't read.*), `script-unknown` (the shipped words); and in `reasons/calendar/`:
`calendar-holiday-next` (*Next holiday: {{ holiday }}, {{ day }} {{ month }}, in {{ days }}.*),
`calendar-holiday-today` (*Today is {{ holiday }}.*).

Speech lines (`Vocal`, composed once per audience; `Scene` picks per listener):

| audience | knows it, or a set phrase | does not |
|---|---|---|
| self | *You say in the hold tongue, "…"* / *You say to Bev in the hold tongue, "…"* | — |
| peers | *X says in the hold tongue, "…"* / *X says to Bev in the hold tongue, "…"* | *X says something in the hold tongue.* / *X says something to Bev in the hold tongue.* |
| target | G5 | G5 |

`--in trade`, or any `common` language, is plain `say` with no stamp.

### Names

`Culture`, `Language`, `Script`, `Holiday`, `Linguist`, `CultureApi`, `observes`, `raiseIn`, `hasAbsentHolder`,
`/culture`. Checked: no `lib/culture/`, no `Language*`/`Script*` class in `lib/` or `platform/` (`lib/script/` is
the msh interpreter — a folder, not a class; `Script` the value lives in `lib/culture/` and is imported by path, and
the build renames it `WritingScript` if `tsc` finds a collision in a file that imports both). `Holiday` and `observes`
are free. `Linguist` is a noun, as mixin names may be. `/culture` is not a root today.

## ⭐⭐ A shared mechanism changed — census its consumers

**1. Where a suggested name comes from.** Every reader of name banks (grep `nameBank|NameBank|suggestName|
resolveNamePools|name-bank`, whole tree):

| consumer | what it does now | after | drive |
|---|---|---|---|
| `EmbodyController.refreshSuggestion`, the name field | species bank, waits for a species | the city's bank, from the start | 1 |
| `Login.generateGuestName` | `common` surnames | the config culture's bank (G2) | 17 |
| `Personhood` (species) | owns the field and the suggester | owns neither | 1 (dwarf vs catfolk) |
| `SpeciesApi` / `SpeciesLogic` | the door and the union | gone | — (`tsc`) |
| `check-template-census` clause (g) | resolves `nameBanks` | resolves `naming.bank` on culture rows via `lint:cultures` instead | W2 gate |
| `PackLogic.ts:18` | imports `NameBank` | re-check the use; delete a dead import | W2 |
| `DescriptorBank.ts` | a comment (*the NameBank shape verbatim*) | reworded | — |
| tests | `NameBank.test`, `Login.test`, `EmbodyController.{test,commit,chronicle}.test`, `PackLogic.{document,flatkey,readContent,record,threeway,}.test` + `pack-harness`, `DocumentLogic.funnel.test`, `farming-families.test`, `logistics-corridors.test`, `species-capabilities.golden`, `field-meta-golden.json` | rewritten or re-pointed in W2; the goldens regenerate | `test:near` |
| client | `CharGenStage.tsx`, `charGenFields.test.tsx` (the name field's inapplicable state) | the field is always applicable | walk |
| **Extra minting** | **none exists** (G1) | — | — |

**2. The cover rule.** Producers of "a seat's duties are covered" and "the rail is covered" (P28): `NPC.reconcileSeats`
(the only reader of `coveredBy`) and `reconcileCover`. One seat in the realm authors `coveredBy` (the bar's
`head-bartender`) — W8 greps `coveredBy:` across `packages/content` after the W0 merge and lists every hit here.
`reconcileCover` runs for **every** house with a `fulfills` seat and a proprietor; its rule (*nobody rostered on a
fulfilling seat is on shift*) is **not** changed, so no other house moves. Drive steps 13 and 14.

**3. The old cast.** 103 files (`grep -rlwE "Mara|Remy|Sloane|Augie|mara|remy|sloane|augie" packages e2e tools`).
Every one is rewritten for the new cast or, where the name is only an example in a comment or a unit fixture,
replaced by a new name. By group:

- *content (15):* the four rows, `business.yaml`, `place/bar.yaml`, `place/office.yaml`, the lounge `README.md`;
  platform views `governance/bill.yaml`, `inventory/throw-to.yaml`, `system/testharness.yaml`, `work/job.yaml`;
  reasons `floor/count/floor-bill-delegate{,or}.yaml`, `floor/delegation/floor-delegations-follow.yaml`; wiki
  `wiki-starter/…/guide/talking.md`, `…/the-command-line.md`, `base-library/…/guide/what-changed-it.md`.
- *wire (10):* `aether-devices`, `agent-coordination`, `agent-rows-content`, `agent-taxonomy`,
  `client-surface-content`, `client-surface`, `eternal-city`, `identity`, `species`, `template-inheritance`.
- *e2e (2):* `agent-rows-walk`, `species-walk`.
- *client (4), rodney (2), types (1), tpa (1):* fixtures and examples.
- *server (68):* the four lounge content tests (`world/lounge/__tests__/{bar-content,cast-content,employment-seed,
  restocks}.test.ts`), the employment suites, and comments in `lib/` and `platform/idea/api/`.
- *docs:* about twenty subsystem docs and `story-bible.md` name them; W9 rewrites the subsystem docs' examples; slates are
  history and stay.

P26: the tests that build a lounge agent path from pieces are found by grepping the segment `lounge/agent` and
`agent/` + a name variable, not the whole literal; W8 lists what it finds before moving a file.

**4. Scripts.** Readers of `markScript`/`MARK_SCRIPTS`: `Marked.ts`, `ReadController`, `dotted-slate.yaml`, the
test-fixture rate board, their tests. P20: no row query reads `markScript` (grep `findWhereDataHas` at W5). Drive 10.

**5. Speech.** Everything that reads `speech.vocal` frames' `payload.text`: the sleeper's rouse (`Sensor.ts`), the
`speech` witness trigger (`Behaved`), the record layer, the stream overlay's chat forwarding, renown's reception. A
listener who does not know the language gets a frame with no `text`; each reader is checked for a missing `text` in
W4 (the sleeper already tolerates it). Drive 9; build-1's speech conversion is re-read at the W0 merge.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** A name pool: `NameBank`. A seed: `seedTraitClaims`. An upbringing: a chronicle
  deed. Per-listener text: `Scene`'s per-recipient frame. A symbol system: `markScript`. Reference rows with
  validators: the document kinds and `lint:dossiers`/`lint:content-refs`. An office and its ministry: Engineering. A
  regard-gated tree: `tree-dialogue`. Each is reused; none is copied.
- **C2 — unifying or adding a head.** `MARK_SCRIPTS` is deleted in the build that adds `script` rows. The species
  suggester is deleted in the build that adds the culture's. `SpeciesApi.nameBanks` moves; no second door. **The
  catalogue family:** three more one-per-kind catalogues. Asked of the family: one catalogue per kind is how a kind's
  `parse` and go-live are found (`catalogued.by`), so the family is the mechanism, not a pile of heads; the doors
  are gathered on one Api so the count of Apis rises by one, not three.
- **C3 — generic names.** None: no `*State`, `*Record`, `*Info`.
- **C4 — look-alikes.** `NameBank` and `DescriptorBank` stay two (one names people, one words unidentified goods).
  `Culture.ethos` and `Corpo`'s ethos field: both describe, neither is read by code; intended, and noted as a
  candidate when a third thing wants an ethos.
- **C5 — deliberate divergence.** Two cover rules survive: seat duties (*a rostered holder is absent*) and the rail
  (*nobody rostered is on shift*). The requirements change the first only; changing the second would close every
  house whose proprietor covers unrostered hours. The speech render is in `Scene`, not `Sensor.filterMessage`: words
  must never ride a frame to someone who cannot follow them (payload, record layer and overlays stay clean by
  construction), and the shadowable point is `knowsLanguage`.
- **C6 — fault lines** (api-normalization-slate Part 8): the two cover rules; `ReadController`'s remaining wording
  `switch`; `SayController`'s old-style refusals for `whisper`/`shout`; `CharGenConfig` copied key by key.

## Ruling after plan (owner, 2026-12-23): the ethos's rules

`lint:cultures` gains an ethos arm (W1): one pole per axis; at most three points, `fiercely: true` counting two; an
empty ethos passes; no cross-culture check. Requirements ruling 29.

## Ruling after plan (owner, 2026-12-23): the alpha culture is Terminus

Culture-slate ruling 31: read every **eternal-city culture, bank or upbringing** in this plan as **Terminus**:
`/culture/terminus/…` (the row, its bank), the upbringing line *"Raised in Terminus."*, the enroll hint *"Suggested from
your account name and Terminus's names."*, the guest's surname from Terminus's bank. G4 changes: the upbringing's
locality is **`/address/terminus`**, which today ships only in **test-fixtures** (`content/address/terminus.yaml`, name
Terminus, with fixture children under it). W1 **moves** that row into the cultures pack (one row, one owner; the
fixture children stay in test-fixtures beneath it) rather than shipping a second. ⚠ Market Street's `/world/eternal-city`
zone and its `eternal-city` wire test are untouched: the placeholder stays, and nothing in this build ties it to
Terminus.

## Ruling after plan (owner, 2026-12-23): a folder per culture

Culture-slate ruling 30 replaces the by-kind layout (`/culture/cultures/…`, `/culture/languages/…`, `/culture/scripts/…`,
`/culture/name-banks/…`) with **one folder per culture**: `/culture/ninefold-hold/` holds the culture row, its language,
its script and its bank, each in its kind's own folder inside (`/culture/ninefold-hold/languages/hold-tongue`, …), so
`lint:folders`' one-family rule still holds; `/culture/eternal-city/` likewise. Every path below that reads
`/culture/<kind>/<name>` is read as `/culture/<culture>/<kind>/<name>`.

⚠ **This changes the pack installer (a shared mechanism).** Today a shipped document sits at
`<pack root>/<kind dir>/<rel>`: kind dirs are recognized only at a pack's content root, and every other
`content/**/*.yaml` is a template row. W1 teaches the installer to recognize a declared kind dir **at any depth**
(`content/ninefold-hold/languages/hold-tongue.yaml` → `/culture/ninefold-hold/languages/hold-tongue`). Census
(2026-12-23): 46 declared kind dirs, **no folder below any pack's content root shares one's name**, so no shipped row
changes meaning; W1 adds a `lint:folders` arm (or `lint:content-refs` arm) refusing a template folder named like a kind
dir, so it stays that way. The plan's consumer census gains the installer's readers (every pack install; the drive's
world boot covers them).

## P34–P36 for this build's reads (added 2026-12-23, after !921)

| read | P34: whose state changes it, and is it there | P35: what keeps it current | P36: cost per call |
|---|---|---|---|
| `knowsLanguage` / `readsScript` | the person's (`LinguistMixin` on `Character`): only `raiseIn`/`addLanguage` change it — the method is on the person | those two writes; nothing else | the person's languages (1–2) |
| the per-listener render of speech | each listener's own `knowsLanguage`, asked by `Scene` per recipient frame | as above | one check per recipient the frame already reaches |
| a name suggestion | the culture's bank row | a write to the bank row | one bank, one weighted draw |
| `raiseIn`'s upbringing | the person's chronicle | runs once at creation | constant |
| ⚠ `calendar`'s next holiday / today's | **the culture rows** hold the holidays, but *everyone sees every culture's holidays*, so a naive read walks every culture row on every `calendar` — cost in proportion to the world, answer one line | **D-P36:** `CultureCatalogue` keeps a **holiday index** (month-day → holidays) rebuilt only when a culture row is written or installed (the row write is the event); `calendar` reads the next entry from the index | one index lookup; never a walk over cultures. The index is built from a row query on the `holidays` field at first use (load on use, P7), never a boot list |
| `observes` (Tolla's First Cut) | her upbringing's culture row, by path, and her own shift | the day turning; her shift starting | one row by path + her shift: constant per beat |
| `hasAbsentHolder(positionKey)` | the organization's roster and its holders' presence | a roster write; a holder's shift start/end | the slots of one position (≤ 6) |
| `lint:no-degree`, `lint:cultures` | build time | — | — |

No read in this build scans every live person or avatar. The holiday index is the one place the plan's first draft
would have cost in proportion to the world; W6 builds it as above.

## Plan-level decisions

- **D1 — Culture, language and script are document kinds; a holiday is an entry on its culture's row.** None has
  state, none is acted on, none is a query link (document-store.md § Idea or document). Canonical cultures live under
  a new document root `/culture`, shipped by the new `cultures` pack (`root: /culture`, `requires.title: { extent:
  /culture, holder: { organization: /compact/executive/organization/culture } }`). A local culture is the same kind
  at any path its author holds (`/world/<place>/cultures/<name>`); only title differs. The second-instance test
  (P25): Gullwater is four rows in a pack; a town's own folk is one row under the town.
- **D2 — `NameBank` is generalized in place** (tiers, weights, `culture:`) and the suggester moves onto the value
  (`suggest`, `reroll`). The naming *pattern* is validated at build time, not interpreted at run time: a draw is
  always *given + surname* from the bank, and `lint:cultures` checks the bank against the pattern. The city's bank is
  folded from the nine (the Tolkien names dropped, the species flavor words dropped), tiered by hand; the Ninefold bank
  is new (given names that fit the sounds; surnames = the nine halls); Ninefold names enter the city's bank at rare.
- **D3 — The upbringing is one deed, written by `PersonaMixin.raiseIn`; known languages are `LinguistMixin`'s.**
  Both on `Character`, so an NPC has what a player has (P13). Who gets one is data: the char-gen config for players,
  `upbringing:` on a `Cast` row. An `Extra` has `raiseIn` and nobody calls it (a role has no history); it still
  knows every `common` language. A construct is a `Cast` with no `upbringing:`.
- **D4 — A spoken language is the utterance's, and the listener decides.** `Vocal.say` passes `Scene.inLanguage`
  the language and the *unheard* bodies; `Scene.#render` asks each recipient and builds that recipient's frame: the
  words, or the unheard body with `payload.text` removed. `meta.language` (the path) rides every such frame. A set
  phrase passes no unheard body. Only `say` takes a language (non-goal: `whisper`, `shout`, `dm`).
- **D5 — Scripts are rows; a mark cites one by path; `''` is the common letters.** `setMarkScript` returns the
  load (resident by construction). The reader's decode is `readsScript`. A script with `described` is named to a
  reader who cannot read it; one without keeps the shipped line.
- **D6 — Holidays are read from culture rows; Tolla keeps hers through a brain.** `observes` (config: `culture`,
  `holiday`, `steps`, `prop`, `on`, `endLine`) wants the beat when today is the holiday, its host is on shift and its
  prop is not standing; it runs the steps as free lines, clones the prop onto the fixture lit, and on a later beat
  after the shift ends removes it. The memory is the prop itself: a restart mid-shift on the day re-runs the
  observance (P32), which also restores the lamp.
- **D7 — Two gates.** `lint:cultures` (content, hard, with one soft report) and `lint:no-degree` (code, census at its
  floor). Each carries its own lists: the nineteen needs, the biome and anthrome words (G3), the retired names.
- **D8 — The cast restart.** (a) Five `Cast` rows; the four old rows deleted; `bar.yaml`'s `cast:` rewritten. (b) The
  roster as the requirements' table, `bartender` headcount 6. (c) `coveredBy`'s gate becomes
  `house.hasAbsentHolder(key)`: a slot for the seat covers the clock now and its assignee is not on shift here. (d)
  ⚠ The rail cover is revived for a proprietor rostered on a **non-fulfilling** seat — W8 writes the failing test
  first, then takes the smaller of: *(i)* narrow `reconcileCover`'s early return to "rostered on a fulfilling seat",
  and make `beginCover`/`endCover` keep and restore the proprietor's own record; *(ii)* express the rail cover as a
  covered seat in `reconcileSeats` (`coveredBy: proprietor` on `bartender`), lending the seat's `fulfills` with its
  duties. *(i)* is preferred (it touches one house's path); *(ii)* only if a record cannot hold both.
- **D9 — The Ministry.** `compact/offices/minister-of-culture.yaml` (`branch: executive`, `origin: established`,
  `appointedBy: prime-minister`, `createdBy: offices-act/S.12`); `compact/executive/organization/culture.yaml` on
  Engineering's pattern. The soul group's holder becomes `{ office: minister-of-culture }` (the requirements' words);
  `/expression` stays titled to the soul group, so the Minister holds its pen through the group and nobody's access
  moves. `/culture` is titled to the Ministry directly. S.12's `state:` becomes *built*, and 2.7's note records the
  soul committee as the Ministry's deputy committee.
- **D10 — The census is § above;** W2 does the swap in one wave so no commit has two suggesters.
- **D11 — Constructors, not statics.** Every value is built by its catalogue's `parse` (`new Culture(data, path)`),
  which is also the installer's validator; no `fromData` statics.
- **D12 — The trade tongue is a row with `common: true`,** not a kernel constant. A private game ships its own.

## ⭐⭐ Host placement

| new | host | what it claims of every other composer | share answering yes |
|---|---|---|---|
| `LinguistMixin` | `Character` | every person knows at least the common languages and can be asked what they read | **F1 — 100 %** know a language; a non-empty `languages` list: 1 body at alpha (Tolla) |
| `PersonaMixin.raiseIn` | `Character` | any person *can* be given an upbringing | **F2 —** every player; 2 `Cast` rows (Tolla, Bev); no `Extra`. An act with named callers, not a field |
| `Cast.upbringing` | `CastMixin` | a person with a history may state where they were raised | 2 rows; authored data |
| `Vocal.say`'s language | `VocalMixin` | every voice may speak a language it knows | 100 % (the common one) |
| `Scene.inLanguage` | `Scene` | any scene may be in a language | 1 producer (`say`); a builder option, not a host |
| `markScript` as a path | `MarkedMixin` | unchanged claim: marks are in a symbol system | every marked thing (the default is the common letters) |
| `hasAbsentHolder` | `OrganizationMixin` | any house can be asked whether a rostered holder is missing | **F3 —** every house with a roster answers; one seat's gate reads it |
| `observes` | a brain | nothing: a row opts in | 1 row |

- **F1, for the owner:** a new mixin for five members and one field, where the alternative is `VocalMixin`. Chosen
  because reading asks it too and `Vocal`'s sentence is the voice (P13, P21). No guard re-narrows it.
- **F2, for the owner:** `raiseIn` sits on `Persona`, so an `Extra` carries a method nothing calls. The alternative
  is a `Cast`-and-`Avatar`-only home, which no shared class provides.
- **F3, for the owner:** replaces `isSeatManned` on the same host; no new quiet "no".
- P13, for the player-only test: nothing here is on `Avatar`. The config names the upbringing; `commit` calls the
  person's method.
- P21: no class gains a cluster; `Character` gains one mixin.
- Not put on `Dispositioned` (it composes on `Actor`, so an animal would carry a culture seed method), not on
  `Sensor` (D4), not on `Species`.

## Convention conformance

- `props:`/`cast:`: the lamp is cloned by the brain onto the back bar; the board is a `props:` line of the bar; the
  five are its `cast:`. No `container:`.
- Paths: kernel values in `lib/culture/` (a new subsystem folder), catalogues in `platform/idea/catalogue/`, the Api
  in `api/`, the brain in `lib/behavior/`. The cultures pack has **no `src/`**; documents only, plus two Locality rows
  under `content/address/`. No new module category, no free helper.
- Module scope: declarations only. Imports: `lib/culture/*` imports nothing outside `src/mud/`.
- Verbs on objects: `say`, `raiseIn`, `readFor`, `suggest` are methods; no `XApi.verb(person, …)`
  (`lint:object-verbs` stays 0).
- **P3:** unknown language → refusal; unspoken language → refusal; a culture path with no row → `need` throws
  (authored citation); a bank with an empty tier → the draw falls to the next tier and, all empty, suggests nothing
  (as today); a holiday naming a month the calendar lacks → `parse` throws at install.
- **P4:** the lounge pack names cultures-pack rows by path and declares the pack in `requires`; no duck typing.
- **P5:** `SayController` binds a word to a row; `say` decides. `CalendarController` words rows the catalogue
  computed. `EmbodyController` asks the bank.
- **P6:** above. **P7:** every read follows an authored path (config → culture → bank; mark → script; row →
  language); the one list is the calendar's `all()`, a verb that lists. No boot entry; the Ministry's organization is
  stood up on use like Engineering's (verify at W7; add a `boot:` line only if an org-held title needs it resident,
  as content-packs.md says of seat-held organizations).
- **P16:** § Product gaps. **P17:** no event. **P18/P20:** `markScript: common` on the fixture row is deleted as the
  default; nothing queries rows for it. **P19:** the Ministry copies Engineering's shape, and Engineering's reason
  (one seat holding an extent through an organization) holds. **P22:** no shim; content reset at deploy.
  **P23:** `/culture`'s ancestor is `/`, held by nobody; a local culture's ancestors are its place's holders, which is
  the intent. **P24:** `addLanguage` appends one path to the caller's own list (`SelfOnly`, plus the test stage);
  the deed is one `recordChronicleOnce`. **P25:** cultures, languages, scripts, holidays and the office are rows; the
  only code lists are the gates' own. **P26:** § census 3. **P27:** n/a, no outside input. **P28:** § census 2.
  **P29:** a `culture` document anyone may write under their own extent reaches: the calendar (a holiday line on
  everyone's `calendar`). ⚠ W6 lists holidays only from cultures whose path is under `/culture` **or** under a
  published locality's extent — never `/home` or `/studio` — and re-checks it at the read. A home-made language's
  handle is `unique`, so the installer and the save refuse a second `hold`. **P30:** n/a. **P31:** no field names a
  person. **P32:** D6; the catalogues' memories refill on use. **P33:** n/a, nothing private is written.
- **Gates this build must pass:** `lint:family`, and by name — `document-kinds`, `boundary-roles` (rise, audited),
  `api-gates`, `lib-statics`, `data-ideas`, `instanceable`, `identity`, `dossiers`, `dispositions`, `openings`
  (roster overlaps), `roster-stations`, `row-repeats`, `folders`, `reason-rows`, `command-views`, `one-word`,
  `content-refs`, `template-scans`, `object-verbs`, `mixin-names` (add `Mixins.Linguist`), `mixin-order`,
  `mixin-clusters`, `field-meta`, `closed-vocabularies` (falls by one: `MARK_SCRIPTS`), `presentation`, `untitled`,
  `laws`, `test-content`, `drive-scripts`, `soak-drives`, and the two new ones.

## Waves

Each ends at a commit, green on `tsc`, `pnpm test:near`, the touched packs' vitest and `lint:family`.

**W0 — Catch up and measure.** Merge `origin/master` (whatever has landed). ⭐ **Only W8 waits for sanitation (!918)**
(owner, 2026-12-23): it alone touches the files sanitation edits (`Position.ts`, `NPC.ts`, `EmploymentLogic.ts`,
`business.yaml`, the lounge rows). W1–W7 start now. Before W8: merge master again with sanitation in, re-read those
files as merged and correct W8's line numbers in place; if sanitation has not landed by then, do W9's docs and drive
scaffolding first and return to W8. Re-read `say.yaml` before W4 if forums has merged. Record the ceilings (`boundary-roles`, `api-gates`, `lib-statics`, `closed-vocabularies`). Re-run the
three census greps and paste the counts into § census. *Commit:* `plan(culture-language): W0 baselines`.

**W1 — The kinds, the values, the catalogues, the rows (D1, D11, D12).** `lib/culture/{Culture,Language,Script}.ts`;
the three catalogues; `api/culture.ts` with three doors; kind declarations under `kinds/people/`; platform rows
`languages/trade`, `scripts/{braille,cipher}`; the `cultures` pack (`pack.yaml`, `package.json`, `README.md`,
`content/cultures/{ninefold-hold,eternal-city}.yaml`, `content/languages/hold.yaml` with the core words written out,
`content/scripts/tally.yaml`, `content/address/{ninefold-hold,eternal-city}.yaml`), added to the default pack set
where `SAXONBERG_PACKS` and the wire worlds list packs; `scripts/check-cultures.ts` (`lint:cultures`) with every arm
but the bank arms. *Accept:* the pack installs; `CultureApi.cultures().ensure('/culture/cultures/ninefold-hold')`
answers; a word with an *e* in the hold lexicon fails the gate and passes marked `loan`; `scarce: [quiet]` fails
naming the entry. *Commit:* `feat(culture): cultures, languages and scripts as rows`.

**W2 — Names follow culture (D2, D10).** `NameBank` tiers and `suggest`; `nameBanks()` to `CultureApi`; the two
cultures' banks; the nine species banks and seventeen `nameBanks:` lines deleted; `Personhood` loses the field and the
suggester; `EmbodyController` (config `upbringing`, the hint, `applicable`, `refreshSuggestion`); `Login`'s guest name;
`check-template-census`; `lint:cultures`' bank arms (pattern, phonology, tier marks, a bank without `culture:`, the
retired-names list); every test in § census 1; the client's name field. *Accept:* drive step 1 by unit test (ten
rerolls across two species all in the city bank; tier frequencies within tolerance over 10 000 seeded draws); no
`name-bank` without a culture. *Commit:* `feat(culture): names come from a culture's tiered bank`.

**W3 — An upbringing and the languages a person knows (D3).** `LinguistMixin` on `Character` (+ `Mixins.Linguist`,
`MixinApi.isLinguist`); `PersonaMixin.raiseIn`; `Cast.upbringing` + `seedUpbringing`; `commit` calls `raiseIn`;
`scripts/check-no-degree.ts` (`lint:no-degree`): the census of (a) callers of `CultureApi.cultures()`, (b) readers of
the `upbringing` key or a `culture:` tag, (c) any member named `*[Cc]ulture*`/`*[Uu]pbringing*` on a class or mixin
under `lib/{character,creature,npc,trait,belief}` — each against the gate's own allowlist (enroll, `raiseIn`,
`seedUpbringing`, the calendar, `observes`, the guest name), ceiling = that set. *Accept:* a new player's chronicle
reads *Raised in the city.*; a second `raiseIn` writes nothing; a re-minted `Cast` knows its language again; adding a
`getCulture()` to `Character` fails the gate. *Commit:* `feat(culture): an upbringing on every person`.

**W4 — Speech in a language (D4).** `MessageFrame.meta.language` (`packages/types`, rebuild types);
`Scene.inLanguage`; `Vocal.say`; `say.yaml`, `SayController`; two reason rows; `BrainContext.say(text, target?,
language?)`; each `payload.text` reader checked. *Accept:* unit — a knower's frame has the words, a non-knower's has
the unheard body and no `text`, a set phrase reaches both as words, an animal gets the unheard body; the three
refusal lines word for word. *Commit:* `feat(language): say --in`.

**W5 — Scripts as rows, and the board (D5).** `Marked` (`markScript` a path, `readFor`'s decode); two reason rows;
`ReadController`; `dotted-slate.yaml` re-pointed; the fixture line deleted; `world/lounge/thing/tally-board.yaml`
(embossed, tally script, *The count is true.*, the `look` text) and its `props:` line on the bar. *Accept:* the
board's line in light and in the dark; the dotted slate still reads as the shipped unknown line; a staged knower
reads the text. *Commit:* `feat(language): scripts are rows; the tally board`.

**W6 — Holidays (D6).** `Holiday`; `CultureCatalogue.holidays/nextHoliday` (with P29's path fence); the two calendar
rows and `holidayLines`; `lib/behavior/observes.ts`; `world/lounge/thing/tallow-lamp.yaml`. *Accept:* unit — the
arithmetic for *in 17 days*, the day itself, year wrap, a holiday on day 30; the brain runs once per shift-day and
clears its prop. *Commit:* `feat(culture): holidays on the game calendar`.

**W7 — The Ministry (D9).** The office row, the organization row, the soul group's holder, the cultures pack's
title, `offices-act.yaml` S.12 and 2.7 notes, `help` topics (four rows), the `office` golden
(`FloorRows.golden.test`, the client's govern fixtures). *Accept:* `office` lists the seat vacant with the PM acting;
the PM passes `canAtPath` on `/culture/…` and `/expression/…`; a player without a seat does not. *Commit:*
`feat(compact): the Ministry of Culture`.

**W8 — The cast restart (D8).** Five rows (species, age in the long description, traits as `dispositions:` over the
seed, prologue, `upbringing:` for Tolla and Bev, Tolla's things as `props:` and clothes as `costume:`, the others one
plain work outfit); Tolla's tree (entry by regard; her hand at four depths; the shipped work lines) and four short
trees; her `greets` with a guarded hold-tongue line (`greets` learns `{ line, in, guard }` entries, the guard read by
`tree.ts`'s evaluator); her `idles`, chatter and `observes`; `business.yaml` (headcount 6, the roster, comments);
`hasAbsentHolder` and the cover fix; the four old rows deleted and § census 3 worked through, wire and e2e files
included. *Accept:* the roster table by unit test over a staged week (every hour has exactly its bartender, Friday
14–22 has two, no `lint:openings` overlap); Dave's inventory duty is lent only while a head-bartender slot is on the
clock and its holder is not on shift; the rail cover test written first; no whole-word hit for the four names outside
`docs/slates`. *Commit:* `feat(lounge): the five bartenders and the six-seat roster`.

**W9 — Docs, the drive, the walk.** The lore page (the hold-tongue paragraph as texture; *Time* struck, ruling 25);
new `docs/subsystems/culture.md` and `language.md`; edits to char-gen, chronicle, trait, messaging, perception,
calendar, governance, employment, content-packs, document-store, identity, behavior, npc-dialogue, lint-family;
`story-bible.md` § Cultures and the bar's people; `testharness beat`; the wire drive
`packages/wire/tests/culture-language.dirty.wire.test.ts` (18 steps), the soak drive
`culture-language.soak.wire.test.ts` (S1–S3), the walk `e2e/tests/culture-language-walk.spec.ts`; B2 (each checkpoint
made to fail once). The full suite runs once, at `/finalize` (not here). *Commit:* `docs(culture-language): subsystem docs
and the drive record`. ⚠ `CLAUDE.md`'s map lines and the five-axes table (`/culture`) are the sweep's.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `say --in` | `say` | already on every person | `language` rows | `byWord` on use; a person's languages `ensure`d in the setter | `in`: `type: string`, optional; a word with no row refuses, never binds silent |
| the upbringing | none (`embody` confirm; a `Cast`'s mint) | — | config `upbringing`; the row's `upbringing:` | `cultures().ensure` inside `raiseIn` | the `Cast` setter throws on a non-path |
| name suggestion | `embody name reroll` | shipped | the bank | `cultures().ensure` → `nameBanks().ensure` | — |
| reading a script | `read` | `MarkedMixin` peers/environment (shipped) | `markScript` path | the setter returns the load | — |
| holidays | `calendar` | `CalendarMixin` (shipped) | `holidays:` on culture rows | `all()` once, then resident | — |
| First Cut at the bar | none (a brain) | Tolla's `behaviors:` | `observes` config | the brain `ensure`s the culture; the lamp cloned on use | config validated at wire time (`BrainStatics` declaration set) |
| the Minister's pen | `soul …`, CMS save | title | `pack.yaml` claims | the organization stood on use | — |
| the board | `look`, `read` | `MarkedMixin` | the row | the bar's `props:` | — |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| city names whatever the species; *Raised in the city.* | W2, W3 |
| no species bank, no Tolkien name | W2 (`lint:cultures`) |
| the five work the bar on the roster; the four are gone | W8 |
| a non-knower never sees hold words but the set phrases | W4, W8 |
| `say --in hold` refused or working by knowledge | W3, W4 |
| the board reads as carved tally script, light and dark | W5 |
| `calendar` shows First Cut; Tolla lights the lamp | W6, W8 |
| `office` shows the Minister, vacant, the PM acting | W7 |
| a bad name, word or condition cannot ship | W1, W2 |
| the upbringing records place and culture; the homeland is an empty locality | W1, W3 |
| nothing shows, ranks or gates by culture | W3 (`lint:no-degree`) |
| a restart reads back unchanged | W3, W6, W8; drive 18 |

Unmapped: none. G1 changes what drive 17 can prove.

## Test & gate strategy

Unit tests: every value's parse and computation; `NameBank.suggest` frequencies; `raiseIn` idempotence; the Scene
render per listener; `readFor`'s three outcomes; holiday arithmetic; the roster week; both cover rules; each gate's
arms with a failing fixture apiece. A season's shifts are proved by arithmetic here and by soak after merge.

**The blocking drive — 18 steps** (`culture-language.dirty.wire.test.ts`; dirty: `reset:db` between runs):

| # | pace | staged by |
|---|---|---|
| 1 | instant | a fresh test login; ten `embody name reroll` |
| 2 | instant | play |
| 3 | short | `testharness clock-advance` to a Monday 07:00; read after her `introduces` line |
| 4 | instant | play |
| 5 | instant | play; then wizard `eval`: `tolla.setRegard(player, 25)` |
| 6 | short | **`testharness beat tolla idles`** until the mutter (the tool this build owes; a pool of five cannot be waited on) |
| 7 | instant | regard staged as 5; the player leaves and re-enters |
| 8 | instant | play |
| 9 | instant | `TestHarnessApi.stage(<second character>, 'addLanguage', ['/culture/languages/hold'])`; two sessions |
| 10 | instant | `testharness light` pins the dark |
| 11 | instant | play |
| 12 | short | clock to 1 Ingot 07:00 **of a year in which it is a weekday** (the drive computes the year); `beat tolla observes` if no beat comes |
| 13 | short | seven clock stages; `look` at each |
| 14 | short | wizard `eval` ends Tolla's employment (the shipped dismiss path), clock to a weekday 11:00: Dave on the rail and lent the inventory; then a Saturday 15:00 in a fresh world: he is not |
| 15 | instant | test login `offices: ['prime-minister']` |
| 16 | instant | the gate run against two fixture rows (`lint:cultures --fixture`), asserted in the drive's unit twin; a CMS save of the same row is refused by `parse` |
| 17 | instant | as G1 rules |
| 18 | short | `restartWorld()` (testing.md § One stop, one restart) over the same database; re-read 2, 4, 13's Monday, and `look lamp` finding none |

**The soak drive** (after merge, the soak lane's): S1 the clock reaches 1 Ingot unaided; S2 a full week of shifts;
S3 a season with no hold-tongue words to a non-knower but the set phrases.

**The walk** (`culture-language-walk.spec.ts`, once at code-complete): enroll and the name field with no species
chosen; `chronicle`; the bar's `look`; `talk to tolla`; `read board`; `calendar`.

`pnpm test` runs at code-complete and at `/finalize`, nowhere else.

### Time to merge (the build fills this in)

| phase | started | ended | wall | waiting on |
|---|---|---|---|---|
| owner answers G1–G16, F1–F3 | | | | owner |
| W0 (sanitation merged) | | | | build-4 |
| W1–W8 | | | | |
| W9 drive (18 steps) · walk · full suite | | | | |
| review rounds | | | | owner |
| `/finalize` (suite, audit) | | | | |
| merge | | | | owner |

## Risks & opens

- **R1 — the rail cover (D8d).** The largest unknown: a proprietor who holds a slot on his own roster has one
  Employment record, and cover writes and deletes it. Test first; if neither fix lands inside the wave, land W8
  without the rail half, mark drive 14's first clause failing in the record and say so on the MR — do not weaken the
  step.
- **R2 — sanitation's edits to the same three files** land before W0; the plan's line numbers for them are stale by
  design. Its `cleaner` duty "stands down while a colleague is on shift" is a third stand-down rule beside the two
  cover rules; read it before writing `hasAbsentHolder`.
- **R3 — who is "absent".** Producers of *rostered now, not on shift*: an ended employment, an assignee that cannot
  be stood up, a dead holder between ticks. The roster tick re-mints a missing `Cast`; if that makes absence
  unreachable except by ending the employment, the drive uses that and the subsystem doc says so.
- **R4 — the roll call shows a name only once the viewer knows it** (`register: indefinite`, identity.md). Drive 3
  reads after the auto-introduce.
- **R5 — `payload.text` readers** (§ census 5) may assume the field; each gets a missing-text test.
- **R6 — an empty Locality** may trip `lint:locations`, `lint:untitled` or the location-graph invariant; the address
  rows land in W1 so the gates speak early. A gate that refuses an empty locality is a finding for G4, not a ceiling
  to raise.
- **R7 — the disposition names** for *Stubborn* and each profile trait must be axes in the trait catalogue
  (`lint:dispositions`); the row shape above marks the one this plan did not verify.
- **R8 — `Script` as a class name** beside `lib/script/` (the interpreter); rename to `WritingScript` on a real
  collision only.
- **R9 — forums' speech conversion** may land in `Vocal` after this plan was grounded; whichever merges second
  re-applies its change over the other's.
- **R10 — the hold lexicon** ("a few hundred" core words) is content the build writes; every word passes
  `Language.fits` and cites a claim. A word the build wants and the sounds refuse is rewritten, never marked `loan`.
- **Stop and ask:** only if the owner's answers to G1–G16 change a wave's shape after the build has started.

## Deferred seams

| deferred | attach point | leaves as |
|---|---|---|
| learning a language, translation as work | `LinguistMixin.addLanguage`; a shadow on `knowsLanguage` | language-slate § What languages are for, 5 |
| `--in` on `whisper`, `shout`, `dm`, channels | `Scene.inLanguage` | language-slate |
| a script serving two languages | a `markLanguage` field beside `markScript` | language-slate |
| the ethos suggesting defaults; practices as acts | `Culture.hasClaim` | culture-slate (ruling 8, 10) |
| the *what comes from this claim* index | the `expresses:` citations `lint:cultures` already walks | culture-slate § A culture is a set of claims, 4 |
| choosing an upbringing at enroll | the config's `upbringing` becomes a field of the draft | culture-slate |
| a polity's own holidays | a second source beside `CultureCatalogue.holidays` | culture-slate |
| Ninefold brakk, the soapstone token, Tolla's off-shift coat | rows | daves-bar-slate § 8, culture-slate § What alpha builds |
| routines, the house noticing help | `observes` is not a routine engine | npc-behavior-slate § Routines |
| biome and anthrome rows replacing the gate's lists | `lint:cultures`' vocabulary arm | biome-normalization-slate |
| unifying the two cover rules | `hasAbsentHolder` | api-normalization-slate Part 8 |

## Critical files

- `docs/requirements/culture-language-requirements.md`, the three slates above, `docs/review-questions.md`.
- `packages/server/src/mud/lib/species/{NameBank,Personhood}.ts`, `platform/idea/catalogue/NameBankCatalogue.ts`,
  `api/species.ts`, `lib/document/DocumentCatalogue.ts`.
- `platform/idea/cmd/charactergen/{EmbodyController,ChronicleController}.ts`, `platform/idea/Login.ts`.
- `lib/character/{Character,Persona}.ts`, `lib/npc/{Cast,NPC,tree}.ts`, `lib/trait/Dispositioned.ts`.
- `lib/message/{Vocal,Scene,Sensor}.ts`, `packages/types/src/index.ts` (`MessageFrame`),
  `platform/idea/cmd/social/speech/SayController.ts`.
- `lib/description/Marked.ts`, `platform/idea/cmd/perception/ReadController.ts`.
- `platform/idea/cmd/social/gathering/calendar/CalendarController.ts`, `lib/time/DefaultCalendar.ts`.
- `lib/behavior/{brain,greets,idles,frequents}.ts`, `lib/behavior/Behaved.ts`.
- `lib/employment/{Organization,Position,Roster}.ts`, `platform/idea/api/EmploymentLogic.ts` (`tickBusiness`,
  `reconcileCover`).
- `packages/content/platform/pack.yaml`, `content/compact/offices/minister-of-engineering.yaml`,
  `content/compact/executive/organization/engineering.yaml`, `content/kinds/craft/name-bank.yaml`.
- `packages/content/panterasbox-lounge/content/world/lounge/{agent/*,idea/business.yaml,place/bar.yaml}`.
- `packages/content/compact-law/content/law/offices-act.yaml`, `packages/content/expression/pack.yaml`,
  `packages/content/wiki-starter/content/wiki/lore/ninefold-hold.md`.
- `packages/server/scripts/{check-boundary-roles,check-template-census,check-dossiers,pack-roots}.ts`.

## Build ledger

#### W0 — done (2026-12-23, at `0056e0658b`, 0 behind master)

- Sanitation !918 and forums !916 are still open: W1–W7 proceed; W8 waits for sanitation (re-read `Position.ts`,
  `NPC.ts`, `EmploymentLogic.ts`, `business.yaml` after it merges); W4 re-reads `say.yaml`/`Vocal.ts` if forums lands.
- Ceilings at W0: `boundary-roles` COMMONS 49 · `api-gates` 1530 · `lib-statics` 327 · `closed-vocabularies` 4.
- Census at W0: old cast whole-word 200 files (packages + e2e + tools, includes generated/fixture files; W8 lists the
  real set) · name-bank readers 63 files · `markScript`/`MARK_SCRIPTS` 5 files · `coveredBy:` 2 hits.

#### W1 — done (2026-12-23) `bad1894b13`

- **D13 (build): kind dirs are recognized at a pack's content root and ONE folder below it**, not at any depth. The
  plan's census was wrong: `test-fixtures/…/terminus/ships/`, `…/city/harbor/ships/` and
  `platform/…/cmd/system/conduct/` are template folders named like kind dirs; at any depth they would have become
  documents. One level down is exactly the folder-per-culture layout. `lint:folders` arm K refuses a template row in a
  kind-named folder one level down. Local cultures under `/world/<town>/culture/<people>/` will need it widened later.
- Paths: `/culture/ninefold-hold/{cultures/ninefold-hold,languages/hold-tongue,scripts/tally}`,
  `/culture/terminus/cultures/terminus`; `/address/terminus` moved from test-fixtures; `/address/ninefold-hold` new.
- The hold tongue: 223 core words, each citing a claim; syllables `[V, VC, CV, CVC, CVCC]` (the slate's own approved
  words need vowel onsets and two-consonant codas); six words the sounds refused were rewritten, none marked loan;
  `doubled`/`stress` descriptive only. Seed valence 30 (the species rows' scale). Ethos axes live in the gate only.
- Material tag `stone` added to granite, limestone and slate (ruling 25 names it; nothing carried it).
- `/culture` titled to the PM's office for now; W7 swaps it to the Ministry organization.
- ⚠ Product gap raised to the owner: the msh kind's title became *Msh script* (kind titles are unique words, and the
  ruled kind name is `script`).
- `COMMONS_CEILING` 49 → 52 with the caller audit. A local DB that ever installed test-fixtures needs `reset:db`
  (`/address/terminus` is stamped to test-fixtures); the deploy already takes a content reset.

#### W2 — done (2026-12-23) `53e17d629b`

- `NameBank` moved to `lib/culture/` and generalized (tiers, weights, `culture:`, `{ name, loan|homage }` at rare);
  `suggest`/`reroll` on the value with an optional seeded `draw`. Terminus's bank (the nine folded, Tolkien names,
  species flavor words, Disney/goetia names and the founder's own name dropped; hold loans Tolla, Brennik, Fourthhall,
  Seventhhall at rare — never Ninthall) and Ninefold's (80/17/3 too). The gate checks a pattern half drawn from a list
  (`halls`) against the list, not the phonology. Embody throws on a missing culture/bank (authored citation, P3); the
  guest login degrades to "Guest". The hint is built from the culture's name.
- Ceilings fell: api-gates 1530→1528, lib-statics 327→326, row-repeats idea 1744→1740.
- Fix after W2: W1's `nestedKindDirs` had a silent `catch` (silent-catch 961/960); removed — an unreadable dir that was
  just listed is a broken install and throws.

#### W3 — done (2026-12-23) `da0f6783c7`

- `LinguistMixin` on `Character` (inside `MemorizedMixin`, canonical order); `raiseIn` on `Persona` (three steps in
  order); `Cast.upbringing` + `seedUpbringing`; `commit` calls `raiseIn`; `lint:no-degree` (allowlist per file and arm,
  in the gate; calendar/observes readers reserved for W6). Chronicle reads *Raised in Terminus.* in a booted world.
- Decisions: `addLanguage` never lists a `common` language (keeps the plan's "empty on every player"); no
  `getUpbringing()` (a culture reader is what no-degree forbids); `setLanguages` gated (else it bypasses
  `addLanguage`'s SelfOnly, P24); `MixinApi.isLinguist` gated Public; a snapshot citing a deleted language row throws
  on restore (authored citation, P3) — a content drop of a language needs a reset.
- `check-soak-drives` is red until W9 writes `culture-language.soak.wire.test.ts` (expected).

#### W4 — done (2026-12-23) `83a345e982`

- `Scene.inLanguage` strips `text` per recipient (`withoutWords`); `Vocal.say` returns `SayResult` with
  `language-not-spoken`; `say --in`; `reasons/language/`; `BrainContext.say(…, language?)`. Live: the three lines
  word for word in a booted world.
- Decisions: the word is named through `GrammarApi.nameAmong` (via `LanguageCatalogue.languageNamed`), not
  `byWord` + a compare (`lint:hand-matchers` 0) — so a handle prefix (`ho`) also names; roster order common first then
  by name (`LanguageCatalogue.roster()`, out of the controller for `controller-decisions`); `unheard` keyed by
  audience; the language check precedes the mute check.
- Owner (2026-12-23): the `say` help paragraph and the `--in` option description stand as built.
- Census 5: only the sleeper reads `text` (tolerates it; tested); the speech witness tested; record layer, renown and
  the overlay never carry speech text.

#### W5 — done (2026-12-23) `2bfccb2dd9`

- `markScript` is a script path (`''` = common letters); `MarkedMixin.scriptRefusalFor(reader)` is the one decode,
  shared by `read` and arcana's `recite` (which imported `COMMON_SCRIPT` — the census missed it). Reason rows
  `script-named`/`script-unknown`; `ReadController`'s switch arm gone; the read line's subject is now capitalized
  (*The tally board reads: …*). New `lint:cultures` arm: a row's `markScript` names a shipped script.
- The tally board (`world/lounge/thing/tally-board.yaml`, a Signboard) and its `props:` line; the lounge pack depends
  on the cultures pack. Live: the non-knower's line in light and dark, the dotted slate's shipped line, a staged
  knower reads *The count is true.*
- Ceilings: reason-rows unrowed 958→957; row-repeats thing arm 847→843 by adding `markForm`/`markScript` to
  `INDIVIDUAL_FIELDS` (owner: keep it, 2026-12-23); `closed-vocabularies` did not move
  (the gate counts arrays; `MARK_SCRIPTS` was an object — the plan's −1 was wrong).
- Owner (2026-12-23): the transcript reads `look tally`/`read tally` (three boards in the bar); *Msh script* stands;
  a knower reading in the dark gets *Something reads: …* (shipped behavior, left).

#### W6 — done (2026-12-23) `698a19709b`

- `Holiday.nextAfter/isOn` (game days; on the day, next is 360 off); the holiday index on `CultureCatalogue`, built on
  first use from one read of the culture rows (the card can't index a list of maps), dropped by `forget` (the go-live
  hook), P29 fence re-checked at the read; `calendar` lines from two rows (singular in the row); brain `observes`
  (steps `{ free }` or `{ say, language? }`; acts only with someone present); `tallow-lamp.yaml`.
- `next` is a list (G13 two-a-day applies to the next line too); month names exact-case (`lint:hand-matchers`; a
  wrong case is refused at install with the month list).
- ⚠ **W8 must solve:** the roster tick moves an off-shift NPC out before her next beat, so the lamp would stay lit
  through other shifts. Options: an `endsShift()` hook beside `Employed.beginsShift()` giving a last beat, or
  `offShift: here` on her row. ⚠ **W9:** the toast must be a `free` step (say has no lead-in); drive step 12 reads
  `calendar` from a fresh session or charges the phone (a 209-day jump drains it); the world saw the *Next holiday*
  line, never yet the *Today is* line.

#### W7 — done (2026-12-23) `a247a77c89`

- The office and organization rows; the soul group's holder is the Minister's office; `/culture` held by the Ministry
  organization (stood up by the installer, no `boot:`); S.12 built, 2.7's note names the soul committee the Ministry's
  deputy. Four `help-concept` documents in the cultures pack; `help`'s topic is greedy and the concept lookup maps
  spaces to hyphens (`help hold tongue`). The office golden is `OfficeRegistry.test.ts`. Live: `office` lists
  *Minister of Culture [executive/established] — vacant · duties with the Prime Minister*; the PM writes `/culture`.
- ⚠ Put to the owner: the PM does NOT write `/expression` directly (before or after — a group-held path admits only
  members; the holder's pen adds members), so drive step 15's "the PM can still `soul make`" needs the PM to join the
  committee first; the `soul` view's help names the PM as appointer; the four help bodies are joined requirement
  sentences.
- Fix after W7: W6's two kernel tests named `/world/lounge` and `/world/terminus` (`lint:test-content`); re-pointed
  to `/world/testbed`.

#### W9a — done (2026-12-23) `6a03dd633d` · `fa0f4de559`

- `testharness beat <npc> <behavior>` (`TestHarnessApi.fireBehavior`, `@TestOnly`) through `npc.fireBeat` — so a
  candidate brain like `observes` fires only when it is wanted (on the day, on shift, lamp not standing).
- `docs/subsystems/{culture,language}.md` new; char-gen, chronicle, trait, messaging, perception, perceiver, calendar,
  governance, content-packs, document-store, identity, behavior, help, lint-family edited; the lore page (Time struck,
  the hold tongue as texture); story-bible § Cultures. Employment, npc-dialogue and the cast wait for W8.
- ⚠ **W8 owes:** `lint:reachability` is red (the tallow lamp is reached by nothing until Tolla's `observes` config
  names it); `testharness.yaml` examples, `behavior.md` and `trait.md` still name Mara/Remy (census 3).
- master 2bfc…..6ce74c1d1c: brings `docs/slates/platform/go-live-slate.md` only · drive/walk untouched · suite n/a.

#### W8 — done (2026-12-23) `2c459f6c4e` · `f3acc6c113` (sanitation !918 still unmerged — built ahead of it)

- Five Cast rows (Tolla full; Jory, Ambrose, Wren, Bev minimal, on a new abstract `agent/kind/bartender` row);
  Tolla's things and clothes; `business.yaml` headcount 6 + the requirements' roster; head-bartender headcount 2.
  `hasAbsentHolder` gates `coveredBy`; **rail cover (D8d) by option (i)**: the test written first and failing, then
  `beginCover`/`endCover` keep and restore the proprietor's record; the cover runs at any hour. The tick treats a hand
  as on shift while any of her slots is (Bev's Friday double). `isSeatManned` kept (sanitation's `tidies` reads it).
- **The lamp's end:** new seam `Employed.endsShift()` → `Behaved.runShiftEnd()` → a brain's optional `endsShift(ctx)`;
  `observes` says G7's line and destroys the lamp while she is still at the bar. `GuardFacts` (the one guard
  evaluator, moved out of `DialogueConversation`); `greets` lines may be `{ line, in?, guard? }`.
  `lint:reachability` counts an `observes` prop.
- Census 2 (`coveredBy:`): one hit, the head-bartender seat. Census 3: no whole-word hit outside `docs/slates` but Mara
  the demon of the Feed and the retired docs. Ceilings fell: floating-promises 177→176, row-repeats agent 68→65.
- Live: Wren on the Monday close, Tolla at 07:02, `talk to tolla` offers G10's six choices, `chronicle tolla` reads
  *Raised in Ninefold Hold.*
- Sanitation reconcile hunks are listed in the W8 report; expected conflicts: `NPC.ts` (`endsShift` beside the
  `refreshBody` doc) and `EmploymentLogic.tickBusiness`'s off branch (keep `judgeShift` and `endsShift`).
- Put to the owner: no bar NPC `reacts` to emotes now (Remy's row carried it; `aether-devices` step 5 skipped); only
  Tolla's tree offers *Looking for work?*; Ambrose's Sat 19–22 and Bev's Fri 19–22 visits fall in their own shifts;
  the tree's menu re-offer wording.

#### Master merge 2026-12-24 `9e8517da5a` — sanitation !918 + soak !924

- master ..7d7e0513a4/ba00a7a88e: brings sanitation (Stew, the cleaner seat, par lines, the restroom; `judgeShift`;
  norms as provisions, amenities on the parcel claim; `Vacating`/`showOut`, `isSupplied` gone) · drive/walk:
  **touched** — steps 3, 13, 14 read the bar's roster and roll call, and the off-shift chain now runs `judgeShift` →
  `endsShift` → the move; re-driven at `/finalize` · suite: at `/finalize`.
- Nine conflicts kept both sides; ceilings re-measured on the merged tree (characterization regard 13, non-durable
  seat 7; reason-rows 956; row-repeats thing 842, idea 1742; wire-content 143 = both sides' two drives each from base
  139 — put to the owner). `sanitation.soak.dirty` named Mara; re-pointed to Tolla, Bev, Dave.

#### Review: whisper and shout take `--in` (ruling 36, supersedes D4's non-goal) `bdda15ba3d` · `81be4f63bc`

- The knowledge check moved into `vocalEmit` (all three acts); `LanguageCatalogue.languageNamed` throws
  `no-such-language` itself (one naming path for three controllers); `SayResult` → `SpeechResult`. Drive step 9b added
  and run alone green. Sanitation's unit tests' made-up Mara → Ann (census 3).
- ⚠ Found: `shout` reaches only the speaker's room (its help says one or two rooms over); a whisper's bystanders have
  always heard the words (its help says a redacted line). Both pre-existing; put to the owner.

## Drive record

**Run of 2026-12-24** (`culture-language.dirty.wire.test.ts` on the live pack set, fresh `reset:db`, 623 s):
**drive 16/18 walk 6/6** (walk 26 s in browser). Steps 6 (the mutter) and 14 (Dave lent the inventory) red, both on
body state: Tolla `fends` (she shivers — the bar is cold, and her costume removes the kind's jumper) and Dave's
intention is *goes to bed* (critical) — bartenders come on shift exhausted. B2: every other step failed on its own
mark. Staging aid `stageClockAt` (harness) rewrites the world-down clock row + restart, so 1 Ingot needs no 210-day walk;
steps 13–14 run before the date warp.

Defects the drive found, fixed: a regular stepping out and back was not greeted again (departure announced before
the body moved — kernel, pre-existing) `a89b3fba8f`; *Dakk brund.* was said to one listener, approved to the room
(`aloud: true`) `99d07f1e83`; `restocks` pressed whenever any par line was short (always, in a fresh world) so Tolla
never idled or kept First Cut — now pressing only while a line can still be ordered, and `observes` critical on the day
`b4b27d6ee3`; the PM could not name the soul committee by its leaf `b4bf5b3fe9`; First Cut kept twice on two
simultaneous beats `7d5ba2c8cb`; the roll call's status for a covering proprietor and a dismissed hand `f4f521f544`.
`lint:wire-content` 139 → 141 (the drive names the bar's cast; test-only).

Found, not fixed (to the owner): exhausted bartenders (organism sleep × off-stage roster time); the cold bar; *"Your
chronicle is just beginning."* only shows with no deeds; automod counts dialogue-wheel choices as speech; a dismissed
hand still stands at the station and her house card re-deals every tick; a focused `look` in the dark shows the board;
sunset time at 07:25. Soak drive written, not run.
