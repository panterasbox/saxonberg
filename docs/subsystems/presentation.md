# Presentation — what a thing is called, and which form of it a sentence needs

> **A thing presents a NOUN PHRASE, not a string with an article typed
> into the front of it.** And **which form** of that identity a sentence
> gets is the sentence's choice, resolved late, beside whoever is reading
> it.

Two axes, both late-bound, both answering the same question from
different sides: *who is reading* and *what does this sentence need*.

---

> ⭐⭐ **Read as an interface decision, this doc is a DIMENSION system**
> ([lens #66](../lenses/66-channels-and-dimensions.md), 2026-09-30). In a
> one-medium game almost every interface choice is a choice of *axis within
> text* rather than of channel — and two of the axes here are unusually
> load-bearing: ⭐⭐⭐ **the article carries the ontology** (the identity
> rungs are *defined* by `the` vs `a`, and the field sits on `VisibleMixin`
> because 480 of the 611 articled rows are things with no rung at all), and
> **§ 2's “who” column is a dimension→surface map** — Schell's *“which
> channels are most appropriate for which data”*, answered for naming.
> ⚠ Note the collision: “register” here is grammatical, while
> [message-rendering.md](./message-rendering.md)'s font-by-register
> “register” is typographic. Both are real.

## 1 · The noun phrase

`lib/description/NounPhrase.ts` — a value object: **a stem, a register,
a count**.

```ts
GrammarApi.phrase('collie', 'definite')   // the collie
  .withCount(2)                           // 2 collies
  .possessive()                           // 2 collies'
```

⚠ **Built through the Api, never `new` and never a static on the value
class.** Construction is an Api concern — the same rule that sends
`new SomeStuff()` through `StuffApi.create` — and the reason is
mechanical: the author-surface projection admits public **Api statics**
and public **instance methods**, so a static on a `lib/` class is
*callable by anyone and visible to nobody*. ⭐ 24 other value classes in
this tree still break that; see
[value-object-statics-slate](../slates/tech-debt/value-object-statics-slate.md).

`Stuff.getPresentation()` is `presentationPhrase().render()`. Its
signature never changed, so all ~265 callers, the wire's `displayName`,
`MessageApi.refOf`, MQL scalars and the logs are untouched — a string is
the right type for a sink that only prints.

### The register

| register | reads as | who |
|---|---|---|
| `proper` | `Odile` | somebody, with a name |
| `definite` | `the collier` | somebody, without one |
| `indefinite` | `a sentry` | a role, one of many |

⭐⭐ **This is not a new taxonomy.** The content encoded it by hand **611
times**: every authored `shortDescription` began with an article
somebody typed. And the two identity rungs are *defined* by it — the
*somebody* rung's own documentation leads with *"**The** collier"*, the
*role* rung's with *"**A** sentry."*

⚠ **The field lives on `VisibleMixin`, not on the rungs**, and that is
deliberate: **480 of the 611 articled rows are things and locations,
which have no identity rung at all.** So the field sits beside the
description it qualifies, and the rungs enforce *agreement* —
`lint:identity` rule 2 reads `register` to check that an `Extra` is *a*
sentry and a nameless `Cast` is *the* collier.

The default is `indefinite`, because 476 of the 611 rows are.

### ⚠ A stem never carries an article

`heavy iron door`, not *"a heavy iron door"*. A stem that smuggles one
in renders *"a a heavy iron door"*. `lint:presentation` clause (a) gates
it at a hard zero, and it walks pack `source/**/*.yaml` as well as template
rows — `dorm-themes.yaml` holds 28 authored descriptions that reach
`setShortDescription` and is not a template row.

**Every RUNTIME writer of the field writes a stem too** — the corpse
overlay, the coat-check ticket, three crafting lumps, four key
descriptions, a cast lump, a drafted animal. There were nine, and each
would have doubled the article.

### What it made possible

Three sentences that could not be written before without editing a
string: *the collie*, *two collies*, *the collie's paw*. And one that
was quietly wrong: `GrammarApi.article` read the article off the
**rendered** string, so it answered `'an'` for *"a heavy door"* and
`'a'` for every proper name. It asks the phrase now.

---

## 2 · The form

`PresentationForm` — seven values, resolved at render time beside the
viewer (`acquainted` added by the species build, 2026-12).

| form | shows | wanted by |
|---|---|---|
| `bare` | the name in full — given name and surname, no title (`Named.getNameInFull()`; forums W12, owner: *"it should give full names"*) | chat, when anonymity is off; a byline, a member list (`PlayerApi.nameInFullOf` off the record) |
| `handle` | article + the short handle | chat, when anonymity is on |
| `acquainted` | the name if the viewer knows it, else the handle (the viewer's own line: the bare name). A person known by their own given name is named in full, as `bare` (W12) | chat, plain post on a permitting channel |
| `concise` | the ordinary identity | act lines, emotes — most prose |
| `presence` | + what they are doing | the room survey |
| `distinguishing` | + what they are wearing, + a body's **decay band** | targeting, disambiguation |
<!-- ✅ FIXED 2026-09-27. The disambiguation prompt used to render its
     choices with `getPresentation()` — which is what a thing calls
     ITSELF, so it was neither viewer-aware nor distinguishing: the
     fishing build's live drive typed `look cane` in front of a shelf
     holding two cane rods and got two buttons both labeled *a cane
     rod*, a choice a player cannot make. `PromptLogic`'s
     `projectMatches` now renders every candidate in the
     `distinguishing` form and, where that STILL ties (two objects with
     no distinguishing feature between them), appends an ordinal —
     MQL's own answer to *which of these identical things*
     (`roses:[2]`). Only a tie gets an ordinal. Covered by
     `api/__tests__/command.disambiguation.test.ts`. -->
| `formal` | the full name, honorific and suffix | profiles, documents |

⭐⭐ **A body's decay band rides this form, and that is the general
lesson.** `PostmortemMixin.getDecayStage()` had computed
`fresh | stale | decomposed | spent` since the mortality build and had
**no production reader at all**, so two of one player's corpses at
different states of decay were indistinguishable: identical keywords,
nothing here but a worn item, then a bare ordinal — the same *two buttons,
one label* failure fixed above. `salientFeaturesImpl` appends the band in
the trailing-clause shape `presence` already uses (*"the body of a sheep,
decomposed"*).

⭐ **Why this form and not a key.** It is how the UX refers to things at
all: this form is what `PromptLogic.projectMatches` renders every
disambiguation choice in, and what `perceivedKeywords` tokenizes into
targeting keywords — so a player both READS the word and can TYPE it
(`butcher stale`). The alternative on offer was a minted per-corpse
identity carrying a death timestamp; it was durable and **unspeakable** —
a player cannot type it, the prompt will not render it, and MQL's own
answer to *which of these identical things* is an ordinal (`roses:[2]`),
not a key. ⚠⚠ **Durability is not the test for a discriminator;
legibility is.** The stage name IS the player's word (one vocabulary, not
a prose translation that can drift from the enum), `fresh` is silent for
the same reason only a tie gets an ordinal, and there is no competence
gate because *competence resolves DETAIL and never ACCESS*.

An emitter asks for one: `Mml.actor(speaker, { form: 'presence' })`. The
seam resolves `stuff.describeFor(viewer, form)` at
`Mml.toString(viewer)`, per recipient.

### A list of who is online is not a look at them

`who`, `who --friends` and the roster card name **whoever the viewer
recognizes, wherever that person stands**, in the dark too
(`ProfileLogic.composeRow`, sweep-2 review). A stranger reads as a look reads
them. So does anybody under a disguise that hides who they are, known or not:
no name, no `@id`, and the row does not say the viewer recognizes them.
`who --here` is a look at the room, so it keeps the look's rules and names
nobody who could not be made out there. ⭐ The same holds for the data (sweep-2
D211): a veiled person's row is keyed to nobody, by a key good for that list alone,
so whoever was veiled while listed has no `add` or `remove` of their own; every
screen is sent the list afresh. `score` on a hooded acquaintance shows how they look
and no name, bio, deed, standing or note of the reader's own. `contacts` prints the name each person
is stored under, and `chat who` signs as the channel does; neither asks where
anybody stands.

### ⭐⭐ Why this is the interesting half

Before it, **the rich form and the multi-recipient broadcast were
mutually exclusive**. You could have status and distinguishing features
(one viewer, resolved eagerly) or per-recipient naming (concise only),
never both — so the room survey could say what people were doing and an
emote could not. That looked like a design decision and was an
implementation consequence wearing its costume.

The proof it was doing damage: the two richer faces had **one caller
each**, both on the same surface.

### ⚠⚠ `bare` and `handle` consult no perception gate

This is the disguise/anonymity split, in two lines of code.

- **A disguise** is a *visual fact*, defeated by perception. It works
  because somebody is **looking at you**.
- **Anonymity** is a *declared stance about a message*, independent of
  what anyone can see.

A channel is not looking at you — it is reading what you typed. So **a
hooded man on a named channel is himself**, and an anonymous poster is a
handle no matter how plainly he is standing there. The two were one
mechanism, which is why the question had no answer rather than a wrong
one.

⭐ A `handle` names nobody, so its wire tag carries **no `stuff-id`**.
The tag kind is the object's own truth (`player` for a player): that a
weaver is a player is not the secret; *which* player is.

### One ladder, two views

`Stuff.presentationPhrase(view)`:

1. **the disguise** (`appearsAs`, always indefinite — being one of many
   is what a disguise is for)
2. **a proper name**, if the object can hold one — `proper`
3. **the authored description**, in its register
4. **what kind of thing it is called** — the `kindPhrase(viewer?)` `@hook`
   (null on `Stuff`); `OrganismMixin` answers the **rung read** for a
   viewer (the deepest rung of the tree they can tell it to — *a cat*,
   *something like a cat*, *some small animal*; race.md § *A creature is
   named to the rung you can tell*), its species' common name with none
5. the `unnamedPhrase()` `@hook` — `something` on `Stuff`, `someone` for a
   person (`OrganismMixin`); an animal nothing names reads its floor

⭐ Since the species build `Stuff` holds **no species word** — the two hooks
are the whole seam, and the rung read lives on the organism (owner review:
*"do you really intend to put this logic on every item in the game?"*).

`'stranger'` skips rungs 1 and 2. ⚠ That ladder used to exist **twice** —
here, and in `RecognitionLogic.strangerStem` as the same rungs minus two,
kept in step by hand. The first change to touch one broke the other.

⭐⭐ **Rung 5 is the `Agent`/`Thing` split** — with one refinement since
2026-12-16: *someone* is a **person's** word, so an animal the viewer cannot
make out reads its floor (*some small animal*) instead.
`RecognitionLogic.obscured` asks the floor first, then `target.isAgent()` — one of the four
branch predicates on `Stuff` (see
[architecture.md § Top-level branches](../architecture.md)) — so a
person and a cow read *"someone"*, and a plant, a beehive and a crate
read *"something"*. It asked **`isOrganism`** until 2026-09-30, which
means *alive*: every plant in the game read as "someone" in the dark,
and apiculture made it loud because a colony IS the organism (`drop hive`
answered *"You drop someone."*). ⚠ The two narrower mixin predicates both
fail too — `isVitals` makes a person with no vitals a *something*, and
`isPersona` makes a **cow** one. "Someone" is not *alive*, not *has a
body* and not *is a person*: it is *is an actor*, which is what the
branch says outright.

---

## 3 · The handle

*What kind of thing this is, in one or two words, with an article.*
`Stuff.handlePhrase(viewer?)`:

1. the handle **its author wrote** (`getAuthoredPrimaryKeyword()`)
2. else **the role they hold** (`Employed.getPositionNoun()`)
3. else — **only for a viewer** — what kind of thing it is called
   (`kindPhrase(viewer)`, the rung read)
4. else the description stem
5. else `unnamedPhrase()` — *someone*

⭐⭐ **With no viewer there is no kind rung** (species build, 2026-12): a
channel perceives no body, so an anonymous post is signed keyword → job →
*someone*, never a species. The perceptual callers — `whereFor` (*on the
shelf*) and `whichSourceOf` — pass their viewer and read the kind as that
viewer can tell it.

⚠⚠ **Rung 1 reads the *authored* slot, and that is an anonymity
guarantee rather than a nicety.** `getPrimaryKeyword()` always answers
something, because targeting needs it to — and its derived pool folds in
`tokenizeName(getName())` for any `Named` host.

A player body is `Named` (embody writes it), `Perceptible` (from
`Creature`), and carries **no authored keyword**, because nobody types
one for a player. So the derived answer for a player called Odile is
**`odile`**, and a handle chain reading it would sign her anonymous post
*"an odile"* — the single fact the whole setting exists to withhold.
`getAuthoredPrimaryKeyword()` returns `undefined` there, and the chain
falls through — to her species until the species build, so she posted as
*"a human"*; now, with no viewer, to *"someone"*.

⭐ Two different questions, two right answers: *what may I type to refer
to this?* derives freely; *what does this call itself?* is only ever what
somebody wrote.

⭐ **Rung 2 follows the job**, and that is a bug fix rather than a
convenience: a handle retyped onto the NPC goes stale, which is why a
dismissed weaver still reads *"a weaver"*. `Position.noun` is a second,
optional word beside `label` because **every shipped label is a gerund**
(*"tending bar"*, *"on the road"*) and there is no honest
gerund-to-noun transform.

### ⚠⚠ The flavor never derives

The world may derive **what kind of thing** something is. It may never
derive **what it is like**. *"A dyer whose hands are blue to the wrist
and will not come clean"* is not derivable from any model, and a system
that could generate it would give every world the same portraits.

---

## 4 · Chat anonymity

`Channel.anonymity` — `permitted` (default) or `forbidden`.

| channel | post | shows |
|---|---|---|
| `forbidden` | plain | the **name**, for everyone, hood or no hood |
| `forbidden` | `--anon` | the **name** too — the flag is declined, and the poster is told |
| `permitted` | plain | `acquainted` — the name to a reader who knows the poster, the handle to one who does not; a hood does not reach a channel (G11) |
| `permitted` | `--anon` | a short handle; no `stuff-id`, no speaker ref |

Set with `chat anonymity <name> permit|forbid`, owner-only. ⭐ The one
thing in this build a player can see change — and a real values question
about a community, now expressible.

⭐⭐ **`--anon` is a request the channel may decline, not a precondition
that fails.** You always get to speak; the setting decides whether your
name shows. ⚠ And the decline is said out loud — somebody typed `--anon`
for a reason, so a line telling them it went out named is the difference
between a rule they can see and a surprise they find afterwards.

⚠ An anonymous post **omits** the speaker ref rather than blanking it: a
`StuffRef` carries a `stuffId`, and a client holding one can ask the
world about it. The rendered line is not the only place a name leaks.

⚠ `anonymity` is in `ChannelCatalogue.RESERVED_NAMES`. The bare post is
a **fallthrough**, so an unreserved subcommand silently steals a channel
name somebody could already hold.

---

## The acceptance bar, and how it was held

> **A player cannot tell this happened.**

Three independent instruments, because this was the widest-blast-radius
change in the repo's recent history:

1. **A content golden** — `check-presentation --snapshot` / `--verify`,
   one extractor over 635 content rows spanning both sides of the
   codemod: it read a pre-sweep row (`a heavy door`) and a post-sweep row
   (`heavy door` + `register: indefinite`) and had to answer the same
   string. A golden captured **before** the sweep therefore proves the
   sweep. ⚠ **Retired at the sweep, deliberately** — a golden is only a
   proof while nobody may re-record it, and the next person to change a
   row would have to. The gate's permanent clauses stayed; the two modes
   and the fixture went.
2. **Unit tests** — the render matrix, the ladder, the form matrix.
3. **The live transcript diff** — `look` in five rooms, before and after.

⭐⭐ **And the third one earned its place.** The golden stayed green
through a live regression: `Visible.getLong()` fell back to the **raw**
description, so `look <thing>` printed *"brass altimeter"* into its body
where a player had always read *"a brass altimeter"*. The golden reads
YAML and never renders a body. There **was** a unit test on that
fallback — and it asserted a *field round-trip* (set `'A rusty sword'`,
expect `'A rusty sword'`), which is true of the raw field and says
nothing about the prose.

> ⭐ **A test that feeds a value in and asserts the same value out cannot
> see a rendering change.**

⚠ And a transcript diff is a **noisy** instrument: of its four
differences, one was the bug, one was NPC brain ticks, one was the
light/visibility gate moving with the game clock, and one was a fix
landing mid-run. Re-run it twice on the same code before blaming a diff
on your change, and normalize `stuff-id` — they are re-minted on every
pack install.

---

## The one deliberate departure

`Mml.list` was **eager**: every branch called `toString()` with no
viewer, so late binding died the moment a reference went through a list.
`sense`, `search` results, on-surface and in-container lists named a
person you had never met. The room's own roll-call escaped only because
it resolved eagerly per viewer before listing.

Making it lazy closes that by construction — no call site was edited —
and it *is* visible for a disguised or unrecognized person in those
lists. It is the behavior `belief.md § The prose path` documents as the
contract; the alternative is a second lazy list for occupants only,
which is a guard.

---

## The article when a name is written down, and naming (naming overhaul)

Rendering asks the phrase for its article; two other places used to strip
one by hand, each its own way. Both have one home in `GrammarApi` now:

- ⭐ **`GrammarApi.withoutArticle(text)`** is the one place a written name
  drops its leading article (`The Swift` → `Swift`) — for a name being
  RECORDED or printed bare: a ship's register entry and slug, a company,
  a field key, a wreck, a coin plural, the bare-form keyword
  `NamedMixin.getKeywords` and `DocumentKind.keywordsOf` derive (so *the
  One Ring* answers to `one ring`). `lint:hand-matchers` counts a hand
  strip anywhere else, and that count is zero.
- ⭐ **Matching never calls it.** A player's words name a thing that is
  not runtime Stuff through **`GrammarApi.nameAmong(text, entries)`** — it drops
  the article itself, reads an ordinal, treats a quoted phrase as
  phrase-tier only, adds plurals, matches only where a keyword word
  begins, and names nothing on a partial (some words matching nothing);
  it answers `one` · `tie` · `none`, and `CommandController.named` turns
  that into the value, a prompt among the entries' titles, or the
  `no-such-name` refusal. Runtime Stuff in reach is MQL's, scored by the
  same tiers — see [mql.md](./mql.md) § Match-quality scoring.
- ⭐ **Who supplies the candidates is never the rule's** (naming overhaul
  D-C4/D-C5) — it is decided by what the entry IS. Runtime Stuff in reach
  is an `object` slot; runtime Stuff a holder keeps is a `~name` relation
  on that holder ([mql.md](./mql.md) § Relations); a document is named
  through its kind's words (`DocumentCatalogue.named`). Everything else —
  a thing not yet made (a yard's hull, a tariff's service, a carcass's
  cut), a holder's own part (a mine face, a plat lot, a position), a
  collection record by its chosen name, a label a player gave — is the
  **holder's own method** (`appNamed(text, among): NameAnswer<string>`):
  its entries mapped to keywords and a title, and one `nameAmong` call.
  Nothing is made `Visible`, and nothing is put into MQL, in order to be
  nameable: MQL finds runtime Stuff only, and the holder describes its
  own entries. A fixed vocabulary (`on|off`) is `type: enum`; a search
  (`help search`) is not a name.

---

## Where a thing is, in the viewer's words (the which build)

`Containable.whereFor(viewer)` says where a thing is as the viewer would say it:
*in your right hand* (a `WieldableMixin` slot, worded by `Slotted.slotWord`
— `hand:right` is *right hand*), *you're wearing*, *you're carrying*, *on the
shelf* (its placement word and the host's handle), *here*, *in the crate*,
*nearby* — or `''`. `AetherHosted.whereFor(viewer)`: `''` for the viewer's own
app (*your calendar*), *on your phone*, *on the phone here*. `which` names each
source by its handle (`handlePhrase().bare()`), its definite phrase, and this.

## Where the pieces live

| piece | file |
|---|---|
| the value object + both vocabularies | `lib/description/NounPhrase.ts` |
| **building one** (`phrase` · `properPhrase` · `articleFor`) | `api/grammar.ts` |
| the recorded name (`withoutArticle`) · naming a non-Stuff entry (`name`) | `api/grammar.ts` |
| `register` | `lib/description/Visible.ts` |
| `presentationPhrase` · `handlePhrase` · `describeFor(viewer, form)` · the `kindPhrase`/`unnamedPhrase` hooks | `lib/stuff/Stuff.ts` |
| the rung read (`rungFor`, `RungRead`) and the organism's answers to the hooks | `lib/species/Organism.ts` |
| form resolution on the wire | `api/mml.ts` |
| the recognition face | `platform/idea/api/RecognitionLogic.ts` |
| the occupant block | `platform/idea/api/SocialLogic.ts` |
| `noun` · `getPositionNoun` | `lib/employment/{Position,Employed}.ts` |
| `anonymity` | `lib/social/Channel.ts`, `platform/idea/catalogue/ChannelCatalogue.ts` |
| the gate | `scripts/check-presentation.ts` |

**See also:** [messaging](./messaging.md) (the render seam) ·
[belief](./belief.md) (recognition, disguise) ·
[identity](./identity.md) (the rungs) · [chat](./chat.md) ·
[naming slate](../slates/engine/naming-slate.md) (minimal-distinguishing
rendering — claimed in a docstring for years, **never built**).

## ⭐ `broadcasting` — the on-air marker (broadcast-ready D9)

While a player is on air (`BroadcastMixin.isOnAir()`), `look`'s presence
line adds `broadcasting` beside `away`, the person chip's status says so,
and the room's look adds a state line — *"A broadcast reaches this
place."* (source label `Broadcast`) — when anyone in it is on air. A
thing's state lives in its status or a line reading its own state, never
a second voice bolted onto the description. A statement, not a gate.

## History

- **The forums build (`55e8cf644b..e8969598d3`, 2026-12, W12).** `bare` became the name in
  full (`Named.getNameInFull()`), and a person known by their own given
  name is named in full under `acquainted` — bylines, chat, the member
  list, mentions and the person tooltip (`PlayerApi.nameInFullOf` off the
  record). Owner: *"it should give full names."*
