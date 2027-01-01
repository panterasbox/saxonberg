# Emotes

The emote subsystem turns expressive acts (`wave`, `smile`, `bow`,
`cry`, free-form `:scratches his chin`) into the same per-audience
`Scene` plumbing that powers `say` and `dm`, with an authored catalog
of grammar templates rather than a single fixed prose form. ⭐ **The room
carries emotes** (aether-devices D7): an emote in a place reaches every
sensor there, NPCs included, with no modality; only an emote to someone
ELSEWHERE rides the `emotive-esp` modality, and needs a tuner at both
ends. The substrate ships as part of the social-cluster build
(2026-06): a `SoulMixin` on every `Character`, an `Emote` Document
catalog backed by MongoDB, a `SoulCatalogue` singleton holding the
runtime verb→Emote cache, and a thin `SoulApi` facade consulted by
the verb dispatcher. The slate at
[emotes-slate.md](../slates/engine/emotes-slate.md) stays live as the
register of design space not yet built.

## What emotes are vs. what they aren't

An emote is an **expressive act**: a character performs a gesture or
display, and the act is perceived as a single coherent event by
everyone in the audience. The wire body is server-rendered natural
language (`Bobalu waves at Iffy.`), composed once on the server with
the actor's identity attributed structurally via `<name>`. Emoji,
when present, ride as a payload glyph (`👋`) for the client to
render alongside or in place of the prose — never as the primary
representation.

**Why prose is primary** (graduated from the emotes slate, 2026-09):
natural language makes each emote distinct, scales to a huge
vocabulary, supports abstraction — the `bogleg` lineage, a typo'd
`boggle` that became its own word, then `bog`, `boglegged`,
`almightybogleg` — and keeps NPC expression in-fiction instead of in
the uncanny valley. And the glyph, where there is one, is **chosen by
the recipient**, not the sender: the server emits both shapes once and
the viewer's `social.emote.render` setting picks (the same
calculate-once / serialize-differently discipline as the pedagogical
seam), so a reader can keep emoji from players while suppressing them
from NPCs. The sender never forces a glyph onto the reader. (The
per-channel client toggle is Layer 2 — *What's deferred*.)

Emotes are NOT speech. Speech rides `VocalMixin` (acoustic, propagates
through the `HearingModality` walk, gated by atmospheric medium and
hearing organs). An emote is **two scenes** (`SoulMixin.sendEmoteScenes`):
the **room** — self, everyone sharing the actor's place, a target standing
there — stamped with NO modality, so every sensor receives it and an NPC's
`emote` witness fires; and **past the room** — one `toTarget` frame to a
target elsewhere, stamped `emotive-esp` and gated at the receiver (where a
person HOLDS it until they can take it — [aether-devices.md](./aether-devices.md)).
Emotes get no sense of their own: the room scene's missing modality is a
statement about the carrier, true of every emote.

Emotes are NOT state changes. An emote mutates zero world state —
`emote()` composes and sends a Scene and does nothing else. That is the
line against the posture subsystem (`sit` / `stand` / `kneel` / `lie`
change occupancy and `Posed` — [posture.md](./posture.md)): `bow` the
expression is an emote though it rhymes with a posture, and a posture
verb that happens to narrate is still not an emote. If an action changes
the world, it is not an emote.

`SoulMixin` is **composed natively** on every `Character` (Avatar +
NPC) and is not augment-gated. The diegetic story is that *making*
expression is innate to a person; only the ESP carrier that
conveys it remotely is gated — a player's remote emote asks the person's
`sendOrHold` first (the catalog-emote fallback in `CommandGiver`), and
`Soul` sends the remote frame only from a tuned actor (an NPC never is —
its leg is a skip). ⭐ Local emote works without any tuner: the room
carries it.

NOT for: speech (use `VocalMixin`); aether comms (use `AetherMixin`);
the per-recipient sensorium check (the modality stamp + the shipped
`SensorMixin.filterMessage` do that automatically).

## The `Emote` value shape

An emote is one `documents` row of **`kind: 'emote'`** (content-packs
wave 2 — the former `emotes` collection was collapsed into the document
store by a one-time boot migration, `_id`s preserved). `lib/social/Emote.ts`
is the **value shape** over that row's `data` — not a `Document` subclass
any more:

```typescript
export class Emote {
  path: string = '';            // the document's path (the edit/delete address)
  verb: string = '';
  searchTerms: string[] = [];   // catalogue lookup words — NEVER dispatched
  grammar: EmoteGrammar = { slots: {}, template: '' };
  echo: EmoteEcho = 'default';
  emoji?: string;
  tags: string[] = [];
  valence: number = 0;
  static fromDocument(doc: StoredDocument): Emote;   // validates verb + grammar.template
  toData(): Record<string, unknown>;
}
```

`verb` is the canonical lookup key and **the only word that dispatches**.
⭐ It is the document's **path leaf** (`/expression/emotes/body/wave` → `wave`),
not a field in the file (documents path identity, 2026-11-09 — the
`verb:` line and the `{kind, data.verb}` unique index are gone): the kind
declares the leaf as its typed word, so a second pack shipping the same
verb is refused at install, naming both ([content-packs.md](./content-packs.md)).
`searchTerms` replaced `aliases`: an emote's synonyms (`greet` ← `hi`,
`hello`) are lookup words for `soul search`, never a second dispatch
namespace — `;hi` does nothing, `soul search hi` says it is `greet`.
(`aliases` was a second dispatch namespace that shadowed `AliasMixin`.) `grammar` carries the Liquid
template plus per-slot metadata (see next section). `echo` reserves
the future remote-emote echo policy. `emoji` is the optional single
glyph, surfaced on the payload alongside the failsafe prose body.
`tags` is the reactions / classification hook — now consumed: the
reaction layer groups chips by `tags[0]` (see
[reactions.md](./reactions.md)). `valence` is the **signed renown value**
of the emote *as a reaction* (esteem `+` / notoriety `−`; default `0` =
neutral) — the renown recompute reads the verb→valence map via
`SoulApi.all()`. Per-emote valence lives here, on the emote, deliberately
*not* as a central config map (seeded in `emotes.yaml`: cheer/applaud/
clap/laugh/grin/agree `+1`, scowl/glare/frown/disagree/groan `−1`). See
[renown.md](./renown.md).

