# PerceiverMixin

Owns the verbs of perception: `look`, `scry`, `find`, the
five sense verbs (`smell`, `listen`, `feel`, `taste`, `sense`), and
`assess` (a body's condition/wounds — medicine-gated detail out of
combat, the costed fog-graded tactical read mid-fight). Composed on
`Character`, so every Avatar and NPC inherits the perception verb
surface.

The split is by responsibility. Three mixins co-compose on
Character:

- **`Sensor`** (`lib/message/Sensor.ts`) — receives scene output.
  `handleMessage(frame)`. The substrate any host needs to be on
  the receiving end of `MessageApi.scene(...)`.
- **`Visible`** (`lib/description/Visible.ts`) — can be perceived.
  Owns descriptions and keywords. Contributes **no verbs** — pure
  target shape.
- **`Perceiver`** (`lib/description/Perceiver.ts`) — issues
  perception verbs. Contributes `look` / `scry` / `find`
  plus the five sense verbs (`smell` / `listen` / `feel` / `taste` /
  `sense`) and `assess` on the **actor-side** bucket (`self`).

The split fixes a semantic conflation: `Visible` used to contribute
`look` to both `self` and the target-side buckets
(`environment` / `inventory` / `peers`). The `self` part read as
"I can be looked at therefore I can look" — the role inversion
that motivated splitting Perceiver out. The target-side part read
as "a visible thing nearby grants me the verb to look" — a
subtler inversion: the actor's capability shouldn't come from a
target's existence. Compare a `Throne` contributing `sit` on
`environment`: that one is correct because `sit` only exists as a
verb-against-that-specific-target, whereas `look` is a
perceiver-side verb that takes any reachable Visible as a target
via scope resolution. So Visible drops verb contributions
entirely; Perceiver is the sole source of `look`.

## Composition

`Perceiver extends Sensor` (interface-level). At runtime, every
Perceiver also composes Sensor — the perception verbs render
descriptions and send output back through the perceiver's own
Sensor channel. Documenting the prereq at the type level lets
consumers narrowing via `MixinApi.isPerceiver(host)` reach the
Sensor surface without a second narrow.

Composition slot on Character (innermost to outermost):

```
Named → Organism → Slotted → BodyPlanSlots → Posed → Gendered →
Sensor → Perceiver → Perception → Vocal → Soul → Visible →
Containable → Container → Engaged → Mobile → CommandGiver
```

`Perceiver` sits adjacent to `Sensor` so the chain reads
"perceiver layer right above the sensor substrate."

## Verbs

