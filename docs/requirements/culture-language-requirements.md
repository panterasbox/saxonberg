# Culture and language — requirements

**Kind:** feature
**Leads from:** content (Ninefold Hold and the bar's five bartenders are the first consumers; the kernel gains the
culture and language substrate they need)

**Scope estimate:** about 8 waves · 18 blocking-drive steps · packs touched: platform, species-and-names,
panterasbox-lounge, compact-law (office rows), expression, wiki-starter, and a new cultures pack · one shared mechanism
changes (where an enrolling player's suggested name comes from), so the plan censuses every reader of name banks.

A culture is what a people learned together from living under shared conditions. In the game it belongs to a person by
upbringing, set once when the person is made. It gives a name, a native language and a starting disposition that fades,
and after that it touches nothing. It never has a degree: nothing measures how much of a culture anyone has. A
language here is texture: a people's sound, loanwords in the shared trade tongue, the sense of being outside a
conversation, and marks you can or cannot read. Knowing one is yes or no, and nothing teaches one at alpha.

This build makes that real for one people, **Ninefold Hold**, and for Terminus, the city every alpha player is raised in. It also
restarts Dave's Bar's cast as the five bartenders the bar slate designed, with Tolla Ninthall of Ninefold at their head,
and seats the Ministry of Culture that keeps the canonical list.

Seeding slates: [culture-slate](../slates/world/culture-slate.md) (rulings at requirements 1–25),
[language-slate](../slates/engine/language-slate.md) § What languages are for,
[daves-bar-slate](../slates/world/daves-bar-slate.md) § The bartenders, detailed (§ 1–5, § 7–8). The reuse ledger for the
plan is in the culture slate (§ Reuse ledger for the plan).

## What already exists

- **Names come from species.** At `embody` a player picks species, sex, name and pronouns; the name is suggested from
  the species' name banks (`common`, `dwarvish`, `elvish`, … in species-and-names, about twenty names each, the
  `dwarvish` one carrying Tolkien names). Nothing about culture is chosen or recorded.
- **Trait seeds come from the body only.** A species seeds its temperament once; a Cast row authors its own
  dispositions on top. The trait doc already says culture is "culture's to seed (in design)".
- **The chronicle** (`chronicle [subject]`) shows a bio, a *Prologue* (claims) and *Deeds*. A player's is private by
  default; a Cast NPC's is public. Nothing records an upbringing.
- **Reading** (`read`) already splits perceiving marks from decoding them: embossed marks are read by touch in the dark,
  and a script other than the common one is refused with *"The marks on … are writing of some kind, but not in any
  script you know."* Only one shipped row (a braille slate) uses another script.
- **Speech** (`say`, `--to`, `'`) carries no language. The messaging doc names a language filter as an intended shadow.
- **The calendar** (`calendar`) shows now, sunrise or sunset, opening hours and your own entries. Nothing declares a
  game-calendar holiday; the 360-day year has twelve named months (Arienle … Ingot … Blayhrr).
- **Offices.** `office` lists fifteen Compact offices. Offices Act S.12 (the Minister of Culture) is in the law pack,
  marked *uncodified*; `/expression` is held by the soul committee, itself held by the Prime Minister.
- **Dave's Bar** ships Dave and four bartenders: Mara (dwarf), Remy (tiefling), Sloane (attuned-born), Augie (orc), with
  a four-person roster, a 24/7 house, a derived help-wanted sign, and Dave covering the head bartender's seat whenever no
  holder is on shift. Mara has a regard-gated talk tree.
- **The Ninefold Hold lore page** ships in wiki-starter.
- **In flight:** build-4 (sanitation) edits the lounge's rows and adds staff washing up; build-1 (forums) changes how
  `say`, `dm` and `emote` text is converted. Neither renames staff or adds language.

Therefore genuinely new here is: the culture as a row of keyed claims with its content validated against them; a
language as a culture's sound (phonology, a small lexicon) with knowing as yes or no; an upbringing on every person;
names drawn by culture, not species; speech in a language (`say --in`) heard as words by those who know it and as
*something in the hold tongue* by those who don't; a tally script on a carved board; holidays on the game calendar;
the Ministry of Culture as a seated office; and the bar's cast restart with its new roster.

## Goals

- **A person has an upbringing**: a culture and the place they were raised. It is set once when the person is made,
  shown in their chronicle, and gives their name, native language and a fading starting seed. Every alpha player is
  raised in Terminus.
- **Names follow culture, never species.** A new player's suggested name comes from Terminus's names, whatever their
  species. A Ninefold person's name follows Ninefold's pattern (a personal name and the hall the family cut).
- **Ninefold Hold exists as a culture, and its homeland as a place on the map** with nothing built in it (a bounty): its
  conditions, ethos, seed, naming (pattern, tiered bank, ekename customs),
  its language (the hold tongue) and script (tally script), and First Cut, every piece citing the claim it expresses.