`Emote` is a **catalog record, not a Stuff**. Plain data records
that don't participate in the clone pipeline live on the Document
track — cheap reads, no construction sentinel, no proxy. Catalog
records don't ride the clone-pipeline HMR path; author edits via
`soul edit` are write-through to both Mongo *and* the live
`SoulCatalogue` cache, so same-process authoring lands immediately.
Cross-process cache invalidation is a known v1 limitation.

## The grammar substrate

`EmoteGrammar.ts` defines the authoring vocabulary and the runtime
binder + renderer. Three slot kinds: `stuff` slots resolve via MQL to
a `Stuff` ref (typically the emote target), `free` slots accept
arbitrary text (manner clauses, adjectives, fragments), and `enum` slots
take a word from a list — inline `values`, or an `emote-vocabulary`
document named by path (`vocabulary:`).

⭐ **`enum` is the moderation foundation** (moderation-go-live D15,
revived by its W2). A fill from the list is authored bytes; a fill from
outside it is the person's own words. An `open: true` enum takes both,
so nobody else notices it — but a person held to emotes (`mod mute
--emote-only`, or a node put in emote-only) may use only the list. The
seven emotes that take a `manner` (bow, cry, dance, ponder, sigh, think,
yawn) name the manner vocabulary, `/expression/vocabularies/manners`
(about thirty adverbs, a draft for the owner to edit), with `open: true`.
The `SoulCatalogue` reads each vocabulary by path the first time a slot
names it, keeps its words beside the emote cache (never written back
into the emote row), and drops them with the cache; a vocabulary that is
not installed admits no word, which fails closed. `Emote.freeSlotsOf(fills)`
is the one classification — the binder reports it and `Soul.emote` asks
it again for the admission question. A closed enum (no `open`) refuses an
outside word at bind. The slate's `literal` stays dropped: it is the
template text the author already writes.

