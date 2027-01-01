# Culture — a people as a set of claims, given once

A **culture** is what a people learned together from living under shared
conditions. In the game it belongs to a person by **upbringing**, set once
when the person is made. It gives three things — a suggested **name**, a
native **language** and a **starting seed** that fades — with what they ate
as a child beside it, and after that it touches nothing. ⛔ **It never has a degree**: nothing measures how much of
a culture anyone has, and nothing shows, ranks or gates by culture (the
no-degree rule, `lint:no-degree`).

At alpha there are two: **Terminus**, the city every player is raised in,
and **Ninefold Hold**, Tolla Ninthall's people. A second culture is rows in
a pack and no code. Languages, scripts and speech in a language are
[language.md](./language.md); this doc is the culture row, its names, the
upbringing, holidays, the Ministry and the two gates.

Seeding slates: `docs/slates/world/culture-slate.md` (rulings 1–31) and
`docs/slates/engine/language-slate.md`.

## A culture is a row of keyed claims

`culture` is a **document kind** (`packages/content/platform/documents/kinds/people/culture.kind.yaml`:
`shipped: { dir: cultures }`, `catalogued` by `CultureCatalogue`
`load: per-path`, `titled: { field: name }`). It has no state, nothing acts
on it and no query links through it, so it is a document, not an `Idea`
(document-store.md § Idea or document). The value is
`lib/culture/Culture.ts`, built by the catalogue's `parse`
(`new Culture(data, path)`, no statics) — the same parse is the
installer's and a CMS save's validator, so a malformed row throws naming
the field.

The fields, all optional but `name`:

| field | what it claims |
|---|---|
| `name` | *Ninefold Hold* — what the upbringing line and a holiday's label print |
| `homeland` | the people's locality path (`/address/ninefold-hold`) |
| `conditions` | `biome`, `scarce: [...]`, `abundant: [...]`, `above: { biome, anthrome }` |
| `ethos` | `[{ pole, fiercely? }]` — the poles a people prizes |
| `seed` | `[{ disposition, valence, expresses }]` — the fading starting seed |
| `foodways` | `[{ food, expresses }]` — what a childhood there is fed on: each a material's path or a recipe's |
| `naming` | `pattern`, `halls`, `bank`, `tone`, `ekenames` |
| `language`, `script` | paths of the people's `language` and `script` rows |
| `holidays` | `[{ name, month, day, expresses }]` — days on the game calendar |
| `relations` | reserved (authored `[]`; nothing reads it) |

⭐ **Everything a culture shapes cites a claim by key** (`expresses:`): a
seed line, a holiday, every core word and set phrase of its language, its
script. `Culture.hasClaim(key)` answers for a key and every prefix of it:
`conditions.biome.<b>`, `conditions.scarce.<w>`, `conditions.abundant.<w>`,
`conditions.above.<w>`, `ethos.<pole>`, `seed.<disposition>`,
`naming.<field>`, `language`, `script`, `holidays.<name-hyphenated>`.
`lint:cultures` refuses a citation of a claim the row does not make. The
*what comes from this claim* index on a culture's wiki page is a deferred
seam over the same citations.

**Conditions are in the world's vocabulary** (ruling 22, plan G3): a
`scarce` or `abundant` entry is one of the settlement model's nineteen
needs, a material (a material row's leaf, family folder or tag — `stone` is
a tag on granite, limestone and slate), a biome or an anthrome; `biome`
and `above.biome` are biomes; `above.anthrome` an anthrome. Never a free
word. Until biome-normalization ships biome and anthrome rows, the gate
carries the anthromes (`dense-settlement`, `village`, `cropland`,
`rangeland`, `wildland`) and two biome words no row names yet
(`underground`, `alpine`) itself.

