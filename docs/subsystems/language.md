# Language — texture, known yes or no

A **language** here is **texture**: a people's sound (the source of their
names and words), loanwords in the shared trade tongue, the sense of being
outside a conversation, and marks you can or cannot read. ⭐ **Knowing a
language is yes or no.** There is no fluency, no learning curve, no
generated lexicon, and nothing teaches one at alpha (language-slate § What
languages are for; a design that makes learning make sense is a deferred
seam, not a hidden setting).

At alpha there are two: **the trade tongue** (handle `trade`), which
everyone speaks, and **the hold tongue** (handle `hold`), Ninefold Hold's —
known by Tolla Ninthall and anyone a test world stages. Where a language
comes from (a culture, an upbringing) is [culture.md](./culture.md).

## A language is a row

`language` is a document kind (`kinds/people/language.yaml`: `shipped: {
dir: languages }`, catalogued by `LanguageCatalogue` `load: per-path`,
`keyworded: { keywords: handle, unique: true }`). The value is
`lib/culture/Language.ts`, built by the catalogue's `parse`:

| field | |
|---|---|
| `name` | how a line names it: *the hold tongue* (`inWords()`) |
| `handle` | one lowercase word, unique across the install set — what `say --in` takes |
| `common` | `true` for a language everyone knows (the trade tongue) |
| `culture`, `script` | the paths it belongs to and is written in |
| `sounds` | `consonants`, `initialOnly`, `vowels`, `syllables` (over `C`/`V`), `openings`; `doubled` and `stress` are descriptive |
| `words` | the hand-written core: `{ word, gloss, expresses }`, optionally `loan`/`homage: <reason>` |
| `phrases` | the set phrases: `{ text, gloss, expresses }` |

- **The trade tongue is a row, not a kernel constant**
  (`/platform/languages/trade`: `name`, `handle: trade`, `common: true`,
  no script) — a private game ships its own (D12).
- **The phonology is a parse, not a generator.** `fits(word)` checks every
  letter is in the inventory, `h`-type `initialOnly` sounds only first, and
  that the word segments into the row's syllable shapes (an onset may be an
  opening cluster; a shape with no onset only starts a word).
  `misfits()` lists every unexcused core word and every set-phrase word
  that breaks the sounds, and **the catalogue's `parse` refuses the row
  naming them** — so neither the installer nor a CMS save stores one, and
  `lint:cultures` says the same at build time.
- **The hold tongue** (`/culture/ninefold-hold/languages/hold-tongue`):
  vowels `a o u i`, no *e*, no f v w y j z s p; syllables `V, VC, CV, CVC,
  CVCC`; openings `br dr gr kr tr thr`. 223 core words, each citing a
  culture claim (a word whose only claim is its sound cites
  `conditions.biome.underground`); none marked `loan`. Two set phrases:
  *"Dakk brund."* (true face) and *"Gromm tarn."* (stone keeps).

## Who knows what — `LinguistMixin`

`lib/culture/Linguist.ts`, composed on **`Character`** (every person,
player or NPC; an animal is not a Linguist and knows no language — plan
F1). One persisted, authorable field and the two questions everything else
asks:

- `languages: string[]` — the paths of the languages known **beyond the
  common ones**. Empty on everyone raised in Terminus.
- `knowsLanguage(language)` — `language.common` or its path is listed.
  ⭐ **The shadowable point**: a translation charm is a shadow on it, never a
  second list.
- `readsScript(scriptPath)` — `''` (the common letters) always; else a
  listed language names that script. ⭐ A script is never known on its own,
  so nobody reads braille (as before).
- `addLanguage(path)` — loads the row, appends one path; a common or
  already-known language is a no-op. `SelfOnly` (the upbringing) or the
  test stage (`TestHarnessApi.stage(<person>, 'addLanguage', [path])`).
- `setLanguages(paths)` — replaces the list, each path `ensure`d (a path
  with no row throws). Gated to the person, the template applier, the
  persistence restore and the system root — otherwise it would bypass
  `addLanguage`'s gate (P24).

**Who writes the list:** `PersonaMixin.raiseIn` (step 1, at every mint —
culture.md § The upbringing), an authored `languages:` line on a row, the
restore of a record, and the test stage. A `Cast`'s list is rebuilt at
mint by `raiseIn`; an Avatar's rides `holder_snapshots` (`wipe`).