```typescript
export type SlotKind = 'stuff' | 'free' | 'enum';

export interface EmoteSlot {
  kind: SlotKind;
  optional?: boolean;
  scope?: string;       // for `stuff` slots; default 'online'
  vocabulary?: string;  // for `enum`: an emote-vocabulary document's path
  values?: string[];    // for `enum`: words inline
  open?: boolean;       // for `enum`: also take other words (as free fills)
}

export interface EmoteGrammar {
  slots: Record<string, EmoteSlot>;
  template: string;
  verbForm?: { self: string; third: string };
}
```

A single Liquid template per emote handles every slot-presence
permutation via `{% if %}` conditionals — no four-permutation
matrix, no template-key cascade. The renderer pre-binds
audience-specific variables before invoking `ProseApi.format`:
`actor` swaps "You" / `<name>`, `target` swaps "you" / `<name>`,
and the verb-conjugation helpers `s` / `es` / `ies` swap `""` /
`"s"` and `"y"` / `"ies"`. A wave grammar looks like this:

```yaml
# documents/emotes/body/wave.emote.yaml — the verb is the file name
emoji: "👋"
tags: [greeting]
grammar:
  slots:
    target: { kind: stuff, optional: true }
  template: "{{ actor }} wave{{ s }}{% if target %} at {{ target }}{% endif %}."
```

Rendered for the self audience with no target: `You wave.` For the
peer audience with `target = Iffy`: `Bobalu waves at Iffy.` For
Iffy's target audience: `Bobalu waves at you.` Irregular verbs
declare the optional `verbForm` override which exposes a `verbForm`
variable to the template.

`EmoteGrammarRunner.bind` walks the speaker's positional tokens
against the slot map in YAML order, consuming one token per slot.
`stuff` slots resolve through `MqlApi.resolveOne` at the declared
scope (default `'online'`). Optional `stuff` slots skip-on-mismatch,
so `;wave happily` binds against the same grammar as `;wave iffy`:
the optional `target` slot fails to resolve "happily" as a Stuff,
the cursor moves on, and a following `free` slot consumes the
remainder. The last slot in YAML order is greedy if it's `free`.

`EmoteGrammarRunner.render` builds the per-audience context and
runs the template through `ProseApi.format`. The Mml-aware escape
ensures Mml fragments emit verbatim while raw strings (slot fills)
get the five-entity escape.

## `SoulMixin` — rendering and verb-side send

The name is the LPMud term of art: on soul-lineage MUDs the emote /
feelings subsystem is *the soul*. `Soul` names the capability
(`SoulMixin`, `interface Soul`, `SoulApi`, `SoulCatalogue`); `Emote`
names the record and the act (`class Emote`, `emote()`, the `emote`
verb), so the two never collide.

`SoulMixin` composes onto `Character` and exposes two render
methods plus two send methods:

```typescript
export interface Soul {
  renderEmote(emote: Emote, opts?: EmoteOptions): EmoteBodies;
  renderFreeForm(text: string, target?: Stuff): EmoteBodies;
  emote(emote: Emote, opts?: EmoteOptions): void;
  emoteFree(text: string, target?: Stuff, inReactionTo?: string): void;
}
```

`EmoteOptions` carries an optional `inReactionTo?: string` (and
`emoteFree` a matching 3rd arg): the `commandId` of a prior act this
emote *reacts to*. When set, the send pokes the reaction layer
(tally/threshold/suppression) before composing the Scene; absent, it's
an ordinary emote. A non-reaction emote is itself a reactable act. The
reaction substrate rides this one send path wholesale — see
[reactions.md](./reactions.md).

`EmoteBodies` is the per-audience triple `{ self: Mml, peer: Mml,
target?: Mml }`. `renderEmote` runs the grammar renderer three
times (self / peer / target) and returns the triple; `renderFreeForm`
wraps the player-supplied text in `Mml.markdownToMml` with the
speaker's perceiver mention resolver, then composes the self / peer
bodies inline (`You ${parsed}.` / `${actorName} ${parsed}.`). The
target frame, when there is a target, reuses the peer body because
the cockpit's per-viewer rendering substitutes "you" for the
target's own `<name>` / `<mention>` match.

The `emote` / `emoteFree` methods are the in-room verb-side default,
parallel to `VocalMixin.say`. The peer-audience routing follows the
**Containable-wins rule**: an actor that's Containable broadcasts
to peers; a pure-Container actor (a haunted location) falls through
to `toContents`.

