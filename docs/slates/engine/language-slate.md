# Language (working slate)

> **Maturity:** designed · 2026-12-23 (the 12-17 redesign and the hold tongue decided; the layers below them are the August design, superseded where they disagree)

> **Status: PARTIAL** — the written half shipped 2026-08 as `MarkedMixin`
> + `read` + `markScript` (no owning subsystem doc)
> **Left:** the `Language` Idea + catalogue (today `MARK_SCRIPTS` is a
> bare vocabulary; ⚠ the slate's `/lib/language/<name>` rows must move —
> nothing instances `/lib/`) · `BodyPlan.nativeLanguages` defaults ·
> `Character.languages` proficiency (binary in v1) · the `decode` literacy
> gate · `Vocal.speechLanguage` + the
> speech garble render-gate (+ the `{ language }` rider on `.toSelf`) ·
> the spellbook comprehension floor · proof-of-content rows (a Khazadic
> sign, a Khazadic-speaking merchant, a Spanish menu)
> **Size:** a wave

> **⚠ AUDIT 2026-08-08 — the written half shipped, and the seam for the
> rest is already carved.** Checked against the tree when GitLab #7 was
> closed here.
>
> - **The `Readable` mixin + `read` verb shipped — as `MarkedMixin`**
>   (`lib/description/Marked.ts`, registered `Marked`) plus
>   `cmd/perception/read.yaml`. The name is why this was missed for two
>   months; search the *concept*, not the slate's proposed vocabulary.
> - **`Readable.language` shipped as `markScript`** — a real field over a
>   `MARK_SCRIPTS` vocabulary with a `COMMON_SCRIPT` default. `form` (how
>   a thing is made — inked vs embossed) and `script` (what system it is
>   in) are already **independent axes**, which is the decomposition this
>   substrate needs and would otherwise have had to introduce.
> - **`read` already decomposes into perceive + decode.** Inked text needs
>   light; embossed text reads in the dark by touch, so the modality falls
>   out of the form. `Marked.ts` reserves this slate's insertion point in
>   so many words: *"v1 has exactly one script and no literacy… a literacy
>   gate would slot into `decode` without disturbing `perceive`."*
>
> **What remains:** the `Language` Idea + catalogue (today `MARK_SCRIPTS`
> is a bare vocabulary); `Character` proficiency and the **decode gate**
> that consumes it; the **speech** half — the garble render-gate and NPC
> `speechLanguage`, riding [comms.md](../../subsystems/comms.md) /
> [messaging.md](../../subsystems/messaging.md), which is the genuinely
> unbuilt side; and the spellbook **comprehension floor**, which
> `Marked.ts` notes is "already a decoding gate in all but name" — fold it
> in rather than building it twice.
>
> **One stale justification:** this slate and its issue sold the substrate
> partly on pedagogical real-language readables (a TOEFL register). TOEFL
> was cut as a vertical on 2026-08-07 — a text-only English world cannot
> serve speaking/listening or low-proficiency entrants. The substrate stands on its own diegetic merits; that argument does
> not.

## ⭐⭐⭐ What languages are for: texture, and knowing is yes or no (2026-12-23) **[DECIDED — the owner; supersedes the 12-17 points 2–5 below]**

The owner: *"this is why we never did languages because I just hate all this business about trying to maintain a fake
tongue with all the learning curve of a real tongue only its nonsense. and if we could make it that easy, why even use
fake tongues. if the game could teach people spanish, it would."* And on measuring: *"trying to measure how competent
someone is in language here would be like measuring someone's creative writing skill."*

1. **A language does four jobs, all texture:**
   - **a people's sound** — the source of a culture's names, place names and words;
   - **loanwords** — a culture's words in the trade tongue through its goods (*brakk* is what that beer is called);
   - **being outside a conversation** — you know someone is speaking a language you don't have;
   - **markings you can or cannot read** — a sign reads as the trade tongue or as marks you cannot decode, with no
     alphabet to learn (the shipped perceive/decode split).