**The ethos's rules** (ruling 29), the gate's: one pole per axis (the five
axes and their poles — openness, authority, property, change, the arcane —
are listed in the gate, not the kernel); at most **three points**, a
`fiercely: true` pole counting two; an empty ethos passes; nothing is
conserved across cultures. At alpha the ethos only describes — nothing
reads it (the ethos suggesting defaults is a deferred seam).

`naming.tone`, `naming.ekenames` and `relations` are descriptive: shipped
for authors and the wiki, read by no code.

### Ninefold Hold, as shipped

`/culture/ninefold-hold/cultures/ninefold-hold`: `biome: underground`;
scarce `light, fuel, food-raw, housing, wood`; abundant `stone, ore,
metal`; above `{ biome: alpine, anthrome: rangeland }` (ruling 25 dropped
*time* and *safety*); ethos *fiercely traditional* and *proprietary*
(three points); seed `constancy` +30 (`expresses: conditions.abundant.stone`)
and `candor` +30 (`ethos.proprietary`) — the species rows' scale; naming
`{ given: bank, surname: halls }` over the nine halls (Firsthall …
Ninthall); the hold tongue, tally script, and **First Cut on 1 Ingot**
(`expresses: ethos.traditional`).

Its `foodways` are hard cheese (`conditions.above.alpine`), salt-cured meat,
mushrooms from the dark halls (`conditions.scarce.light`), flatbread, and
**brakk**, its beer (`conditions.scarce.fuel`: the malt is roasted on heat the
forges throw away, and gentian does the work of hops).

`/culture/terminus/cultures/terminus` is the cosmopolitan default: a name,
`homeland: /address/terminus`, the trade tongue, its bank, one condition
(`abundant: [transport]`, because it is a port) and fourteen `foodways` that all
cite it: a little from everywhere.
⚠ Market Street's placeholder `/world/eternal-city` zone is not Terminus
and nothing ties the two.

## Where the rows live — one folder per culture

The canonical cultures ship in the **`cultures` pack** (`root: /culture`, no
`src/`), **one folder per culture** (ruling 30): each folder holds the
culture row, its language, script and name bank, each in its kind's own
folder, so a folder is a people and `lint:folders`' one-family rule holds.

```
/culture/ninefold-hold/cultures/ninefold-hold
/culture/ninefold-hold/languages/hold-tongue
/culture/ninefold-hold/scripts/tally
/culture/ninefold-hold/name-banks/ninefold-hold
/culture/ninefold-hold/concepts/{hold-tongue,tally-script}   (help)
/culture/terminus/cultures/terminus
/culture/terminus/name-banks/terminus
/culture/concepts/{culture,languages}                          (help)
/address/ninefold-hold   (a Locality with nothing built in it — a bounty)
/address/terminus        (moved here from test-fixtures; its fixture children stay there)
```

⭐ **D13 — the installer recognizes a declared kind dir at a pack's content
root and ONE folder below it**, not at any depth
(content-packs.md § The contribution kinds). Deeper, a folder named like a
kind dir is a template folder (`world/terminus/ships/`,
`idea/cmd/system/conduct/`). `lint:folders` arm K refuses a template row
(a file stating `class:` or `extends:`) in a kind-named folder one level
down. ⚠ A local culture at `/world/<town>/culture/<people>/cultures/…`
would sit deeper than that, so the rule needs widening when the first one
ships.

**Who holds `/culture`.** The cultures pack's `requires.title` holds the
extent for the **Ministry of Culture** organization
(`/compact/executive/organization/culture`), stood up by the installer.
A local culture is the same kind at any path its author holds; only title
differs.

## Names come from a culture's tiered bank