## Speech in a language — `say --in`

```
say [--to <someone>] [--in <language>] <message>
```

`--in`/`-i` takes a language's handle. `SayController` names the language
through `LanguageCatalogue.languageNamed`: a whole handle is ONE lookup on
the kind's keyword card (`byWord` — never a read of every language per
utterance, P36); any other word goes through the one naming rule over the
roster (`GrammarApi.nameAmong`, so a handle prefix such as `ho` also names
it), refusing a word no row answers to with the roster (common languages
first, then by name). ⛔ The roster is fenced (P29): a language under
`/culture`, `/platform` or a **published** locality — never one under
`/home` or `/studio`, where anyone may write a `language` document. It
hands the `Language` to `speaker.say(text, target, language)`. The
controller decides nothing else.

`VocalMixin.say` decides:

- **A common language** (the trade tongue) is plain `say`, unstamped:
  `say --in trade Hello` is exactly `say Hello`.
- **A language the speaker does not know** →
  `{ ok: false, reason: 'language-not-spoken', facts: { language } }`
  (*You don't speak the hold tongue.*). The language check comes before the
  mute check.
- Otherwise the lines name the language after the address, before the
  words: *You say in the hold tongue, "…"*, *Tolla Ninthall says to Bev in
  the hold tongue, "…"*, *… says to you in the hold tongue, "…"*.

### The listener decides — `Scene.inLanguage`

⭐⭐ **The words never ride a frame to someone who cannot follow them** —
not even for a filter to drop later (D4, C5). `Vocal` composes the scene
once and passes `Scene.inLanguage(language, unheard)` the **unheard body
per audience** (*Tolla Ninthall says something in the hold tongue.*, *…
says something to Bev in the hold tongue.*, *… says something to you in
the hold tongue.*). `Scene.#render` already builds a fresh frame per
recipient; for each it asks `MixinApi.isLinguist(r) && r.knowsLanguage(
language)`:

- a knower gets the words;
- anyone else (an animal included) gets the unheard body, and the
  payload's `text` — where speech carries its words — is removed;
- an audience with no unheard body (the speaker's own line) hears the
  words;
- **a set phrase** (`Language.isSetPhrase` — the phrase EXACTLY, up to
  case, the whitespace around it and its closing punctuation; *"Dakk brund
  — 3:00, room 9"* is not one, or its digits would reach every non-knower)
  passes no unheard body at all: the whole city knows *"Dakk brund."* by
  sound, so everyone gets the words.

`meta.language` — the language's path — rides only a frame whose payload
carries the words (`MessageFrame.meta.language` in `@saxonberg/types`; P17:
a non-knower, a whisper's bystander and a farther room past the words get
none); it is absent on speech in a common language. So the
payload, the record layer and the stream overlays stay clean by
construction. Of the readers of a speech frame's `payload.text`, only the
sleeper's rouse reads it, and it tolerates a missing one
([messaging.md](./messaging.md)).

**Brains speak too**: `BrainContext.say(text, target?, language?)` passes
the third argument to the host's `say`; a language the host does not know
says nothing ([behavior.md](./behavior.md)).

`whisper` and `shout` take `--in` just as `say` does (ruling 36) — the
same two refusals (`no-such-language`, `language-not-spoken`, asked once in
`Vocal`'s shared emit) and the same set-phrase rule. ⭐ The aether — `dm`,
`tell`, chat channels — always arrives in the common tongue and never
takes `--in`: language belongs to presence.

⭐ **A shout carries; a whisper is private (ruling 37).** A shout reaches
the rooms within earshot by the audible walk: one open room away the
words still carry (*From the north, someone shouts, "Last orders!"*), past
the faint line's fade they do not (*From the north, a distant shout.*), and
a non-knower next door hears *From the north, someone shouts something in
the hold tongue.* with no `text` in the frame — the same per-recipient
render as the room. ⛔ A farther room never learns WHO shouted: its frame
carries no `speaker` or `target` ref (not on the wire, not in the client's
line data), and a brain's speech witness reacts only to a voice in its own
room. A whisper's bystanders never get the words, knower
or not, set phrase or not: *Tolla Ninthall whispers something to Bev in
the hold tongue.*; the target hears by what it knows. See
[messaging.md § VocalMixin acoustic family](./messaging.md).

## Scripts — marks you can or cannot read

`script` is a document kind (`kinds/people/script.yaml`, `shipped: { dir:
scripts }`, catalogued by `ScriptCatalogue`); the value is
`lib/culture/Script.ts`: `name`, `described` (how a non-reader names it —
*carved tally script*), `common`, `culture`, `expresses`. It replaces the
retired `MARK_SCRIPTS` code table (P25). Rows: `/platform/scripts/braille`
and `/platform/scripts/cipher` (no `described`, so they keep the shipped
line), and `/culture/ninefold-hold/scripts/tally`.

A marked thing's `markScript` is a **script row's path**, `''` for the
common letters (the default, never written). `setMarkScript(path)` returns
the row's load (a path with no row throws). ⭐ The decode is
**`MarkedMixin.scriptRefusalFor(reader)`** — one question, asked by `read`
and by arcana's `recite`:

- `null` when the script is `''` or `common`, or the reader
  `readsScript(path)`;
- `script-named` when the row has `described` — *The marks on the tally
  board are carved tally script, which you can't read.* (the city knows of
  tally script, as it knows the hold tongue by sound);
- `script-unknown` otherwise — *The marks on … are writing of some kind,
  but not in any script you know.*

Both are reason rows (`reasons/language/`), so `ReadController` words them
by row. Perceiving the marks is unchanged and comes first: an embossed
board (the bar's **tally board**, `world/lounge/thing/tally-board.yaml`)
is felt in the dark, so a non-reader gets the same line in light and dark,
and a staged knower reads *The tally board reads: The count is true.* See
[perception.md](./perception.md).

### ⭐ What a thing is written IN — `markLanguage` (religion W2)

Beside its script, a marked thing may say what language its words are in: `markLanguage`, a language row's path, `''` for the
common tongue. `scriptRefusalFor` asks both, so a sheet, its halves, a hand's copy and a scroll read aloud all answer alike:
*This is written in the hold tongue, which you can't read.* (`language-closed`). The question itself is one method,
**`LanguageCatalogue.closedTo(reader, path)`**, asked by a sheet, a book, a screen and the Books app; an animal, and anything that
is no Linguist, does not know one. ⭐ An edition carries its language, so what a press prints of it stays closed. Closed, the words
are never in the frame, the card or `recall`, and neither is a part's title, which is a word of the text
([texts.md](./texts.md) § *A language you do not read*). `read <book> --in <language>` opens a published translation at the same
place.

## Help

The cultures pack ships four concept topics: `help languages`, `help hold
tongue`, `help tally script` and `help culture`. `help`'s topic argument
is greedy and the concept lookup maps spaces to hyphens, so a two-word
concept resolves to its leaf ([help.md](./help.md)).

## Pitfalls

- ⚠ Don't put the trade tongue in a `languages:` list: `addLanguage`
  refuses to list a common language and `knowsLanguage` answers yes
  anyway.
- ⚠ **A word the sounds refuse is rewritten, never marked `loan`** to pass
  the gate (R10). `loan`/`homage` are for words that really came from
  elsewhere.
- ⚠ A snapshot citing a deleted language row throws on restore — a
  content drop of a language needs a reset.
- ⛔ Don't add a reader that filters speech later (`Sensor.filterMessage`):
  the render in `Scene` exists so the words are never in the frame.
- ⛔ Don't add fluency, a learning act or a comprehension band. Knowing is
  yes or no by ruling; the place a future design attaches is
  `addLanguage` and a shadow on `knowsLanguage`.

## Deferred seams

| deferred | attach point |
|---|---|
| learning a language; translation as work | `LinguistMixin.addLanguage`; a shadow on `knowsLanguage` |
| secrets only some can follow | language-slate § What languages are for, 5 |

## History

Shipped by the culture-language build (`build/culture-language`,
2026-12-23): the language and script kinds and the trade tongue as a row
(W1), `LinguistMixin` (W3), `say --in` and the per-listener render in
`Scene` (W4), scripts as rows, `scriptRefusalFor` and the tally board (W5).
It replaces the August `Language` singleton that was designed and never
built, and `Marked`'s `MARK_SCRIPTS` table. MR !923 (its plan and requirements
retired at the merge; deferred seams live in the language and culture slates).