```typescript
// simplified — the real sender is SoulMixin.sendEmoteScenes (two scenes)
emote(emote: Emote, opts?: EmoteOptions): void {
  const actor = this as unknown as Stuff;
  const bodies = this.renderEmote(emote, opts);
  const scene = MessageApi.scene(actor)
    .topic('act.emote')            // the ROOM scene: no modality
    .toSelf(bodies.self)
    .payload({ verb: emote.verb, emoji: emote.emoji, tags: emote.tags });
  if (opts?.target && bodies.target) {
    scene.toTarget(opts.target, bodies.target);
  }
  if (MixinApi.isContainable(actor))      scene.toPeers(bodies.peer);
  else if (MixinApi.isContainer(actor))   scene.toContents(bodies.peer);
  else throw new Error('...');
  scene.send();
}
```

The rendering surface (`renderEmote` / `renderFreeForm`) lives on
the mixin **regardless of routing**. Channel-routed and
DM-handle-routed emote paths call the render methods to get the
triple, then compose their own `Scene` with a different audience
(channel members instead of in-room peers) — that is the contract for
them; **no such path is wired yet** (`renderEmote` / `renderFreeForm`
have no caller outside the mixin — see *What's deferred*). The mixin is not a
router; rendering consistency lives in the mixin, audience
computation lives at the dispatch site.

`SoulMixin` also contributes the `social.emote.render` setting
(`text | emoji | both`, default `both`) to the `EnvironmentMixin`
schema. The server always emits both shapes; the client picks per
setting.

⭐ **Soul is emotes only** (owner, 2026-12-17). Introductions and
pointing out — `introduceSelf`, `introduceOther`, `pointOut`,
`introduceOnChannel`, the `introduce`/`point` verbs and the
`social.autoIntroduce` / `social.autoIntroduceChannels` settings — are
`AcquaintanceMixin`'s (`lib/social/Acquaintance.ts`, on every
`Character`): *making yourself, others and what you know known to
others.* See [belief.md](./belief.md) and
[npc-dialogue.md](./npc-dialogue.md).

## `SoulCatalogue` + `SoulApi`