- **A language is heard as texture.** Someone who doesn't know a language knows it is being spoken; a few set phrases
  the whole city knows are heard as words; marks in an unknown script stay marks.
- **Anyone may speak a language they know** with `say --in`.
- **Holidays are on everyone's calendar.** First Cut falls on 1 Ingot, and Tolla marks it at the bar.
- **Dave's Bar has its new cast**: Tolla Ninthall, Jory Merrow, Ambrose Ennick, Wren Harrowtide and Bev Castellane, on
  the six-seat roster, with Dave covering only a rostered slot whose holder is absent.
- **The Ministry of Culture is an office** with a vacant seat, holding the canonical cultures and `/expression`, the
  soul committee as its deputy.
- **Authors get the culture toolkit**: a culture row whose conditions are written in the world's own vocabulary (needs,
  materials, biomes, anthromes), and validation that refuses a condition outside it, or a name or word that breaks the
  culture's own rules.

## Non-goals

- **Learning a language, fluency or any competence in one** → nowhere at alpha, deliberately (language-slate § What
  languages are for, 3). Revisit if a design that makes sense is found.
- **Secrets only some can follow, translation as work** → language-slate § What languages are for, 5.
- **`--in` on `whisper`, `shout`, `dm` and channels** → language-slate; `say` proves it first.
- **Gullwater, the Fellmarch and Harrowdown as cultures** (rows, banks, pages) → culture-slate (ruling 12). Their
  bartenders' names are authored as they stand.
- **Choosing an upbringing at enroll, and identity claims to a culture** → culture-slate, for beta, when a player can be
  raised elsewhere.
- **Practices other than holidays** (the hold greeting as an emote, the guest lamp, the witnessed count) → wiki only
  (ruling 10); culture-slate keeps them.
- **The ethos suggesting defaults** → culture-slate (ruling 8); at alpha it only describes.
- **Founding cultures (players or local content beyond the toolkit), community cultures** → culture-slate.
- **The "what comes from this claim" index on a culture's wiki page** → culture-slate § A culture is a set of claims, 4.
- **Routines, the bar's practice, staging, Dave on call, the house noticing help** (bar slate § 6, § 9–11) →
  npc-behavior-slate § Routines (ruling 19).
- **Full profiles for Jory, Ambrose, Wren and Bev** → daves-bar-slate § The bartenders, detailed (ruling 20).
- **A missing finger as anatomy** → nowhere for now; Tolla's lives in her description and story.
- **Forgetting a language** → nowhere, deliberately.

## Placement

- **Kernel:** a culture, a language and a script as kinds of row; a person's upbringing and the languages they know; a
  holiday on the game calendar; speech in a language; marks in a script; names drawn by culture. A private copy of the
  game wants all of it: its own peoples are the first thing a world author writes, and nothing here is about our show.
- **A new pack, `cultures`:** the Terminus culture and its bank, and Ninefold Hold with the hold
  tongue, tally script, First Cut and its homeland locality (nothing built in it). Canonical cultures sit under one extent the Ministry of Culture holds; a local
  culture sits in its own content's extent, held by whoever holds that content.
- **species-and-names:** loses its species-named banks and the species' bank links.
- **panterasbox-lounge:** the five bartenders, the roster, the tally board, Tolla's things and clothes.
- **platform / compact-law:** the Minister of Culture's office row and the Ministry's organization; the soul committee
  held by that office.
- **A second culture needs no code:** Gullwater, when it comes, is rows in a pack.

## Collisions

- **Dave's Bar and its staff.** Mara, Remy, Sloane and Augie are retired outright (no history kept, pre-alpha) and
  everything that names them — their rows, the business roster, talk trees, the bar's wiki pages, drives — is rewritten
  for the new cast. ⚠ build-4's sanitation build edits the same lounge rows and adds staff washing up; this build merges
  after it and takes the lounge as sanitation leaves it.
- **The species name banks.** Every species row loses its bank link; any Extra or minted NPC that was named from a
  species bank is named from Terminus's names. Authored NPC names (Market Street, Saxonberg) are untouched.
- **`embody`.** The name hint and *pick a species first* change: names no longer wait for a species.
- **`say`.** build-1's forums build changes how speech text is converted; `--in` sits beside `--to` on the same view.
  Whichever merges second takes the other's view.
- **The soul committee.** Its holder moves from the Prime Minister to the Minister of Culture's office; with the seat
  vacant, the PM still acts, so nobody's access changes today.
- **The calendar.** Bare `calendar` gains a holiday line.
- **Dave's cover.** Today he holds the clipboard 14–6 every day; after this build only when the rostered holder is
  missing.
- **The Ninefold Hold lore page** says the hold tongue is learned by listening, common words first; that is struck
  (language-slate § What languages are for). Its hold-tongue paragraph is rewritten as texture: the city knows the
  tongue by sound and a few set phrases, and nobody learns it at alpha. Its conditions follow ruling 25 (no *time*, no
  *safety*).

## The surface