⭐⭐ **Names follow culture, never species** (D2). There are no species
name banks any more, and no species row names a bank (`nameBanks:` and
`Personhood`'s suggester are deleted). `name-bank` is a document kind
(`kinds/people/name-bank.yaml`, `shipped: { dir: name-banks }`); the value
is `lib/culture/NameBank.ts`, served by `NameBankCatalogue`
(`CultureApi.nameBanks()`).

```yaml
culture: /culture/terminus/cultures/terminus
weights: { common: 80, uncommon: 17, rare: 3 }          # G14
given:   { common: [...], uncommon: [...], rare: [..., { name: Tolla, loan: a hold name }] }
surname: { common: [...], uncommon: [...], rare: [..., { name: Fourthhall, loan: a hold hall }] }
```

- Every bank names its `culture:`, and that culture names it back
  (`naming.bank`).
- A tier entry is a string, or `{ name, loan | homage: <reason> }` — an
  entry excused its culture's sounds, **rare tier only**.
- A draw is always *given + surname*: a tier picked by weight (an empty
  tier falls to the next; all empty suggests nothing), then a name.
  `suggest(realName?)` prefers a name sharing the account name's first
  letter (the shipped riff); `reroll()` drops it. Both take an optional
  seeded `draw` for tests.
- Terminus's bank is the nine old species banks folded and tiered by hand:
  the Tolkien names and species flavor words are gone (`lint:cultures`
  keeps a retired-names list out of every bank), and hold names enter only
  at rare, marked `loan` (never Ninthall). Ninefold's bank: given names
  that fit the hold tongue's sounds, surnames the nine halls.

**Readers** (and nothing else): `embody`'s name field — the bank of the
config's upbringing culture, from the start, no species needed
([char-gen.md](./char-gen.md)); and the guest login's surname — the same
bank's common tier (*Guest Mallow*; it degrades to *Guest* when the culture
or bank is unavailable). An `Extra` carries no proper name and nothing mints
an NPC name from a bank ([identity.md](./identity.md)).

## The upbringing — `raiseIn`

⭐ An upbringing is **one chronicle deed and two seeds, written by the
person's own `PersonaMixin.raiseIn(culturePath, localityPath)`** (D3). It
is the ONLY kernel read of a person's culture after name suggestion. In
order:

1. **every call, idempotent** — the culture's language becomes known
   (`LinguistMixin.addLanguage`; a common language is known already and is
   never listed). It runs at every mint because a `Cast` is re-minted at a
   restart and its languages are not otherwise restored.
2. **once, by the ledger** — `recordChronicleOnce('upbringing', { kind:
   'deed', when: 0, text: 'Raised in <culture.name>.', where: localityPath,
   tags: ['upbringing', 'culture:<path>'] })`. `when: 0` dates it before
   every other deed. The line prints the **culture's** name, never the
   place (G15: *Raised in Terminus.*, *Raised in Ninefold Hold.*); the
   place is recorded in `where`. See [chronicle.md](./chronicle.md).
3. **once, when no `archetype: 'culture'` claim exists** — the culture's
   `seed` into the trait ledger through `seedTraitClaims`, stamped
   `archetype: 'culture'`, light and fading beside the species seed
   ([trait.md](./trait.md)).
4. **once, when the palate has no childhood** — the `foodways` become what
   this person ate as a child (`Palate.seedChildhood(foods)`): how used they are
   to each dish and to the tastes and smells in it. A childhood holds fifty
   meals, shared among its foods, so a hold that eats five things makes people
   fond of them and a port that eats fourteen makes people broad. It fades by
   half in a game year. ⛔ The palate keeps the foods and never whose they were,
   and no line, command or gauge shows any of it.

Gate: `AnyOf(SelfOnly, FromModule(EmbodyController),
FromModule(EmbodyConfirmController))`, `@Final @Unshadowable`.

**Who calls it:**

- **Players** — `embody`'s commit, after the species temperament, with
  the config's `upbringing: { culture, locality }`
  (`config/char-gen.yaml`: Terminus at `/address/terminus` for everyone; no
  choice at alpha).