The verb→Emote runtime cache lives on a Stuff singleton,
`/platform/idea/catalogue/SoulCatalogue`, sibling to
`/platform/idea/registry/EventRegistry` per the singleton-in-`obj/` convention. The
catalogue extends `Idea` composed with `onCreate` —
the `onCreate` hook warms `cache: Map<string, Emote>` from
`DocumentApi.listOfKind('emote')` after `PackApi.install` has
reconciled the `expression` pack. The map is keyed by **canonical
verb only**; a second index (`bySearchTerm`: term → verbs, over each
emote's verb, tags and `searchTerms`) serves `search` and nothing else.

The catalogue carries the live mutation surface (`resolve` / `search` /
`resolveAny` / `mint` / `edit` / `delete` / `setDisabled` / `all`).
`mint` writes `EMOTE_MINT_BRANCH/<verb>` — `/expression/emotes/<verb>`,
the extent the **soul committee** holds title over (content-packs wave
3; the `expression` pack's `requires.title` claims `/expression` for
the `soul` group, which the platform pack declares and the Prime
Minister's seat owns) — through `DocumentApi.save`, whose document gate
is the same title the verb checks, *and* indexes it into the cache;
`edit` mutates in place, re-runs `save()`, and re-indexes; `delete`
drops cache entries and `Document.delete()`s the record.

**`disabled`** (`Emote.disabled`, persisted only when true) switches a
verb off without losing it: `resolve` answers `null` for a disabled
emote (`;wave` does nothing), `all` and `snapshot` omit it, and
`resolveAny` — the author face's read (`soul show` says "disabled") —
still returns the row. `setDisabled(verb, flag)` writes the row back
with the flag set: an *edit* under three-way reconcile, so a pack
update over a disabled row is a conflict, not a silent re-enable. `canDestruct` refuses —
`Application` resolves the catalogue lazily and expects it to stay
live for the process lifetime.

```typescript
public async resolve(verb: string): Promise<Emote | null> {
  const map = await this.ensureCache();
  return map.get(verb.toLowerCase()) ?? null;
}
```

`SoulApi` (`mud/api/soul.ts`) is the thin caller-facing facade. Its
five methods (`resolve` / `mint` / `edit` / `delete` / `all`) are
1:1 delegates to the catalogue singleton, plus `invalidateCache`
for the wizard `reload` flow. The Api holds **no state of its own** —
the catalogue Stuff is the live state, and `SoulApi.#catalogueRef`
is just a cached pointer resolved through
`StuffApi.findByTemplatePath`. The class ends with
`SecurityApi.decorateApiClass(SoulApi)`. The shape: a Stuff singleton owns the data, an Api
thin-wraps it for the stable caller-facing surface.

## Dispatch paths

⭐⭐⭐ **Emotes are not verbs; the sigil decides** (the reversal, decided
2026-11-08 and built 2026-12-17 — emotes-slate § "Reversal"). Every
catalog word used to compete with real commands for its name (`bow` vs
posture, `point`, `spin`), and a typo'd command silently became an
emote. Now there is one meaning per sigil and no guessing:

| you type | you get |
|---|---|
| `;pbride` · `emote ;pbride` · `;pbride iffy` · `;smile evilly` | the **catalog** emote (slots bind as always) |
| `:is taking it easy.` · `emote is taking it easy.` · `emote :is taking it easy.` | **free-form**, word for word |
| `emote pbride is my favorite emote` | free-form — *Bobalu pbride is my favorite emote.* |
| `;pbridee` (a miss) | refused, reason row `emote-unknown`: *No emote `pbridee` — `soul search pbridee`?* — never a silent fall to free text |
| `smile` (bare) | whatever the verb space says — usually `unknown-verb` |

**The parser (`lib/command/parsers/msh.ts`).** One pre-tokenization
hook: `detectEmotePrefix` matches an optional `emote `, then `;` or `:`
followed by a word-starting char (letter or underscore) — so `chat foo
:)` and `emote ;)` are not emotes. `stripEmotePrefix` turns `;word …`
into `word …` (msh stamps `parsed.emotePrefixed = true`) and `:text`
into `emote text` (unflagged — it IS the `emote` verb, with its
validators and its `agents: refused`). The `script` parser hands any
sigil line to msh before lexing, so `emote ;wave` is never two
statements. An alias body that leads with a sigil parses the same way
(`alias smile ;smile` is the muscle-memory answer; no default alias set
ships, since one would bring the collision back), and an alias never
shadows a `;word` line.

**(a) Catalog emote (`;wave iffy`).** `CommandGiver._runChain` routes a
flagged line to `_runCatalogEmote` **before any verb is matched** —
`;point` is the emote though `point` is a verb. It asks the `emote`
view's agent refusal, `SoulApi.resolve(parsed.verb)` (a miss refuses
`emote-unknown`), binds slots via `EmoteGrammarRunner.bind`, asks the
sender's tuner for a target elsewhere (held, never silent), and calls
`speaker.emote(emote, { target, fills })` — **no controller, no
synthesized command model, no YAML view**.

**(b) Free-form `emote <text>` / `:text`.** A normal YAML verb
(`emote.yaml`) dispatches to `EmoteController`, which checks for
`SoulMixin` composition and calls `speaker.emoteFree(model.body)`.

`react` and an NPC's `emote()` call never used the bare word and are
unchanged. ⚠ A sigil line is recognized at the start of a typed line
only: inside a multi-statement script a statement is bound against the
verb space, and an emote there is `emote …`. ⚠ `chat` parses neither
sigil yet (a leading sigil is posted as literal text) — the
channel/remote-audience path adopts this grammar when it ships
(§ What's deferred).

## The `soul` authoring suite

The author surface is `soul make / edit / delete / disable / enable /
show / list / search`, **one controller per subcommand** over
`SoulControllerBase` (`platform/idea/cmd/social/Soul<Sub>Controller.ts`;
bare `soul` is `SoulListController` — controllers-are-io D9) — the mutations gated by title over the soul
committee's extent (see *The client read face*). The verb is gated by composition — `AuthorMixin` contributes
`social/soul.yaml` to its `commandContributions.self`, paralleling the
existing `clone` / `reload` / `eval` / `teleport` AuthorMixin
verbs. When the access slate lands the gate moves mechanically to
`AccessApi.can(actor, 'soul.author', null)`.

`soul make <verb> <yaml-or-json-spec>` mints a new `Emote` via
`SoulApi.mint`. The spec is a greedy remainder; both YAML and JSON
parse paths are tried. `soul edit <verb> <field> <newvalue>`
updates one of `template` / `grammar` / `searchTerms` / `tags` /
`emoji` / `echo` and re-saves through `SoulApi.edit` (which both
persists and re-indexes the cache). `soul delete` drops from cache
and the store (`DocumentApi.delete`); `soul show` prints the record;
`soul search <term>` lists every emote a word finds (by verb, tag, or
search term); `soul list` enumerates
the cache.

Every author edit is write-through to **both** Mongo and the
`SoulCatalogue` cache, so a freshly minted `bogleg` is immediately
resolvable on every dispatch path without restart.

## Topic and modality

Emote frames stamp `topic = 'act.emote'`, a single
leaf for both catalog and free-form emotes; payload distinguishes
(`{ verb, emoji, tags }` for catalog, `{ freeForm: true, text }` for
free-form). The leaf is authored as a `topic` document at the platform
pack's `documents/topics/act/act.emote.topic.yaml` (an excerpt):

```yaml
family: "act"
label: "Expression"
communicative: true
description: "A gesture, a glance, a laugh. Body language rather than words."
```

The message pipeline loads it with the rest of the vocabulary on the
first scene ([topics.md](./topics.md)); the cockpit's filter
drawer / gutter tooltip / topic-aware styling all consume the
descriptor with no further wiring.

The `emotive-esp` stamp rides ONLY the remote scene. Reception gating is
the shipped per-frame modality system at `SensorMixin.filterMessage`,
after the person's line: a person whose line cannot show it now misses it. The room scene carries no stamp, so an NPC —
which has no aether sense and never will — perceives every emote made in
its room (an NPC's `reacts` brain fires; no bar NPC carries one since the 2026-12 cast restart). See
[aether-devices.md](./aether-devices.md).

## Universal ESP target delivery

A catalog emote's `stuff` slot resolves at `scope: 'online'` by
default — the target may be in any room, on any zone, anywhere a
spawned `Avatar` or NPC exists. A target in the same place is in the room
scene; a target elsewhere gets the remote scene — a `.toTarget` frame
through `onMessage` regardless of room boundaries, stamped
`emotive-esp`. The peer audience (`.toPeers`) always uses Containable
scope.

This is the slate's "smile at iffy across the world" model, with a tuner
at both ends: the sender's is asked before the emote runs (a line that
cannot go is held whole), the receiver's at reception. The same `scope: 'online'` shape powers
`dm`'s target resolution.

## Starter roster — the `expression` pack

The starter catalog (34 entries) is the **`expression` content pack**
(`packages/content/expression/documents/emotes/<verb>.emote.yaml`, one file per
verb; the basename IS the key — a file whose `verb:` disagrees fails the
pack at `read`), installed at `/expression/emotes/<verb>` by
`PackApi.install` and reconciled **three-way** thereafter: an author's
`soul edit` is **kept** when the pack file did not change, a changed
pack file over an untouched row updates it, both changed is a conflict
for `pack diff` / `pack resolve` ([content-packs.md](./content-packs.md)).
The roster covers greetings, joy / approval, displeasure, surprise,
playful, and abstraction registers (the pack README lists them by
section). The former `EmoteSeeder` + `mud/config/emotes.yaml` are gone;
the collapse migration carried an existing dev DB's rows across with
their `_id`s and the first install adopted them in place by `verb`.

## The client read face — `SoulApi.snapshot()` (Wave 6)

The catalogue had one reader surface, `soul list` — then gated as the
**authoring** face. Players need to see the palette they can already
type, so Wave 6 added a player-readable projection.

`SoulCatalogue.snapshot()` → `EmoteCatalogueEntry[]`: canonical verbs
only, each with its emoji, tags, `searchTerms` (the picker's typeahead
corpus — never cells of their own) and declared slots
in **declaration order**, which is the order `EmoteGrammarRunner.bind`
consumes tokens in. `required` is derived from the author's `optional`
flag rather than restated. `soul list` / `show` / `search` are open to
anyone since content-packs wave 3; the mutations (`make` / `edit` /
`delete` / `disable` / `enable`) are **title**: each mutating controller asks
`SoulControllerBase.refuseUnlessCommittee`, which checks
`AccessApi.canAtPath(giver, 'write-document', <the existing row's path,
else the mint branch>)` — the soul committee's extent, so a non-member's
`soul disable nod` is refused as "the soul committee holds the emote
catalogue". There is no `requiresCoreAccess` validator any more (the
`core` group is gone — [access.md](./access.md)).

### ⭐⭐ It is fetched, not pushed — `GET /api/emotes`

It rode `ConnectionEstablishedPayload` first, beside `topicCatalogue`.
**That is the wrong home for something expected to grow**: `PlayerMixin.enter()`
runs on **reconnect** as well as fresh login, so a flaky connection
re-shipped the whole catalogue every drop — onto a packet already
carrying the topic catalogue, the news window and the frame backfill.

The catalogue is authored, global, and changes only when somebody runs
`soul make`, which is the textbook case for HTTP caching. So
`backend/EmoteRoutes.ts` serves it read-only on the {@link HelpRoutes}
pattern with a **strong ETag over the payload**, and the client fetches
**lazily, on the first reaction affordance opened**:

| | bytes |
|---|---|
| reconnect | 0 |
| later session, unchanged catalogue | 0 (`304`) |
| player who never reacts | 0 |

⚠ The ETag is a hash of the payload, not a version counter: `soul mint` /
`edit` / `delete` write through to the cache, and a counter would be a
second thing to remember to bump. A hash cannot drift from what it
describes.

⚠ `Cache-Control: private, no-cache` means *revalidate*, not *do not
store*. A `max-age` would serve a stale catalogue for its duration, and
an author who mints an emote should see it next session rather than next
hour.

⚠ **`reactableTopics` deliberately stays on the connection payload.** It
is four strings and it gates whether the `＋` exists at all; a client
that had to fetch before deciding whether to offer anything would flash
the affordance in and out.

⚠⚠ **A failed fetch is not an empty catalogue.** The route answers `503`
rather than `[]`, and the client holds a distinct `failed` state. An
empty catalogue is a legitimate answer — a world with nothing authored —
which the picker renders as "no emotes authored yet"; a failure that
looked identical would be an unwired state wearing an empty state's
clothes, and the client would cache the lie.

⭐ The client draws its picker from this **and from nothing else**. It
previously drew from a hardcoded six-entry `{ verb, emoji }` array; a
hardcoded pairing drifts from the catalogue with nothing failing when it
does. See [reactions.md § The emote picker](./reactions.md).

## What's deferred

Each of the following stays in [emotes-slate.md](../slates/engine/emotes-slate.md)
for a future build. The data shape ships now where deferring would
later force a migration; the **behavior** doesn't run in v1.

- **Layer 2 client-side emoji rendering.** The
  `social.emote.render` setting and the `emoji` payload key both
  ship. The client-side toggle (text / emoji / both per channel) is
  incomplete; v1 always renders the prose body.
- **Layer 3 honorary / entitlement gating.** The Twitch-flavored
  status-badge model (instructor-only emotes, cohort emotes,
  achievement-gated glyphs) is out entirely. No `requires` field on
  `Emote`, no predicate seam. When the first real entitlement
  source ships, it brings its own schema field; document migration
  for one optional field is cheap.
- **Layer 4 reactions + tags aggregation** — *since shipped*: the
  `react` verb, the gutter number → `commandId`, act-scoped tallies and
  chips grouped by `tags[0]` are [reactions.md](./reactions.md).
- **Channel / remote-audience emotes.** No dispatch path composes an
  emote to a channel's members or a DM's parties; only a directed
  *target* crosses rooms (§ Universal ESP target delivery). The
  render/route split above is the seam such a path plugs into; the
  audience design (in-room · channel · directed-remote) and the
  provenance label are in the slate's § Reach / § Provenance.
- **Echo routing.** The `Emote.echo` field reserves the data shape
  (the slate's `social.emote.echo` setting is **not** declared — only
  `social.emote.render` is in `SoulMixin.settings`), and the
  *second-audience shadow performance* — bystanders in Bobalu's
  current room seeing him performing a wave even though the wave
  was a channel emote — doesn't run in v1. It waits on the channel
  path above.
- **Live cross-process HMR.** Author edits via `soul edit`
  invalidate the local-process cache write-through; multi-process
  authoring needs a restart in v1.
- **Wizard-tier authoring GUI.** v1 ships the `soul` verb suite. A
  rich web editor that layers on the same verb-and-Api substrate is
  anticipated but not in this build.

## Related

- [messaging.md](./messaging.md) — `MessageApi.scene` /
  `MessageFrame` / `SensorMixin` / the lone delivery chokepoint;
  emotes invent no new delivery plumbing.
- [augmentation.md](./augmentation.md) — `AetherMixin`,
  `_grantsModalities`, the baseline `AetherImplant` that confers
  `'emotive-esp'` to every Avatar.
- [senses.md](./senses.md) — per-frame modality attribution at
  `Scene.modality(name)` + `SensorMixin.filterMessage`, sensorium
  composition, the seven `Modality` singletons.
- [command-routing.md](./command-routing.md) — the dynamic-verb
  resolver branch in `CommandGiver._runChain`, the per-giver
  recency stack, schema delivery.
- [topics.md](./topics.md) — the `topic` documents, authored topic
  descriptors, the `act.emote` leaf.

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### Emotes Stay Side-Effect-Free; Functional Interactions Are Afforded Verbs
> **ap** · reach `local:emotes` · guard `judgment` · caught `review` · live
> **Rule:** Don't let an emote do things in the world — give the function a real afforded verb on its object (or `use`); emotes stay expression.

An **affordance is a promise**: "this is a real functional command you can
hook into right now." The affordance list (surfaced contextually, previewed
on hover in the client) is the player's discoverability contract and the
answer to "how do they learn the verbs without memorizing a palette." That
contract only holds if **emotes never silently *do* things** — the moment
some emotes are load-bearing and others are pure expression, the player has
to memorize which is which, and the affordance list stops being trustworthy.