### The command sheet

| command | change | syntax |
|---|---|---|
| `say` | **new option** `--in <language>` (`-i`) | `say [--to <someone>] [--in <language>] <message>` |
| `chronicle` | unchanged syntax; the upbringing is a new deed line | `chronicle [subject…]` |
| `calendar` | unchanged syntax; bare `calendar` shows the next holiday, or today's | `calendar [--as <path>]` |
| `office` | unchanged; the list gains the Minister of Culture | `office [list] [--in <body>]` |
| `embody` | unchanged syntax; the name hint changes and the name no longer waits for a species | `embody name <value>` · `embody name reroll` |
| `read` | unchanged syntax; a known-but-unread script is named | `read <target>` |
| `help` | new topics: `help languages`, `help hold tongue`, `help tally script`, `help culture` | |

- `<language>` is a language's handle: `trade` (the trade tongue) and `hold` (the hold tongue) at alpha. `say --in
  trade` is the same as plain `say`.
- No new verb. The noun a person recognizes is the language (*the hold tongue*); the option hangs on the speech verb.

### How a person gets it

- **`say --in`**: innate, on every person who can speak. It works anywhere `say` works, for any language the speaker
  knows. Someone who knows only the trade tongue is refused.
- **Knowing a language**: from your upbringing, plus the trade tongue for everyone. Nothing adds one at alpha.
- **Knowing a script**: from your upbringing's language (Ninefold-raised people read tally script); everyone reads the
  common letters.
- **The calendar's holidays**: on everyone's `calendar`, no app or seat needed.
- **The Minister of Culture's pen**: the office; while it is vacant, the Prime Minister's.

### The transcript

**Enroll (a new player, species dwarf):**

```
> embody species dwarf
  … (the shipped species lines)
> embody name reroll
```
The name field's hint, before and after picking a species, reads:
```
Suggested from your account name and Terminus's names.
```
(was *"Suggested from your account name and the species' name banks."*; the *"Pick a species first — names come from
its name banks."* hint is retired: a name is suggested from the start.) Suggestions are city names, mostly common, now
and then uncommon, rarely a hold name (*Tolla*, *Brennik*), and never depend on the species.

**Your own chronicle, after embodying:**
```
> chronicle
Your chronicle is just beginning.

Deeds
  • Raised in Terminus.
```

**Tolla's chronicle (a Cast chronicle is public):**
```
> chronicle tolla
Tolla Ninthall
  … her bio …

Prologue
  • Counts the stock herself, on paper first.
  • Has tended bar longer than Dave has been alive.

Deeds
  • Raised in Ninefold Hold.
```
Bev's reads *"Raised in Terminus."*; Jory, Ambrose and Wren's carry no upbringing line (their cultures are not built).

**At the bar, a weekday morning** (the shipped roll-call shape, the new names):
```
> look
  … the bar …
── Here: Tolla Ninthall, behind the bar.
A notice here: HELP WANTED — bartender, 1 zorkmid a game-hour; no prerequisite.
```

**Tolla in the hold tongue.** At the clipboard she mutters; you don't know the hold tongue:
```
Tolla Ninthall mutters something in the hold tongue.
```
A set phrase the whole city knows by sound is heard as words. Her greeting, when she sets a coaster in front of a
regular:
```
Tolla Ninthall says in the hold tongue, "Dakk brund."
```
And her toast, on First Cut:
```
Tolla Ninthall raises her glass and says in the hold tongue, "Gromm tarn."
```
(*Dakk brund*: "true face", the hold's *the sound is good*. *Gromm tarn*: "stone keeps". ⚠ *tarn* (keeps) is a new core
word proposed here; it fits the hold tongue's sounds.)

Everything a customer needs from her (prices, orders, refusals) stays in the trade tongue.

**Speaking a language you don't know:**
```
> say --in hold Where is the ale?
You don't speak the hold tongue.
```
```
> say --in klingon Hello
There's no language called "klingon". Languages: the trade tongue (trade), the hold tongue (hold).
```
```
> say --in trade Hello
You say, "Hello"
```

**Someone who knows the hold tongue speaks it** (at alpha only Tolla, or a character a wizard has staged):
```
(the speaker)  You say in the hold tongue, "Dakkir ul brund."
(a knower)     Tolla Ninthall says in the hold tongue, "Dakkir ul brund."
(everyone else) Tolla Ninthall says something in the hold tongue.
```
With `--to`: *"You say to Bev in the hold tongue, "…""*, *"Tolla Ninthall says to Bev in the hold tongue, "…""*, and for
those who don't know it, *"Tolla Ninthall says something to Bev in the hold tongue."*

**The tally board, behind the bar:**
```
> look tally
A board of dark slate hung behind the bar, cut with rows of short notches and strokes.
> read tally
The marks on the tally board are carved tally script, which you can't read.
```
The board is embossed, so in the dark `read tally` gives the same line (read by touch). A reader of tally script and the
hold tongue sees: *"The tally board reads: The count is true."* (no player at alpha).
A script the reader cannot even name keeps the shipped line: *"The marks on … are writing of some kind, but not in any
script you know."* Tally script is named because the city knows of it, as it knows the hold tongue by sound.

**The calendar:**
```
> calendar
Now: 09:12, Threeday the 14th of Brendarn.
  Sunrise in …   (the shipped lines)
  Dave's Bar is open around the clock.
  Next holiday: First Cut (Ninefold Hold), 1 Ingot, in 17 days.
  Nothing on your calendar.