- **A `Cast` row** — `upbringing: { culture, locality }`, a `seed`-marked
  field whose phase-3 applier `CastMixin.seedUpbringing` calls the
  person's `raiseIn` at **every** mint (step 1 re-knows the language; the
  ledgers guard steps 2 and 3). The setter throws unless both halves are
  absolute paths.
- **Nobody else.** An `Extra` carries `raiseIn` and nothing calls it — a
  role has no history (F2). A construct is a `Cast` with no `upbringing:`.

⛔ There is no `getUpbringing()` and no `getCulture()` on any person: a
reader of a person's culture is exactly what the no-degree rule forbids.

## Holidays

A **holiday** is an entry on its culture's row (`{ name, month, day,
expresses }`), read as `lib/culture/Holiday.ts`. ⭐ **Everyone sees every
culture's holidays** (ruling 15) — knowing one confers and measures
nothing; the label names the people (`label()` → *First Cut (Ninefold
Hold)*).

- **Game days** (G13): a holiday falls on its month-day every game year.
  `isOn(nowS, calendar)` is today; `nextAfter(nowS, calendar)` is the next
  fall, never today (on the day it is 360 off). The constructor checks
  the month (exact case — `Ingot`, never `ingot`) and day against
  `DefaultCalendar`, so a holiday on a month the calendar lacks is refused
  at install with the month list.
- **The holiday index** (D-P36). `CultureCatalogue` keeps game day of the
  year → holidays, built from ONE read of the kind on first use (never a
  boot list) and dropped only by `forget` — the go-live of a culture row
  written or installed. `holidays()` and `nextHoliday(nowS)` → `{ today,
  next, inDays }` are one lookup, never a walk over cultures. `next` is a
  list: two holidays on one day print a line each.
- ⛔ **P29's fence**: only a culture under `/culture/` or under a
  **published** `/world/…` extent is shown — never `/home` or `/studio`,
  which the index never holds. Publication is asked at the READ, never at
  the build, so a place taken offline drops its people's holidays and one
  published later adds them, without a rebuild.

**Readers:** `calendar` prints *Today is First Cut (Ninefold Hold).* or
*Next holiday: First Cut (Ninefold Hold), 1 Ingot, in 17 days.*
([calendar.md](./calendar.md)); and the **`observes` brain** keeps one
([behavior.md](./behavior.md)): on the day, its host on shift, its prop
not standing on its fixture, it clones the prop onto the fixture and runs
its steps (`{ free }` a described act; `{ say, language? }` speech in a
language). After the shift or the day it takes the prop down — her lamp,
wherever she is, saying `endLine` only where she stands by it (a lamp a
guest has carried off is left with the guest). ⭐ The day is kept ONCE: the
host remembers the year it kept it (process memory), so a lamp walked off
with is not set out again — a restart on the day re-lights it at most
once. It reads the culture only by the path its
config names (the holiday's culture, never the host's).

A polity's own holidays are a deferred second source beside
`CultureCatalogue.holidays`.

## The Ministry of Culture

`compact/offices/minister-of-culture.yaml` (`branch: executive`, `origin:
established`, `appointedBy: prime-minister`, `createdBy: offices-act/S.12`)
and the organization `compact/executive/organization/culture.yaml`
(*the Ministry of Culture*, appointing authority the office) — on the
Ministry of Engineering's pattern. Vacant at alpha: `office` lists it
*vacant · duties with the Prime Minister*, and the PM holds its pen.

- **`/culture`** is titled to the Ministry organization (the cultures
  pack's claim), so the PM writes the canonical cultures while the seat is
  vacant.
- **The soul committee** (`/compact/committees/soul`) is held by the
  Minister of Culture's office — the Ministry's deputy committee (Offices
  Act 2.7, S.12, now *built*). `/expression` stays titled to the soul
  group, so the Minister holds its pen through the group. ⚠ A group-held
  path admits only members: the PM does not write `/expression` directly
  (before or after this build) — the holder's pen adds members.

See [governance.md](./governance.md).

## The gates

- **`lint:cultures`** (`scripts/check-cultures.ts`) — every culture,
  language, script and name bank any pack ships, read through its own
  value class: shape; conditions in the world's vocabulary; every
  `expresses:` names a claim its culture makes, every `foodways` food is a
  shipped material or recipe, every word and phrase of a
  culture's language cites one, every cross-path names a shipped row;
  phonology (`Language.fits`, unless `loan`/`homage`); the ethos's rules;
  unique language handles; banks (names a culture, that culture names it
  back, tiers and marks, the naming pattern — a half drawn from a list,
  like Ninefold's `halls`, is checked against the list — the sounds, and no
  retired name); every row's `markScript` names a shipped script.
  `--fixture <content dir>` runs it over a fixture tree. The gate carries
  its own lists (needs, ethos axes, anthromes, the extra biomes, the
  retired names) and reads materials and biomes from the shipped rows.
- **`lint:no-degree`** (`scripts/check-no-degree.ts`) — a census of the
  readers of a person's culture: (a) calls of `CultureApi.cultures()`,
  (b) readers of the `upbringing` key or a `culture:` tag, (c) a member
  named `*[Cc]ulture*`/`*[Uu]pbringing*` on a class or mixin under
  `lib/{character,creature,npc,trait,belief}`. Comments are stripped
  first. Each `(file, arm)` with sites is allowlisted in the gate with its
  count and its reader from a **closed** set — `enroll`, `raiseIn`,
  `seedUpbringing`, `calendar`, `observes`, `guest-name`. An unlisted
  site, a risen count and a fallen (stale) count all fail.

See [lint-family.md](../lint-family.md).

## Pitfalls

- ⚠ **A kind dir two folders down is a template folder**, not documents
  (D13). Put a culture's rows at `content/<people>/<kind>/`.
- ⚠ **A snapshot that cites a deleted `language` row throws on restore**
  (an authored citation, P3): dropping a language from content needs a
  reset. The deploy of this build takes a content reset anyway (`content`
  and `documents` are `keep`; no read-back of the old species-bank shape).
- ⚠ A local DB that once installed test-fixtures has `/address/terminus`
  stamped to test-fixtures: `reset:db`.
- ⚠ `addLanguage` never lists a common language, so `languages` stays
  empty on every Terminus-raised person; don't test for the trade tongue
  in the list — ask `knowsLanguage`.
- ⚠ An observance's opening line must be a `free` step: `say` has no
  lead-in. And the roster tick may move an off-shift NPC out before a
  later beat, so how an `observes` prop leaves at shift's end is settled by
  the bar's cast build (W8).
- ⛔ Don't add a culture reader to make a feature easy. A new reader is a
  new way to treat people by where they come from; `lint:no-degree`
  refuses it, and the answer is almost always to read the creation-time
  default where it was given.

## Deferred seams

| deferred | attach point |
|---|---|
| choosing an upbringing at enroll | the config's `upbringing` becomes a draft field |
| the ethos suggesting defaults; practices as acts | `Culture.hasClaim` |
| the *what comes from this claim* index | the `expresses:` citations `lint:cultures` walks |
| a polity's own holidays | a second source beside `CultureCatalogue.holidays` |
| biome and anthrome rows | `lint:cultures`' vocabulary arm |
| Gullwater, the Fellmarch, Harrowdown | rows in a pack, no code |
| local cultures deeper than one folder | the installer's kind-dir rule (D13) |

## History

Shipped by the culture-language build (`build/culture-language`,
2026-12-23): culture, language and script as document kinds (W1), names
from a culture's tiered bank with the nine species banks deleted (W2), the
upbringing and `lint:no-degree` (W3), holidays on the game calendar and the
`observes` brain (W6), the Ministry of Culture (W7). MR !923 (its plan and
requirements retired at the merge; deferred seams live in the culture,
language and Dave's Bar slates).
