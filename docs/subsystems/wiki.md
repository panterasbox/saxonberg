# Wiki — the community encyclopedia of the world's nouns

The source of truth for the page model, the render pipeline, the
component/snippet contract, the permission anchoring, and the markup
additions. Read this before editing under `lib/wiki/`, `obj/Wiki*`, or
`cmd/system/wiki.yaml`.

Design lineage: the wiki requirements + plan docs (the complete design
and the build carve) were **retired at the pre-merge sweep** — this doc
superseded both. The open design surface that outlived them is
[wiki-slate.md](../slates/platform/wiki-slate.md).

---

## What it is, and what separates it from `help`

A **community-maintained encyclopedia of the world's nouns** — materials,
biomes, species, places — plus lore, guides and system pages.

The difference from the help system is not subject matter but
**substance**: in this engine a thing's behavior *is* its mixin
composition, so an article can carry a **live architecture panel**
beside its authored prose. Help tells you what `plant` does; the wiki
tells you what oak *is*, and therefore what you can do with it as a
consumer and how you work it as labor. The panel is derived at read
time and cannot go stale.

---

### Why the wiki is out-of-fiction, and why it is ours

(Graduated from the delivery slate, 2026-09.) There are two animals:
**comms** — chat, DM, forums — are *agents communicating*, diegetic, and
ride the aether implant; the **wiki** and `help` are a *reference reading
surface*, deliberately out-of-fiction, not aether, not comms. *You talk
in-world; you look things up out-of-world.* And canonical is always ours:
an external service attaches only as an optional mirror (the relay
pattern), never as a front-end or source of truth — diegesis, bus primacy
(everything flows through the command bus so systems can react) and the
in-client integration (live MML transclusion, spoiler tiers, the cockpit)
none of which survive on an external host.

## Where the code lives

| Concern | Home |
|---|---|
| Page + revision rows | `lib/wiki/WikiPage.ts`, `lib/wiki/WikiRevision.ts` (Documents) |
| Namespace zone | `obj/WikiNamespaceZone.ts` — **instanceable, so `obj/`** |
| Render contract + level vocabulary | `lib/wiki/render.ts` (`SpoilerLevels`) |
| Budget | `lib/wiki/RenderBudget.ts` |
| Snippet syntax | `lib/wiki/Snippet.ts` |
| Sections + sticky anchors | `lib/wiki/Section.ts` |
| Word diff | `lib/wiki/SourceDiff.ts` |
| Components | `lib/wiki/components/<name>.ts`, sole export `component` |
| Page state + mutations | `obj/WikiRegistry.ts` (`extends Idea`) |
| Render pipeline | `obj/WikiRenderer.ts` (`extends Idea`) |
| Verb | `cmd/system/wiki.yaml` + one controller per subcommand, `platform/idea/cmd/system/Wiki<Sub>Controller.ts`, over `WikiControllerBase.ts` (bare `wiki <page>` → `WikiReadController`; controllers-are-io D9) |
| Starter articles | the `wiki-starter` content pack (`packages/content/wiki-starter/documents/<ns>/<slug>.wiki.yaml`) — the installer's `wiki` kind |
| Client card | `client/components/WikiCard.tsx`, fed by `publication.wiki` |

**No `*Api` was added**, by constraint. `obj/<Name>Registry.ts` is the
shipped shape for a gated, state-owning singleton with no Api face
(`AccessRegistry` is the precedent).

> ⚠ **`@CallSecurity` is INERT on a `Document`.** `ProxyApi.wrap` is
> called only from `StuffApi.create`/`clone`/`createSync`; a Document is
> constructed with `new`, never wrapped, and instance-method gating is
> enforced *by that proxy*. This is why behavior lives on two `Idea`
> singletons rather than on `WikiPage` — a gate there would silently do
> nothing.

`WikiNamespaceZone` is in `obj/` because a template's `class:` names it
(`seeds/wiki/*.yaml`), and **nothing instances `lib/`** — enforced on
both axes by `pnpm lint:instanceable`. The Documents stay in `lib/`
because nothing instances *them* (`lib/parcel/ParcelRecord.ts` is the
precedent).

---

## The page model