2. **Knowing a language is yes or no.** No fluency, no competence band, no score — the culture slate's no-degree rule
   applies to language too.
3. **No learning at alpha.** A person knows the languages of their upbringing and the trade tongue, and nothing raises
   it. The owner: *"I dont think we really need the ability to increase fluency in the game to make languages
   interesting. and if we figure out a way to do it later that makes sense we can always change things."*
4. **Struck with it:** comprehension by word frequency, learning by exposure, code-switching learners, and the
   generated lexicon (it existed only to garble words a learner did not know).
5. **Not now, not never:** secrets that only some can follow and translation as work need a way to come to know a
   language. They wait for a design of that.

---

## ⭐⭐ The language system, redesigned (2026-12-17) **[DECIDED — the owner, except where marked]**

Out of the culture conversation ([culture-slate](../world/culture-slate.md)). The owner: *"originally I rejected
[languages] as absurd in a text game but now I'm thinking we probably want some kind of language system"*, and *"we'll
want to design languages before anything."* This section supersedes the layers below where they disagree: binary
proficiency, species defaults, and the one-line wrapper.

1. **A shared trade tongue.** Terminus's language. Every character knows it fully, the game is written in it, and
   nothing ever requires another language. It is the never-stranded rule applied to speech.
2. **⭐ Consistent words** (the owner: *"consistent words"*). A language is a row with a phonology and a lexicon. An
   unknown word becomes that language's word for it, the same every time ("ale" is always *brakk*), so a listener can
   work vocabulary out from context. *(Lens 1.)*
3. **Comprehension by word frequency.** Proficiency is a Discipline with competence bands. A beginner hears the most
   common words, and fluency leaves only rare ones garbled. This is the real order of acquisition.
4. **Learning by exposure.** Hearing a language you partly follow raises competence. Study (a book, a tutor) and
   speaking speed it up.
5. **Speaking is a choice; learners code-switch.** An option on the existing verb, `say --in <language>`. Words you
   know come out in the language, words you don't stay in the trade tongue, and every listener sees what they
   understand. DMs and channels work the same way.