So the two namespaces stay disjoint:

- **Functional object interactions are real, afforded verbs**, localized to
  the thing (or actor capability) that affords them. More real verbs is not
  the smell — an unafforded, must-memorize palette is. The affordance system
  *is* the answer to verb-proliferation worry.
- **Emotes are expression only** — no functional world-effects. They ride the
  Soul/`EmoteGrammar` surface, always available, and produce messages, never
  consequences.
- **`use` / a generic `Usable` responder is the fallback** for interactions
  not worth minting a named verb — the catch-all *beneath* afforded verbs,
  not a replacement for them.

#### BAD (function smuggled into the emote namespace, or a gesture-verb command squatting it)

```typescript
// A 'blow' command wired so objects respond to the blow EMOTE — now the
// player must learn which emotes are load-bearing. OR a global 'blow'
// gesture command that collides with the expressive `blow <kiss>` emote.
// Either way the affordance contract is muddied and the namespaces fight.
```

#### GOOD (real afforded verb for the function; emote stays dumb)

```yaml
# The whistle affords its own functional verb; the affordance surfaces it
# only when a whistle is in hand. `blow <kiss>` stays a pure emote.
# Whistle.ts:
#   static commandContributions = { inventory: ['device/blow.yaml'] };
```

**A functional verb that collides with a natural emote word is itself a
smell.** `wind` / `switch` / `fold` / `open` / `lock` are nobody's emote and
never collide; only gesture-shaped words (`blow`, `poke`, `push`, `kick`,
`knock`) do. A collision means *either* the interaction is really expressive
(make it an emote, no function) *or* pick a non-gesture verb / route it
through `use`. The whistle's `blow` is the deliberate exception — a genuinely
functional act that happens to wear an emote's word, kept local to the
whistle so the affordance context (whistle in hand) carries it. Don't distort
the whole design around one overloaded English word, and don't generalize a
`Blowable`-style per-gesture capability: "anything can be blown, only some
respond" is a *responder*, not an object type — and the responder, if you
ever need it, hangs off `use`, not a new gesture-verb layer.