`_id` is identity; `slug` is a label. A rename appends the old slug to
`aliases`, so **the set of names a page answers to only ever grows** —
which is what makes `pageId#anchor` a durable citation, and a broken
citation a broken lesson (the college slate's cite-never-restate rule).

Slugs and aliases share **one name space per namespace**: a name
resolves to at most one page, and claiming a held name is refused
*naming the holder* — "taken" tells an author nothing they can act on.

⭐ **A page answers at its path too** (paths D14): `/wiki/<ns>/<slug>`
is the same page as `<ns>:<slug>` — `WikiPage.parseRef`, the one name
parser, reads both (and a bare name in `main`), so `wiki`, links and
`wiki create` take either. `WikiPage.getPath()` is the page's path. An
old name **redirects**: a read that matched an alias says so in its
header — `Oak  (main:oak-tree, rev 3 — redirected from 'oak')`.

A subject-bound page and a free-standing one differ in exactly one
field, `subject`. There is no second kind and no marker mixin:
documentability is a property of a **template path**, not something a
game class opts into.

### The typed subject

> ⭐ **2026-10-30 → [real-world-anchors-slate](../slates/platform/real-world-anchors-slate.md)** — a
> subject's row may carry a Wikidata anchor (is · models · contrasts, with a note on how we differ),
> rendered as an *in the real world* line here and in `help`, never in-world.

```yaml
subject: { kind: template, ref: /nature/idea/material/oak }
subject: { kind: mixin,    ref: CombustibleMixin }
subject: { kind: command,  ref: inventory/plant.yaml }
subject: { kind: composition, refs: [ContainerMixin, SealableMixin] }
subject: null
```

Typed rather than a bare `domain` path because **not everything is
Stuff**. A Template describes Stuff; the things that are not are other
Documents and *compilation units* — YAML files, modules, and interfaces,
which is what a mixin is. The case this design started from (a player
understanding a thing's architecture as consumer and as labor) is a
**mixin**, which has no `domain` row at all. The kind set is open: a new
kind adds a resolver rather than reinterpreting a string.

⭐ **The template-subject index** (species D18, G14). `WikiRegistry` keeps
a map of template path → the reference `wiki <ref>` opens its article by
(the bare slug in `main`, `<namespace>:<slug>` elsewhere), warmed when the
registry is stood and kept current by every write that can move a page's
subject, slug or liveness (create · move · delete · undelete · purge ·
the page's fields). `WikiApi.pageAbout(path)` reads it **synchronously** — the
creature card's species chip asks it from a projection, which cannot
await. A cold index answers `null` and warms.

⭐ **The species pages** (species N19, `species`,
`elsewhere/wiki/documents/main/`): one per people of the kit (slug = the common name:
`troll`, `human`, `constructed-person`, …), one each for the lambret and
the ringtail, and one per rung of the tree with a folk name (slug = the
clade's own name, lowercased — a clade has no common name: `mammalia`,
`procyonidae`, …). Each is a one-line lead and the subject's
`<composition>`; the chip opens the nearest of them at or above the rung
a viewer reads.

### ⭐ A page for every mixin (the cms build, 2026-12)

Every mixin — the kernel's `Mixins` and every pack's declared mixin
(`declaredPackMixins()`) — has a page **the moment it exists**, with
nothing authored:

- **The written page** is a page whose `subject` is `kind: mixin`
  (`chattel` is the Chattel mixin's; `good` was re-subjected). Its body is
  the community's prose, and the registry appends the **subject tail**
  (`WikiPage.subjectTail(referenceUrl)`): the reference block
  (`<help id="mixin.X"/>`), the composers panel, and **Full reference ↗**
  — the API site's page for the entry (`HelpApi.referenceUrl`, gated to
  the registry), absent when the box has no reference site.
- **The stub** (`WikiRegistry.stubOf`) answers when nobody has written
  one: *"Nobody has written about Container yet.  Write it: wiki edit
  container"* above the same tail. A guest sees the first sentence only.
- **Resolution** — `resolve(ref, { mixins: true })`'s last rung: a name
  that is a mixin's concept (`container` → `ContainerMixin`) opens that
  mixin's page, else its stub. Only READS ask for the rung; a name check
  never does, so a stub holds no name and `wiki edit container` creates
  the page (after which the stub is gone). `[[links]]` to a mixin name
  resolve the same way; `WikiApi.pageForMixin` is the read the
  inspection popover's **About <Mixin>** chip uses.
- **A composition page** — `kind: composition` with two or more `refs`:
  each member's reference block side by side (a one-row pipe table, one
  `<help>` per cell), then *"Composed together here by N things"* / *"Nothing
  here composes all of these yet."* The shipped example is
  `container-and-sealable` (`wiki-starter`). `wiki edit --subject` takes
  `composition:<A>,<B>`.
- **Install** validates a page's subject: an unknown kind, a missing ref,
  or a composition under two members is refused, naming the file.
- **The reference block** (`<help id="mixin.X"/>`): the summary, the
  conferred methods with signatures, then lines labeled with help's
  relation words — *requires · composes · consumed-by* — each a link
  ([help.md](./help.md)).

The rulings it rests on (graduated from the retired api-docs slate, owner
2026-12-17):

- **The static site stays, and stays comprehensive** — *"it's going to be
  comprehensive and what you're describing is going to leave some things
  out if it's all organized by mixin."* TypeDoc remains the published
  reference for everything public; the capability-organized wiki is a way
  into it, never a replacement.
- **Mixin pages first; a page about several is a COMPOSITION page** —
  *"if we find that certain mixins generally operate in combination then we
  can start authoring pages about combinations … so people are always still
  thinking in terms of mixin composition."* Written when readers notice
  mixins working together, never planned ahead; never framed as a
  subsystem or a topic.
- **No class gets a wiki page because it is a class.** Value classes, Apis
  and types live in the reference; a mixin page shows the value classes its
  interface uses, pulled in, never written out (lens 2: the signatures
  write themselves, the community writes concepts). A `type.X` entry's
  *used by* names the mixins as links to their pages — the path back.
- **One ID per mixin** — `mixin.Container` is the wiki subject's, the help
  topic's and the site page's name for it; `type.Grade`, `api.XApi.member`
  likewise.
- The pages are the wiki editors' (`/wiki`); the reference and the site are
  the code holder's, the Ministry of Engineering.

### Revisions

`wiki` holds current state; **`wiki_revisions`** holds an append-only
log — the shipped `parcel_events`→`parcels` pattern. A separate
collection rather than an embedded array for two reasons, both about
scale: a heavily-edited page would eventually hit **Mongo's 16MB
document cap**, and every page *read* would otherwise drag its history.

Snapshots, not diffs: rollback is a copy, not a replay.

> ⚠ **A revision stores the RESULTING body**, not the "prior" body the
> requirements phrase. A draft is "a revision with `published: false`",
> and its point is holding the *proposed* text while the page serves its
> last published one — under a prior-body model a draft has nowhere to
> put what the author wrote. What the requirement is *for* is intact:
> every state the page has ever had is a row.

`rev` is a **compare-and-swap token**. An edit submits the rev it was
based on; a mismatch is rejected with all three bodies and **no
auto-merge**, because a machine-merged paragraph reads as somebody's
writing and is nobody's. Without it, last-write-wins silently destroys
work — and history does not save you: it faithfully records that B
overwrote A, and A's edit is still gone.

---

> ⭐⭐⭐ **This table is the whole project's transparency doctrine in
> miniature** (noted 2026-09-30,
> [lens #62 · Transparency](../lenses/62-transparency.md)). **Capability
> deletes; appetite tags** — and the mechanisms differ *because the
> failures differ*: a capability leak is a security failure, so it never
> reaches the wire, while an appetite “leak” is **you deciding to look**,
> which is a preference and one click. ⭐ It is the same rule as the
> affordance envelope's *filtering means deletion*
> ([#28](../lenses/28-the-state-machine.md)), applied to prose.
>
> ⭐⭐ And it is the layer of the stack that is easiest to get wrong in the
> flattering direction: a game that hid spoilers *by permission* would be
> claiming the player cannot be trusted with its own fiction. **The
> Compact needs the opposite** — a polity that cannot read what it governs
> cannot govern it.

## ⭐ The reveal model — two axes, one gate

Every fragment carries an **effective spoiler level**, checked against
two different numbers:

| axis | what it is | what happens above it |
|---|---|---|
| **capability** | the reader's *ceiling*, derived from identity | **DELETED server-side** — never serialized, never on the wire |
| **appetite** | the reader's declared *preference* | **KEPT and TAGGED** `<spoiler level="n">` for the client to collapse |

Conflating them leaks. `level > ceiling` deletes; `ceiling >= level >
appetite` keeps and wraps. **Every test asserts on the emitted string** —
a tree can carry the right levels and still serialize the wrong bytes.

### ⚠⚠ What reveal does NOT answer — appetite is not epistemics

Both axes above are about **the reader at the keyboard**, not the
character in the world:

| | question | resolved by |
|---|---|---|
| **appetite** ✅ built | *does this reader want to be spoiled?* | a preference, and one click |
| **capability** ✅ built | *is this reader allowed to see it?* | identity / authoring authority |
| ⚠ **epistemics** ✗ **no substrate** | *does this **character** know this?* | nothing today |

⭐ **A collapse toggle is not a lock, and a lock is not knowledge.**
Nothing here models what a character has *learned* — there is no
per-viewer knowledge state over world facts, no way to earn a
measurement, and no way to be **wrong** about one. `spoiler: 1` on a
material's density means *"a reader may prefer to click for this,"* not
*"this character has never measured oak."*

⚠ This is the specific mistake to avoid: reading the level tables — the
one above, or *What else is level 1* further down — and concluding that
some surface which prints a level-1 value is **leaking withheld data**.
It is not. Level 1 is *collapsed by default, never forbidden*, and
reclassifying density and hardness to it was only coherent **because** of
the ordinary-player rung above. A surface that prints one is at most
failing to offer the collapse.

**The contract itself lives on the field, not here** —
`FieldMetaEntry.spoiler` in `lib/mixin.ts`, declared there precisely so
the level travels *"wherever it surfaces — a wiki panel, the Studio,
help, a future codex."* Read that docstring before reasoning about
levels; this doc describes the wiki's *use* of the model, not its
definition. A surface that drops the level on the wire (as
[char-gen](./char-gen.md)'s `SpeciesDossier` does) has a **wire-type**
bug, not a content one.

The epistemic half is the deferred
[identification-slate](../slates/engine/identification-slate.md) —
`analyze X with Y`, real Material chemistry, partial identification,
misidentification: knowledge as something **earned per viewer** rather
than revealed by preference. The two are complements and should both
exist; what must not happen is one being mistaken for the other.

### ⭐ A fold may say what is in it — `label`

`<spoiler level="1" label="how it can end">` is drawn shut as *▸ Spoiler: how it can end*, and open as a block; without a label it is
the covered bar it always was. The label is for the reader who has NOT opened it, so it must give nothing away, and the fold's own
first line is its heading once it is open. The gate carries the label onto the wrapper it makes; for a reader whose appetite covers the
level there is no wrapper, and so no label. ⛔ A covered bar hides whatever is in it, links included: a link has a color of its own, and it
showed through the cover, clickable, until the religion build.

### The MAXIMUM rule

Four things can assign a level: the page's own `spoilerLevel`, an
inline tag, a component's declared floor, and a derived field's
`spoiler`. **The effective level is the MAXIMUM of all of them** — never
the nearest, never the innermost.

A level-0 fact inside a level-2 section is level 2, because knowing a
fact appears *under that heading* is itself the reveal. Max is also the
only rule that composes: under nearest-wins, wrapping content in a
lower-level container reveals it.

### The capability ladder

Derived from identity, never stored:

| level | who |
|---|---|
| 3 | may mutate the `/wiki` **root** zone (whoever holds the pen at `/platform/groups/wiki-editors` — the moderators; paths D5 retired the `'owner'` role) |
| 2 | may mutate the namespace zone (its `'owner'` role) |
| 1 | may edit in the namespace — **or is simply a player** |
| 0 | a guest, and an unresolved principal |

⭐ **Level 3 is the encyclopedia's own capability, not the wizard axis**
(the wizard-axis cleanup, 2026-11-05): `ceilingFor` asks
`AccessApi.canMutateZone(actor, <the /wiki root zone>)`. A wizard with no
wiki title reads at 1 like any player, and `WikiRegistry.satisfies` no
longer has a "a wizard clears every rung" rung — the wizard axis is
authoring TypeScript and confers no content authority; title decides.

#### ⭐ Why an ordinary player sits at 1

The upper rungs are **authoring authority**, and for a while every
rung was. A signed-in player sat at 0, which made `spoiler="1"` mean
*no ordinary player may ever see this*, and meant the **appetite** axis
— the click-to-reveal — could never fire for the people it was built
for. Two axes, one of them structurally dead.

Level 1 is therefore **ordinary reader content a reader may choose not
to be shown**: collapsed for a reader whose `spoiler.appetite` is
0, one click to open, plain for a reader who asked for everything.
Levels 2 and 3 are unchanged and stay authority-gated, so opening 1 to
everybody does not open the levels above it.

> ⚠ A **guest stays at 0**, and not only for symmetry with the write
> gate: a guest persists nothing, so the very setting that would let
> them opt in cannot be remembered for them. "Collapsed until you
> choose otherwise" is not an offer you can make to somebody whose
> choice evaporates at disconnect.

> ⚠ **This is not a knowledge model.** The ladder cannot express "this
> character has worked oak and therefore knows its density" — that is
> the Transcript/Competence axis, which the panel does not consult.
> Reaching for a spoiler level to model something a character should
> **earn** is the mistake worth naming here.

> ⚠ `AccessApi.can` **ignores its `action` argument** (the parameter is
> discarded). The ladder differentiates by *which predicate it calls*,
> not by the action string. Do not write a test expecting
> `can(a,'read',z)` and `can(a,'edit',z)` to differ.

### The reader is derived, never passed

`WikiRenderer.render` takes `(body, opts)` and `opts` has **no reader
field**. Both faces resolve the acting principal from
`ExecutionContextApi.getActingAuthor()` internally. With a parameter,
"over-capability content never crosses the wire" is a convention any
caller can break; derived, it is a property of the code path.

### `spoiler` on a field

`FieldMetaEntry.spoiler?: 0|1|2|3` — the reveal level of a field's
*value* wherever it surfaces. Declared on the **field**, because the
same field is a spoiler in a wiki panel, the Studio, help, and a future
codex alike; a policy table owned by the wiki would be wrong the moment
anything else rendered the same value.

`SpoilerLevels.ofField(ctor, field)` is the **one seam**, and the single
place the fail-open default lives.

> ⚠ **Untagged means level 0 — open.** Default-spoiler would empty every
> panel until several hundred mundane fields were tagged and would train
> authors to tag reflexively. Density and hardness are not spoilers; a
> species' resistances are.
>
> The cost is real: a newly-added spoilery field is visible until
> somebody tags it. It is covered **by enumeration, not inference** —
> `mud/__tests__/wiki-spoiler-fields.snapshot.test.ts` lists every
> surfaceable field with its level, so an untagged spoiler is a review
> diff rather than a production leak. **A diff there is a review item,
> not a breakage.** Blessing it without reading it is the one way that
> file stops working.

Today's tagged set: a trap's `trigger` / `delivery` /
`traverseConsequence` / `groundTriggered` / `dropDestination`, at level
2 — what the trap does and how to avoid it.

---

## The render pipeline

```
render(body):
  1. parse              markdown (article dialect) → MML tree
  2. expandSnippets     fixpoint, depth cap, cycle detect
  3. resolveLinks       [[Page]] → <link> / redlink
  4. resolveComponents  path-resolved, budgeted
  5. gate               MAXIMUM levels → omit / tag
  6. emit               serialize back to MML
```

### ⭐ Stage 1 is a **conversion**, and it lives at READ time

An article body is **markdown** — the article dialect below, exactly
what a player types into `wiki edit`. Stage 1 runs
`Mml.markdownToMml(body, undefined, { longForm: true })` and parses the
result.

Converting at **write** time was the alternative and is worse in a way
that compounds: the stored source would be a machine translation of
what the author typed, so `history`, `diff`, `--section` and the edit
box would all show them MML they never wrote, and every subsequent edit
would be an edit of the translation. Converting at read time costs one
parse per render and keeps **the stored source byte-identical to what
was typed**.

> ⚠ The consequence, and it bit twice during the build: anything that
> reads the **source** must understand markdown, not MML.
> `Sections` (headings, sticky anchors, `--section`) and
> `WikiPage.linkRefs` (the whole link graph) are both source scanners,
> and both failed **silently** — an empty heading list and a phantom
> redlink, not an error. Both now read either form. A third source
> scanner is the thing to check for whenever this file changes.

**The stage list is frozen.** Four things each want to be outermost and
the wrong order is a silent correctness bug rather than a crash, so the
order is asserted **by observation**: a snippet emitting a component
emitting a `[[link]]` leaves the link unresolved, proving 3 ran between
2 and 4.

> ⚠ **Documented limitation:** a component's *output* misses stage 3, so
> a `[[link]]` a component emits stays literal. The fix, if it becomes
> unacceptable, is re-running stage 3 — a stage *body* change, not a new
> stage.

### ⭐ Body, never a page id

`render` takes a **body**; `pageId` rides `opts` for self-reference
only. That is what makes `wiki preview` the same code path as a saved
read, for free. Keyed on a page id, preview becomes a second rendering
path — and second paths drift until preview lies about what saving will
do.

### ⭐ Two more entries: `stamp` at write, `renderStamped` at read (forums build)

The renderer serves four surfaces now — the wiki, forum posts, chat and
DMs, press releases and bill provisions — through three entry points on
`WikiRenderer`, faced by `WikiApi`:

| entry | when | does |
|---|---|---|
| `render(body, opts)` | read | the wiki: stages 1–6 under `all` (unchanged) |
| `WikiApi.stamp(source, opts)` | **write** | parse under the surface's policy, then walk the TEXT nodes stamping `@name` → `<mention who>`, `[[…]]` and a bare `http(s)` address → `<ref kind to>`, and (under `rich`) a `{{kind:target}}` line → its embed tag; serialize. Returns the body, who was mentioned, any `@here`/`@channel`, and whether it carries a link — or a refusal (`mention-ambiguous`, `reference-ambiguous`) |
| `WikiApi.renderStamped(body, opts)` | read, per reader | stages 4–6 on an already-stamped body: resolve the policy's embeds, gate spoilers, emit |

- **The writer is derived** (`ExecutionContextApi.getActingAuthor()`), as
  the reader is. A mention resolves against who the WRITER knows
  (`peopleKnownAs` on `AcquaintanceMixin` — the belief store; a composer
  pick is re-checked against the same list), which is why posts and chat
  stamp at write while the wiki converts at read (C5): who you knew when
  you wrote is a fact about the write.
- **`stamp` never notifies.** It reports who was mentioned; the surface
  that owns the write notifies after its own gates pass, so a refused
  line mentions nobody.
- **A typed `<mention>`, `<ref>`, `<law>`, `<help>`, `<poll>` or
  `<quote>` is text** under every policy but `all`: they sit in the
  policy's `stamped` column, never its `literal` one, so the only way one
  exists in a stored body is the stamp.
- **A reference only opens.** `<ref kind to>label</ref>`, kinds `thread ·
  post · board · wiki · help · person · law · bill · web`
  (`lib/wiki/Reference.ts` — an engine vocabulary, not rows: each kind
  needs an open path in the client). The client turns the kind into a
  fixed read-only verb from its own table (`wiki read <to>` — never bare
  `wiki <to>`, so a page named like a subcommand is a page — `help <to>`,
  `forum read <to>` for a board, a law, a thread or a post, `bill <n>`);
  a target starts with a name character (never `-`, so it cannot open as
  an option), and for `help`/`bill`, whose verb reads a bare word, a target
  that is one of their subcommands is inert;
  a `web` ref opens a new tab and shows its domain beside the label. The
  author picks the target, never the command. `[[title]]` matches across
  wiki pages, laws, boards and help topics; a prefix pins the kind
  (`[[law:votes-act]]`, `[[board:tavern-talk]]`, `[[help:chat]]`,
  `[[bill:12]]`, `[[thread:6b29]]`, `[[post:7c31]]`); a path works; a
  title two kinds answer to refuses the write and asks which, as `@Re`
  does. A law opens its board (no law-reader verb). A board or law
  resolves only when public. A name nothing answers to stays as typed.
- **A mention** is `<mention who="<identity path>">@Name</mention>` — the
  label frozen as typed; `who` is read by the notifier, the reader's
  own-name highlight and the click (`score @<id>` for a player). The
  room's `<mention stuff-id>` (`say`) is the other attribute of the same
  tag, deliberately: a body you perceive versus a person you know.
- **Embeds** (`rich` only) are written `{{law:<law>/<provision>}}`,
  `{{help:<word>}}` or `{{poll:<path>}}` **on a line of their own**;
  `[[…]]` stays a link. The stamp (`stampEmbeds`, through the registry's
  injected `embedFor`) checks the target exists and the writer may read
  it, and writes `<law path provision>` · `<help id>` · `<poll path>`;
  a line naming nothing, inside a list or quote, or with other words on
  it stays as typed. `forum reply --quote` places a `<quote>` (frozen as
  the entry stood). The components (`lib/wiki/components/quote.ts`,
  `law.ts`, `poll.ts`, `help.ts`) resolve at read:
  - `quote` — whose words and which version; a retracted or removed
    entry is not shown (`ForumsApi.entryStanding`);
  - `law` — the provision **as it stands now**, under the law's title
    and the provision id (a citation is live; a quote is frozen);
  - `poll` — the question and the tally to every reader, and to a reader
    who may vote a `poll vote …` link per answer (the poll's own words;
    an ended poll shows the tally alone) — `VoteApi.embed` answers
    `votable` from the substrate's own two checks;
  - `help` — a help topic, read-only: the target resolves as `help
    <word>` would (`HelpApi.resolveTopic`), so a verb, a concept, a
    collection or a law all embed, stamped `<help id>`.
- ⭐ **Per reader without a reader in the component.** A target's
  availability is its OWN read rule asked of whoever is acting, so
  `renderStamped` runs the render AS `opts.reader` when a push names a
  reader who is not the actor and the body holds an embed. A target the
  reader may not read renders *not available to you* — identical for *no
  such target*, and nothing of it reaches the wire.
- ⚠ **A failure is a defect, never a quiet inline line.** Only a bound
  (`RenderBudgetExceeded`) renders the inline error node, as `render`
  does; anything else `renderStamped` meets is recorded by
  `DiagnosticApi.record` at the body's path and rethrown.

`none` stamps too, for one surface: a bill's provision lines (references
and mentions only, the text escaped whole — see floor.md). `say`,
emotes and `broadcast` still call `Mml.markdownToMml` directly: they have
nothing to stamp but the room's `@name`.

### `redactSource`

The same walk, ceiling only, no tagging: source with over-ceiling
fragments deleted. It feeds `history`, `diff` and the conflict payload,
so a reader cannot read past their ceiling by asking for a diff instead
of a page.

Above the ceiling a fragment is **absent** — not redacted, not counted,
no "1 change hidden". A redaction marker is the leak in miniature.

It returns its input **byte-identical when nothing was removed**: parse
/serialize normalize entities, so re-emitting would rewrite bodies it
was only meant to filter.

---

## Components and snippets — the capability line

**Snippets compose and parameterize; only components reach live state.**
An author can build any presentation they like and cannot reach game
state except through a component a developer wrote.

### Components

A module at `lib/wiki/components/<name>.ts` with a sole `component`
export — the **brain pattern**, applied to markup. Re-resolved per
invocation via `StuffApi.resolveExport`, so adding a component is
dropping in a file. No registry.

```ts
export const component = class WikiInfobox {
  static label = 'infobox';
  static spoilerFloor?: 0 | 1 | 2 | 3;   // for a component whose PRESENCE reveals
  static render(props, children, ctx): MmlNode[] | Promise<MmlNode[]>;
};
```

> ⭐ **A component receives no reader identity and no capability
> ceiling.** `ComponentContext` carries `budget` and an optional
> `pageId` and nothing else. If components gated, the reveal model would
> be enforced in N places written by N people and one buggy component
> would leak. With annotation-only there is exactly one gate, and a
> component *cannot* leak because it never learns what the reader may
> see. **Do not add a reader field.**

Returns **nodes, never a string** — a string would bypass sanitization.
A throwing component yields an inline error naming it and the rest of
the page renders.

> ⭐ **No component can trigger a page render**, and it is a GATE, not a
> depth counter: `render`/`redactSource` are
> `AnyOf(FromModule(WikiControllerBase, includeSubclasses), FromTemplate('/platform/idea/registry/WikiRegistry'))`,
> and `/lib/wiki/components/*` is in neither. There is no depth at which
> recursion becomes allowed.

A component's tag name becomes a **module basename**, so the charset
rule (`[a-z][a-z0-9-]*`, in `api/mml/tags.ts`) is load-bearing: `../`,
slashes and dots are unrepresentable before any resolver sees the
string.

Shipped: `infobox` (pure presentation), `image` (a key; **no upload
path**), `help` (transclude a help topic by `id` — `<help id="mixin.X"/>`
renders the reference block; any other id the topic's body; no id renders
*"[wiki: <help> needs a topic]"*; the old `verb=` prop is gone), and
`composition` (the live architecture panel), and `trope` (below).

⭐ **`<trope>` — a trope's facts, live**. The kit of tropes is documented here and nowhere in play. One component,
four uses:

| tag | puts on the page |
|---|---|
| `<trope of="the-promise">…</trope>` | its name and what happens, run on into the author's own sentence between the tags; a table of what is open to anybody (the two acts, who is in it, where it was heard before, the choice); then three folds, *how it can end* · *what the game can see, and what it does about it* · *where it is told* |
| `<trope file="the-promise"/>` | the path of its file, for *writing with it*; the page puts it inside a fold of its own |
| `<trope by="act"/>` · `by="involved"` | every trope, under both its acts, or under who is in it, each a link to its page |
| `<trope by="manners"/>` | in one fold, the ones that are manners |

Nothing is restated. The second fold reads each ending the game can see and what stands beside it: the beats its plot looks for in the beat
vocabulary's own words, the line it writes in a chronicle, the traits and regard it moves, how it counts for less when it is repeated,
and the law's own provision, shown only while the law has adopted that version of the ending. The third is `TextCatalogue.telling`:
published texts only, the first twenty places and how many more, each a link that opens the chapter on the reader's phone, or says how to keep the book (*Judges 7, in the Book of
Jeruel*), and nothing about who keeps one. A
text that is not in the common tongue is cited by its page, since the component does not know its reader.

⛔ **Nothing about tropes or scripture is at level 2 or 3**: no player can open those, so it would be prohibition, not a spoiler
(the owner). `lint:tropes` holds that, and that every trope has its page. On the public page the folds are absent.

⭐ **The composers index** (cms W5, `WikiRegistry.composersOf`). The mixin
panel's inverse — *what in this world composes it* — reads an index the
registry keeps: every row by class, every class's mixins, each mixin's
**own** `fieldMeta`. **Exact**, no scan cap and no truncation note (Chattel
read 307 under the old 1,000-class cap; it is 1,259). Built lazily on first
ask, one build in flight; a row write (`DomainHook`, through
`WikiApi.forgetComposers`) or a module reload/rollback/unload marks it
stale, and a stale index is rebuilt **at most once a minute** while the
standing one answers. `composition of="A,B"` asks for all of them. The
panel leads with the **total** count (*"Composed here by N things"*;
*"Nothing here composes Container yet."*), then **composed by** (class ·
row count) and, while 40 or fewer, the rows. ⭐ **What it names is its
reader's** (cms /finalize): `WikiApi.composersOf` is gated to the renderer
(no public face); a listed row must pass the CMS content read rule for the
reader, and a class whose source lies under a character's home is named to
that character alone (`CmsApi.readableRows` / `readableClasses`); with
nobody acting — the public page — only the open floor. The count stays
total: a count names nobody.

#### ⭐ `composition kind="template"` reports VALUES, not schema

⭐ It opens with the subject's **own picture** — the `illustration` its
own row states, never one inherited by `extends:` (an inherited image is
never the thing's own) — and **what it is**, as a person reads it: *has a
mind* · *can suffer* · *a person*, each only when its capability
(`Mind` · `Sentience` · `Personhood`) is composed. Read off the class, so
neither can disagree with the body.

The panel is a **game reference**. The schema view — what a field is,
how it persists, whether it is authorable — is what `help` and the
generated API docs are for, and putting it on an article makes an
encyclopedia entry about the engine instead of about the world.

It shipped rendering each field's declaration metadata, and the
failure mode is worth keeping written down: **every field on
`Material` declares exactly `{ persistent: true }`**, so a material's
panel was a column reading `persistent` twenty-six times — an
all-identical column carrying no information — while discarding the
`marshaller`, which is the **unit**, and the one thing a reader wants
beside a number. Now: `density · 750 kg/m³`, `autoignitionTemperature
· 570 K`, `edibility · no`.

Three rules behind that:

- **Units come from the marshaller singleton** (`getUnit()`), not from
  decoding its path — the `kg/m³` → `kg-per-m3` encoding has an owner
  and a second copy would rot. Best-effort: no panel fails for want of
  a unit.
- **A declared field the template never set is omitted.** Oak has no
  melting point because wood chars rather than melts; a blank row
  states that no better than its absence, and twenty of them bury the
  fields that do have values.
- **Iteration is over the DECLARED fields**, not the `data:` block's
  own keys, so the enumerating snapshot audit still covers everything
  a panel can surface — a stray key cannot slip a value onto a page
  without a declared level.

> ⚠ This is also what makes `spoiler` mean something. A field marked
> level 3 so a creature's weakness stays hidden was, until now, hiding
> the word "persistent". The gate was real and guarding nothing.

**`Material`'s measured properties carry `spoiler: 1`** — density,
hardness, the conductivities, autoignition, the heats, edibility,
nutrients, toxicity. What a material *is* (name, appearance, tags, and
the chemical identity anyone could look up) stays open; what it
*measures* is the reward for working with it, and a panel that hands
over every constant makes the material science a lookup instead of a
subject. At level 1 it is a **default about presentation, not a lock**:
one click, or `settings set spoiler.appetite 1` once and never
again.

#### ⭐ What else is level 1, and the line that decides it

> **Collapse what the WORLD measures. Never collapse what the PLAYER
> operates.**

| class | level 1 | left open |
|---|---|---|
| `Material` | density, hardness, conductivities, autoignition, the heats, edibility, nutrients, toxicity | name, appearance, tags, and the chemistry anyone could look up |
| `Species` | `vitalProfile`, `facultyProfile`, `innateMixins`, `naturalAttacks`, `affordedGambits` | the natural history a field guide prints — diet, lifespan, circadian band, vision, scent, reproduction, sentience |
| `Condition` | `progression`, `resolution`, `contagion`, `toxinBehavior`, `signature`, `mentalBands` | `observableSigns` — a sign nobody can read is not a sign — and the name |
| `Recipe` | inputs, tools, heat, difficulty, grade band, every output field | `name`, `keywords`, `discipline` — how the recipe is found at all |
| `Biome` | temperature, pressure, humidity, wind, gravity, ambient sound level | the ambient sound and smell MML: that IS the description of arriving |

Two classes were looked at and **deliberately left open**, recorded at
their own declaration sites so the next sweep does not silently reverse
them:

- **`Spell`** — magic here is a *published science*, one postulate and
  a price list ([arcane-science.md](../arcane-science.md)). A caster
  reasoning about the cost before paying it is the premise; collapsing
  the cost contradicts the fiction rather than protecting anything. A
  particular spell that IS a plot spoiler belongs behind a `<spoiler>`
  in authored prose, because a field level applies to every spell at
  once.
- **`LocomotionMode`** (and the `formation` documents) — `speed`, `noiseLevel`,
  `costMultiplier` are numbers, but a locomotion mode is the player's
  own control surface. Hiding how your own legs work teaches nothing:
  a player learns sneaking is slower by sneaking, once.

> ⚠ Tagging only bites where a **template authors the field**, since
> the panel reads a template's `data`. Runtime state (`VitalsMixin`'s
> heart rate, `GrowingMixin`'s vigor) is never in a template's data, so
> a level there would change nothing on the wiki while still applying
> to the Studio and to anything else that renders the value later.
> That is why the sweep tagged authored data Ideas and left instance
> state alone.

#### Name and value can carry different levels

`spoilerName` sits beside `spoiler` on a field declaration and says
when a reader learns the field **exists**; it defaults to `spoiler`,
so name and value hide together unless a declaration splits them.

The distinction is **schema versus measurement**. "This material has a
density" is not a secret — it is exactly what `help` and the generated
API docs publish. `750 kg/m³` is the part worth working for. Split, a
reader gets the property list with the numbers collapsed; unsplit,
they get a table of blanks that says nothing about what is there to
find.

> ⚠ Splitting is **opting into a redaction marker**, which the reveal
> model refuses everywhere else — the empty value cell announces that
> something is there. That is coherent only because the name was
> already public. **Never split a field whose existence IS the
> reveal**: on a creature whose `fireVulnerability` is a spoiler,
> knowing it has one is most of the information, and the marker would
> hand over exactly what the level was protecting. That case is the
> default for a reason.

> ⚠ A name level above its value's is **clamped**, not trusted — it
> would render as a value in a row with no label. The enumerating
> audit records both levels (`Material.density = 1 (name 0)`), so a
> split shows up as a diff a reviewer has to look at.

`kind="mixin"` is untouched: *what in this world composes
`Combustible`* — i.e. **what can burn** — is a question about the
world that no template page can answer, and no help topic either.

### Snippets

A page in the `snippet` namespace, invoked `{{Name|pos|key=value}}`,
with `{{{key|default}}}` in the body. A snippet **is** a page, so it
inherits revisions, history, rollback and protection with no new code.

A missing parameter with no default renders `{{{name}}}` — **never
empty**. Silently-empty parameters are how wiki snippets rot: the page
looks fine and the data is gone.

Two cycle guards, because they catch different things: a **name stack**
catches self-inclusion *and* the mutually-including pair (which
alternates and never gets deep), while the budget's `snippetDepth` and
`maxSnippets` bound everything else. The error prints the whole chain.

---

### A page's name is as many words as its title

Bare `wiki <page>` takes every word typed (`wiki the promise` is `wiki main:the-promise`; the argument is `greedy`). A line that starts
with a subcommand's word is still that subcommand, and an option is still an option, wherever it stands; a test binds every
subcommand and every one of the view's own examples. A subcommand's page argument is one word or a quoted name, as before.

## Permissions

`AccessApi.can` is zone-anchored and page data is deliberately not a
Stuff, so the **namespace tree** supplies the anchor: a
`WikiNamespaceZone` at `/wiki/<namespace>` under a `/wiki` root.

> ⚠ The requirements' `accessGroups` propagation describes machinery
> **removed in property phase 0a**. `ownerGroup`/`accessGroups` are gone
> from `Zone`; title lives in the gated `parcels` collection. There is
> also no "all signed-in players" group, and a parcel has exactly one
> owner — so the open edit floor **cannot be a group**.

The replacement is a `protection` field on the namespace zone, resolved
by the shipped `Zone.lookupField` inheritance walk:

| protection | check |
|---|---|
| `anyone` | any signed-in Avatar |
| `editors` | `AccessApi.can(actor, 'edit', nsZone)` |
| `moderators` | `AccessApi.canMutateZone(actor, nsZone)` |

`anyone` at `/wiki`; a per-page value takes the **stricter** of the two,
so a page tightens and never loosens. Narrowing a namespace is **one
seed field**, no code.

Ownership is a `parcels` row over `/wiki`, held by **one** group, kept
at `/platform/groups/wiki-editors` (a group's ref is its path — paths D5);
its members are the editors and its moderators are whoever holds the pen
at the group's own path (there is no owner role). A
second group would need `GroupApi.isMember` in a controller (which the
antipatterns table forbids) and would invent a distinction the substrate
already draws.

⭐ **A guild's handbook is a namespace it holds by title** (paths W10,
D14). `editors` asks title over the namespace's path by **longest
prefix**, so a pack that claims `/wiki/<ns>` for a group makes that
group's members the editors there: the saxonberg pack ships
`/wiki/moderators-guild` (`protection: editors`) with a claim held by
the guild's roll `/guild/moderators/members`, and the handbook page
`moderators-guild:handbook` (moved from `guide:moderators-handbook`; the
guild's encyclopedia article stays `main:moderators-guild`). A
non-member is refused naming the group — *Only members of the
Moderators' Guild may edit moderators-guild:handbook.* — and anyone
reads. A second guild's handbook is a zone row and a claim.

`snippet` is the one namespace that tightens to `editors`, and the
reason is **blast radius**: an article is read by whoever opens it, but
a snippet is *transcluded*, so vandalizing one vandalizes every page
using it.

### ⚠ The guest floor — beneath every rung

**A guest may read the wiki and may not write to it.** Checked before
the ladder, the moderators' rung included, because the objection is to the
**identity**, not the permission — no amount of authority makes an
unattributable edit attributable.

Open editing works here because **undoing is cheaper than reviewing**:
no queue, `wiki rollback` in about four seconds, and an edit that
belongs to somebody who is still there afterwards. A guest is an
anonymous throwaway (`/platform/agent/Avatar/guest-<session id>`, persists nothing)
whose identity evaporates at disconnect — nobody to talk to, nobody to
refuse next time, and a revision log of names that mean nothing.
Admitting guests would not loosen the wiki; it would remove the thing
that makes its openness safe.

**Reading is untouched, deliberately** — a wiki nobody can read before
signing up cannot recruit its own authors.

Two properties worth keeping:

- The refusal **names the way out** ("make a character and it is yours
  to write"), not a rung. A would-be author who is told only "you may
  not" leaves.
- It arrives **before the composer opens**. `refusalToEdit` /
  `refusalToCreate` answer the permission question and its reason in
  one computation, so the verb can ask up front and the mutators can
  still throw — the printed reason and the thrown one cannot drift.
  Refusing somebody who has just written an article is technically
  identical and humanly very different.

`mayEdit` rides the `publication.wiki` frame, so the card simply does
not draw an Edit button for a guest.

**A review queue is deliberately absent.** Open editing plus fast
rollback is the wiki-classic bargain; a queue converts a commons into a
submission process. Revisit only if abuse actually appears.

---

### The CMS — read-only (paths G8)

The CMS's document tree shows the wiki by path: `/wiki` lists the
namespaces holding a live page, `/wiki/<ns>` its pages, and a page reads
as its markdown source **redacted to the reader's ceiling**
(`WikiApi.listingAt` / `WikiApi.sourceAt`, over the registry). A CMS
write to a wiki path is refused — the revision log, the summary and the
edit gate are the `wiki` verb's.

## Deletion

`delete` sets `deletedAt`/`deletedBy`. The page stops resolving for
readers, stays visible to moderators, and undelete clears a field.
Revisions are untouched. A wiki whose delete is destructive has a
revision log that lies.

**`purge` is the one hard exception** — page *and* revisions, moderator
-only, irreversible. It exists because pretending otherwise does not
protect the log; it means the only remedy for illegal material is
somebody with database access doing it by hand, unlogged. It writes a
**tombstone revision** naming who purged what, with no body, which is
what keeps it accountable.

---

## Markup additions

`api/mml/` gained an **article dialect**, selected by
`MarkdownOptions.longForm`. An options bag, not a fork: `parseMarkdown`
runs on every utterance, and a forked long-form parser would drift from
the chat one silently.

Added: `<h1>`–`<h3>` with **sticky `{#anchor}` suffixes**, indent-nested
lists, pipe tables, `<spoiler level="n">`. Every tag defines `flatten`.

**Tag passthrough.** The article dialect emits a recognized tag
verbatim instead of escaping it, so markdown and MML mix in one body —
which is what lets an author write `<composition of="…"/>` or wrap a
paragraph in `<spoiler level="2">` while writing markdown everywhere
else. A tag's *children* keep getting markdown treatment;
`<code>`/`<pre>` are consumed whole, so a page documenting the syntax
renders the syntax.

> ⚠ Two conditions, both load-bearing. **Shape**: the slice must be a
> well-formed tag, or `a < b and c > d` reads as a `<b>` tag and three
> words of prose vanish. **Name**: it must pass the caller's
> `TagPolicy`. A legal-but-unknown name still passes on the wiki;
> stage 4 looks it up, fails, and emits an inline "unknown component"
> error. Shape is the dialect's job, existence is the renderer's, and
> neither pretends to be the other.

#### The tag policy — what each surface admits

The passthrough is what makes `<spoiler>` writable, and it is safe
here because the wiki renders through a **gated pipeline**: components
resolve against a charset-restricted namespace (a component name
becomes a module basename), spoilers pass the ceiling gate, output is
budgeted. A surface without that pipeline has to admit only what is
safe on its own, so `MarkdownOptions.tags` names how much literal
markup an author may write:

| policy | literal tags an author may type | stamped by the server | embeds resolved at read | `mud*:` links | surface |
|---|---|---|---|---|---|
| `none` | nothing — everything escapes | the room's `@name`; on a bill provision, `mention`, `ref` | — | stripped | `say`, emotes, broadcast; bill provision lines |
| `spoiler` | `<spoiler>` only | `mention`, `ref` | — | stripped | channels, `dm`/`tell` |
| `rich` | the presentation set (`PRESENTATION_TAGS`): emphasis, lists, headings, tables, spoiler | `mention`, `ref`, `law`, `help`, `poll` | `quote`, `help`, `law`, `poll` | stripped | forum posts, press releases |
| `all` | known markup **plus component candidates** | — | any component | kept | the wiki |

⭐ The table is ONE place: `TAG_POLICIES` in `api/mml/tags.ts` (the forums
build replaced `inert` with `rich`). `spoiler` and `rich` bodies are
**stamped at write** (`WikiApi.stamp` → `WikiRenderer.stamp`) and stored
as MML; a `rich` body is **rendered per reader at read**
(`WikiApi.renderStamped` — stages 4–6 only: the policy's embeds, the
spoiler gate, emit). The reader of a stamped body is the one the call
names (a subscription push names its viewer) or the acting author; the
pen at the body's path reads at level 2, the subject's analog of a
namespace's owners. A level-less `<spoiler>` in a stamped body is a fold
for every reader and is kept as written.

Defaults preserve what every caller had before the option existed:
`all` under `longForm`, `none` otherwise.

⭐ **https links are live on the wiki** (owner, cms W5): the `all` door
keeps `[x](https://…)`, and the client's `MmlRenderer` opens it in a new
tab (`noopener noreferrer`) marked ` ↗` — only `https:`. Chat and forums
still strip it.

> ⚠ The excluded tags are excluded for a reason worth keeping written
> down. `<link>` and `<mention>` are **affordances that act** — the
> client renders a clickable that ISSUES A COMMAND. `<name>`,
> `<player>`, `<speech>`, `<msg>`, `<chan>` are **identity claims** the
> composer emits on the server's authority, so a player who could write
> `<speech>` could attribute words to somebody else. `<color>` is mere
> presentation and still excluded: staff and system styling are
> recognizable by it.

Two conversational surfaces take `spoiler` because **chat is where a
spoiler gets blurted** — a channel hears "the boss is a mimic" long
before anybody writes the article — and only the *appetite* half of the
reveal model applies there: a chat line carries no authored capability
level, so there is nothing to gate, only something to fold. `say` stays
at `none` on purpose: it is acoustic speech, and you cannot speak a
table.

Forum posts moved from the **chat** dialect to `longForm` + `inert`, and
then (the forums build) to `rich` through the stamp; press releases
joined them (a release with no embed is its stamp, sent as is; one with
an embed is rendered per reader — press.md).
They are long-form authored prose composed through the same prompt a
wiki page uses, and until this pass a forum post could not carry a
heading.

> ⚠ **`api/__tests__/mml.corpus.test.ts` pins the chat path byte-for
> -byte.** A diff there means chat output changed, which is a failure
> regardless of whether the new output reads better — unless the
> change is the point and every changed row is explained, as the forums
> build's #263 fix did (each re-recorded row is marked with its reason).
>
> ⭐ **A `mud*:` link is written only under `all`.** Under every other
> policy a typed `[label](mudcmd:…)` / `mudref:` / `mudq:` keeps its
> label and loses its URI: a click never runs a command a player typed.
> `Mml.link()`, which the server composes, is untouched.

`<spoiler>` **flattens to its content**, not to a `[spoiler]` marker:
flatten is a failsafe projection of an already-gated body, so what
survives is content the reader may see. Hiding it would blank text on
exactly the surfaces with no client to un-hide it.

### The editor opens on what is there

`wiki edit` sends the **current** text into the composer —
`ComposePromptOpts.initial`, threaded through the `prompt-compose`
note to a client that seeds the draft with it. A section edit sends
that section; a full edit sends the article; `create` sends nothing,
because there is nothing to open on.

> ⚠ Without it, "edit" silently means "retype": the box opens empty
> and whatever is posted **replaces the whole body**. This shipped that
> way and only the live drive found it — every test submitted `--body`,
> which skips the prompt path entirely. The three-line test that now
> covers it drives `PromptApi.compose` and asserts what it was handed.

### Sticky anchors

An anchor is **minted once and held**, not derived from heading text: a
derived anchor changes when the words do, silently breaking every
citation. `Sections.reconcile(prior, next)` carries anchors forward
positionally and mints from text for new headings — **in the syntax the
heading was written in**, `## Uses {#uses}` for markdown and
`<h2 anchor="uses">` for MML, so minting never rewrites the author's
source into a form they did not choose. Fenced code blocks are skipped,
or a `# comment` in a shell sample acquires an anchor.

> ⚠ When the heading **count** changes, anchors are re-minted rather
> than matched positionally — a mis-aimed citation is worse than a
> broken one, because it is silent.
>
> ⚠ Rolling back restores that revision's anchors, which may be fewer. A
> citation to a newer section then dangles. Correct, but it reads as a
> bug.

---

## The client — one card, everything a command

⭐ **One reading card** (cms W5): the wiki and `help` share it. The `wiki`
card is a singleton labeled *the wiki* that also carries the help topic
payload (`alsoCarries: ['helpTopic']`); the `help` card row is gone.
`help mixin.Container` and `wiki container` show the same page (the
help→wiki hand-off is one registry read, `WikiRegistry.readingOf`). A link
inside the card follows **in place**, and the card keeps a back history of
`{command, title}` entries for its lifetime (**‹ Back**); a new `wiki` or
`help` command adds to it. See [card-surface.md](./card-surface.md).

`wiki <page>` sends the article's prose to the scroll on
`shell.result.wiki` **and** a structured twin on `publication.wiki`.
`WikiCard` reads the twin: title, handle/rev/author, the outline, the
body, the subject binding, tags and see-alsos.

> ⭐ **The frame carries the body that was already RENDERED.** That is
> the security argument for having a card at all: the payload inherits
> the pipeline's gate instead of re-deriving it, so there is no second
> path to the reader. A card fed from the source would be exactly that
> path — and the leak would be invisible from the scroll, which would
> still look correct. The card holds no article source and cannot
> render one.

Every affordance is a **command the card composes and emits** — `wiki
edit`, `wiki history`, `wiki links`, and per-section `wiki edit …
--section <anchor>` — on the shared bus, previewing on hover like every
other clickable. Bus-primacy: there is no private wiki channel from the
client, so anything the card can do can also be typed.

An outline row opens **that section for editing** rather than scrolling
to it: section editing is the wiki's real concurrency control, and a
reader who only wants to look has the whole body directly below. For a
reader who may not edit, the same row re-reads the page.

`mayEdit` rides the frame so the card does not draw an affordance that
is certain to be refused. It is a display hint — **the verb re-checks
on arrival**, which is where the decision lives.

A `wiki preview` frame is flagged, and its outline comes from the
draft: a preview indistinguishable from the saved page is a page
claiming to be something it is not.

**No live preview of an in-flight draft.** Markdown is parsed
server-side, so that is a round trip per keystroke; it belongs to the
shared viewer substrate in the client-shell slate. The client here is
scoped to "read a page, follow a link, submit an edit" — rudimentary by
decision, not omission.

⭐ **The card sets an article as one** (the forums' `article` rendering): paragraphs are paragraphs, a list is a list, a
fold of paragraphs is a block. A line break inside a paragraph of the source is a space there. ⚠ The transcript keeps it, so a page
somebody writes today is best written with a paragraph to a line.

⭐ **A tooltip's wiki term** (tooltips W3, [tooltips.md](./tooltips.md)) is
the second reader, and it goes **through the same gate**:
- The `wiki-excerpt` message reaches `WikiApi.excerpt` →
  `WikiRegistry.excerptFor`.
- It renders the page's opening section with the same setup the verb uses
  (`WikiRegistry.renderFor`, moved off the controller), for the acting
  character.
- The ceiling deletes, and the appetite (`spoiler.appetite`) collapses.
- A missing page and a page you may not read return one answer, `null`.

---

## ⭐ The public page (cms W6)

`GET /wiki/<namespace>/<page>` (`backend/WikiPublicRoutes.ts`, mounted
before the static files) serves a page to anyone, no account:
`WikiApi.publicPage` (`NetworkBoundary`) → `WikiRegistry.publicPageAt`,
which **throws if anyone is acting** — the page renders for nobody, at the
guest floor (level 0; every fragment above it is deleted, never hidden).
The mixin rung answers, so a stub page is public too. Links are rewritten
for a reader outside the game (`mudcmd:wiki` → `/wiki/<ns>/<slug>`,
`mudcmd:help <id>` → its API-site page when one exists); the body is HTML
through `Mml.toHtml` (`api/mml/html.ts` — its own allowlist, tested against
every `KNOWN_TAGS` entry; only a checked `href` and a heading anchor
survive; `/wiki/` paths and `https:` links only). The frame: title *"<Page>
— the Saxonberg wiki"*, the four `og:` tags (a link preview's title, first
sentence and site name *Saxonberg*), a footer *"Read this in the game"* and
the guest line in place of any edit control. An unknown page is a 404 with
*"No wiki page at /wiki/main/lambert."* Cached 60 s, single flight, 256
paths, 404s cached; `Cache-Control: public, max-age=60`. ⚠ No rate limit
ships (the cache does) — wiki-content-slate. A page whose default spoiler
level is above 0 renders an empty public article (owner: OK as built).

---

## Maintenance

Four reports, all derived on read from the link graph rather than
maintained as an index — a **stale** backlink index is worse than a slow
one, because it reports links that are not there.

- `wiki links <page>` — backlinks. Follows aliases.
- `wiki wanted` — redlinks ranked by demand. The best authoring to-do
  list a wiki has, and it is written by its readers.
- `wiki orphans` — pages nothing links to.
- `wiki dangling` — articles whose subject template is gone. The CMS
  renames and deletes templates and the wiki points at paths, so this
  *will* happen; without the report a stale article quietly documents
  nothing.

⭐ These four are the **only** whole-corpus reads, and they honestly are
whole-corpus questions — a backlink report is *about* every page and
every body. So `WikiRegistry.pages()` is **private**, kept as their
shared input, and `pagesIn(namespace)` is what everything else gets:
`wiki list <ns>` goes to `WikiPage.findByNamespace`, which uses the
collection's existing `{namespace, slug}` index instead of reading the
corpus and filtering at the call site. The corpus grows with what people
write, which is exactly the kind of growth a listing must not be priced
at. See
[antipatterns.md § An Api May Not Hand Back Its Table](../antipatterns.md).

`[[refs]]` inside code are excluded — MML `<code>`/`<pre>`, markdown
fences and backtick spans alike — or an author writing *about* the
syntax creates phantom demand for a page called `Page`. The guide page
documents `` `[[Oak]]` ``, so this is not hypothetical: it put a
`guide:oak` nobody could ever satisfy at the top of `wiki wanted`.

---

## The installer as a writer — the `wiki` content kind

A pack ships pages as `<slug>.wiki.yaml` — its fields (`title`,
`subject`, `tags`, `related`, `spoilerLevel`) and the article's
**markdown** in `body: |`. The file sits at
`elsewhere/wiki/documents/<namespace>/`, or `documents/<namespace>/` in
`wiki-starter`, whose own ground is `/wiki`. The installer never
writes rows: it **submits** through `createPage` / `editPage` **as the
pack** (`asInstaller: <packId>` — the gate on exactly those two methods
admits `PackLogic` beside the `wiki` controllers; the revision author is
`pack:<id>`, never `system`; the namespace protection walk is skipped
because there is no acting player at boot; no `wiki` controller sets
the option, and a test asserts it over every one). An edit carries the install
record's baseline `rev` as the **compare-and-swap** token: a changed
pack file over a page nobody touched is a new revision; over a page
somebody edited it is a `WikiConflict` → a **`wiki-cas` pack conflict**
with all three bodies in `pack diff`, settled by `pack resolve
--take-pack` (an edit over the current rev — the history keeps both)
or `--keep --pin`. A page that pre-dates its record (the retired
`WikiSeeder`'s) adopts with its live `rev` and no edit; a renamed page
resolves by alias, so it is never re-created; a vanished file **keeps**
the page. See [content-packs.md](./content-packs.md).

## Collections

| collection | holds | sandbox policy |
|---|---|---|
| `wiki` | current page state | `pass` (unmarked) |
| `wiki_revisions` | the append-only edit log | `pass` (unmarked) |

**PASS, beside `domain`** — the wiki is authored truth and a
**communications surface**. An article cannot affect advancement, cannot
mint anything, and cannot be spent; it is people writing to each other,
so there is nothing for the sandbox to contain. It is also strictly less
powerful than `domain`, which passes: a circle that may edit a room
template should not be refused an encyclopedia edit about one.

⚠ **Not STAMP**, which would be actively harmful: a scoped page
reverting on circle exit is a page an author watched themselves write
and then lose, and its scoped revision rows would collide with the
unique `{pageId, rev}` index. **Not the epistemic mark**, which is for
"what happened to *you*" — an article is not a personal record.

Authorization is unaffected: the protection ladder resolves through
`AccessApi`, which is circle-independent, so a circle confers no editing
right its occupant did not already hold.

Indexes: `{namespace, slug}` and `{namespace, aliases}` (the one name
space), `subject.ref` (the total reverse lookup), `tags`, and a **unique**
`{pageId, rev}` — two rows at one rev would mean a lost edit that
history records as having happened.

> The name index is deliberately **not** unique: `aliases` is an array,
> so a unique index would be multikey-unique across the collection and
> would reject two namespaces legitimately holding the same name.
> Uniqueness is enforced at the `WikiRegistry` write chokepoint, which
> is also where the refusal can name the holder.

---

### The Wave 6 pass — what was hatched, and what was cut

The card's guarantees are unchanged: the body still arrives **already
rendered and already gated**, and every affordance is still a command the
card composes. Wave 6 touched only what the design handoff added.

**Search is hatched.** Track C records the wiki search port as *not
wired*, and the convention's first preference is *ship the surface, hatch
the value*. ⚠ Deliberately **not a disabled input** — that still reads as
a search box that is temporarily off, and it is the shape this would
quietly drift back into, so `wikiSearch.test.tsx` asserts no input
element exists at all. The field names the way in that *does* exist: the
tree.

> ⚠ **Since superseded.** The hatch is gone: the card's search box sends
> `recall --scope wiki <terms>` — `recall` is the search verb, over three
> corpora, and `wikiSearch.test.tsx` now greps the client source for the
> retired hatch string. See [record-layer.md](./record-layer.md) § `recall
> --scope` is wired to the wiki card. The paragraph above is kept as the
> record of why a disabled input was refused.

**Four blocks are CUT, not hatched.** The handoff's page furniture —
the `OFFICIAL` standing badge, *what it affords*, *seen in play*, and
*composed by* — has no server half at all:

| Block | Why cut |
|---|---|
| `OFFICIAL` page standing | No canon/standing concept exists anywhere in this subsystem or in `WikiPageFrame`. The mock's own rationale ("pages the Make chamber has adopted") makes it an unbuilt **governance** feature, not an unwired read. |
| *What it affords* | Class-level affordance introspection — a real derivation, and closer to Studio's `describeClass` than to anything here. |
| *Seen in play* | Per-viewer encounter memory. Nothing records it. |
| *Composed by* | A reverse composition index. Nothing builds it. |

⭐ The reasoning is the unbuilt-state convention's **second** preference:
*cut the widget if it says nothing without data*. Hatching all four would
make one page carry four hatches, which reads as a broken page rather
than an honest one. Page standing in particular belongs to the wiki tail
as a governance question — *who adopts a page, and does adoption mean
anything the reveal model has to respect?*

## What this build does NOT do

Three shared substrates the wiki depends on and does not own:

- **Media ingest** — `<image key>` references an existing asset; there
  is no upload path. Three producers want one bucket (wiki, CMS, the
  image commission — `backend/MediaStore`, images !903), the route and S3 credentials belong in the backend
  tier, and building ingest here would make the wiki the second of three
  and the one recording provenance differently. Criteria 41/42 belong
  with it.
- **The search port** — the index must be over **source** with levels
  intact, because indexing renders is a spoiler leak by construction (a
  render is per-reader). Criteria 43/44/44a.
- **Durable notification** — nothing in the engine answers *"what
  happened to the things I care about while I was away."* The wiki emits
  nothing yet and **grows no inbox** (criterion 70, asserted); watching
  is the substrate's job. Criteria 69 and 71 belong with it — the
  publish event itself, and its carrying the level of what changed so
  delivery can gate on it. See
  [notification-slate.md](../slates/client/notification-slate.md).

Criterion **39** is met both ways: `<image key>` resolution, and a
subject-bound page surfacing its subject's own `illustration` with no
authoring (through `<composition>`, species W7). ⚠ Until the species review
(2026-12-16) the client's `MmlRenderer` had no `image` case and rendered
the void tag as nothing — no `<image>` on any page had ever shown. It is an
`<img>` from the media bucket now (a key that leaves the bucket is not
fetched). The unapproved-asset
half of 41/42 still rides media ingest.

Also absent by decision: `wiki search` (a subcommand answering "not
available" would put a lie in `help wiki`), an `<mql>` component
(`resolveMany` needs a context carrying an actor, which C1 forbids
handing a component), and `recordAuthoring` wiring (`wiki_revisions`
*is* the wiki's authorship ledger, with the same context-derived author
rule).

### Rejected, not deferred

(Graduated from the wiki slate, 2026-09.) Two shapes were refused at the
slate and stay refused — do not re-propose:

- **A generated gazetteer** — a page auto-projected per entity from
  gamestate. It would force wiki-only fields onto game models and couple
  the wiki to live world state. Every page is authored (by a person or,
  through the installer, by a pack). The distinction that survives is
  `composition`: an *authored* page may transclude a template's data at
  read time, gated by the field's own `spoiler` level — read, never
  copied, so the game carries no wiki field.
- **A personal codex** projected from recognition / identification. The
  wiki reads no per-player store and is not a knowledge-projection
  surface; *what does my character know* is the epistemic half above,
  a separate concern.

The authoring rule that falls out of the first refusal (graduated from
the wiki slate, 2026-09): **transclude, don't copy — and a page exists
only if it is editorial.** Wiki *content* is editorial prose; structured
data appears only as a live transclusion from its canonical home (`help`
for systems, `composition` for a template's data). If a topic is
*purely* the structured view with nothing editorial to add, it is not a
wiki page at all — it lives at its source and the wiki links to it.

The cost of refusing the gazetteer is the classic cold start — the wiki
begins with what `wiki-starter` ships and grows as people write it. That
was accepted at the slate: community maintenance *is* the point, and the
gazetteer would only have papered over it.

---

## History

### The forums build — the pipeline's write half (2026-12, `5d2cfc333f..e8969598d3`)

`WikiRenderer` gained `stamp` and `renderStamped`, and with them four
more surfaces (posts, chat and DMs, releases, bill lines); `inert` was
deleted for `rich`; references (`<ref>`), person mentions (`<mention
who>`) and the `{{kind:target}}` embeds (`law`, `help`, `poll`; `quote`
by `--quote`) were added. #263 was fixed in the converter first: the chat
dialect copied every second word verbatim, so `a <bold>b</bold> c`
reached the hearer as markup. ⚠ The renderer is still named for the wiki
though it serves five surfaces — a C6 item in
[api-normalization-slate](../slates/tech-debt/api-normalization-slate.md)
Part 8.

### ⚠⚠ The inverse panel scanned a root that has never held a row

`<composition kind="mixin">` answers *what in this world has this
capability* by scanning every template and loading each row's class.
From its first commit it scanned `Template.findDescendants('/obj')` —
and `/obj` is not a namespace root. The path pattern is
`<root>/<branch>/` (`/platform`, `/stuff`, `/world`, `/trade`,
`/corpo`, `/system`), and the only `/obj` strings left anywhere in the
tree were three stale comments.

So **every mixin page in the game read `composed by: (nothing yet)`**,
and did so while looking perfectly healthy — an empty inverse is
indistinguishable from *nothing composes this yet*, which is a sentence
the panel is supposed to be able to say truthfully. The component's own
test asserted the dead root (`expect(spy).toHaveBeenCalledWith('/obj')`)
and passed, because a root assertion is only as good as the root.

Repaired by the base-class-narrowing build (`build/narrowing`, W0):
the scan root is `'/'` — `findDescendants` is a `^prefix/` regex, so
that is the whole tree — and `INVERSE_SCAN_CAP` rose from 400 to 1000
against a content tree naming 683 distinct `class:` paths on
2026-09-28. ⚠ **A truncated inverse is the one failure a reader cannot
detect from the answer**: *what can burn* reads like a complete list
whatever it contains.

⭐ **The cap bit, and the index replaced it** (cms W4–W5, `561f0ea932`…`dd4f0cb6d6`):
the cms build's own drive found Chattel reading *"Composed here by 307
things"* under the 1,000-class cap. The scan, `classesComposing`, the cap
and its truncation note were deleted for the composers index (*§
Components*) — exact, kept by the registry; Chattel reads 1,259.

---

## Cross-references

- [messaging.md](./messaging.md) — MML and the composer stack
- [message-rendering.md](./message-rendering.md) — the client renderer
- [mixins.md](./mixins.md) — the composition substrate the panel reads
- [studio.md](./studio.md) — `describeClass`/`describeMixin` (⚠ author
  -gated, which is why the panel does not use them)
- [access.md](./access.md), [parcel.md](./parcel.md) — the zone-anchored
  walk and the title registry
- [behavior.md](./behavior.md) — the path-resolved module pattern
  components reuse
- [document-store.md](./document-store.md),
  [persistence.md](./persistence.md) — Document vs Stuff
- [command-spec.md](./command-spec.md) — the verb shape
- [sandbox.md](./sandbox.md) — the collection policy table