6. **Your native language comes from your culture**, never your species. Alpha players are Terminus-raised and speak
   only the trade tongue *(pending the culture slate's ruling)*.
7. **Writing is separate from speech.** A script is its own thing, and reading needs both the language and the script.
   The shipped `markScript` axis is this split.
8. **Names come from the language.** A culture's naming draws on its language's sounds and lexicon.

- **No real-world languages yet** (the owner: *"no real languages yet"*).
- **One language at alpha** (the owner: *"one language at alpha"*), built fully to prove the system: the one the bar's
  dwarf speaks. The rest are defined later.
- **The economy:** tutors, translators and phrasebooks are real work. **The pen:** a language's lexicon is held by
  whoever holds its culture.

---

## ⭐⭐ The hold tongue: Ninefold Hold's language, and alpha's one language (2026-12-21) **[DECIDED — the owner: "I'm willing to just go along with your suggestions here"]**

Every piece cites the culture key it expresses ([culture-slate](../world/culture-slate.md) § A culture is a set of claims).

**Sounds** (expresses the stone halls: hard sounds carry down a tunnel):
- **consonants:** k · g · t · d · r · n · m · l · b · th, and h only at the start of a word. No f, v, w, y, j, z, s or p.
- **vowels:** a · o · u · i. No e.
- **syllables:** consonant-vowel or consonant-vowel-consonant. Openings br, dr, gr, kr, tr, thr; doubled consonants
  between syllables are held long (kk, dd, rr, tt).
- **stress:** first syllable.
- **spelling:** trade-tongue letters, as said.

**Words:**
- **The describing word comes first in a compound.** *Nunddakar* = *nundd* (ninth) + *akar* (hall). *Dakkutra* =
  *dakk* (true) + *utra* (count), Truecount.
- **Word for word, no grammar, with three endings** so related words stay recognizable: **-ar** plural (*utrar*,
  counts), **-ik** past (*utrik*, counted), **-an** happening now (*utran*, counting).
- **A hand-written core of a few hundred words:**
  - the most frequent words, learned first: *the* = *ul*, *and* = *ra*, *of* = *ud*, *a* = *ik*;
  - the words of the hold's life:

    | word | hold tongue |
    |---|---|
    | count | utra |
    | true | dakk |
    | hall | akar |
    | stone | gromm |
    | face (of rock) | brund |
    | beer | brakk |
    | to sound a face | dakkir |

    *"Sound the face"* is *"Dakkir ul brund."*
- **Every other word is generated by a fixed rule** seeded by the word itself, from the sounds above. It is the same
  for every player forever, longer for longer words. The core always wins, and adding a core word never changes a
  generated one.
- **Names pass through.**
- The words are content held by the Ministry of Culture. **A validator checks every core word and bank name against
  the sound rules.**

**The script: tally script** (expresses `conditions.abundant.stone`, `conditions.scarce.light`, and a counting people):
- It grew out of the tally marks cutters notch to record a sounding. Its letters are strokes and notches, carved in
  stone and read by touch. It rides the shipped embossed form, which reads in the dark.
- **A reader who cannot read the script** sees *"a line of carved tally script"*: perceived, not decoded (the shipped
  perceive/decode split).
- **A reader who can read the script but not the language** sees the hold words in trade-tongue letters, garbled to
  the level they understand.
- **A reader of both** sees the text, gated by frequency like speech.

---

Working slate for the language substrate — how the game models
distinct languages, how NPCs speak them, how written content is
gated by them, and how player proficiency mediates comprehension.

The use cases are deliberately narrow:

- **NPC dialogue** in fantasy languages (a Khazad speaks Khazadic
  by default) rendered to the player based on what they've
  learned.
- **Readables** (signs, books, scrolls) carrying a language tag
  that gates `read`.
- **Pedagogical content** (real languages as in-game Readables;
  English-register variants as a TOEFL-friendly content layer).

What the substrate explicitly does NOT cover:

- **Player-to-player speech.** Two real players in a room typing
  `say hello` share English (or whatever real language they
  share). They don't go through this system. The game doesn't
  language-gate human conversation.

See also:

- [docs/subsystems/race.md](../../subsystems/race.md) — Species /
  BodyPlan; native-language defaults attach here.
- [docs/subsystems/messaging.md](../../subsystems/messaging.md) —
  scene composer, MML, where the render-time language gate
  lives.
- [docs/subsystems/prose.md](../../subsystems/prose.md) — the
  prose pipeline through which language rendering composes.
- [docs/slates/recognition-slate.md](./recognition-slate.md) —
  per-viewer perception state. Language proficiency is a
  parallel per-viewer state; the rendering pattern (shadow /
  scope) is identical.
- [docs/slates/affordance-verb-slate.md](./affordance-verb-slate.md)
  — `put` / `give` verbs. `read` lives in this slate because
  it's primarily a language-system consumer.

---

## Principle

Languages are **data, not behavior**. Adding a new language is
one new template at `/lib/language/<name>`. The render-side
gate consults proficiency; the gate is the only piece of code
the system grows.

The substrate stays out of the way for the common case
(everyone speaking common / English) and lights up only when
content opts in by tagging an utterance or a Readable with a
non-default language.

---

## Layered design

| Layer | Concern | Where |
|---|---|---|
| 1. Language singleton | Per-language metadata | `Language` Idea + `/lib/language/<name>` templates |
| 2. Speaker tag | "This utterance is in language X" | `Vocal.speechLanguage` for NPCs; per-utterance override |
| 3. Readable tag | "This text is in language X" | `Readable.language` (the `read` consumer) |
| 4. Proficiency state | "I know which languages, at what level" | `Character.languages: Map<LanguagePath, Proficiency>` |
| 5. Render gate | "Should this listener see the authored content?" | Scene composer filter |

Layers 1-4 are author/runtime data. Layer 5 is the only
behavior the system adds.

---

## Layer 1 — `Language` singleton

`Language extends SingletonMixin(PropertiedMixin(Idea))` — same
shape as `LocomotionMode`, `Material`, `Species`. Templates live
at `/lib/language/<name>`.

### v1 roster

```
/lib/language/common         (the universal default)
/lib/language/khazadic       (Homo khazadicus native)
/lib/language/sylvan         (placeholder, for elf-equivalent content)
/lib/language/english-academic (TOEFL/pedagogical register)
/lib/language/spanish        (real language; pedagogical content)
```

The lineup is illustrative; content authors add languages as
needed.

### Property axis

| Field | Type | Used by |
|---|---|---|
| `name` | string | display, debug |
| `displayName` | string | prose ("(in Khazadic):") |
| `writingSystem` | string (`'latin'` / `'runes'` / `'pictographic'` / …) | future; informs Readable rendering |
| `voiceProfile` | string | future; informs NPC speech flavor |
| `relatedTo` | `{ language: LanguagePath; overlap: number }[]` | mutual-intelligibility hint; future use |

The `relatedTo` field is data for a future feature; v1 doesn't
consume it. Captured here so content authors can populate it as
they go.

### `common` is special

`/lib/language/common` is the universe default. NPCs without an
explicit `speechLanguage` are assumed common; Readables without
a `language` are assumed common; every Character is assumed to
know common at native proficiency without an entry in their
`languages` map.

This keeps the substrate invisible for the 90% case (nobody
authoring content has to think about language unless they want
to).

---

## Layer 2 — NPC speaker tag

`Vocal.speechLanguage: LanguagePath` — what language the NPC
speaks by default. Defaults to `common`.

For NPCs that code-switch (a Khazad merchant addressing players
in common, then turning to another Khazad and switching to
Khazadic for an aside), the NPC's behavior code sets the
utterance's language per-emission. The Stuff-level default is
the fallback when behavior doesn't override.

**Player utterances** don't go through this field. Player speech
emitted via `say` / `tell` / `shout` has no language tag — it's
just text. The render gate (Layer 5) only fires for utterances
that carry a non-null `language`.

### Open question: does `Vocal` actually own this?

Could go on `Vocal` (the speech-capability mixin) or on
`Character` directly. Lean `Vocal` — it's the speech surface.
Build agent should verify nothing else on `Vocal` blocks the
addition.

---

## Layer 3 — Readable tag

*Shipped in a different shape: `Readable.language` is `MarkedMixin.markScript` over the `MARK_SCRIPTS` vocabulary with a `COMMON_SCRIPT` default (`lib/description/Marked.ts`); `form` and `script` are independent axes. What remains is turning `MARK_SCRIPTS` into the `Language` catalogue (§ Layer 1).*

---

## Layer 4 — Character proficiency

`Character.languages: Property<Map<LanguagePath, Proficiency>>`.

### Proficiency values

For substrate v1, **binary**:

```ts
type Proficiency = 'known' | 'native';
```

`native` is essentially equivalent to `known` for the gate; it's
preserved as a future-distinguishing tag (a native speaker
might see idiomatic prose variants; a `known` speaker might
see literal translations).

The map type accommodates a richer future:

```ts
// v2 extension (deferred):
type Proficiency =
  | 'unknown'        // not in the map; explicitly captured
  | 'smattering'     // few words leak through
  | 'basic'          // key nouns / verbs leak
  | 'conversational' // mostly intact, occasional gaps
  | 'fluent'         // full
  | 'native';        // full + idioms
```

v1 ships binary; the partial-comprehension layer is its own
follow-up when content earns it.

### Defaults via Species

`BodyPlan.nativeLanguages: LanguagePath[]` — what a species
knows by default. Homo sapiens defaults to `[common]`; Homo
khazadicus defaults to `[khazadic, common]`; Constructa metallica
might default to `[common, machine-protocol]` (future).

A newly-created Character of species X starts with each
language in `species.bodyPlan.nativeLanguages` mapped to
`native`. Learning new languages later mutates the map.

### `common` is implicit

The Character's `languages` map does NOT need an entry for
`common`; every Character is assumed to know common. The map
records what's KNOWN BEYOND that.

---

## Layer 5 — Render gate

The scene composer (or the prose pipeline; placement TBD) gains
a small filter that fires when an utterance or Readable carries
a `language` field that's not `common`.

### Speech gate (NPC utterances)

When a speech message frame is delivered to a listener:

```
if utterance.language && utterance.language !== 'common':
  if listener knows utterance.language:
    render the authored text in normal prose
  else:
    render a wrapper: "<speaker> says something in <language.displayName>."
```

The wrapper is a single line; it does NOT include the authored
content. Player gets a clear signal that something happened but
they don't understand.

### Read gate (Readable text)

When `read` is invoked:

```
if readable.language && readable.language !== 'common':
  if actor knows readable.language:
    emit the authored text
  else:
    emit a wrapper: "The writing is in <language.displayName>; you can't read it."
```

Same shape.

### Partial-comprehension extension (deferred)

When proficiency moves beyond binary, the render gate gains a
degradation mode: leaky keywords for `basic`, mostly-intact text
with `[unfamiliar]` markers for `conversational`, etc. The
extraction algorithm (which words leak?) is the real work of
that extension — likely a mix of stop-word filters and per-text
author annotation. Out of scope for this slate.

---

## The `read` verb

*Superseded by the code. The verb shipped as `cmd/perception/read.yaml` + `platform/idea/cmd/perception/ReadController.ts` over `MarkedMixin` (`lib/description/Marked.ts`: `getMarkText` · `getMarkForm` · `getMarkModalities` · `requiresLightToRead` · `getMarkScript`), as **read = perceive(the marks) + decode(the script)** — the light gate rides the form (inked vs embossed), decode is a no-op in v1 and is the seam this slate's language gate slots into. The durative page-by-page `read` stays with [host-slot-activities-slate.md](./host-slot-activities-slate.md). The `{ language }` rider on `.toSelf` that triggers the render gate is still this slate's (§ Layer 5).*

---

## Pedagogical surfaces

Three ways the substrate doubles as a teaching surface:

### Real languages as in-game Readables

`/lib/language/spanish`, `/lib/language/mandarin`, `/lib/language/french`
— all coexist with fantasy languages. A "Spanish menu" in-game
is genuinely in Spanish; the player either knows Spanish (in-
game and IRL) or sees a wrapper. Foreign-language students get
authentic reading practice woven into normal gameplay; native-
English players just see English and never notice the tagging.

### Register-tagged English content

*Superseded — TOEFL was cut as a vertical on 2026-08-07 (the audit block above); the register-tagged English surface went with it.*

### Translation tools as content

A `Translation Dictionary` in-game item could be a Readable
whose mere possession grants temporary proficiency in the
language it covers. Or a `Translator Daemon` NPC that translates
on demand. These are content patterns, not substrate — but the
substrate supports them via straightforward proficiency map
mutations.

The substrate stays editorial-passive: content authors decide
whether to use language tags pedagogically or just for flavor.

---

## What ships in this slate

- `Language` Idea + per-language templates (common, khazadic, +
  one or two more for proof-of-content; full roster grows
  editorially).
- `BodyPlan.nativeLanguages: LanguagePath[]` field extension.
- `Character.languages: Property<Map<LanguagePath, Proficiency>>`
  with binary Proficiency in v1.
- `Vocal.speechLanguage: LanguagePath | null` field on NPC Vocal
  hosts (null = common).
- *(the `Readable` mixin and the `read` verb shipped — as `MarkedMixin` +
  `cmd/perception/read.yaml` / `ReadController`; see the audit above)*
- Scene composer / prose pipeline render gate: speech and read
  emissions check listener's `languages` map; substitute wrapper
  on miss.
- A few authored content Stuffs: a Khazadic-only sign in a
  Khazad-quarter zone; a Khazad merchant NPC speaking Khazadic;
  a Spanish-language menu for content-team proof.

Tests gating acceptance:

- `read X` against a `common` Readable → full text emission.
- `read X` against a Readable in an unknown language → wrapper.
- `read X` against a Readable in a known language → full text.
- NPC speech in common → all listeners see authored text.
- NPC speech in Khazadic → Khazadic-speakers see authored text;
  others see wrapper.
- Character with `species: khazadicus` starts with
  `languages: {khazadic: native}` (common is implicit).
- Mutating `actor.languages.set('spanish', 'known')` causes
  Spanish Readables to render for that actor.
- Player-to-player `say` doesn't trigger the language gate
  regardless of speakers' / listeners' language proficiencies.

---

## Open questions

### Q1. `Vocal.speechLanguage` vs. `Character.speechLanguage`

The NPC-side speaker tag could live on `Vocal` (the speech-
capability mixin, applicable to anything that talks) or on
`Character` (semantically tighter — only Characters speak in v1).
Lean `Vocal` for breadth; revisit if a non-Character Vocal host
appears that wants different language semantics.

### Q2. Player speech with explicit language

Should a player be able to `say --in khazadic "khazad ai-menu"`
and have the system render it Khazadically to listeners who
understand it (and wrapper-style to those who don't)? Implies
player-speech CAN opt into the language gate per-utterance.

Lean **yes, deferred** — this is roleplay flavor more than
substrate. The render gate works the same either way; v1 just
defaults player utterances to language-null. A future setting
or argument could opt in.

### Q3. Per-language writing system fields

`writingSystem` is in the schema but not yet consumed. A future
extension could let a player who's literate in Latin script but
doesn't know Spanish at least "recognize the letters" of Spanish
Readables — distinct from understanding the content. Useful for
real-language pedagogy. Deferred until content earns it.

### Q4. Render-gate placement

The render gate fits naturally in the scene composer (where
toSelf / toPeers rendering already happens per-listener) OR in
the prose pipeline (the Mml-rendering pass). Build agent decides
by reading the existing composer + prose code; the slate is
silent on which.

### Q5. NPC behavior + language

A Khazadic NPC receives player speech in common — do they
understand it? Today's substrate says: they have a `languages`
map too (NPCs are Characters), so the same proficiency lookup
applies. Whether the NPC's behavior code RESPONDS in common or
in Khazadic is a content/AI concern, not substrate. Flagged
because the AI layer will need to consult the language map
when deciding what language to respond in.

### Q6. Light gate for `read`

*Q6 superseded by the code: `read` = perceive + decode, and the light requirement follows the mark FORM (inked needs light; embossed reads by touch in the dark — `MarkedMixin.requiresLightToRead()`, `ReadController`), not a lux constant. See the audit block at the top.*

### Q7. Non-text Readables

`read map`, `read chart`, `read recipe` — these are arguably
Readable but rendering wants more than a text dump. Probably
out of scope for v1; readable maps would be their own mixin or
a richer Readable variant.

---

## What this slate does NOT cover

- **NPC AI / dialogue trees.** The substrate exposes language
  data; how NPCs use it is AI-layer.
- **Partial comprehension rendering.** Deferred. Binary in v1.
- **In-game translation tools.** Content, not substrate.
- **Speech accents / voice profiles.** Recognition-slate territory.
- **Sign language / non-verbal communication.** Distinct channel;
  out of scope.
- **Sound subsystem interaction.** When sound ships, a
  soundproof barrier blocks audibility before language even
  gates. Composes cleanly; no coordination needed here.

---

## Once shaped into formal requirements

This slate boils down to:

- `Language` Idea + initial v1 template roster.
- `BodyPlan.nativeLanguages` field; default-population on
  Character creation.
- `Character.languages` Property (binary Proficiency v1).
- `Vocal.speechLanguage` field on NPCs.
- *(the `Readable` mixin + `read` verb + light gate shipped as `MarkedMixin` + `read` — see the audit above)*
- Scene-composer render gate for speech + read emissions.
- A handful of authored content Stuffs exercising the gate.
- Tests covering common-default, language-mismatch wrapper,
  known-language full render, species-driven defaults, and
  player-speech bypass.

The substrate sets up the pedagogical surfaces (real-language
Readables, register-tagged English) without committing to
specific content; that work is editorial.