```
On the day:
```
  Today is First Cut (Ninefold Hold).
```

**First Cut at the bar**, during Tolla's shift:
```
Tolla Ninthall lights a lamp and sets it on the back bar.
Tolla Ninthall reads a count aloud in the hold tongue.
Tolla Ninthall raises her glass and says in the hold tongue, "Gromm tarn."
```
The lamp stays lit on the back bar for the rest of her shift (`look lamp`: *"A small tallow lamp, burning on the back
bar."*). Asked why, a stranger gets nothing; her trusted regulars get the hold's new year (her talk tree).

**Offices:**
```
> office
Government offices:
  …
  Minister of Culture [executive/established] — vacant · duties with the Prime Minister
  …
```

**Talking to Tolla** (her talk tree replaces Mara's; regard decides how far she opens):

| asked | she answers |
|---|---|
| opening, a stranger | *"What'll it be."* |
| opening, a regular (regard ≥ 20) | *"Your usual?"* |
| looking for work, Dave on shift | *"Dave handles that. Hang on."* (and calls him out, as shipped) |
| looking for work, Dave away | *"Dave's gone home. He's in from noon."* |
| an order | *"Coming right up. Anything else?"* |
| the bar | *"It runs because someone counts. Anything else?"* |
| your hand? — a stranger | *"Hall work."* |
| your hand? — a regular | *"Before you cut new rock, someone sounds the face. Someone didn't."* |
| your hand? — trusted | the friend, the false count, the elders, why she left (four lines, drafted at plan from § 7) |
| your hand? — inner circle | what became of him (left open as a hook) |
| a free one? | *"I don't comp. Not even myself."* |
| done | *"Take care."* |

The four bartenders besides her keep a short tree each (opening, order, done), their own words (below).

### What others see

- The room sees *"X says something in the hold tongue."* or the words, by whether each listener knows it (above).
- The roll call shows the bartender on shift by name (*"Jory Merrow, behind the bar"*).
- On First Cut the room sees the lamp lit and the count read.
- Nothing shows anyone's culture. A viewer learns it only from what a person says or what their chronicle shows.

### Names

| name | where it's read |
|---|---|
| **Ninefold Hold** | Tolla's chronicle, the calendar's holiday, wiki, help |
| **Terminus** | the alpha upbringing line and the culture; Market Street's placeholder *Eternal City* zone is not Terminus and never says it is |
| **the trade tongue** (handle `trade`) | `say --in`, help |
| **the hold tongue** (handle `hold`) | speech lines, `say --in`, help |
| **tally script** | the board, help |
| **First Cut (Ninefold Hold)** | the calendar |
| **Minister of Culture**, **Ministry of Culture** | `office`, law |
| **Tolla Ninthall · Jory Merrow · Ambrose Ennick · Wren Harrowtide · Bev Castellane** | the bar |
| **the tally board** | the bar |

### Defaults and settings

- Every person knows the trade tongue; speech is in it unless `--in` says otherwise.
- An alpha player's upbringing is Terminus, with no choice.
- Name suggestions: Terminus's tiers, weighted mostly common, some uncommon, a few rare.
- No new settings.

### Costs and who may

- `say --in`: free; anyone, for a language they know.
- Editing Ninefold Hold, the Terminus culture or `/expression`: the Ministry of Culture (the PM while it is vacant).
- A local culture: whoever holds the content it belongs to.

### What happens on its own

- **An upbringing is recorded** when a person is made: an enrolling player (*Terminus*), a Cast row naming one (Tolla:
  Ninefold; Bev: Terminus). Fires on: a player confirming `embody`; a Cast NPC's first creation. Never again.
- **A culture's seed is applied** at the same moment, beside the species seed, and fades like all evidence.
- **First Cut arrives** on 1 Ingot each game year: everyone's calendar shows it, and if Tolla is on shift (or when her
  shift starts that day) she lights the lamp, reads the count and gives the toast. Fires on: the day turning to 1
  Ingot while she is on shift; her shift starting on 1 Ingot.
- **Tolla mutters in the hold tongue** at the clipboard, now and then, through the behavior she already has (her idle
  and chatter lines move to her row).
- **The roster** puts each bartender behind the bar on their shift and takes them off it, as shipped.
- **Dave covers** a rostered slot only when its holder is absent; on the head bartender's days off nobody does the
  inventory (it waits).

### The law's notes

- **Offices Act S.12** (the Minister of Culture keeps the canonical list and the shared vocabulary of expression;
  describes, never prescribes): built here — the office row, the Ministry, its title over the canonical cultures and
  `/expression`. Its *uncodified* note is cleared.
- **Offices Act 2.7** (each office heads a committee; the minister appoints deputies): the soul committee becomes the
  Ministry's deputy committee here.
- **The no-degree rule** (culture-slate) has no law text; it is enforced as a code gate (the author's surface).

### Who carries it

| state | player | Cast | Extra | animal | construct |
|---|---|---|---|---|---|
| upbringing | yes (Terminus) | yes, when its row names one (Tolla, Bev) | no: a role has no history | no: an animal has no culture | no |
| languages known | yes | yes | yes (the trade tongue) | no: animals don't speak | as authored (Stew speaks the trade tongue) |
| culture seed | yes | yes | no | no | no |

### The author's surface

- **A culture row** carries its claims: `conditions` (scarce, abundant, above — each one of the settlement model's
  nineteen needs, a material, a biome or an anthrome, never a free word), a `homeland` (a locality), `ethos` (two or three poles, any
  *fiercely*), `seed`, `naming` (pattern, tiered bank, tone, ekename customs), `language`, `script`, `holidays` (name,
  month, day), `relations`. Every part is optional except a name.
- **A language row**: its sounds (consonants, vowels, syllable shapes, openings, stress), its core words, its set
  phrases (shown as words to everyone), its handle and display name.
- **A Cast row** names its `upbringing:` (a culture and the locality it was raised in) and may name `languages:` beyond
  it.
- **A content row a culture shapes** (a bank name, a core word, a garment, a food, a holiday) carries `culture:` and
  `expresses:` naming the claim it expresses.
- **Validation**, at build time, refuses with the offending entry named: a condition that is not a need, material, biome
  or anthrome; a cited claim the culture doesn't have; a bank
  name or core word that breaks the language's sounds (unless marked `homage` or `loan` with a reason, rare tier only); a
  bank name that breaks the naming pattern (a Ninefold surname that is not one of its halls); a seed with no citation; an ethos with both poles of one axis, or over three points (a fierce pole counts two).
  A material that doesn't come from the homeland and isn't marked `imported` is reported, not refused.
- **The no-degree gate:** no kernel code may read a person's culture beyond the creation-time defaults (name, native
  language, starting seed).

### The examples it ships

| consumer | the story it tells | lens |
|---|---|---|
| **Ninefold Hold** | a people whose scarcities (light, farmland, space, timber) explain their script, food, dress and seed | 1: derivable from conditions |
| **the Terminus culture** | the cosmopolitan default: names from everywhere, one tiered bank at alpha; its map not yet built | 3a: the city the player comes from |
| **the hold tongue** | a language as texture: sounds, a few hundred core words for names and loanwords, two set phrases | 1, 2: consistent, no learning curve |
| **tally script on the tally board** | marks the city knows of and can't read; read by touch | 3a |
| **First Cut** | a holiday that shows on every calendar and that one person behind a bar keeps | 3b: the city keeps every people's days |
| **Tolla Ninthall** | a person whose upbringing gave her a name, a tongue and a stubborn candor, and whose story is hers, not her culture's | 3a, 4 |
| **Bev Castellane** | a city-raised person, like every player | 3a |

### The screen

None (no client change beyond text lines).

## Surface decisions

The owner's rulings 1–21 are in the culture slate (§ Rulings at requirements) and the language slate (§ What languages
are for). Those the surface turns on:

- **Languages are texture; knowing is yes or no; no learning at alpha.** The owner: *"if the game could teach people
  spanish, it would"*; measuring it *"would be like measuring someone's creative writing skill."*
- **Overhearing is a description, except set phrases** (ruling 5).
- **`say --in` ships now** (ruling 6), though no alpha player knows a second language: speaking is innate, and Tolla uses
  the same option.
- **Names follow culture** (ruling 9); **Terminus has its own tiered bank** (rulings 13, 31).
- **The upbringing shows in the chronicle** as *"Raised in Terminus."* (ruling 11).
- **First Cut, 1 Ingot, everyone's calendar, Tolla's lamp** (rulings 14, 15, 17).
- **The Minister's seat is vacant; the PM acts** (ruling 18).
- **The cast restart includes the roster** (ruling 16); routines do not (ruling 19).

Drafted here for the owner's read (product the slates did not word):
- the transcript lines above (the hint, the refusals, the board, the calendar, the First Cut lines, Tolla's tree);
- the two set phrases and the new word *tarn*;
- the roster mapping and the minimal profiles below.

### The roster (bar slate § 1, the new names)

| bartender | shifts | home | days off | inventory |
|---|---|---|---|---|
| **Tolla Ninthall** | open Mon–Fri | open | Sat–Sun | holds the clipboard Mon–Fri |
| **Ambrose Ennick** | swing Tue–Sat | swing | Sun–Mon | |
| **Wren Harrowtide** | close, Sun–Thu nights | close | Fri–Sat nights | |
| **Bev Castellane** | open Sat–Sun, plus the Friday double swing | weekend open | Mon–Thu | holds the clipboard on her weekend opens |
| **Jory Merrow** | swing Sun–Mon, close Fri–Sat nights | floater | Tue–Thu | |
| **the sixth seat** | open: the help-wanted sign | | | |

⚠ The bar slate gave the weekend open and the Friday double to the old weekend bartender; Bev is *"the weekend pro …
who has other weekday obligations"*. The Friday double swing (14–22) is drafted as hers; if her weekday job rules out a
Friday afternoon, it moves to Jory.

### Minimal profiles (ruling 20)

| bartender | species, age | traits (over the species seed) | prologue | short tree |
|---|---|---|---|---|
| **Tolla Ninthall** | dwarf, 150 | the full table in daves-bar-slate § 7 | *"Counts the stock herself, on paper first."* · *"Has tended bar longer than Dave has been alive."* | above |
| **Jory Merrow** | catfolk, 22 | Fickle, Gregarious | *"Grew up on the boats at Gullwater, where everyone has a deal going."* | *"What're we having?"* · *"On its way."* · *"Don't be a stranger."* |
| **Ambrose Ennick** | troll, 70 | Candid, Patient | *"Spent long seasons alone with a flock in the high country, reading."* | *"Evening. What'll you have?"* · *"Here you are."* · *"Mind how you go."* |
| **Wren Harrowtide** | attuned-born, 31 | Shy, Compassionate | *"Works the nights, when the city goes quiet."* | *"Hey. What can I get you?"* · *"There you go."* · *"Get home safe."* |
| **Bev Castellane** | human, 41 | Diligent, Gregarious | *"Twenty years behind bars; the weekends are hers."* | *"Morning, love. What'll it be?"* · *"Coming up."* · *"See you next weekend."* |

Tolla carries her things and wears her clothes from daves-bar-slate § 8 (the clipboard of tally sheets and a pencil,
the key ring, a bar towel, a purse of coin, her grandmother's iron braid ring; a dark wool waistcoat, linen shirt,
leather apron and hold boots). The other four keep a plain work outfit each and carry nothing yet.

## Lens pass

- **1 Pedagogy.** A culture is derivable: Ninefold's script, food, dress and seed follow from its scarcities, and every
  piece cites the claim it expresses, so a reader can work backwards. Language deliberately teaches nothing, because a
  fake tongue with a real tongue's learning curve would teach nonsense; that is the honest answer to lens 1, not a gap.
- **2 Creative expression.** The ordinary case is rows: a second culture, a second language, a second holiday need no
  code. The bespoke case (a culture's ethos suggesting defaults, practices as real acts) has a clean seam left for it.
- **3a Immersion.** Market Street's placeholder zone never claims to be Terminus; nobody's culture is printed over their head; a language you don't know is
  heard as a language, not as nonsense words. **3b Participation:** the Ministry's pen and the local-culture extents
  are where the polity can do something we did not plan (a culture we never imagined, written by whoever holds a
  place). Gap: at alpha no player can be raised anywhere but the city, so participation is the authors', not the
  players'.
- **4 Values.** Culture never has a degree, and the engine never computes a person's culture from what they do; the
  no-degree gate holds it. The seed is an authored generalization about upbringing, never blood, and it fades.
- **5 Continuity.** A culture and a language are the same in every epoch; only their carriers change (carved tally,
  print, the aether). `say --in` answers the same on a phone channel later.
- **6 Economy.** Loanwords and imports carry a culture into the city's trade (*brakk*); no new money flow. Gap: work in
  translation waits for a way to come to know a language.
- **7 Governance.** The Ministry describes and never prescribes (Offices Act S.12), heads a committee, and its seat is
  vacant with the PM's pen; it judges no person.

## The drive

### Blocking drive

| # | step | pace | how |
|---|---|---|---|
| 1 | A new player runs `embody`; the name hint reads *"Suggested from your account name and Terminus's names."* before and after picking a species; five rerolls as a dwarf and five as a catfolk all come from the city's bank | instant | player |
| 2 | They confirm; `chronicle` shows *"Raised in Terminus."* under Deeds | instant | player |
| 3 | At the bar on a weekday morning, `look` shows *"Tolla Ninthall, behind the bar"* and the help-wanted sign | short | staged (clock) |
| 4 | `chronicle tolla` shows her prologue and *"Raised in Ninefold Hold."*; `chronicle bev` *"Raised in Terminus."*; `chronicle jory` no upbringing line | instant | player |
| 5 | `talk to tolla`: the stranger's opening and *"Hall work."*; staged regard as a regular gives the second layer | instant | player, then staged regard |
| 6 | Tolla mutters at the clipboard: the player sees *"Tolla Ninthall mutters something in the hold tongue."* | short | staged (trigger) |
| 7 | Tolla greets a regular: everyone sees *"Dakk brund."* as words | instant | staged regard |
| 8 | `say --in hold …` is refused (*"You don't speak the hold tongue."*); `say --in klingon …` lists the languages; `say --in trade Hello` is plain speech | instant | player |
| 9 | A staged knower and a player in one room: the knower says `--in hold`; the knower sees the words, the player *"… says something in the hold tongue."*; again with `--to` | instant | staged (a wizard grants the language) |
| 9b | The same knower `whisper`s and `shout`s `--in hold` (ruling 36): the knower sees *"You whisper to … in the hold tongue, "…""* and *"You shout in the hold tongue, "…""*; a second knower the words; the player *"… whispers something to you in the hold tongue."* and *"… shouts something in the hold tongue."* | instant | staged (a wizard grants the language) |
| 10 | `look tally` and `read tally`: the tally-script line; with the lights out, `read tally` gives the same line by touch; the room's `look` in the dark still works (light) | instant | player |
| 11 | `calendar` shows *"Next holiday: First Cut (Ninefold Hold), 1 Ingot, in … days."* | instant | player |
| 12 | The clock is staged to 1 Ingot, 07:00, Tolla on shift: the room sees the lamp lit, the count read and *"Gromm tarn."*; `calendar` reads *"Today is First Cut (Ninefold Hold)."*; `look lamp` | short | staged (clock) |
| 13 | The roster across a staged week: Mon 07:00 Tolla · Mon 15:00 Jory · Tue 15:00 Ambrose · Wed 23:00 Wren · Fri 15:00 Ambrose and Bev · Sat 07:00 Bev · Sat 23:00 Jory | short | staged (clock) |
| 14 | Tolla absent on a weekday open (staged): Dave covers the rail; on Saturday at 15:00 Dave is not doing the inventory | short | staged |
| 15 | `office` lists *"Minister of Culture … vacant · duties with the Prime Minister"*; the PM adds a player to the soul committee (`group add soul <player>`) and that player can `soul make` an emote; a player outside it cannot | instant | player (PM) |
| 16 | An author adds a Ninefold bank name with an *e* in it: validation refuses it, naming the entry; marked `homage` at the rare tier it passes. An author adds a free-word condition (`scarce: [quiet]`): refused, naming it | instant | staged (author) |
| 17 | No species-named bank exists; a guest's surname comes from Terminus's bank; the Market Street cast keep their authored names; an Extra still takes the article | instant | staged |
| 18 | **Restart** the world: the player's and Tolla's upbringing lines, the roster, and the lamp-free back bar after First Cut read back as before | short | player |

### Soak drive

| # | step | pace |
|---|---|---|
| S1 | The clock runs to 1 Ingot on its own; First Cut shows on the calendar and Tolla marks it on her shift | span |
| S2 | A full game week of shifts by the clock: every hour has its rostered bartender, the Friday double happens, Dave covers only an absence | span |
| S3 | Across a season, Tolla's mutters and greetings keep their forms; no hold-tongue line is ever shown to a non-knower except the set phrases | span |

## Acceptance criteria

- A new player's suggested names are city names whatever species they pick, and their chronicle says *"Raised in the
  city."*
- No species-named bank exists, and no bank holds a Tolkien name.
- Tolla Ninthall, Jory Merrow, Ambrose Ennick, Wren Harrowtide and Bev Castellane work Dave's Bar on the roster above;
  Mara, Remy, Sloane and Augie are gone from the game.
- Someone who doesn't know the hold tongue never sees hold-tongue words in speech except the set phrases; someone who
  does sees the words.
- `say --in hold` is refused to anyone who doesn't know it, and works for anyone who does.
- The tally board reads as carved tally script to everyone at alpha, in light and in the dark.
- `calendar` shows First Cut ahead and on the day, for everyone; Tolla lights the lamp on 1 Ingot.
- `office` shows the Minister of Culture, vacant, with the Prime Minister acting.
- A Ninefold name or word that breaks the hold tongue's sounds, or a culture condition outside the world's vocabulary,
  cannot be shipped.
- Every upbringing records the place a person was raised as well as the culture; Ninefold Hold's homeland is a locality
  with nothing built in it.
- Nothing in the game shows, ranks or gates a person by their culture beyond their name, native language and starting
  seed.
- After a restart every upbringing, the roster and the holiday state read back unchanged.

## Rulings at plan (owner, 2026-12-23)

26. **The plan's product gaps G1–G16 are taken as recommended** ([the plan](../plans/culture-language-plan.md)
    § Product gaps), word for word: drive step 17 becomes *no species bank exists, and a guest's surname comes from the
    city's bank* (no Extra is ever named); the validation gate carries the biome and anthrome words until
    biome-normalization ships (Ninefold: biome underground, above alpine / rangeland); the cultures pack adds an empty
    Eternal City locality shown as *the city*; the target lines, the lamp line, Tolla's ambient and choice lines, the
    calendar's game days, tiers 80/17/3, the upbringing line printing the culture, the root `/culture`.
27. **Tolla's deeper story** reads as drafted (G11): trusted at regard 50, inner circle at 80, its four and one lines.
28. **Hosts**: the languages a person knows on every person; raising as an act on the persona; the cover check as
    *an absent rostered holder*; speech in a language rendered per listener before it leaves the server.

29. **The ethos's rules** ([culture-slate](../slates/world/culture-slate.md) ruling 29): one pole per axis at most;
    three points at most, a fierce pole counting two; zero allowed; nothing conserved across cultures; the toolkit's
    rule for every culture. Validation refuses a row that breaks them, naming it.

30. **A folder per culture** ([culture-slate](../slates/world/culture-slate.md) ruling 30): everything that is one
    culture's own sits in its folder under `/culture`; a folder means only who may edit; homeland and kinship are
    fields.

31. **The alpha culture is Terminus, not the Eternal City** ([culture-slate](../slates/world/culture-slate.md) ruling 31).
    Every player and Bev are raised in Terminus (*"Raised in Terminus."*); the culture, its bank and the upbringing's
    locality are Terminus's, its map not yet built. *Eternal City* stays only as Market Street's placeholder zone and
    goes away with it.

32. **At /build (owner, 2026-12-23):** the board is read as `look tally` / `read tally` (three things in the bar
    answer to *board*: the works board, the chalk menu and the tally board); `lint:row-repeats` counts how a thing's
    marks were made (`markForm`) and their script (`markScript`) as the thing's own, like its text; the shell's kind
    is titled *Msh script* (the `script` kind took the word).
33. **`say --in` help (owner, 2026-12-23):** the option reads *"Speak in a language you know, by its short name (trade,
    hold)"* and the help paragraph stands as built; a handle prefix (`--in ho`) names the language by the shared rule.
34. **The soul committee (owner, 2026-12-23):** the PM writes `/expression` through the committee, never directly
    (a group's holder adds members; only members write); drive step 15 says so. The `soul` view's help names the
    Minister of Culture as appointer (the PM while the seat is vacant). The four help topics read as built, colons
    smoothed.
35. **The cast, after the drive (owner, 2026-12-24):** Tolla keeps the kind's jumper under her waistcoat (the bar
    runs cold); every bartender's short tree offers *"Looking for work?"* with the shipped lines; Ambrose's Saturday
    and Bev's Friday visits, which fell inside their own shifts, are dropped; no bar NPC reacts to emotes until a full
    profile gives one a pool (G9); Tolla's menu re-offers itself after an answer, as built. Bartenders coming on shift
    exhausted is filed as its own issue, and drive step 14's inventory clause is waived for this build.
36. **Language belongs to presence (owner, 2026-12-24):** the aether always arrives in the common tongue — `dm`,
    `tell` and chat channels never take `--in`. `whisper` and `shout` take `--in` just like `say`, with the same two
    refusals and the same set-phrase rule. Their lines follow `say`'s: *"Tolla Ninthall whispers to you in the hold
    tongue, "…""* / *"Tolla Ninthall whispers something to you in the hold tongue."*; *"X shouts in the hold tongue,
    "…""* / *"X shouts something in the hold tongue."*; self *"You whisper to Bev in the hold tongue, "…""* / *"You
    shout in the hold tongue, "…""*; a bystander to a whisper sees what a whisper shows them today, with *in the hold
    tongue* added.
37. **Shout carries; whisper is private (owner, 2026-12-24, superseding the help rewrite):** a shout reaches nearby
    rooms within earshot — there, *"From the north, someone shouts, "Last orders!""*; past the words' reach *"From the
    north, a distant shout."*; in an unknown language *"From the north, someone shouts something in the hold
    tongue."*; the speaker's room keeps today's lines. A whisper's bystanders never get the words: *"Tolla Ninthall
    whispers something to Bev."* / *"Tolla Ninthall whispers something to Bev in the hold tongue."* The old help texts
    stand. `lint:wire-content` 143 accepted (both branches' two drives each from base 139).

## Cross-references

- [culture-slate](../slates/world/culture-slate.md) — the model, the toolkit, the claims, Ninefold, rulings 1–21
- [language-slate](../slates/engine/language-slate.md) — § What languages are for; § The hold tongue
- [daves-bar-slate](../slates/world/daves-bar-slate.md) — § The bartenders, detailed (§ 1–5, § 7–8)
- [story-bible](../story-bible.md) — § Cultures
- [char-gen.md](../subsystems/char-gen.md) · [chronicle.md](../subsystems/chronicle.md) ·
  [trait.md](../subsystems/trait.md) · [messaging.md](../subsystems/messaging.md) · [calendar.md](../subsystems/calendar.md)
  · [governance.md](../subsystems/governance.md) · [employment.md](../subsystems/employment.md)
- In flight: build-4 sanitation (the lounge rows), build-1 forums (speech text)