| Verb | Bucket | Lives where | Gated by |
|---|---|---|---|
| `look` | `self` | PerceiverMixin | — (plural: a set or several things is a list) |
| `watch` | `self` | PerceiverMixin | — (the stream form refuses a non-player; `watch horizon` is any perceiver's) |
| `scry` | `self` | PerceiverMixin | — |
| `find` | `self` | PerceiverMixin | — |
| `smell` | `self` | PerceiverMixin | `requiresSmell` |
| `listen` | `self` | PerceiverMixin | `requiresHearing` |
| `feel` | `self` | PerceiverMixin | `requiresTouch` |
| `taste` | `self` | PerceiverMixin | `requiresTaste` |
| `sense` | `self` | PerceiverMixin | — (gestalt) |

⭐ **Beyond the room** (the maritime build's revision 1): `query horizon`
lists what can be seen from here that is not in the room — the `horizon`
MQL scope, `PerceptionApi.horizonFor`; `look horizon:<it>` reads one like
any visible thing. `watch horizon` keeps a watch (an engagement told only
what changes). Nothing beyond the room is ever appended to a room's own
`look`. See [expanse.md § Perception at range](./expanse.md).

⭐⭐ **Looking at many things** (revision 2, amended 2′). Three verbs,
one question each. **`look` takes ONE thing** — *what is this like?* — and
a name matching several asks which; a set given to it (`look horizon`)
is refused, pointed at `query`. **`query <set>`**
(`QueryController`) lists any set the query language can name — `query
horizon`, `query peers`, `query all brass`, `query bob:i` — the list is the
content: no header, featured things first, each entry saying how it
stands to you (a horizon thing's rough direction — a compass point and
rough miles — or *close by* in your own place; never a true bearing). Options change
only the rendering (`--ledger`, `--weight`, `--flat`); narrowing is the
query's. ⭐ There is no `inventory` verb (size-and-carrying W10h): `i` and
`inventory` are default aliases for `query --ledger me:i`, and `query
--ledger <thing>:i` is the grouped ledger for a person or an open
container; `look in <thing>` is the same ledger. ⭐⭐ **The one visibility rule is `PerceptionApi.perceives`, and
every surface applies it** (size-and-carrying D23 — reversed from maritime
revision 2′, when it lived in MQL's `:i`): MQL names the same things for
everyone, and `look`, `query` and a script each pass the list
through `PerceptionApi.perceived` — on a person what is in their hands and
their outer layers, an open pocket, never what their clothes cover; your
own everything; a container you can see into — so none of them can
disagree. `look` at a person or
container still shows what you would notice, summarised past four (*"and
2 more things — `query --ledger chest:i`"*).

All nine are actor-side only. The five sense verbs are each gated by
a `requires*` sensorium validator (see
[senses.md](./senses.md)); `sense` is the gestalt form, filtered to
the viewer's full sensorium rather than one channel. The verb lands
on the giver's stack
because they're a Perceiver, not because there happens to be a
visible / scryable / locatable thing in scope. Target resolution
runs at execution time through the verb's scope rules, narrowing
to whatever Visible / Scryable / Locatable thing the binding
resolves to.

### `read` — the marks substrate (`MarkedMixin`)

`read` (`cmd/perception/read.yaml`) is afforded by **`MarkedMixin`**
(`lib/description/Marked.ts`, registered `Marked`). A mark carries two
**independent axes**: `form` — how it is made, inked vs embossed — and
`markScript` — what system it is in: a `script` row's path, `''` for the
common letters (culture-language D5; the `MARK_SCRIPTS` code table is
gone). **`read` decomposes into perceive + decode**: inked text needs
light; embossed text reads in the dark by touch, so the modality falls out
of the form. The decode is `MarkedMixin.scriptRefusalFor(reader)`, asked by
`read` and arcana's `recite`: the common letters and a script a language
the reader knows names (`LinguistMixin.readsScript`) are read; otherwise
the refusal is `script-named` when the script's row says how a non-reader
names it (*The marks on the tally board are carved tally script, which you
can't read.*) or `script-unknown` (the shipped *"not in any script you
know"*), each worded by its reason row. Knowing a script is never a skill —
it is yes or no, through a language ([language.md](./language.md)).
⭐ Collapsing form and script would make braille and a ciphered dispatch
inexpressible — the symmetry (embossed common lettering reads by touch
*and* vision) is why the split shipped first.
(Graduated from the language slate, 2026-09.)

## Methods

⭐⭐⭐ **The surroundings read — and why it is not a hook.**

| member | kind | who calls it |
|---|---|---|
| `learnSurroundings(location, occupants?)` | method | a verb that is describing a place |
| `learnTimetable(stops)` | method | a verb that just rendered a public board |

`learnSurroundings` runs the perception gate
(`obviousExitsFor(viewer)`), records who the viewer saw
(`learnIdentityOf`, when the host is a `BeliefStore`), records where
they are and the ways out (`recordSurroundings`, when the host is a
`Cartographer`), and **returns the gated exits** — the same list the
verb renders, so the two cannot disagree.

⚠⚠ **It reaches each recorder DIRECTLY, narrowed by `MixinApi.isX`**,
and that is the project's settled shape for *record what you
perceived*: `BeliefStore.learnIdentityOf` and
`PerceptionApi.recordDiscovery` both predate this and both work that
way.

⛔ **There were two optional `@hook`s here and they are gone.**
`onPerceivedPlace` and `onReadTimetable` had **one implementer between
them** (`CartographerMixin`), and the generality claimed for them was a
hypothetical second map-keeper — the same use case. An optional hook
also cannot be invoked without a structural cast, which is where three
controllers' casts came from: `look`, `look`-in-the-dark and `sense`
each fired the hook through its own, each re-assembled the gate and the
`Exitable` narrowing, and they had **already diverged** (`look`
recorded who it saw, `sense` did not — so the one verb an arriving body
is forced into noticed the room and nobody in it).

⭐⭐ **A hook earns its keep by having more than one implementer.**
`Mobile.onTraversed` does — the cartographer and `RespirationMixin`
both implement it — so it stays a hook, fired on the mover from inside
the move, and no controller has ever needed to know the cartographer
exists. These two did not, so they became calls.

⛔ **And the naming was wrong.** This was `perceivePlace`. What gets
recorded is **navigational** — *I was here*, *this way leads there* —
not perceptual, so the method is `learn*` to sit beside
`learnIdentityOf`, and *"surroundings"* is the game's own word for the
room-level read (`"Your surroundings are indistinct."`). The gate
itself genuinely is perception, which is why this lives on `Perceiver`:
a hidden exit is **absent** from the list rather than filtered out
later, and that is what makes the map's evidence firewall structural.
See [location-graph.md](./location-graph.md) for the claim channels
(`walked` · `seen` · `published`) and the two sense-shaped fields that
were deleted with the old vocabulary.

## Scryable

`lib/perception/Scryable.ts`. The capability seam for `scry`:
in-fiction instruments (mirror, crystal ball, telescope) compose
`ScryableMixin` and override `canScryFor(target): VetoResult` to
gate which targets the instrument permits.

`Scryable extends Visible` because scry renders the target's
description surface (`getShort` / `getLong` / etc.) — anything
scryable is by definition visible.

v1 ships no concrete instruments. The mixin and interface exist so
content authors can compose them onto a `Mirror` or `CrystalBall`
class without a one-off interface dance; `ScryController` finds
candidates via `MixinApi.isScryable(item)` over the avatar's
environment + inventory.

## See also

- [shell-author.md](./shell-author.md) — `teleport` is admin /
  world-manipulation; `goto` is locomotion-of-self. Neither is a
  perception verb.
- [shell-workspace.md](./shell-workspace.md) — sibling shell-tier
  mixin; doesn't intersect with Perceiver.
- [command-routing.md § Affordance attribution](./command-routing.md) —
  PerceiverMixin's verb contributions are an actor's innate
  affordances; the Scryable seam above is the same mechanism with a
  wielded instrument as the source. A verb can be afforded by many
  source objects (innate `'self'`, instrument, future skill / implant);
  the source object — not a category enum — is the discriminator.

## `navigation(names)` (navigation-server, 2026-11)

`Perceiver.navigation(names?)` answers what this body perceives from here,
now, in seven sections — zone, localities, horizon, building, ways, place,
you — each read in its own try (a failed read is absent, never a guess).
It replaced `whereabouts()`. `learnReckoning(craft, bracket)` is the third
`learn*`: a reckoning taken at a helm goes on the map. The sections reach the
client through the where-you-are subscription ([subscription.md](./subscription.md)).
