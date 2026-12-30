# Religion — books, the kit of tropes, and Jeruelism — implementation plan

Executes [religion-requirements](../requirements/religion-requirements.md) (AGREED 2026-12-28). **Kind:** feature.
**Leads from:** kernel (first consumers: the Book of Jeruel, and a testbed shelf with one book of every shape). It
builds a text as stored structure separate from its copies, one reading page for paper and phone, the Books app, the
kit of tropes, each with its endings, chronicle references derived for the viewer, and the first faith as a
content-only pack. **Starts after `build/food-and-drink` merges.** Planned at `3eebf88845` (master) with the three
siblings read at their pushed refs; § *Re-check after the siblings land* lists what must be opened again.

## ⛔ Product gaps (P16) — returned to the owner, not decided here

Nothing below is decided by this plan. Each names the wave it blocks; every other wave runs without it.

| # | gap | what the surface says | blocks |
|---|---|---|---|
| **G1** | **Handing on the pen over one act or one trope, and taking it back.** No shipped command does either on a document branch. `title subdivide <name>` carves only the zone the actor stands in, one level down, and mints a `FolderZone` there (`TitleSubdivideController.ts:43-85`); `title transfer` resolves the covering parcel, admits a player or `--group` and never an organization; nothing revokes, merges or reclaims a title. So the command (or option) that hands on, who it may name, and the one that takes back are missing from the command sheet. | *"can hand an act or a single trope to somebody else and take it back"*; drive step 25 | W10 only |
| **G2** | The words a `look` at a shelf copy uses to say where it lies open. | *"looking at it says where"* — no line | one line in W2 |
| **G3** | The Slight's new chronicle line: how often it is kept (`every` · `once` · `once-per-other`). | the line's words only | one field in W5 |
| **G4** | Two author fields the transcript implies and the author's surface does not list: the kind-of-book word in `books find` (*"(scripture, 1,180 pages)"*) and the short name a reference uses when two books tell it (*"Jeruel, Judges 7"*, *"the Count, line 3"*); and what each line reads when the field is absent. | transcript only | wording in W3, W6 |
| **G5** | Lines the sheet has no words for: `read <book> --contents` typed with no reading page (the terminal form of a contents list) · a verse past the end (`read jeruel kings 14:99`) · `--find` or `--contents` on a text whose language you cannot read · `read`/`books` for a kept text that has since been deleted, unpublished or made private · `read <book> --phone` or the fallback when the Books app is uninstalled · more than a screenful of `--find` or `books find` results. | — | wording in W2, W3 |
| **G6** | The shelf copy after a nightly reset or a content reset. Paper is frozen at mint; the book's binding rides `holder_snapshots` (wiped nightly), so after a wipe the shelf holds a fresh printing of the current text, and its footer date is the first day that wording was frozen. | *"A paper copy never changes."* | nothing; a behavior to accept or change |
| **G7** | The kit's filing table: which act and trope each of the 36 shipped endings is filed under, the two acts and *who is involved* for each of the 19 tropes, which rows are marked manners, and the folder name for each act (the acts are *provisional*). The slates fix 12 tropes' endings and no trope's second act. | *"Every shipped ending belongs to one"* | W5's content half (draft-approval step A2) |
| **G8** | The prose of the scripture's wiki pages (the faith, each book, who recurs, where each story was heard before) and of each trope page's *writing with it* section. New words for players, never approved. | *"Scripture gets wiki pages too"* | W7's content half (step A3) |
| **G9** | Where the Constitution's text head lives. Its natural home is the law pack, which the requirements list as *read only*. This plan ships it in the lounge pack beside its paper copy (D5) so the scope line holds. | scope line | nothing; flagged |

### What the build runs on (2026-12-28)

The owner was shown the items below and typed `/build` without answering them one by one. The build therefore ships the
**recommended** answer to each. ⚠ They are not quoted approvals: the MR lists them first, for the owner to confirm or change.

- **G1** — the whole kit can be handed on now (`house appoint` / `house dismiss`); one act or one trope comes later. W10 is
  out of this build and drive step 25 runs with the whole kit, recorded as such.
- **G2** — *It lies open at The Judges 7.*
- **G3** — *The Slight*'s line is kept `once-per-other`.
- **G4** — an optional short name and an optional kind word (*scripture*); absent, the full title and *book*.
- **G5** — *The Kings 14 has 14 verses.* · *The Book of Jeruel isn't published any more.* · *You don't have the Books app.
  `apps install books` gets it back.* · lists stop at 20 with *and 12 more.* · a text you cannot read answers its closed line
  to contents and find too · typed `--contents` prints the list.
- **G6** — a fresh printing after a reset, accepted as built. **G9** — the Constitution's head ships in the lounge pack.
- **G7, G8 and every description** — ⭐ the owner, 2026-12-28, on being shown The Wandering for approval: *"just keep building
  I thought you had everything you needed"*. So the A track no longer blocks a wave: the drafts are written, go into the packs,
  and **are read by the owner in the MR**, which lists every one still marked DRAFT. Nothing merges before that reading.
- **Order:** food-and-drink has not merged. W0–W4, W5a, W6, W7a and W8a do not touch what it changes and run now; W5b and W9
  wait for it.

Three more items are **not gaps** but decisions the owner may not have registered; they are in *Risks* and the report:
one reading card separate from the wiki card (D12), the religion pack depending on the lounge pack (D20), and the
shelf's presence line going stale if a private game drops the religion pack.

## Grounding

Verified this cycle by opening the file, unless marked **(agent)** — read by a read-only subagent this cycle, to be
opened again by the wave that relies on it. `S/` = `packages/server/src/mud`, `C/` = `packages/content`.

**Reading today**
- `read` is one view, `C/platform/content/platform/cmd/perception/read.yaml`: a required `target` object
  (`scope: [$focus, ~reachable]`, `requires: [VisibleMixin, ReadableMixin]`) and an optional `page` number behind the
  required preposition `page`. No options. `ReadController` (`S/platform/idea/cmd/perception/ReadController.ts`)
  receives a null target itself (`:58`) and words *You don't see any '…' to read.*; it calls
  `target.readFor(giver, page)` and words three `Reading` arms (`screen` · `device` · `marks`) and four refusals.
- The protocol is `ReadableMixin.readFor(viewer, page?: number)` (`S/lib/description/Readable.ts:88`), composed by
  `MarkedMixin` and `DisplayMixin` only. `Book` overrides it to open at the page first (`S/platform/thing/Book.ts:211`).
  A non-book given a page answers `not-a-book` (*… has no pages to turn to.*).
- `Book` keeps `leaves: Leaf[]`, **one record per leaf, persisted** (`Book.ts:66-74, 121, 127-135`), each
  `{ passages, boundTo, page, torn }`; `pageCount` 16; `openPage` persisted, one per book. A printed row names
  `edition:`; `seedEdition` (`:168`) binds one leaf per edition page and throws when the edition has no pages. Output is
  one line: `Page n of N: …`. `tear(by, page)` decides in the book and returns inline lines (`:300`).
- An **edition** is `{ title, pages: string[], source, hash, frozenAtS, teaches?, validUntilS? }`
  (`S/lib/document/Edition.ts`), kind `edition` (`ledger: immutable`, `filed: edition`,
  `shipped: { dir: editions, vanish: keep }`, a paper template over `pages`). `freezeEditionImpl`
  (`S/platform/idea/api/DocumentLogic.ts:1918`) pins the path to `<source>/editions/<sha1 of the pages, 16 hex>`, derives
  the owner from the source, and is idempotent by the pages. An edition is read by its exact path whatever the
  readers (`readsRegardless`, `:190`).
- `pagesOfImpl` (`:1789`) renders any non-secret kind from its declaration's `paper.template`; there is no closed kind
  table ([paper.md](../subsystems/paper.md) line 61 is stale; [document-store.md](../subsystems/document-store.md) § *Kinds
  are declared* is right).
- The one shipped printed book is the Terminus Directory, in `test-fixtures`
  (`C/test-fixtures/content/editions/terminus-directory.yaml`, three flat pages; its row
  `…/gazette/thing/directory.yaml` extends `/platform/thing/book`, `fixedInPlace: true`).

**The document store**
- A kind is a declaration row. `catalogued` names a service; **a catalogued kind is read regardless of its path's
  readers** in `read`, `list`, `listOfKind` and `findByKey` (`readsRegardless`, `DocumentLogic.ts:190-205`) — a private
  draft of a catalogued kind is readable by `cat`. A kind that is not catalogued is reader-gated at every read for free.
- The card: `keyworded` writes `keys.word` (leaf, the `keywords` field, the title with and without its article);
  a `fields:` entry with `index:` writes its own key; one compound wildcard index serves `findByKey(kind, key, q)`
  (`:324`), which skips what the actor may not read.
- A kind shipped by `dir` is read from `content/<dir>/` and **one folder down** (`content/<x>/<dir>/`), every file below
  it recursively, keyed by its content-relative path (`S/platform/idea/api/PackLogic.ts:1156-1170`). An `in-tree` kind's
  path is content-relative with no pack root, so two kinds cannot share one folder tree under a pack root.
- The `law` kind (`C/compact-law/content/kinds/law.yaml`): `articles: [{ id, title, text?, provisions: [{ id, text, … }] }]`,
  ids never reused, cited `<leaf>/<id>`; the Constitution is `C/compact-law/content/law/constitution.yaml`.
- `ParcelApi.isPathPublished(path)` is sync, longest prefix, and an untitled path reads as published
  (`S/api/parcel.ts:341-357`). `AccessApi.mayRead(path)` is the one reader rule, the reader taken from the context.

**Language**
- `LinguistMixin` on `Character`: `knowsLanguage(language)` is the one question; `LanguageCatalogue.languageNamed`
  names a language by handle through the kind's word card. `MarkedMixin.scriptRefusalFor(reader)`
  (`S/lib/description/Marked.ts:589`) is the script question `read` and `recite` ask. `Scene.inLanguage` removes the
  words from the frame for a non-knower ([language.md](../subsystems/language.md)).

**Apps and the line**
- An installed app is a per-person instance of `App` (`S/platform/idea/App.ts`) whose persistent fields ride the host's
  snapshot; its verbs are its class's `commandContributions.self` (`ClockApp.ts`). `AetherHost.getHostedApp(is)`
  (`S/lib/augmentation/AetherHost.ts:82`) is the shipped way to find one app on a person. `HasLineMixin.appRefusal(app)`
  is the carrier/works/license question. Default apps are `installedApps` in
  `C/platform/content/platform/agent/PrimaryAvatar.yaml:30-36` (five today). Only `Avatar` has a line.

**Cards**
- `S/lib/connection/Cards.ts`: a card row names its payload producer; `CardPayloadKind` mirrors `CardPayload` in
  `packages/types/src/index.ts`. The `wiki` card is documented as *"the one reading card"* (a wiki page or a help
  entry, singleton, whole body with an outline). There is no card with page navigation.

**Tropes and the chronicle**
- 32 `trope` rows on master, 36 after food-and-drink (**agent**: it adds `tropes/table/` with four rows and moves
  `the-bad-meal` there; beats go to v6; `TropeCatalogue`, `NarrativeLogic` and `check-tropes.ts` are untouched). The
  kind is `shipped: { dir: tropes }`, `catalogued … load: whole`, `keyworded: {}`
  (`C/platform/content/kinds/…/trope.yaml`). A row without a `plot` fails its pack. The digest covers `cast`, `plot`,
  `repeat`; Schedule C cites `key` and `roster: morality-commons`, never a path
  (`C/compact-law/content/law/standing-act.yaml:256-262`).
- A trope telling writes a deed tagged `trope:<key>` (`S/platform/idea/api/NarrativeLogic.ts:377`).
  `PersonaMixin.chronicleRecord()` (`S/lib/character/Persona.ts:433`) hands `ChronicleController` the entries; the
  controller renders bio, prologue, deeds as `Mml.li` items (`S/platform/idea/cmd/charactergen/ChronicleController.ts:114-158`).
- `the-slight` has cast `speaker`/`listener`, closes on the asserted beat `slight`, and has no `telling`.
- `morality-commons` (`root: /morality`) has no `requires.title`; nothing holds its pen.

**The pen (fork 10)**
- A pack claim `requires: { title: [{ extent, holder: { organization: <path> } }] }` installs through
  `ParcelApi.grant`; an organization-held title is written by the organization's staff or whoever holds its
  appointing authority; `/compact/executive/organization/prime-minister` answers to the office `prime-minister`
  **(agent)**. `lint:untitled` then requires every shipped path under the root to be covered; one claim on `/morality`
  covers all **(agent)**.
- `TitleSubdivideController` (opened): parent = the parcel covering the zone the actor stands in; child =
  `<parent extent>/<slug>`, slug flattening `/`; it saves a `FolderZone` template at the child. It cannot name a
  document path. `ParcelApi.subdivide(path, parent, owner)` itself is path-addressed, and `SubjectLogic` calls it with
  no zone **(agent)**. `parcels` is `reset: wipe`; pack claims are re-granted, runtime subdivisions are not **(agent)**.

**`grep` (fork 11)**
- `S/platform/idea/cmd/shell/GrepController.ts` never calls `DocumentApi` (opened: zero references). Its content pass
  is `TemplateApi.rowsUnder(base)` (`:115`), template rows only. `grep -r "stand by or desert" /morality` prints
  `(no matches)` today.

**The wiki (fork 9)** — all **(agent)**
- Pack pages are `content/wiki/<namespace>/<slug>.md` with front matter. `<spoiler level="1">` is deleted above the
  reader's ceiling and folded above their appetite; an ordinary player's ceiling is 1; the public route renders at 0,
  so level-1 spoilers are deleted there. Live state enters a page only through a component at
  `S/lib/wiki/components/<name>.ts` (eight ship; `law` reads one document of one kind). A generated page per entity
  was *rejected, not deferred* ([wiki.md](../subsystems/wiki.md) § gazetteer). Pages may carry `mudcmd:` links.
- `wiki`'s fallthrough `page` arg is a plain string (`…/cmd/system/wiki.yaml:360-364`, opened), so `wiki the promise`
  unquoted has a leftover positional and does not bind today.

**The lounge**
- `C/panterasbox-lounge/content/world/lounge/place/lounge.yaml` is the one row every lounge room clones; after
  food-and-drink it gains `floor:` and `props: [brass-table]` **(agent)**. The terminal and the check rack are single
  objects that `seatIn: /world/lounge/idea/warren` and follow the host (`FixtureMixin`,
  `S/lib/stuff/Fixture.ts`; `Warren.registerFixture`). `Locker` is `PersistableMixin(HeldGoodsMixin(FixtureMixin(Holder)))`
  (`S/platform/thing/Locker.ts`). food-and-drink's `LoungeWarren.reapMember` moves everything that is not fixed in
  place from a dying room to the host **(agent)**.
- ⚠ No literal citation of `/world/lounge/thing/check-rack` was found outside its own row; W9 finds the door that
  makes it resident before copying it.

## ⭐⭐ New substrate

| # | new | reason | ledger row |
|---|---|---|---|
| N1 | document kind **`text`** | a text's head: who wrote it, its language, how it is divided, its parts in order | *a text with numbered parts* — reuses `law`'s shape (ids never reused); genuinely new as a kind: searched `kinds/` for book, chapter, verse, text, scripture — none |
| N2 | document kind **`text-part`** | the words of one part, in its own document, so a text of hundreds of chapters is not one file and two people edit two chapters | same row |
| N3 | value class **`Text`** (`S/lib/document/Text.ts`) | what a text IS: parts, states, places, the layout into pages, the place grammar. Pure; the installer and `lint:texts` read it off disk | *rendering a document as pages* — generalizes `DocumentPages` |
| N4 | catalogue **`TextCatalogue`** (`S/platform/idea/catalogue/`) | serves both kinds per path: `parse`, the memo of a text's layout, `forget` on an edit | the `DocumentCatalogue` family; one catalogue for two kinds because a part has no meaning without its head (C2) |
| N5 | `catalogued` trait parameter **`readers: path`** | a catalogued kind whose reads still ask its path's readers | none: today every catalogued kind is world-readable; searched `readsRegardless`' two callers |
| N6 | class **`BooksApp`** (`S/platform/idea/BooksApp.ts`) | the kept list, the place in each, the quiet mark; the `books` verb | *an app with per-person state* — `CalendarApp`/`ClockApp` |
| N7 | class **`Bookshelf`** (`S/platform/thing/Bookshelf.ts`) | a kept, self-seating holder whose stock does not leave | *a shelf that follows the main room* — `FixtureMixin`; nearest is `Locker` (see P2) |
| N8 | none: the shipped **`trope`** kind, `Trope` and `TropeCatalogue`, and a value **`Ending`** (`S/lib/narrative/`) in it | a trope and its endings, detectable or not | *a trope the game cannot detect* is one with no detected ending |
| N9 | wiki component **`trope`** (`S/lib/wiki/components/trope.ts`) | a trope's facts, live, with their spoilers | the eight shipped components; `law` is the nearest (one kind, one document) |
| N10 | gate **`lint:texts`** | every shipped text parses whole: its parts exist, a translation's numbers are its original's | none checks cross-document structure for a kind |
| N11 | card `book` + `CardPayload` arm `textPage` | the reading page | *a page in the client* — cards |
| N12 | pack **`religion-jeruelism`**, root `/religion/jeruelism` | the first faith; content only | — |

**No new mixin, Api, hook, protocol, logic singleton, module category, exported helper or eslint exemption.**
`Readable.readFor` keeps its one name and widens its second parameter (D9). Everything else is members on shipped
hosts, listed below.

### P10–P13, per item

| item | P10 metadata is a document | P11 no caller branches on the destination | P12 no synonym | P13 fits its host's sentence |
|---|---|---|---|---|
| `text`, `text-part` | documents; nothing acts on one, nobody queries through one | read through one door, `TextCatalogue.open` | not `edition` (frozen), not `law` (enacted) | — |
| `Text` | value class over the documents | paper and phone hand it the same ask | generalizes `DocumentPages`; `pagesOf` is unchanged | `lib/document/` |
| `TextCatalogue` | — | one `open(path)` for a native text and a presented one | the catalogue family's doors | catalogue |
| `readers: path` | data on the declaration | the read gate asks the kind, callers unchanged | — | `DocumentKind` |
| `BooksApp` | per-person state of an opt-in app, on the app | `read` asks whichever copy it found the same `readFor` | — | *a piece of software on a person's line* |
| `Bookshelf` | a thing in the world | `take` asks the container's shipped veto | not `Locker` (held FOR somebody) | *a holder that keeps its stock* |
| `trope`, `Trope`, `Ending` | document + value | found by word through the kind's card | an ending is matched as a row was | `lib/narrative/` |
| wiki `trope` | — | — | `law` component reads laws only | `lib/wiki/components/` |

## ⭐⭐⭐ The surface, by kind

### Api statics

No new Api. No new static: every read below goes through shipped `DocumentApi` statics
(`read`, `list`, `findByKey`, `freezeEdition`) whose gates are unchanged, and through catalogue doors.

### Catalogue doors (the reads) — gate, P34, P35, P36

| door | gate | P34 whose state | P35 kept current by | P36 cost |
|---|---|---|---|---|
| `TextCatalogue.open(path): Promise<Text>` — the head, built; a `presents` head reads its source through the head's mapping | asks `AccessApi.mayRead(path)` (and the source's) **on every call**, before the memo answers; throws `document-read-denied` | the text's documents | the write funnel's `forget(path)` for either kind (a part's path forgets its text) | one read when cold, a map get after |
| `TextCatalogue.layoutOf(path): Promise<TextLayout>` — the turns and the page of each | as `open` | the text's own words | the same `forget` | **one read of each document its parts are in when cold**, by exact path, proportional to the text asked for and never to the store or to its printed copies; a map get after, and one readers check per part document. Honest ceiling: the first open of a text after boot or after an edit reads that whole text once |
| `TextCatalogue.named(words, opts): one · tie · none` — a published text by a word it answers to | each candidate passes `mayRead` and `ParcelApi.isPathPublished` | the texts' cards | the write funnel deriving the card | ≤ 3 equality reads on the card index (`word`, `subject`, `author`), each capped |
| `TextCatalogue.translationsOf(path)` | as `open` per result | the translating texts' cards (`translates`) | the card | one equality read on `translates` |
| `TextCatalogue.telling(tropeWord)` — published texts whose head lists the word | as `named` | the texts' cards (`tells`) | the card | one equality read |
| `TextCatalogue.findIn(path, words)` — every place the words appear | as `open`; refused for a reader who does not know the text's language | the text's words | — (a search) | the text asked for, which is the answer's domain; capped results |
| `TropeCatalogue.byWord(word)` / `ensure(path)` | none needed: `/morality` is public and the kind is `unique` by word; a trope saved under a home is fenced out of everything it serves (P29, the language roster's rule) | the trope row | `forget` | one card read, a map get after |
| `BooksApp.kept()`, `placeIn(path)`, `referencesTo(tropeKeys)` | `@CallSecurity`: the app itself, or a caller acting as the person hosting it (`ClockApp.mayBeSetBy`'s rule as a policy). Nobody else, `eval` included, learns what a person keeps | the app's own kept list | `keep` · `drop` · `quiet` (its own writes) and the texts' `forget` | the viewer's kept texts × the parts of each that name a trope; never the texts in the world |

`TextCatalogue` and `TropeCatalogue` are reached as `DocumentApi.catalogueFor('text' | 'trope')`, the shipped
door; no domain Api grows a forwarding static for them.

### Mixin and class methods

| member | host (rows today) | reason it is here |
|---|---|---|
| `readFor(viewer, ask?: ReadAsk)` — parameter widened from `page?: number` | `ReadableMixin` (via `MarkedMixin`, `DisplayMixin`), overridden by `Book` | one protocol; a sign given any ask but none still answers `not-a-book` (P12: no second read verb) |
| `seedText(path)`, `boundEdition`, sparse `leaves`, `openFor(reader)`, `turn(reader, way)`, `contentsFor(reader)`; look line for the open place | `Book` (about 8 rows today; about 10 added, all testbed but two) | the copy's own state |
| the kept-copy rule inside `tear` | `Book` | a rule about whose paper it is, beside the made-from rule already there |
| `bindTo(edition, page)` reading a text edition | `Sheet` | a torn-out page keeps reading what it carried |
| `canRemoveContainable` answering `belongs-on-shelf` | `Bookshelf` | the container's shipped veto (`Locker`'s shape) |
| `keep`, `drop`, `quiet`, `kept`, `placeIn`, `turnTo`, `copyNamed(word)`, `referencesTo(keys)` | `BooksApp` | opt-in state on the app (P2's rule) |

**P2 counts for the two new classes** (no new mixin):

| class | rows that compose it | rows that use it | nearest, and why not one |
|---|---|---|---|
| `Bookshelf` | 2 (the lounge's; the testbed library's) | 2 | `Locker`: it holds a good FOR a named person, who takes it back with `rack reclaim`, and its refusal is `not-yours`. A shelf's stock is the house's and leaves with nobody; it composes no `HeldGoodsMixin` and contributes no verb |
| `BooksApp` | 1 app row | 1 | `CalendarApp`: per-person state on an app. A different app, as Clock and Calendar are |

### Protocols / interfaces

None new. `Readable` is the one interface; `Book` and `BooksApp`'s copy both answer it (`BooksApp.copyNamed(word)`
returns a `Readable` — a small object closing over the app and one kept text, typed by the shipped interface; it is not
a class in a new category, it is the app's own nested answer and is not exported).

### Value classes

| class | concept | built by |
|---|---|---|
| `Text` | a text: its head fields, its part tree, `placeNamed(words)`, `contents()`, `tellsAt()` | `TextCatalogue.parse`; `lint:texts` |
| `TextLayout` (in `Text.ts`) | the turns of a text in order — each `{ at, label, page, span, state, lines \| description \| note }` — and the total | `Text.layoutOver(words)`; stored as-is in an edition |
| `TextPage` (in `Text.ts`) | one turn as ONE reader reads it: title, heading, page n of N, body (verses · description · missing note · hands · torn stub · *closed, in <language>*), footer (*printed <date>* or *always current*), `canFind` | `TextLayout.pageFor(reader, where, form)` — **the one place the language question is asked** |
| `Trope` | name, what happens, the two acts, who is involved, heard before, the choice, `manners?`, endings `[{ name, mark?, key?, title?, cast?, plot?, writes?, telling?, repeat? }]` | `TropeCatalogue.parse` |
| `ReadAsk` (type in `Readable.ts`) | what a read asks for: `{ place?: string, turn?: 'next' \| 'back', contents?: true, find?: string, language?: string }` | `ReadController`, from the bound model |

### Documents, kinds and catalogues

| kind | declaration | traits | why a document |
|---|---|---|---|
| `text` | `C/platform/content/kinds/paper/text.yaml` | `shipped: { dir: texts }` · `catalogued: { by: …/TextCatalogue, load: per-path, readers: path }` · `keyworded: { keywords: keywords }` (not unique) · `titled: { field: title }` · `tree: { parent: folder }` | nothing acts on it; its mutable state is none; nobody queries through it |
| `text-part` | `…/kinds/paper/text-part.yaml` | `shipped: { dir: texts }` is not possible for two kinds (one dir, one kind) → **a part is a `text` document too**: see D2 | — |
| `trope` | `…/kinds/shell/trope.yaml` (shipped) | `shipped: { dir: tropes }` · `catalogued: { by: …/TropeCatalogue, load: whole }` · `keyworded: { keywords: keywords, unique: true }` · `titled: { field: name }` | as `trope` |

⚠ **N2 folds into N1 (D2):** one kind, `text`, whose document is either a head (it has `title`) or a part (it has
`lines` and sits under a head). The table in *New substrate* keeps N2's row so the fold is visible; the build makes one
kind and one declaration.

### Fields, per host

| field | host | lands in | reset | empty on | names another's thing? (P38) |
|---|---|---|---|---|---|
| `title`, `author`, `language`, `complete`, `divisions`, `keywords`, `subjects`, `tells`, `translates`, `presents`, `parts` (+ the two of G4) | a `text` head | `documents` | kept | `author` is a **caption** (P31), never attribution — who wrote the row is the authoring event. `language` empty = the common tongue, on most. `translates`, `presents` empty on most | `language`: a language row, loaded at parse, anyone may name one. `translates`, `presents.path`: another's document — **the reader's own `mayRead` on it is asked at every `open`**, so naming a private document shows its words to nobody who could not already read it, and never copies them |
| `lines` | a `text` part | `documents` | kept | — | no |
| `turns`, `head` | an `edition` frozen from a text | `documents` | kept, immutable | every edition not frozen from a text | `source` is pinned by the transport, as today |
| `text` (seed), `boundEdition`, sparse `leaves`, `openPage` | `Book` | `holder_snapshots` through whatever keeps it | wiped nightly | `text`/`boundEdition` on notebooks; `leaves` empty on an unmarked printed book | `text`: a text path — the freeze is by possession, paper's shipped rule (*printing a private record is the printer's risk*); a row is written by whoever holds the row's path |
| `_openFor` | `Book` | **memory only** | — | until someone reads it | reader identity paths, never shown |
| `kept: [{ text, at, page, quiet }]` | `BooksApp` | nested in the host's snapshot | wiped nightly | every character who keeps nothing | `text`: a text path, kept only through `named` (readable and published at the act) and **re-asked at every read** |
| `name`, `happens`, `acts`, `involved`, `heard`, `choice`, `endings`, `keywords` | a `trope` | `documents` | kept | `endings[].key` empty on an ending nothing detects — by design | `endings[].key` is what the law and the ledgers cite; `lint:tropes` holds that it is one ending's |
| `manners: true` | a `trope` row | `documents` | kept | every row that is a story | no; outside the digest |
| `telling` | `the-slight` | `documents` | kept | — | no; outside the digest |

No kept collection mirrors a wiped one: a wiped `Book` points at a kept edition, and a wiped kept list points at kept
texts; neither direction owes anything.

### Retired

- `Leaf.boundTo`, `Leaf.page` and the dense `leaves` array; `Book.edition` (the row key stays, as one of the two seeds);
  `Book.bindEdition(path, pages)`.
- The `page` arg of `read.yaml` (the words `read <book> page <n>` still work: `page <n>` is one form of a place).
- `ReadController`'s `Number(model.page)` parse and its `no-such-page` wording from a fact count (moves to a reason row).
- The Terminus Directory's shipped edition (`C/test-fixtures/content/editions/terminus-directory.yaml`): the directory
  becomes a text; its row names `text:`.
- `who-you-become.md`'s unlinked sentence (it links to the pages).

### The command layer

| sheet line | view | controller | engineering |
|---|---|---|---|
| `read <book>` · `<place>` · `page <n>` · `--next` `--back` · `--contents` · `--find <words>` · `--phone` · `--in <language>` | `read.yaml`: `target` (unchanged), one optional **greedy string `place`**, options `next`, `back`, `contents` (flags), `find` (string), `phone` (flag), `in` (string) | `ReadController` | builds a `ReadAsk`; finds the copy — the object MQL bound, else `giver.getHostedApp(isBooksApp)?.copyNamed(raw)`, and `--phone` skips the object; calls `copy.readFor(giver, ask)`; words the answer and pushes the card. It parses nothing and decides nothing: which copy is the view's stated rule, and a place is resolved by the text |
| `books` · `books find <words>` · `books keep <title>` · `books drop <title>` · `books quiet <title> [--off]` | `C/platform/content/platform/cmd/device/books.yaml` (category `device`, where `apps.yaml` and the clock's views are) | `BooksController` (one, subcommand-switched; under 3, so no verb folder) | every decision is `BooksApp`'s or `TextCatalogue.named`'s; refusals are reason rows under `reasons/books/` |
| `wiki the promise` | `wiki.yaml`: the fallthrough `page` arg becomes greedy | unchanged | W7 proves no subcommand word is shadowed |
| `grep -r "<words>" /morality` | unchanged | `GrepController` | a second pass over `DocumentApi.list(base)` (reader-gated), each document's data through the controller's own line stringifier, same depth rule and the same 200 cap |
| `take jeruel`, `tear jeruel page 3` | unchanged | unchanged | the shelf's veto and the book's rule answer; reason rows word them |

Affordance: `read` is afforded as today (a `ReadableMixin` in reach) **and** by `BooksApp`'s
`commandContributions.self`, so a person with the app and nothing written in reach still has the verb. Both name the
one view; `CommandGiver` already merges sources giving the same view.

### Names — collisions checked

| name | collision | resolution |
|---|---|---|
| `Reading` (the read's answer) vs `Reading` rows / `ReadingCatalogue` (instruments) | exists today | not widened in name: the new arm is `{ kind: 'page', page: TextPage }` on the shipped union |
| `passage` | `Marked`'s `Passage` (a hand's writing) and mortality's `passage` | not used; the kind is `text`, a part is a *part* |
| `books` | `BooksProjection` and [books.md](../subsystems/books.md) (the real-money books); no game verb `books` exists | the verb is the sheet's; the class is `BooksApp`; the subsystem doc is `texts.md`, never `books.md` |
| card `book` / payload `textPage` | `wikiPage`, `helpTopic` | distinct |
| `Bookshelf` | rows named `bakery-shelf`, `shelf consign` (retail) | a class name, no verb |
| `trope` | shipped, one document per ending | one document per trope, its endings in it |
| `/religion` | none | a new root; see *Convention conformance* |

## ⭐⭐ A shared mechanism changed — the consumer census

**1. `Readable.readFor`'s second parameter** (`number` → `ReadAsk`). Readers and implementers, by grep at plan time
(the build re-greps `readFor(` across `S/` and every `C/*/src` first; the plan's shell could not expand the glob):

| consumer | drive step that touches it |
|---|---|
| `MarkedMixin.readFor` — signs, sheets, the tally board, scrolls, labels | 8 (a sign, a sheet, the tally board read as before) |
| `DisplayMixin` — screens, the terminal's board, the house tablet | 8 (a screen) |
| `Book` — notebooks, the directory | 10, 11 |
| `RegisterBook` — the Gazette's ledger, the register of ships | 8 (a ledger) |
| `Sheet` bound to an edition; `TravelTicket`, `Ticket` | 12 (a torn-out page) |
| arcana's `recite` (asks `scriptRefusalFor`, not `readFor`) | unit only |
| `ReadController` — the one caller | every step |

**2. `Book.leaves`' shape** (dense array → sparse record) and the leaf losing `boundTo`/`page`:

| consumer | touch |
|---|---|
| `Book.writePage`, `tear`, `getMissing`, `getLeaf`, `textFor`, `teach`, the look augmenter | 11, 12 |
| `Sheet.bindTo` / `takePassages` | 12 |
| the capture/restore of a book in a pack, a hand, a `Locker`, a `Bookshelf` | 26 |
| trade-printing (`Printer`, `Press`, `Pen`) — bind sheets to editions, never books | unit; grep `bindEdition` |
| tests that build a `Leaf` literal | W2 lists them by grep for `boundTo` |

**3. The document read gate** (`readsRegardless` learns `readers: path`). Every catalogued kind keeps today's answer
because none states the parameter; the consumers are the four gated reads (`read`, `list`, `listOfKind`, `findByKey`)
and the CMS tree. Drive step 24 (a private draft is invisible to a second player by `cat`, `ls`, `books find` and the
CMS) is the proof; a unit test pins that `subject` and `language` still read regardless.

**4. `EditionData`** gains optional `turns` and `head`. Consumers: `pagesOf` (unchanged: a text edition also stores
plain `pages`, one per turn), `Sheet`, `Display` (`show … on`), `DocumentApi.diffOf`, bearer receipts, tickets. Step 8
reads a printed sheet; step 12 a torn page.

**5. The `trope` rows move folders** (P26). Literal citers: none cite a path (the law cites key + roster; chronicle
tags the key). **Tests that build a trope path from pieces or read the folder flat**: food-and-drink's
`roster.test.ts` (**agent**), `check-tropes.ts`'s `docsOf('tropes')`, any `join(…, 'tropes', …)` under
`S/lib/narrative/__tests__`, `S/platform/idea/api/__tests__` and `packages/wire` — W5 greps the segment `tropes`
(not the full path) and rewrites each to read through the shared pack reader.

**6. `GrepController`'s content pass** now also lists documents. Consumers are its callers only; step 22.

**7. `wiki.yaml`'s greedy fallthrough.** Every `wiki <subcommand> …` form still binds first (subcommands are resolved
before positionals); W7 runs the view's own examples.

**Walks over an old home (a class that gains a composition):** none. `Bookshelf` is a new class; its books are its
contents and are reached by `~reachable` through an open holder (W0 proves it).

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** A text sits beside `law` (numbered parts, ids never reused) and `edition` (frozen
  pages); a `BooksApp` beside `CalendarApp`; a `Bookshelf` beside `Locker`; the book card
  beside the `wiki` card; `TextCatalogue.named` uses `GrammarApi.nameAmong`, the one naming rule.
- **C2 — unifying or adding a head.** *Replaces:* the dense leaf array (deleted), the `page` arg (deleted), the
  directory's shipped edition (deleted). *Survivors:* a row may still name a shipped `edition:` (bearer paper, the
  Gazette's formes print editions with no text behind them) — a second way to bind a book, kept because an edition
  with no text is real (a forme's misprints); `seedText` and `seedEdition` end in the same `boundEdition`. *The
  family:* the catalogue-per-kind family gains one member. Asked whether the family should be one: `TextCatalogue`
  already serves head and part as one kind (D2), and `TropeCatalogue` serves a trope and its endings as one, handing the
  matcher only the endings the game can see.
- **C3 — generic names.** `text` is the requirements' own word and the kind's; `Text` the value. `TextPage`,
  `TextLayout` say what they are. No `Record`, `State` or `Entry`.
- **C4 — look-alikes.** Two reading cards (`wiki`, `book`); two catalogues in `lib/narrative`'s family; `law` and
  `text` both hold numbered parts. See C5.
- **C5 — deliberate divergence.**
  - *The book card is not the wiki card.* A wiki page is one scrolled body with an outline; a book has a place, turns
    and a footer, and its buttons send `read` commands. One singleton would make the wiki replace the book a player is
    reading. (Flagged for the owner's eye.)
  - *A law is not a `text`.* It is enacted, versioned and read by `LawCatalogue` for typed clauses. A `text` head
    **presents** it (D5); nothing is copied and the law kind is untouched.
  - *A `text` is catalogued and still reader-gated* (N5), unlike every other catalogued kind: it is the first one
    ordinary players write in private.
  - *Words inline or in a part document* (D2): one resolver, two homes, because a pamphlet as two files and a Bible as
    one file are both wrong.
- **C6 — fault lines** (for api-normalization-slate Part 8): `Book`'s inline refusal lines (`{ ok, reason, line }`)
  beside the reason-row convention — this build adds its new refusals as rows and leaves the shipped inline ones;
  `readsRegardless` deciding by kind in the logic rather than the kind answering; `DocumentApi.listMatching` is
  path-only and CMS-gated, so `grep` and the CMS search are two searches.

## Plan-level decisions

**D1 — A text is a head document and, for large texts, one document per written part under it.** The head carries
every part in order — its id, and one of: `lines` (written, inline), nothing (written, words at `<head>/<id path>`),
`described: { pages, through?, text }`, or `missing: { note }` — so contents, states and described page counts are one
read. Reasons: 25 chapters now and hundreds later do not fit one file that several people edit; the head stays small
because a written chapter costs it one line; a prefix read under one text costs that text; `lint:folders` holds because
part documents sit in a folder per top division (`texts/jeruel/kings/14.yaml`). ⚠ A top division with more than 25
written children (150 psalms) needs grouping folders; nothing shipped reaches it (*Deferred seams*).

**D2 — One kind.** A part document is a `text` document with `lines` and no `title`; `TextCatalogue.parse` tells them
apart and refuses a part with no head above it. Two kinds cannot ship from one folder tree (*Grounding*), and a part
filed anywhere else would not be under its head's path, readers or title.

**D3 — Numbers never move.** A part's `id` is authored and is its leaf; a verse's number is its position in `lines`,
and a removed verse stays as `~`. `parse` refuses a duplicate id; `lint:texts` refuses a shipped text whose ids
disappeared against the previous commit (census, not ratchet: it compares to `origin/master`'s tree when present).

**D4 — `catalogued … readers: path`.** `DocumentKind` reads the parameter; `readsRegardless` answers false for such a
kind; the catalogue's own load uses the private implementation and **`open` asks `mayRead` on every call**. The
alternative — no catalogue — leaves the layout with no `forget`, so every page turn would re-read the text.

**D5 — The Constitution is presented, not copied.** A head may carry
`presents: { path, parts: <list field>, id, title, lines: <list field>, lineId, lineText }` instead of `parts`; `open`
reads the source document (asking its readers) and builds the same `Text`. For the Constitution:
`{ path: /compact/law/constitution, parts: articles, id: id, title: title, lines: provisions, lineId: id, lineText: text }`,
so `read constitution II.4` is article II, line id `II.4`. **On the head, not the `law` kind's declaration:** being a
book is an act of publishing one document, not a property of every law (130 laws of nature would otherwise answer
`books find`); the law pack stays read-only; and a second instance (a guild's charter, a recipe collection) is a head
row with no kernel or kind change (P25). The mapping repeats per head; at the third head of one kind it becomes a
trait.

**D6 — Pages.** `Text.layoutOver(words)` lays written lines greedily into pages of `pageRoom` characters (a constant
of the layout, 1,800), never splitting a verse; a described part takes its declared `pages` and is **one turn**; a
missing part is a turn of zero pages shown between pages; a part with no divisions below it and no words is one blank
page. **Phone:** the layout is computed from the current words and memoized; its numbers move when words change; the
app stores `{ at: <part id>, page: <offset in the part> }`, so the place follows the chapter and clamps if the chapter
shrinks. **Paper:** the layout is stored.

**D7 — A frozen copy keeps the map.** `DocumentApi.freezeEdition` is called with `pages` = one plain string per turn
and two new optional request fields, `turns` (the `TextLayout`, with each turn's `at`, `label`, `page`, `span`) and
`head` (title, author, language, divisions, contents); the hash still covers `pages`. Every shipped reader of an
edition keeps working on `pages`; a book reads `turns`. Paper's page numbers are data in an immutable document and
cannot move, whatever the layout rule later becomes. ⚠ The words are in the edition twice (plain and structured); an
edition above about 6 MB of words cannot be frozen as one document (*Deferred seams*).

**D8 — A book does not keep a record per page.** `Book` keeps `boundEdition` (one path) and
`leaves: Record<page, { passages?, torn? }>` holding **only** leaves that carry handwriting or are torn. A printed
page's content is `turns` at the turn covering that page; the page count is the edition's total (or `pageCount` for a
notebook). A 1,180-page copy with one torn page persists one entry. `tear` writes `{ torn: true }` and the loose sheet
binds to `(edition, page)`; `writePage` writes one entry. A turn opened at a torn page reads the shipped torn line.

**D9 — One protocol, a wider ask.** `readFor(viewer, ask?)`. `ReadableMixin`'s default answers `not-a-book` to any
ask but none, exactly as it did to a page; `MarkedMixin` and `DisplayMixin` pass through. `Book.readFor` resolves the
ask against its bound text (`placeNamed`, a turn, contents), runs the shipped perceive gate (`super.readFor`: light,
channel), and answers `{ kind: 'page', page }`. `find` on a book answers the refusal `paper-has-no-search`.

**D10 — The shared copy.** `openPage` (persisted) is where the copy lies open: the last page anyone turned to.
`_openFor` (memory) is each reader's own page in this copy since boot; `--next` moves the reader's and then sets
`openPage`. A restart forgets `_openFor` and a reader opens where the copy lies (P32). Unbounded growth is bounded by
readers since boot and holds an integer each.

**D11 — The phone's copy.** `BooksApp.copyNamed(word)` names among the kept texts by their words (`nameAmong`), else
answers `not-kept` with the published title when `TextCatalogue.named` finds one (the sheet's *You don't have…*
line), else null and `ReadController` says the shipped *You don't see any…*. Its `readFor` asks
`host.appRefusal(app)` first (the answer *every app gives today*), then `TextCatalogue.open` (the reader's own
`mayRead`), then builds the page from the live layout and stores the place. `find` runs `findIn`.

**D12 — One reading page.** `Cards.ts` gains `book` (`source: { kind: 'payload', producer: 'textPage' }`, singleton,
`command: 'read <book>'`); `CardPayload` gains `{ kind: 'textPage'; page: TextPageFrame }`. The frame is `TextPage`
plus the two command lines the buttons send (`turn`, `contents`, built server-side as `read <word> …`, with `--phone`
when the copy is the phone's) — the client composes no command and the frame says nothing about a phone beyond
`canFind` and the footer words. Pushed by the door the wiki card uses; **to the connection that asked** where that
door allows it (P30: a kept text may be private).

**D13 — Language, asked once.** `TextLayout.pageFor(reader, …)` asks
`MixinApi.isLinguist(reader) && reader.knowsLanguage(language)` — the question speech asks. A reader who does not
know it gets a `TextPage` whose body is `{ closed: <language's name> }`: **the words are never put in the page**, so
they are in no line, no frame, no card and no `recall` (B9). Title, page count and turning still answer. Contents and
`find` for such a reader answer the same closed fact (G5 words them). An animal or anything that is not a Linguist is
a non-knower. Marks in a script (`scriptRefusalFor`) stay `Marked`'s and are asked first, as today.

**D14 — The place grammar is the text's.** `Text.placeNamed(words)` tries, in order: `page <n>`; a top division by a
word it answers to, then a child number, then `:<line>`; a single token that is a line id anywhere (`II.4`); an entry
by name (`nameAmong` over leaf titles). It answers a place or one of `no-such-part { typed, title }`,
`part-past-end { part, count, noun }`, `no-such-page { pages }`. Nothing in the controller or the binder knows a
chapter from a verse.

**D15 — One trope, several endings** (as the owner ruled at review, 2026-12-29). A `trope` document is the story and holds its
endings; an ending the game can see has a key, cast and plot, and its digest covers what it always did. **Layout, one folder down** (the cultures pack's precedent):
`content/<act>/tropes/<trope>.yaml`, landing at `/morality/<act>/tropes/<trope>`. One act is one folder —
one extent for whoever holds its pen. Those marked `manners: true` stay in `content/tropes/` where they are. A
trope names both its `acts`, so it is filed under one and found by `grep` under either.

**D16 — Citations are words, checked by `lint:tropes`.** A part's `tells:` and a head's `tells:` are trope
**words**; the law and the ledgers cite an ending's **key**. At runtime an unknown word reads as nothing (a text reads normally
with no roster installed). `check-tropes.ts` gains rule 5 — every trope parses, has endings and is under one of its acts or
carries `manners: true`, and a key is one ending's — and rule 6 —
every `tells:` in any pack's shipped text names a shipped trope. The script reads content off disk across packs;
**no pack's `pack.yaml` or `package.json` names `morality-commons`**, so rule 3 holds and gains no exemption.

**D17 — References are derived for the viewer.** `ChronicleController`, after `chronicleRecord()`, collects the
deeds' `trope:<key>` tags and asks the **actor's** `BooksApp.referencesTo(keys)`. For each kept, un-quieted text the
app opens it, takes its parts that name a trope, asks `TropeCatalogue.byWord` for each word and matches the
ending keys. Nothing is stored on a line; the subject's app is never asked; a viewer with no app gets none. A
reference is worded `<place label>` for one book and `<short name>, <place label>` for several, each a
`mudcmd:read <word> <place> --phone` link. A head's top-level `tells:` is the index the wiki's *where it is told*
reads; `parse` refuses a word there that no part of the text tells.

**D18 — Finding.** `books find` is `TextCatalogue.named` in list form: the typed words, whole and one by one,
against `word`, `subject` and `author` on the card, each read capped at 20, results merged by path, then
`mayRead` (done by `findByKey`) and `isPathPublished`. No kind is listed whole and no document outside the hits is
read. The page count in a result opens that text's layout, so a result list of *n* texts may read *n* texts once
(P36: proportional to the answer; capped at 20).

**D19 — The pen.** ⚠ *Corrected at the once-over (2026-12-28).* The first draft gave `/morality` to
`/compact/executive/organization/prime-minister`. An organization's title admits **every staff seat** to write
(`Organization.employsAsStaff`; access.md), so the Communications Director and the Press Secretary would have held the
pen over tropes. Instead the platform ships **an organization of its own** beside the ministries
(`/compact/executive/organization/<name>`, `appointingAuthority: { kind: office, office: prime-minister }`), with one
`wageRate: 0` staff seat, and `morality-commons` claims `/morality` for it. The Prime Minister writes as its authority;
whoever they put in the seat writes as staff.
- **Handing the whole kit on and taking it back therefore ships**: `house appoint <who> to <seat> at <organization>` and
  `house dismiss <who>` (`HouseAppointController` resolves any organization by path or name). W5a proves both, with a
  write that succeeds and then fails.
- **One act or one trope alone does not ship** (G1): that needs a title of its own under `/morality`.
- `/religion/jeruelism` takes an organization of the same shape, for the same reason.

**D20 — Who ships the shelf.** The lounge pack ships the `Bookshelf` row (`seatIn` the warren, fixed in place, its
presence line the requirements' sentence) and the Constitution's head and paper copy. The religion pack ships the
Book of Jeruel's paper copy, placed on the lounge's shelf by its own row, and so **depends on `panterasbox-lounge`**;
the lounge does not depend on the faith. A private game that drops the religion pack keeps the lounge whole, with one
book on a shelf whose line says two.

## ⭐⭐ Host placement

| new thing | host | what it claims about everything else on that host | answers yes on |
|---|---|---|---|
| sparse `leaves`, `boundEdition`, `seedText` | `Book` | every book is bound to at most one edition and marks only the leaves that differ | all books; `boundEdition` empty on notebooks (authored/derived data) |
| `_openFor`, `openFor`, `turn` | `Book` | every book remembers, in memory, each reader's page | ⚑ **P2 flag 1:** meaningful only on a copy two people read — the 2 shelves' books, about 8 of about 18 rows; on a notebook in a hand it holds one entry |
| the kept-copy rule in `tear` | `Book` | a book kept by a container whose title is not the tearer's does not lose pages to them | ⚑ **P2 flag 2:** fires on shelf copies only (about 8 of about 18 rows); the chained directory on a counter, kept by nothing, tears as today. No guard re-narrows it: it reads the shipped `isKept` and title |
| `Bookshelf` | new class | nothing else composes it | ⚑ **P2 flag 3:** 2 of 2 rows; a class for two rows |
| `kept`, places, quiet, references | `BooksApp` | nothing: a person without the app holds no field, method or predicate of it (P2's opt-in rule) | every instance |
| language gate | `TextLayout.pageFor` | every text has a language, common by default | every text answers; closed on the few not in the common tongue |
| `telling` | `the-slight` row | — | — |
| `manners` | `trope` rows | authored data, empty on stories | the rows G7 names |
| `readers: path` | the `catalogued` trait | every catalogued kind may ask for its readers | 1 of about 50 today |

**P13, body or person:** nothing here is a state of a body. A kept book is an app's; a paper copy is a thing's;
*faith is not a state of anyone* and no field anywhere says who keeps what. NPCs have no line and are given no books
(the requirements' *Who carries it*); a `Book` in an NPC's reach reads for it like any `Readable`.

**P21:** `Book` gains about ten members for one concern (being a copy of a text). It is a class that is its own
subsystem's home, not a stack of mixins; the text logic is in `Text`, and the book holds only its binding and marks.

## Convention conformance

- **`props:` / `cast:`** — the shelf's books are its `props:`; nothing uses `container:` or `populates:`.
- **Locations, not rooms** — the testbed library and its dark room are `Location` rows extending shipped kinds.
- **Namespace** — `/religion/<institution>` is a new root on the *who makes · who owns* axis (beside `/corpo`,
  `/guild`): an institution held by its own. It holds documents (`texts/`, `wiki/`) and thing rows
  (`/religion/jeruelism/thing/…`), and **no classes** (the pack has no `src/`). The `CLAUDE.md` table row and
  `content-packs.md`'s pack table are index lines left to the sweep.
- **Module scope, imports, categories** — `Text.ts` is a value class in `lib/document/`; catalogues in
  `platform/idea/catalogue/`; `BooksApp`, `Bookshelf` instanceable in `platform/`; a wiki component in its shipped
  folder; no free helper.
- **Verbs on objects** — no Api static takes a world object.
- **P3** refuse · skip · throw: every new refusal is a reason row (`reasons/books/`, `reasons/sense/`); a `tells:`
  naming nothing is a skip; a text that does not parse is refused at save and install by `parse`, and a part whose
  head is gone throws `DocumentNotResidentError`'s sibling refusal `invalid-document`. **P4** no pack imports a pack;
  the religion pack has no code. **P5** the controllers build an ask and word an answer. **P6** table above.
  **P7** a book follows `text:`/`boundEdition`; the app follows its kept paths; nothing is booted, nothing scanned.
- **P17** no new event or broadcast. The card push is to one connection.
- **P18, P20** no value moves off a row. **P19** `Bookshelf` copies `Locker`'s *kept + self-seating* for `Locker`'s
  reason (the inside keeps while the room restages); it does not copy custody, whose reason is absent.
- **P22** no shim: the leaf shape just changes. `holder_snapshots` wipes nightly; **deploy: content reset** (the
  tropes move paths, the directory's edition is deleted, the title claims are new) — on the MR.
- **P23** a text under a home is the member's alone: the read gate is asked at `open`, and a `readers` setting above
  a home already cannot open one (privacy-holes). A `text` under `/ops` is not possible to publish (private by rule).
- **P24** `BooksApp`'s writes change one entry of its own list, in its own instance; freezing is the shipped
  transport. **P25** no code table: divisions, genres, acts, tropes are rows or fields. The second instance for
  each: a second faith (step 21), a second presented document (a charter), a sixteenth act (a folder).
- **P27** not applicable (no outside input). **P28** no rule narrows how a state is reached; `tear`'s new refusal
  lists its producers above. **P29** a text is authorable by anyone with a path: it reaches no office, crawl, law,
  standing or money; what it can reach is **somebody else's chronicle view** (a reference line) and the wiki's *where
  it is told* — both only for a reader who kept it, or once published; a text's `tells:` pays nothing and is never
  matched. Write doors: `save`, the installer, `delete`; all the title's. **P30** D12. **P31** `author` is a caption.
  **P32** D10. **P33** a draft in a home is private from the write, because the kind is reader-gated and a home is
  private by default. **P37** nothing a premises says is added to `Location`; the shelf's rule is the container's
  veto. **P38** *Fields* table.
- **Gates this build must satisfy:** `lint:texts` (new) · `lint:tropes` (two rules added) · `lint:folders` ·
  `lint:document-kinds` · `lint:untitled` · `lint:instanceable` · `lint:command-views` · `lint:view-keys` ·
  `lint:one-word` · `lint:verb-collisions` · `lint:row-repeats` · `lint:imports` · `lint:module-scope` ·
  `lint:mixin-names` (no new mixin) · `lint:reachability` · `lint:schema` · `lint:test-bootstrap` ·
  `lint:lib-statics` and `lint:whole-table` (no rise) · `lint:no-degree` (untouched: nothing reads a culture).

## Waves

Every wave ends at a commit, pushed, with `pnpm test:near` and the named lints green.

**A — the approval track (starts with W0, blocks only what it names).** Drafts go to the owner; nothing unapproved
reaches a pack.
- **A1 — descriptions, one book at a time.** For each of the seven books and the Psalms: every unwritten chapter's
  description (or run), its page count, and *The Names*' one line. Drafted in `docs/plans/religion-descriptions.md`
  (a build-lifetime file), sent a book at a time. ⚠ The transcript's page numbers (1,180 · 381 · 398 · 412) are **stand-ins**, as the owner was told on 2026-12-28: page counts are
  whatever makes each book feel right, and the drive asserts that the pages agree with the contents, never those numbers. A description settles nothing important
  (lists, measures, family trees). **Blocks W8b for that book only.**
- **A2 — the filing table** (G7). **Blocks W5b.**
- **A3 — wiki prose** (G8). **Blocks W7b.**

**W0 — proofs and the drive's skeleton.** (1) The binder: a unit matrix over `read.yaml` with a greedy `place` and
six options — every sheet form, `read sign`, `read sign extra` (must answer `not-a-book`), a quoted two-word target,
`read "city directory" page 3`. If a greedy arg cannot follow an object arg in this binder, stop and re-plan D14
in place. (2) `~reachable` reaches a book on a `Holder` standing in the room. (3) `readers: path` in a unit test over
`DocumentLogic`. (4) The check rack's door to residence. (5) `packages/wire/…/religion.wire.test.ts` with 26 pending
steps. (6) Re-check list below. *Commit:* `plan(religion): W0 proofs`.

> ✅ **W0 done (2026-12-28).** (1) **The binder takes it**: 28 lines, every sheet form and every form a sign, a sheet and a
> notebook answer to today, bind through the real binder (`read-view.binder.test.ts`); D14 stands and nothing is re-planned.
> Two edges to know in W2 and W3: an unquoted two-word name is a name and a place (`read city directory` asks `city` for
> *directory*, where today's view hints at quoting), and an option takes **one** word, so `--find wyvern hide` binds `find: wyvern`
> and `place: hide` (quote it, as every option in the game). (2) A book on a fixed open `Holder` is in `~reachable`; one in the next
> room is not. (3) In W1's suites. (4) **The rack's door is the location graph**: a row's `seatIn` is a `fixture` edge
> (`LocationGraphRegistry`), so what stands in a place loads with it. Nothing cites the rack and nothing need cite the shelf.
> (5) `religion.dirty.wire.test.ts`, a pending `it.todo` to each step, which no gate refuses (it lands with W1, whose own steps it also holds).
> (6) No sibling has merged; their refs were read. sweep-2 rewrites `findByKeyImpl` and adds `requireReadable`, neither of which
> touches `readsRegardless`, where D4 lands; food-and-drink leaves `read.yaml` alone.

**W1 — texts in the store.** D1–D7, D14. `text.yaml`; `DocumentKind` `readers`; `readsRegardless`; `Text.ts`
(+ tests: layout arithmetic, numbers never move, every place form and refusal, a presented law, a translation's ids);
`TextCatalogue`; `EditionRequest`/`EditionData` `turns`, `head`; `lint:texts` (`scripts/check-texts.ts`, a
`package.json` script). Testbed texts under `C/test-fixtures/content/texts/`: a pamphlet (inline, no divisions), a
novel (24 chapters, each its own document, ≥ 3 pages), the directory (entries, inline), *The Count of the Fourth
Hall* (`language:` the hold tongue) and its translation, a manuscript with missing parts. *Acceptance:* `lint:texts`,
`lint:document-kinds`, `lint:folders`; the unit suites. *Commit:* `feat(texts): a text in the store`.

> ✅ **W1 done (2026-12-28).** `text.yaml`, `readers: path` (`DocumentKind.servedToAll`), `Text` · `TextLayout` · `PartWords`,
> `TextCatalogue` (`open`, `layoutOf`, `named`, `translationsOf`), edition `turns`/`head`, `lint:texts`, six testbed texts, three
> reason rows under `reasons/books/` (`not-in-text`, `part-past-end`, `no-such-page`) in the sheet's words. **D4 proved both ways**: a draft in a
> home is invisible to a second person through the four reads, every inherited catalogue door, the memo after its writer read it,
> and live through `cat`, `ls -R` and the CMS; every other catalogued kind the packs ship answers as it did. Five planted breaks
> each turned a test red.
> **Decided** (each by the plan's own rules unless named):
> - *The memory is the catalogue's own.* `DocumentCatalogue`'s shared memory answers whoever asks (`peek`, `resident`, `byWord`), so a
>   text is never put there. A chapter with readers of its own is a blank page to whoever may not read it, whoever warmed the text.
> - *Parts are read by exact path, not as one range* (P36): a text's editions are filed under it, each with all its words.
> - *A presented text is re-read at every open*: nothing tells this catalogue that a law was written (P35).
> - *`placeNamed` is on `TextLayout`*, which is a live layout or a frozen one, so paper and phone share the one grammar. It also
>   takes the level's own noun (`kings chapter 14`). A missing part has no page, so **a book must keep a turn, or `{ at, page }`
>   (`bookmarkAt`/`resume`), never a page number alone** (W2: `openPage`).
> - *`leaf: false` on the kind*: a part's leaf is a number and would answer to `7` for every book. The words a text answers to are its
>   title and `keywords`. No `tree` trait: a chapter's folder is not a document. G4's two fields are `short` and `genre`.
> - *`published` = the land is published **and** its readers are everyone*, uncapped at the store: a cap would count private drafts, and
>   twenty of them under one word would hide a published text. sweep-2's kept index is not used: it has not merged, and a card key serves.
> - *A line may name a trope* (`{ text, tells }`), because the transcript cites *the Count, line 3*. The head's `tells:` must list
>   exactly what its parts tell.
> - *An orphan part cannot be refused at save* (D2): `parse` reads only its arguments. `lint:texts` finds a shipped one.
> **Open:** `lint:boundary-roles` is **red, 53 over 52**, left for the owner: `TextCatalogue` is `commons` as every document family's
> catalogue is. Caller audit: W2's `Book.seedText` and `read`, W3's `BooksApp`, W6's references, all read by any player's verb inside any
> circle; without it nobody could read a book in one. Each door asks the path's readers itself, so the role opens no draft.
> ⛔ **Nothing in the game creates a `text`**: a new document saved in the CMS is always a script (`CmsLogic._writeDocument`), so steps
> 21 and 24 have no door. The drive stages the document and edits it as its owner. ⚠ `lint:texts` compares against `origin/master` only when that ref is there.
> `lint:soak-drives` is red too, and was before this wave: the requirements promise a `religion.soak*` file that W11 writes.
> *For W2:* an edition's plain `pages` hold the words whatever the language, and a torn sheet or a screen reads `pages`: ask
> `head.language` there too (B9). *For W3:* an author's name on the card keeps its capitals, so a lowercased search misses it.

**W2 — paper.** D8–D10, the paper half of D13. `Book` (sparse leaves, `seedText`, `readFor(ask)`, per-reader page,
the look line — **G2's words**), `Sheet`, `Readable.ts` (`ReadAsk`, the `page` arm), `Marked`/`Display` pass-through,
`read.yaml` (`place`, `next`, `back`, `contents`), `ReadController` (the `page` arm's lines — header, then verses or
the italic description or the missing note — and the card push stubbed), `Bookshelf`, the kept-copy rule, reason
rows. Testbed: a library `Location` with a `Bookshelf` holding the five printed test books and a notebook, and a dark
room; the directory row names `text:`; its edition file is deleted. *Acceptance:* census 1, 2, 4 unit-proved; drive
steps 10–13 and the paper half of 14 green; `lint:instanceable`, `lint:view-keys`. *Commit:* `feat(texts): paper`.

> ✅ **W2 done (2026-12-28).** A `Book` is one edition and the leaves that differ (`leaves` by page, `boundEdition`, `openAt`), read by
> `readFor(ask)`: a place, a turn or its contents. `Bookshelf`, the kept-copy rule, six reason rows under `reasons/books/`, the testbed
> library and its stacks, the Gazette's directory on `text:` (its shipped edition is deleted: 15 pages now, an entry to each). What signs,
> sheets, screens, ledgers and the tally board say was pinned first (`read-unchanged.test.ts`) and did not move.
> **Decided:**
> - ⭐ *The language is the marks' own.* `Marked.markLanguage` stands beside `markScript`, and `scriptRefusalFor` asks both, so a loose
>   sheet, its halves and a hand's copy all answer as the book does, and `recite` with them. An edition says its `language`, `pagesOf` hands
>   it on, and a press or printer carries it to what it prints. The question itself is one method, `LanguageCatalogue.closedTo(reader, path)`,
>   asked by a book, a sheet and a screen; `TextLayout.pageAt` is told the answer (D13 had it asking). A sheet in such a language is pasted
>   to a wall without its words: a coat says no language, and anybody reads one.
> - *A part's title is a word of the text*: closed, the heading, the look line and *has 22 chapters* name no part.
> - *Two people read one copy at once*, so nothing a reader is given comes from the marks the book holds between reads.
> - *A book opens at a turn and a page*: `page 400` of a described run is that page, and shows its stub if that leaf is torn.
> - *The kept-copy rule asks what the book stands IN* (a shelf, a chest), never the room; `kept-copy` names the place, not the title's
>   holder, which is how *It belongs to the lounge* comes out whoever holds the religion pack's book.
> - *A thing a person owns leaves a shelf*; only stock stays. So the notebook and the pamphlet are on the library's table: a book is written
>   in from the hand, and what is on the shelf never leaves it.
> - *Unquoted names:* the hint also answers when the first word finds the thing and the rest was its name (`read tally board`).
> **Drives.** `religion.dirty` 10–14 and the paper half of 26 (a restart) type the commands. The paper drive had rotted before this build
> (it buys more than two hands hold and types unquoted names): its notebook, tear, directory, ledger and depot steps are green, and its
> mill, letter, press and label steps are not this wave's. The culture-language drive wedged at step 3 (a 21-hour clock jump on a box at
> load 30), so `read tally` was typed on its own and answers its line as before.
> **For W3:** `DocumentApi.catalogueFor('text')` answers null until something stands the catalogue up, and nothing does at boot: reach it as
> `Book` does (`StuffApi.singletonSync(…, () => new TextCatalogue())`). `read.yaml` wants `find`, `phone`, `in`; delete `OPTIONS` in the
> binder test. `ReadAsk.find` is already refused by paper. **For W4:** a `hands` body is one string, and the page carries no printed date yet.
> **For W9:** print needs a *bright* light; the testbed's 400 lm lamp is too dim to read by, so read the shelf in the lounge before anything else.
> **Wording for the owner:** `take` is no verb in this game (`get` is), so *`take jeruel`* answers as `get jeruel`; a book with no named parts
> *lies open at page 3*; contents are headed *Low Water · 96 pages* and a book with none prints that line alone.

**W3 — the phone.** D11, D13, D18. `BooksApp`, its row `/platform/idea/app/books`, its listing
`content/apps/books.yaml` (free), `PrimaryAvatar.yaml`'s sixth line, `books.yaml`, `BooksController`, reason rows,
`read.yaml`'s `find`, `phone`, `in`, `ReadController`'s second copy. *Acceptance:* steps 6, 7, 8, 14, 15, 20 green on
testbed texts; a frame search proves a closed page carries no word of the text. *Commit:* `feat(texts): Books`.

> ✅ **W3 done (2026-12-28).** `BooksApp` (its row, its free listing, the sixth default app), `books` with a controller to a
> subcommand (`lint:multi-act` holds one act each, so not the one switched controller above), `read`'s `--find` ·
> `--phone` · `--in`, nineteen reason rows under `reasons/books/` (what `read` says in `read/`), a search of what is published. A new document
> saved in a folder of texts is a text.
> **Decided:**
> - ⛔ *The kept list is in no field.* A field of a Stuff is read by whoever holds it, so the list is a static hard-private map behind a gated
>   getter and setter that the person's record alone passes; every method asks that the person whose line it is on is the one acting, and the
>   private ones that would tell are gated too (TypeScript's `private` is no wall).
> - ⭐ *Creation is a declared opt-in*, `shipped: { dir: texts, authored: true }`, read by `DocumentKindCatalogue.madeAt`. The bare rule (*the
>   kind whose `dir` it is in*) would have let anybody make a `kind`, `law`, `reason`, `emote`, `trope`, `beat`, `app-listing`, `language`,
>   `culture`, `recipe` or `topic` in their own home, most of them served to the whole game from wherever they lie, and would have turned
>   every home's `scripts/` from a player's own scripts into the engine's. Only `text` says it; a test names the list.
> - ⭐ *`greedy: true` on a string option* takes every word to the next option (`--find wyvern hide`), beside the shipped two-word duration; no
>   shipped view states it but `read`. The book is named before it: `read --find coat jeruel` names none, and it asks which.
> - *A field of `words: true`* is on the card in lowercase, whole and word by word, and asked so, for any kind (`author`, `title`, `subjects`
>   of a text). ⚠ Not every indexed string: `bill.author` and `hire.applicant` are paths, whose capitals matter, on records already kept.
> - *`books find` wants every word* (D18 said any): the longest is asked of the store and the rest looked for on the cards it brings back, so a
>   search for *the bees* does not read every book with a *the* in it.
> - *`--in` opens on the phone, from whatever copy was open* (lens 3a): paper holds no tongue it was not printed in. The place crosses as a
>   `TextStanding`, which hands out no part's name, for a part's id can be a word of a closed text.
> - *One place, one rule:* turning, naming and clamping are `TextLayout.moved` · `resume` · `placeSaid`, asked by `Book` and the app alike. A
>   bookmark counts pages, so page 5 of a described run is kept. `findIn` is `TextLayout.placesOf`, for the reason `placeNamed` moved.
> - *What a search looks in* is the lines; a described part's words about it are not the text's. A line nobody numbers is cited by its page.
> **For W4:** the page a phone shows is the `page` arm with `device: null`; `stands` is never sent. **For W6:** `quiet` is on the kept entry; read
> it inside `BooksApp`. **For W8:** the phone steps are typed at *Low Water* and the daybook; the marker over the suite says which to type again
> with Jeruel. **For W11:** document-store.md owes `authored` and `words`; command-spec.md has `greedy`.
> **Open:** ⛔ `lint:subcommand-words` is **red, 74 over 72**: the approved sheet's `books find` and `books drop` share a word with the flat
> `find` (a shell search of paths) and `drop` (what is in your hand). Caller audit: each is reached only after `books`, one searches published
> texts, the other names a text that is in nobody's hand. The precedent is `timer cancel` (wearables W9), which the owner raised it for.
> `lint:boundary-roles` and `lint:soak-drives` stand as W1 left them.
> **Drives.** `religion.dirty` 6, 7, 8 (a to d), 12b, 13b, 14, 15, 20 and the phone's half of 26 type the commands, and three steps publish, keep
> and take back a text of a player's own. Removing any one gate, the closed-language check, the published check or the opt-in turns a test red.
> **For the owner:** the CMS screen has no *new document* button: a new text is saved by the write door (an agent's tools use it), so step 24 has a
> door and no button. With the app off a line and nothing written in reach, the game's own line answers before ours (*Books isn't on your line —
> `apps install books` puts it there.*); the approved one shows wherever `read` can run.

**W4 — the reading page.** D12. `packages/types` (`TextPageFrame`, the arm), `Cards.ts`, `CardBodies.tsx`
(`TextPageBody`: header, contents drawer, body by state, turn bar, footer), the client's card registry. Then B8:
seeded with the novel's longest chapter, a described run, a notebook in two hands, a closed page, a torn page;
screenshots at a wide window, a laptop and a phone, judged in writing, fixed, repeated. *Acceptance:* the walk spec
`e2e/tests/religion-walk.spec.ts` reaches Kings 14 by clicks alone. *Commit:* `feat(client): the reading page`.

> ✅ **W4 done (2026-12-28).** The `book` card and its `textPage` arm (a singleton, two columns wide, to the connection that asked),
> `TextPageBody` for every state, contents and search in the same page, and *New text* in the CMS. The walk goes from the testbed shelf to a
> named chapter by clicks alone at 1920, opens over the terminal at 1366, and searches at 390; W8 changes its one `BOOK` constant to Kings 14.
> **Decided:**
> - *What a page is, is the text's answer* (P5): `TextPage` gained `heading`, `line`, `copy` (live · handwritten · printed when) and `offers`
>   (which ways lead on), and `hands` is a list, a hand to each run (`Marked.handsIn`); the transcript's lines are unmoved. `ReadController`
>   composes the frame and every command in it. `stands` is never in it.
> - ⭐ *What the buttons call the book*: the reader's own word; a book that was clicked (`#id`) by its own word when that finds nothing else in reach,
>   else by its id, so a turn never turns another book.
> - *Contents and a search are bodies of the one page*, asked for by a command as a page is, not a list every page carries (P36). The chapters of a
>   book of books run together as numbers under it; the part you are in is marked. A translation opened with `--in` offers neither.
> - *A torn page keeps its heading*: the contents say the same, so nothing is given away.
> - ⭐ *Where the page shows is the window's to decide* (client-shell's own rule). With no room for a card column a card is a chip, and a book was
>   one at 1366 and at 1440; it now opens over the terminal there, and as the sheet on a phone. No size changes on the server.
> - *New text* is a draft until it is saved (`version: new`), filed under the folder's `texts/`. A listing says `writable`, and a home with nothing in it
>   is listed to its own member. Two CMS faults were in its way and are fixed: the editor was one line tall in its card, and saving any document said
>   *saved (not live: saved)*.
> **Surprised us.** Every tap on a phone asks before it sends (client-shell § *The command sheet*, *no obvious case exception*), so a page turn there is
> two taps. It is the owner's rule and was left alone: ⚑ **for the owner.**
> **Drives.** `religion.dirty` whole (24 passed, the rest are later waves'), and its closed-language search now covers the page that was sent.
> **For W8:** the walk's `BOOK`. **For W9:** the shelf's card says *read*, which asks *Read what?*; one more click answers it.
> **For W11:** `help read` might name the page; `texts.md` owns the reading page, card-surface.md has a paragraph.

**W5 — the kit.** D15, D16, D19, fork 11. **W5a (unblocked):** `trope.yaml`, `Trope`, `Ending`, `TropeCatalogue`,
`check-tropes.ts` rules 5–6, `GrepController`'s document pass, the `/morality` title claim, `the-slight`'s telling
(**G3's field**). **W5b (after A2):** the 19 tropes with the 36 shipped readings as their endings, the manners marks, both acts
and who is involved on each. Before the move: record every paid trope's digest; after: `lint:tropes` rule 4 shows all
seven pins unchanged. *Acceptance:* `lint:tropes`, `lint:untitled`, `lint:folders`; step 22. *Commit:* two.

> ✅ **W5 done (2026-12-28), both halves**, without food-and-drink. Rules 5 and 6
> of `lint:tropes` (which reads documents as the installer does now, so a nested one is seen, and is tested), 19 tropes and 9 manners with 32 endings the game can see, the pen, `grep` over documents, *The Slight*'s line. ⚠ The first shape of it, a second kind beside `trope`, was undone at review: see
> *Review, 2026-12-29 — one trope, several endings*. The seven paid endings read the digests they read before,
> and so do the other 25 (recorded before the move and compared after).
> **Decided:**
> - *The organization is `/compact/executive/organization/tropes`, "the kit of tropes", with one seat, `keeper`* (D19 left the name open;
>   ⚑ both words are perceived, by `house appoint`: **for the owner**). It is the platform's and not the roster pack's: under `/morality` a
>   keeper could rewrite who appoints them. It extends a new abstract kind, `/platform/idea/kind/office-led`, which the Office and
>   `office-appointed` now extend too. ⭐ **W8's organization for Jeruelism extends it and states a name and a seat.**
> - *A trope in a home or a studio is never kept by the catalogue*, so it can never be the one a word finds.
> - *`manners` and its path are on `Trope`*; the matcher's failure note named a path made from pieces, which the move would have made a lie.
> - *`grep` shows what a document says as text, never as markup*, and refuses a private branch outright, as `ls` and `cat` do.
> - *The filing is checked*: a trope is under one of its two acts.
>
> ⛔ **What the merge with food-and-drink must add** (four endings and one move; `lint:tropes` is red until it does). That build has five
> one-ending files in `content/tropes/table/`. Each becomes:
> - `the-host` → an ending of `give-or-withhold/tropes/the-gift.yaml`, after *You give when it is short.*: `- name: You feed somebody who needed it.`,
>   then that file's own lines from `key:` down, indented under it. Delete `tropes/table/the-host.yaml`.
> - `breaking-bread`, `the-cooks-thanks` and `the-empty-chair` → manners, where they are: the comment first, `name:` (what was `title:`), `manners: true`,
>   `endings:`, and the rest of the file as the one ending (`- key: …`), as `tropes/the-courtesy.yaml` reads.
> - `the-bad-meal` → its **move** to `tropes/table/` and its new comment and `provided: {}` go onto this branch's shape of it. ⚠ That cast is a new digest
>   (nothing pays it).
> - `roster.test.ts` keeps this branch's `read`, and its `VERSIONS` gains the four and changes `the-bad-meal`; the counts are 19 tropes and 12 manners, 36 endings.
> **Deploy:** content reset (paths moved, a new title claim).

**W6 — the chronicle's references.** D17. `BooksApp.referencesTo`, `ChronicleController`. A testbed text that tells
*The Promise* proves it before Jeruel exists. *Acceptance:* steps 16–19, 21, 24; a unit test that a subject's app is
never called and that a quieted or dropped book yields nothing. *Commit:* `feat(chronicle): references`.

> ✅ **W6 done (2026-12-28).** `BooksApp.referencesTo`, `ChronicleController`, and two testbed faiths: *The Book of the Bridge* ships, and
> *The Sayings of the Ferry* is published by the drive's author. The reader's own app is asked, whoever's chronicle it is; nothing is stored.
> **Decided:**
> - *Cited in the transcript's words*: the part without its article (*Judges 7*), and the short name before it when more than one BOOK tells
>   that line; two chapters of one book are two places, each alone. A book that is one piece is cited by its name.
> - ⛔ *A book in a language you cannot read is cited by its page*, in the line and in the command its link types: a part's name is a word of it.
> - *Only a head is read for it* (`TextCatalogue.publishedText`), so a chronicle costs one small read to a kept book and none of its chapters.
> - *A dead phone still points*: the reference is what you keep, and following it is what the app then refuses.
> - *What a reader types to open a place* is `Text.typedFor`, one rule, which the reading page's contents use too.
> **Two repairs beside it.** A typed contents list gives a described run one line (*The Kings, chapters 17 to 18 · page 124*; the page's own grid is as
> it was). And ⭐ **W4 was right about translations**: `--next --in` turned the ORIGINAL's page and showed what stood beside it, so where one original
> page is three of the translation's two were never shown, and where it is a third of one the same page came back three times (a test did
> both). The app turns the translation's own pages now and the copy goes with them; it remembers which until the world restarts.
> **Paid tropes still pay** (each drive on its own fresh world): `tropes.dirty` 12 of 12; `standing-make-play.dirty` 23 of 23, *The Word Kept*,
> *The Broken Promise*'s debt, *Making an Acquaintance* and *Keeping the Peace* among them. Its first run lost step 9, and 10 with it, to a name that did
> not resolve with the box at load 25; the same code passed on a quieter one. ⚠ It needs `pnpm gen:authorship` once in a new worktree.
> **Drives.** `religion.dirty` whole on a fresh world: 33 passed, 8 are later waves'. New here: steps 15 (every line of the *Count*'s translation, once each, by turning), 16, 17, 18, 19, 21, 22, 24 and 25.
> **For W7:** *where it is told* is `TextCatalogue`'s to add (a card read on `tells`). `Trope` has every fact the component needs; an ending's
> trope row is found by key. **For W8:** steps 16 to 19 are typed at the testbed's faith; the marker over the suite says so. Jeruel's head needs
> `short: Jeruel`, and each part document's `tells:` belongs on the head's entry for it.

**W7 — the wiki.** **W7a:** the `trope` component (what happens open; endings, what the game sees and pays —
read from the ending's trope row and `StandingApi`'s published terms — where it is told, and the file's path, each
`level="1"`); `wiki.yaml`'s greedy page. **W7b (after A3):** `content/wiki/main/<trope>.md` in
`morality-commons` — front matter, the author's prose, one component tag — for all 19, the kit's own page, the
`who-you-become` link; the religion pack's pages. `check-tropes.ts` rule 5 also requires a page per trope.
*Acceptance:* step 23, including the public route at level 0. *Commit:* two.

> ✅ **W7 done (2026-12-29), both halves.** The `trope` component, `TextCatalogue.telling`, nineteen trope pages, the kit's page, the faith's
> ten, the link in *Who you become*, `wiki the promise` unquoted, and `lint:tropes` asking a page of every trope.
> **Decided:**
> - ⭐ *Nothing is restated, the first sentence included.* Every drafted story opens with the trope's own *what happens*, so the page says it live and
>   the author's sentence runs on from it: the paragraph reads word for word as drafted, and an edit to the row is on the page.
> - *A fold says what is in it*: `<spoiler label="…">`, because the approved transcript's do (*▸ Spoiler: how it can end*) and a covered bar could not. The gate
>   carries the label; `writing with it` is a fold in the page's own source, so a diff or a history is gated as well.
> - *What the game sees and does* is read off the trope's row, the beat vocabulary, the traits' poles and the law's provision, which is shown only while the law
>   has adopted that version (`ScheduleEntry.adopts`, asked by the matcher too).
> - ⭐ *The component knows no reader*, so a text in another tongue is cited by its page. `cited` moved from the app to the catalogue: one rule.
> - *The kit's page has the manners too*, in one fold: they are tropes, two of them are paid, and *every one of them can be read* was not true without them.
> - *A trope's write says what it is* (`kind`), so the page and the matcher narrow it and neither probes.
> **By eye:** a link under a covered spoiler showed through the cover and could be clicked, on every wiki page there is: fixed. The card ran an article's
> paragraphs together: it sets one as an article now. The pages keep a paragraph to a line, because the transcript keeps a line break.
> **⚑ For the owner:** the faith's pages have unlabelled folds, as drafted, so they are covered bars; a label to each would be new words.

**W8 — Jeruelism.** **W8a (unblocked):** the pack (`pack.yaml` root `/religion/jeruelism`, the title claim,
`package.json`, the root `package.json` line and lockfile), the head with all seven books and the Psalms, the 25
approved chapters and Psalm 14 as part documents, Wandering 6 missing with its approved note, *The Names* last with
its one line. A pack test extracts each approved chapter from
[scripture-slate](../slates/society/scripture-slate.md) and compares verse by verse; zero difference, then the digests
are pinned in the test so the slate's later compaction cannot loosen it (B5). **W8b (per book, after A1):** that
book's descriptions and page counts. *Acceptance:* `lint:texts`, `lint:tropes` rule 6, `lint:untitled`; every
page number agrees with the contents. *Commit:* one per book.

> ✅ **W8 done (2026-12-29), both halves.** `religion-jeruelism`, content alone: the head, 26 written chapters as part documents, 55 descriptions
> covering 97 chapters, Wandering 6 eaten, *The Names* last. 508 pages. The pack's test compares every chapter with the slate, verse by verse, zero
> difference, and pins a digest of each (what a chapter is called included). It answers to `jeruel` and `scripture`; `books find bees` finds it.
> **Decided:**
> - *A chapter names one trope, the wiki pages' one.* The slate's tropes line names two for some (*Keeping the Peace* → *Because She Said So*).
> - ⭐ *`The Names` is **described**, one page, in place of its text.* Listed *missing* it would say that the open book is lost, and there is one missing
>   part. It is last in the contents, after the Psalms, as the requirements say; ⚑ the drafted wiki page puts it before them.
> - *Italics are the slate's.* A verse is plain words; a psalm's ` / ` and the five laws' lines are line breaks, which every page now keeps.
> - ⭐ *A numbered part's own title is shown where it begins* (`TextPage.called`): a psalm's superscription, and *The Legislature* over article III, which
>   the page never said. No new field for an author: it is the part's `title`.
> - *The organization* is `/compact/executive/organization/jeruelism`, "the Jeruelites", with one seat, `scribe`, label *keeping the Book of Jeruel*
>   (⚑ provisional words, perceived by `house appoint`: **for the owner**). It is the platform's, as the tropes' is.
> **For W7:** `main:the-names` has no page; the book's page lists it before the Psalms. **For W11:** content-packs.md's table and `CLAUDE.md`'s axes owe `/religion`.

**W9 — the shelf** (launch content; after W2, W8a). The lounge pack: `thing/bookshelf.yaml`, the Constitution's head
(`texts/constitution`, `presents`) and paper copy; the religion pack: the Book of Jeruel's copy on the shelf. One
line in no room description: the shelf's own presence line is the sentence. *Acceptance:* steps 1–5, 9, 26;
`LoungeWarren`'s host migration and food-and-drink's `reapMember` both leave the shelf and its books in the host
(the books are the shelf's contents, and the shelf is fixed and registered). *Commit:* `content(lounge): the shelf`.

> ✅ **W9 done (2026-12-29)**, before food-and-drink. In the lounge pack: the shelf (`thing/bookshelf/main-room`), the Constitution's head and its copy
> (`thing/book/constitution`), in folders because `thing/` is full. In the religion pack: the Book of Jeruel's copy, which seats itself on that shelf.
> ⛔ **For the owner: nobody can read paper in the lounge.** It is 40 lux by day and by night, and print wants 60. All of it is the bar's, through the open
> doorway (635 lumens over 16 m²); the lounge has no light of its own. Nothing was changed. The smallest answers: (a) one lamp of 400 lumens by the
> shelf, a row and a line (65 lux); (b) leave it, and the shelf is a thing to find while the phone is what is read; (c) let print be read by an ordinary
> light, everywhere in the game (the `fine` band from *bright* to *lit*, 20 lux), which is the kernel's and changes every page there is. **The drive and
> the walk stage the light**, and a step says so and goes when this is settled.
> **Decided:**
> - ⭐ *`SingletonBook`* (new, B1): the lounge may not name the faith's book, so the book names the shelf, as a terminal names its room (`seatIn`). A `Book`
>   composed none of that; on every book it would be a field that means something to one row in twenty.
> - ⭐ *A record asked for a thing there is only one of resolves it, never mints it* (`PersistableLogic.restoreItem`): the place stood the book up at the moment
>   the shelf's record did, the second mint threw, and the shelf lost everything it held.
> - ⭐ *What follows the main room leaves on its record when that room is destroyed* (`Warren.putAwayFixtures`), so the books are open where they lay. The
>   weapons rack had the same hole: whatever changed in it since its last save was lost.
> - *The sentence is the shelf's* (`Fixture.placeLine`), said by a warren's room of what stands in it. Nothing did that: the plan supposed a presence line, and
>   the lounge's description is one row that every side room shares.
> - *`It belongs to the lounge`* names the place by its own word; its sign says *The Pantera's Box Lounge*.
> - *The seat is the lounge's row*, not its warren: the same place, and `lint:row-repeats` had three rows stating the other.
> **What the merge with food-and-drink must check:** `reapMember` moves out of a dying side room only what is loose, and never touches the main room, so the
> shelf is safe; `thing/` loses three files there. Its new description has *no furniture to speak of*, which the shelf now stands beside. Its kitchen has a lamp: read the lounge's lux again. `Container.ts` and the lounge's rows merge cleanly by
> eye; nothing of it was merged.
> - ⭐ *A fixture seats itself as it is created* (`FixtureMixin.onCreate`), so `Locker` and `Bookshelf` no longer say so, and a TPA booth no longer waits for its console.
>   `lint:on-create` was over by one since W2's `Bookshelf` and by two with the book; it is at its ceiling again.
> **Drives** (fresh worlds): `religion.dirty` whole, 44 passed and 1 later wave's, in 23½ minutes at load 15; the shelf's suite again on the last kernel, 11
> of 11, restart included; `tropes-no-roster` with Jeruel read in a world that ships no tropes. Steps 1 to 7, 9, 16 to 20 and 26 are typed at Jeruel.
> The walk goes from the lounge's shelf to Kings 14 by clicks alone (3 of 3, against a built client). ⚠ Against `pnpm dev`'s client the first tooltip
> anybody opens redraws the page in another font for a moment, and the tooltip then lies over the name it is for and takes the click; the walk opens
> one elsewhere first. A built client does not do it.
> **Judged by eye, and fixed:** a psalm's line that ran over looked like the next line, and is set in now; *Psalm 14*'s superscription split the forty
> numbers of the contents in two, and stays in its tooltip; a heading broke before its dot; two blank lines stood over the shelf's sentence.
> **For W7 and W11:** nobody has checked `house appoint … to scribe` by typing it; step 20 writes with the Prime Minister's own pen.

**W10 — handing on the pen.** Blocked on G1. Ready when it is ruled: `ParcelApi.subdivide` is path-addressed and
ships; a take-back does not exist in any form. Step 25 is recorded as *not driven, G1* until then.

**W11 — words, docs, the drive.** `help` for `read` and `books`; `docs/subsystems/texts.md` (new);
[paper.md](../subsystems/paper.md) (the stale line, the leaf shape), [narrative.md](../subsystems/narrative.md),
[chronicle.md](../subsystems/chronicle.md), [exchange.md](../subsystems/exchange.md) (six default apps),
[document-store.md](../subsystems/document-store.md) (`readers: path`), [lint-family.md](../lint-family.md); the
blocking drive whole; the walk; `religion.soak` handed to the lane.

> ✅ **W11 done (2026-12-29).** [texts.md](../subsystems/texts.md) and eleven docs brought true to the code; `help read` says that the page opens (`help books`
> was whole); the three small fixes; `religion.soak`; the drive whole and the walk (*Drive record*).
> **The small fixes.** (1) A line of a text may set words apart (`*so*`): `TextLine.text` stays the plain words that a search, a citation, a sheet and the
> pinned digests read, and `runs` leans them on the page and in the transcript. The five laws lean where each was learned and where they were signed, and the
> pack's test compares what leans with the slate as well. (2) The book's page was cut off twice over: it was sized by the window and not by the card column, and
> it was brought into view once, a quarter second after it opened, while the picture in the card above it was still to load. It fits the column now, and is
> brought back until the cards stop moving or the reader scrolls. (3) `house appoint … to scribe at …` was typed: the write is refused before, taken after, and
> refused again once dismissed (step 25b).
> **The soak file** is written and not run. What it types to unmake the main room was tried once, on a kept world, and held.
> ⚑ **For the owner**, beside what the waves above name: every provisional word a player sees is listed in the wave agent's report for the MR.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| read a paper book at a place | `read` | `ReadableMixin` in reach (shipped) | the row's `text:` → `boundEdition` | the book's seed freezes and binds at mint; the edition is read by exact path | `requires: [VisibleMixin, ReadableMixin]`, `canReach` (shipped) |
| read a kept text | `read` | `BooksApp.commandContributions.self` | `kept` on the app | `TextCatalogue.open` on use | the object arg may bind nothing; the controller's shipped null branch is the phone's door |
| `books …` | `books` | `BooksApp` self contribution; gated by `appRefusal` at the match (shipped) | listing + app row + `PrimaryAvatar` line | on install | subcommands |
| take / tear refused | `take`, `tear` | shipped | `Bookshelf` row; the book's title | — | — |
| a reference | `chronicle` | `PersonaMixin` (shipped) | part `tells:` → trope word → ending `key:` | `byWord` on use | — |
| a trope's page | `wiki` | shipped | `wiki/main/<slug>.md` + the component | the component's `byWord` | greedy `page` |
| find a trope | `grep` | `WorkspaceMixin` (every Avatar) | the trope's `acts` | `DocumentApi.list` | — |
| the pen | `cat`/CMS save | title | the pack claim | install | — |

Each fails closed and silent if a link is missing; W11's drive types every row's verb.

## Acceptance-criteria coverage

| criterion | waves | proof |
|---|---|---|
| shelf to Kings 14 without being told how | W2, W4, W9 | the walk, by clicks; step 2 |
| nothing new to read it on a phone | W3, W4 | steps 6–7; one card body for both |
| every approved chapter and the psalm exactly as approved | W8a | the pinned comparison test |
| nothing in play names a trope, except the pay list | W5, W6 | a reference names a chapter, never a trope; a grep of every new reason row and line for a trope's or an ending's title |
| everything about a trope from the wiki alone; never more than the story shown unasked | W7 | step 23 at appetite 0 and 1, and the public route |
| from a chronicle line to a written telling | W6, W7 | step 24 |
| nothing shows, counts or hints who keeps which book | W3, W6 | `BooksApp`'s gate test; no field on a person; no line to peers on keep, drop, quiet or a phone read |
| a second faith and a book of every shape with no code | W1, W6 | steps 10, 21; the religion pack has no `src/` |
| every sign, screen, sheet and ledger reads as before | W2 | census 1; step 8's unchanged lines pinned in unit tests before the change |

**Unmapped:** drive step 25 (G1). Nothing else.

## Test & gate strategy

- **Unit:** `Text` (layout, places, numbers), `TextCatalogue` (gate on every call, `forget` by a part's path),
  `DocumentKind` (`readers`), `Book` (sparse leaves, per-reader pages, torn turn, kept-copy rule), `BooksApp`
  (gate, place follows the chapter through an edit, references), `Trope`, the binder matrix, `GrepController`.
- **Only the drive proves:** the shelf following the host, a restart, two connections on one copy, the card.
- **Pace of every blocking step:** 1–14, 17–19, 22, 23 `instant`; 15, 16, 20, 21, 24, 25, 26 `staged`. Staging tools,
  all shipped: `TestHarnessApi.stage(<person>, 'addLanguage', [path])` (15); a testbed job and its lapse (16, as the
  tropes drives do); a CMS save as a pen-holder (20, 21, 24); a world restart (26). **No step is `span`**, so no
  staged twin is owed. 25 is not driven (G1).
- **Older drives this build leans on, run on the branch during W2 and W5:** the paper drive (notebook, tear, the
  directory), the culture-language drive (the tally board), the tropes and standing drives (paid tropes still pay
  after the refile). Each mapped step names the test that types it (B2) in the drive record.
- **Soak drive:** `religion.soak` — a game month: a reader keeps a text through several edits and never loses their
  place; paid tropes go on paying under the filed kit; the shelf survives the main room changing many times. The
  place-through-edits arithmetic is proved in `BooksApp`'s unit test here.
- **`pnpm test`** runs at code-complete and at `/finalize`, never between.

## Re-check after the siblings land

| sibling | what to open again | why |
|---|---|---|
| **food-and-drink** (merges first) | `lounge.yaml` (`floor:`, `props:`), `LoungeWarren.reapMember`, the trope tree (36 rows, `tropes/table/`), `roster.test.ts`, `Beat.ts` v6, `Persona.raiseIn` | the shelf must survive `reapMember`; the refile moves its five rows and its flat-folder test; W5 counts 36 |
| **sweep-2** | `DocumentLogic.ts` (`requireReadable`, `listable`, `findByKey` now refusing an unreadable `prefix`, `documentsIn`, `TrackedApi.rowWritten`), the catalogues' `static boundaryRole`, `HasLine.getWorks`, `chronicles.yaml` | N5 lands in the read helpers it rewrote; the two new catalogues need `boundaryRole`; D18 must not pass a `prefix` it cannot read; its tracked-collection layer may be the better home for *texts that tell a word* than a card key — decide in W1, record it |
| **inbox** (at plan, on hold for this plan) | `HasLine.ts`, `AetherHost.ts`, `AetherHosted.ts`, `App.ts`, `MessagesApp.ts`, `CalendarApp.ts`, `Comms.ts`, `Cards.ts`, `packages/types`, `PrimaryAvatar.yaml`, app rows | see below |

**What this plan changes in the files inbox changes: nothing in `HasLine`, `AetherHost`, `AetherHosted`, `App`,
`MessagesApp`, `CalendarApp` or `Comms`.** `BooksApp` is a new file extending `App` as it stands, sends no
notification, declares none on its row, and is found through the shipped `getHostedApp`. The shared touch points are
additive and mechanical: one line in `PrimaryAvatar.yaml`'s `installedApps`, one new app row and listing, one new row
in `Cards.ts`, one new arm in `CardPayload`. If inbox lands first, `BooksApp` inherits `notify` and the two fields
`App` gains and uses neither. inbox's verbs (`notifications`, `messages`, `log`) collide with none of ours.

- **Inbox, from its own session (2026-12-28):** no conflict. `App`'s constructor and lifecycle do not change; it gains
  `notify()`, two saved fields (its level, its forwarding) and two row fields, `notifications` and `opens`. The bell's Phone
  tab becomes the phone's home screen with a tile per app, and `opens` names the command a tile runs: whichever build lands
  second adds `opens: books` to the Books row. Without it the tile lists the app's commands.

## Risks & opens

1. **The read gate change (D4)** is a security path sweep-2 has just rewritten. A mistake opens private drafts or
   closes a catalogued kind. Mitigation: the parameter defaults to today's answer, a test pins three shipped kinds,
   and step 24 reads as a second player through four doors.
2. **`read`'s grammar (D14, W0).** A greedy string after an object arg is unproven in this binder, and `read` is the
   verb every written thing shares. W0 stops the build if the matrix fails.
3. **The frozen form (D7, D8)** changes what a `Book` persists and what an edition holds; a restart is the only real
   proof (step 26) and the leaf shape has no shim.
4. **One human gate inside the build.** `/build` does not stop, but W8b, W5b and W7b each wait on an approval. The MR
   cannot be READY with a book undescribed. The build runs every unblocked wave first and reports what is waiting.
5. **Page numbers** in the transcript are stand-ins (A1): the drive asserts that pages agree with the contents.
6. **The shelf's presence line** is static and says two books whatever is on it.
7. **The first open of a large text** reads the whole text once (P36 row). At Jeruel's size this is about 100 KB.
8. **Editions accumulate**: every wording frozen is a kept document. Slow; no retirement exists for editions.
9. **`wiki/main`** holds 20 of the pack's pages against `lint:folders`' 25.
10. **G6** above: the shelf's copy is a fresh printing after a wipe.
11. **Stop and ask rather than guess:** any transcript line that cannot ship word for word; any G-row a wave reaches
    with no ruling.

## Deferred seams

| deferred | attach point | leaves as |
|---|---|---|
| margin notes; selling, printing, binding | a leaf's `passages` on a printed page (refused today); `seedText` | [printing-slate](../slates/trades/printing-slate.md) |
| a tablet, a wall | `TextPageFrame` names no phone; a `DisplaySource` arm `text` | [screens-and-channels-slate](../slates/client/screens-and-channels-slate.md) |
| spellbooks, a cook's recipe book | a head that `presents`; `Readable` | their slates |
| a text too large for one edition; more than 25 written children of one division | an edition per top division; grouping folders in the part path | scripture-slate (one paragraph, added at the sweep) |
| the `presents` mapping as a kind trait | the third head presenting one kind | document-store.md § Deferred |
| references on the person card | `BooksApp.referencesTo` | card-surface slate |
| a shade's or wire body's kept books | `ForkableMixin` on `BooksApp` | exchange.md § Deferred |
| nothing measures devotion: a gate that holds it | a census of readers of `BooksApp.kept` | faith-slate § 2 |
| the pen's delegation | `ParcelApi.subdivide` by path | executive-slate Part 10 (G1) |

## Critical files

- `docs/requirements/religion-requirements.md` · `docs/slates/society/scripture-slate.md` ·
  `docs/slates/society/trope-book-slate.md` · `docs/slates/engine/tropes-slate.md` § 6b
- `packages/server/src/mud/platform/thing/Book.ts` · `Sheet.ts` · `Locker.ts`
- `packages/server/src/mud/lib/description/Readable.ts` · `Marked.ts`
- `packages/server/src/mud/platform/idea/cmd/perception/ReadController.ts` and
  `packages/content/platform/content/platform/cmd/perception/read.yaml`
- `packages/server/src/mud/platform/idea/api/DocumentLogic.ts` (`readsRegardless`, `findByKeyImpl`, `renderPages`,
  `freezeEditionImpl`) · `lib/document/DocumentKind.ts` · `Edition.ts` · `DocumentCatalogue.ts`
- `packages/server/src/mud/platform/idea/api/PackLogic.ts:1145-1215` (how a kind's files are read)
- `packages/server/src/mud/platform/idea/App.ts` · `ClockApp.ts` · `lib/augmentation/AetherHost.ts` · `HasLine.ts`
- `packages/server/src/mud/lib/connection/Cards.ts` · `packages/types/src/index.ts` (`CardPayload`) ·
  `packages/client/src/components/cards/CardBodies.tsx`
- `packages/server/src/mud/platform/idea/catalogue/TropeCatalogue.ts` · `LanguageCatalogue.ts` ·
  `platform/idea/api/NarrativeLogic.ts` · `lib/character/Persona.ts` ·
  `platform/idea/cmd/charactergen/ChronicleController.ts`
- `packages/server/scripts/check-tropes.ts` · `check-folders.ts` · `check-untitled-paths.ts`
- `packages/server/src/mud/platform/idea/cmd/shell/GrepController.ts` · `lib/wiki/components/law.ts`
- `packages/content/morality-commons/` · `packages/content/cultures/pack.yaml` (the claim's shape) ·
  `packages/content/panterasbox-lounge/content/world/lounge/` · `packages/server/src/mud/world/lounge/idea/LoungeWarren.ts`
- `packages/content/compact-law/content/law/constitution.yaml` · `kinds/law.yaml`

## Drive record

### The blocking drive (W11, 2026-12-29) — 25 of 26 steps whole, step 25 in part

One run, whole, on a fresh database, on the final code: `religion.dirty.wire.test.ts`, 46 tests of 46, 16½ minutes with the boot and two restarts. Each requirements step,
the test that types it, and where it was driven differently from its words. Steps are counted, not tests.

| # | typed by | result | driven differently |
|---|---|---|---|
| 1 | *1. a new player wakes and looks* | ✅ | |
| 2 | *2. reads Jeruel from the shelf…* | ✅ | ⚠ **the light is staged** (`testharness light bright`): the lounge is 40 lux and print wants 60. *0. as the lounge is lit today* proves the darkness first, and goes when the owner settles it |
| 3 | *3. reads on past Wandering 5…* | ✅ | the staged light |
| 4 | *4. tries to take it, tear it and search it* | ✅ | `get jeruel`: this game's verb for *take*. The staged light |
| 5 | *5. a second player reads the same copy…* | ✅ | the staged light |
| 6 | *6. finds Jeruel, keeps it, walks out of reach…*, and `books` with none in the testbed's own *6* | ✅ | |
| 7 | *7. searches it for coat…* | ✅ | the click on a result is the walk's |
| 8 | *8. every command on the sheet once by typing*, *8b*, *8c*, *8d* | ✅ | |
| 9 | *9. reads the Constitution at an article* | ✅ | article II.3: the Constitution has no II.4, which answers in the approved line |
| 10 | *10. opens the pamphlet, the novel, the directory and the manuscript*, *10b*, *10c* | ✅ | |
| 11 | *11. writes in the notebook…* | ✅ | |
| 12 | *12. tears a page…*, *12b. the phone copy of a torn book is whole* | ✅ | |
| 13 | *13. reads a paper book in a dark room*, *13b. …the phone reads* | ✅ | |
| 14 | *14. (paper)*, *14. (phone)* | ✅ | every frame sent is searched for a word of the text |
| 15 | *15. opens it knowing the hold tongue…* | ✅ | the knowing is staged, as written |
| 16 | *16. gives their word on a job and breaks it* | ✅ | |
| 17 | *17. keeps a book that tells it…* | ✅ | |
| 18 | *18. quiets it…* | ✅ | |
| 19 | *19. a second player who keeps nothing…* | ✅ | the chronicle's owner opens it first (`privacy history public`): private by default |
| 20 | *20. the Prime Minister writes a described chapter* in Jeruel, and *20. an author writes a described folio* in the testbed | ✅ | put back at the end |
| 21 | *21. an author publishes a second small faith…* | ✅ | |
| 22 | *22. browses the kit in the CMS…* | ✅ | over the CMS's own routes; no browser |
| 23 | *23. opens The Promise in the wiki…* | ✅ | opening ONE fold is a click, so it is the walk's; typed, `--spoiler 1` opens the reading. The public page's whole response is searched |
| 24 | *24. writes and publishes a short text…* | ✅ | begins at the page's *writing with it* and its link to the file, and ends with the page saying where theirs is told |
| 25 | *25. the Prime Minister hands the kit on…*, *25b. the same for a faith* | ✅ **in part** | ⛔ **G1: the whole kit, not one act.** The new keeper edits a trope; that they are *refused in another act* cannot be driven, because one act cannot be handed on alone yet. The dismissal is driven. *25b* is `house appoint … to scribe`, typed |
| 26 | *26. the world restarts* on the shelf, and *26. (paper, and the phone)* in the testbed | ✅ | two restarts |

### The browser walk (W11, 2026-12-29)

`religion-walk.spec.ts`, once, on the world that drive left, against the built client: 4 of 4 in 22 seconds. From the shelf to Kings 14 by clicks alone at 1920, with
the page and its footer whole in view as it opens; over the terminal at 1366; searched on a phone at 390; and a trope in the wiki, folded, one fold
opened alone, the chapter that tells it opened from there, and a covered fold whose links cannot be seen or clicked. The light on the shelf is staged there too.

### The older drives this build leans on (W11, 2026-12-29), each once on a fresh database

- **`culture-language.dirty`: 19 of 19, 40 minutes,** `read tally` among them. ⭐ *Why it wedged in W2:* its step 3 jumps the clock to seven in the
  morning. A fresh world opens at midnight, so that is seven hours, and took 27 seconds. W2 ran it on a KEPT world, whose clock another drive had left at
  ten, so it was twenty-one hours; the server drains every schedule in an interval before it answers anybody, and at load 30 that passed the step's ten
  minutes with every other session unanswered. Nothing of this build's is in it.
- **`paper.dirty`: 11 of 23, after two repairs to its step 17 and one to 31, each re-run on a database of its own. The twelve that fail are not this build's:**
  | step | cause | ours? |
  |---|---|---|
  | 2 the garment | a bought garment is held in the hand, a hand is a slot like any other, and `Garment.tear` refuses one in any slot as worn (*You would have to take a padded gambeson off first*) | no: `Garment.ts` is untouched here. ⚑ A defect a player can meet: nobody can tear up what they are holding |
  | 6, 7, 8 the mill · 13, 14 the letter · 39 the label | with both hands full a sheet goes into the shirt's pocket, and the drive looks for it at `me:i:…`, which does not look in pockets. Tried on its own: *In your plain student shirt's breast pocket: … a sheet of paper*, and `me:i:sheet` finds nothing. 8 also types `dry` where nothing lends it; 39 types an unquoted name | no: `size-and-carrying` routes what a body is handed (`2b56013091`, `c261eb4600`, 2026-11-12), after the drive was written; and `a64187aee9` (2026-11-09) for the names |
  | 23, 24–26, 28 the press · 20 the screen · 21 the printer | *gazette* names no release: `callUp` matches a headline or the publisher's whole path, since the one naming rule. 23 and 21 also stage with an `eval` the founder no longer holds Terminus for | no: `42c831fab0` (2026-11-21) and `022f449f86` (2026-12-11); this branch changes neither |
  | 17, 18 the notebook · 31–32 the depot | W2's rewrite of step 17 left the gambeson in the maker's hand, so the notebook went to a pocket, and set down the pen the depot step deposits | **yes, the drive's own.** Fixed, and green |

  Steps 17, 18, 34 and 35, which touch what this build changed, are green, and so is 31–32. ⚑ The drive wants a rewrite of its mill and press halves; that is a paper drive's own work.

### Code-complete (2026-12-29)

`lint:family` whole: 146 of 147 green. `lint:boundary-roles` was red at 54 over 53 then, and is 53 of 53 since the review's *one trope, several endings*.
It first found six more, all ours and all fixed: four act nulls that mean *nothing here* now say so (`@nothing`); the census learned
that a book's `text:` names a document; `Book.openAt` is declared a place and not a time; `lint:texts` is listed as reading no
rows; the testbed library and stacks say they have no restroom; and *what a reader would type to name this thing* left
`ReadController` for `CommandGiver.wordsNaming`, since naming is the binder's job run backward. (*Undone 2026-12-30, the owner: "just put it in read get it out of command giver". It is private to `ReadController`, its one caller; `lint:controller-resolution` was raised to 74 for it, on their word.*)

### Review, 2026-12-29 — the lounge is light enough to read in

The owner: brighter, not a lamp. `lounge.yaml` gains `ambientSource: glow` at 400 lumens (25 lux, on top of the bar's 40 through
the doorway; print wants 60). A side room has the main room's light besides its own. ⚠ 1,040 lumens was tried first and is too much: every open doorway
shares light (capped at the neighbor's own), so a side room of a busy lounge would have come near `blinding`. It joins `INHERENT_GLOWS`. The staged light left the drive, the walk and the soak drive, and step 0 went. The shelf's ten steps
ran green on a fresh world with nothing staged, a restart among them; the walk runs at `/finalize`. ⚠ At the food-and-drink merge: keep these three lines, and re-measure with its lamps.

### Review, 2026-12-29 — no greedy options

The owner: *"opts are supposed to be able to be composed in any order you want on the commandline. but now if you make the opt arg
greedy that's not true anymore."* The option key, its binder branch, its help form and its doc are gone; `greedy` on positionals is as it was. `--find`
takes one word or a quoted phrase, and the page's search box quotes what it sends. Unquoted, the second word is a place, and the
text answers in its shipped line (*There is no hide in the Book of Jeruel.*).

### Review, 2026-12-29 — the self-seating mixin is gone, and the lounge's rooms are rows

The owner: *"I want that mixin gone"*, *"what you're calling a fixture just should like a prop to me"*, and *"the lounge shouldn't be one row … the
warren needs to manage all that."* This supersedes W9's decisions above on `SingletonBook`, `placeLine`, `putAwayFixtures` and the seat.

- **`FixtureMixin` deleted**, with what W9 had added to it and `Warren`'s fixture registry. Its composers are plain things: a shelf, a rack, a
  booth, a mana main or a herdbook is a prop of its place, and `fixedInPlace` is what keeps it there (the tool rack's own comments said it could not
  be pocketed, and nothing stopped anybody; it says so now).
- **The warren's row lists its kinds of room** (`roomKinds`) **and what stands in whichever is the main one** (`props`: terminal, rack, mana main).
  `place/lounge` stays the path of the room everybody wakes in, now with the shelf as a prop and the sentence in its own description; side rooms
  are the new `place/side-room`. Keeping the path for the main room and not the plain one is what disturbs least: the picture of the lounge, the
  carter's way home, Stew's round and the map all name it and mean the main room.
- **A TPA console says where it stands** (`TpaTerminal.seatIn`, its place) and, when it is in one, its `booth`. The booth is its street's prop. Before, the
  console named the booth and the booth named the street; a booth that is a prop names nothing, so the console has to know both.
- ⛔ **A hang found on the way, and fixed**: a kept prop's record remembers the place it stood in, and restoring it went to look for that place. For
  the lounge's shelf that is the main room being made, so the first landing after a restart would have waited for ever. Whoever keys a kept thing places
  it (`PersistableLogic.restoreOrSeed`), so the remembered place is not asked.
- **What is promised of the shelf**: a restart gives back both books, open where they lay. Unmaking the room by hand loses what was read since its last
  save, and a side room that has become the main one has no shelf. The soak drive's S3 says so.
- **The faith ships in the lounge's pack** for now (the owner), at the addresses it had. `text` documents ship in-tree, as offices do, because a kind's folder
  otherwise always lands under its own pack's root.

### Review, 2026-12-29 — the faith and the studio are headed by committees

The owner: *"I really don't want us putting any handles of anyone in the code … everything else should always be bound to offices and
committees never usernames"*, and *"yeah a committee is right, do the studio too."* This supersedes D19 for the faith, and archive D52 for the studio.

- **The Jeruelites** moved out of the executive to `/religion/jeruelism`, an organization headed by the group that holds title there,
  `/religion/jeruelism/groups/committee`. The organization itself holds only `/religion/jeruelism/texts`, so a scribe writes the book and cannot touch
  the row that says who appoints them, nor the roll. **Pantera's Box Studios** is headed the same way, over its own row.
- **The `account` principal kind is deleted**: nothing names a person by a login. The founder's seat still reads `PlayerApi.accountOfLogin`.
- **What the shipped rules allow.** Whoever holds the pen over a roll adds and removes its members for ever. Both rolls ship held by the pack's
  own team, because an empty group that held its own could never be joined; the Prime Minister's office holds the TEAM's roll, so until the last step
  any Prime Minister can still reach the committee in two commands. The last step is one line in each `pack.yaml` (`holder:` becomes the committee), once
  somebody is on it, and after it no office reaches either committee. A title held by the office itself could not be moved so: the
  installer calls it a conflict, and `title transfer` refuses a path that is no zone.

### Review, 2026-12-29 — one trope, several endings

The owner: *"we've only ever talked about plot beats, character, setting, tropes, arcs, and quests. so what the fuck is a situation"*, and
*"yeah one trope, several endings, get rid of situations"*. W5 had made the story a kind of its own, called a situation, beside the `trope` rows that were its
endings. The words are the ones decided on 12-22 ([npc-behavior-slate](../slates/engine/npc-behavior-slate.md)): a trope is the story, how it came out is an ending. The
word, the kind, its value, its catalogue and its folder are gone, and nothing replaces the word. The notes above say it as it now is.

- **One document per trope**, `/morality/<act>/tropes/<trope>`, its endings in it. `Trope` is the story; an `Ending` is a name; a `DetectedEnding` is
  one with a key, cast and plot, and is what the matcher reads, flat, each knowing its trope. A trope with none of those is whole.
- ⭐ **Nothing that pays changed.** All 32 digests were recorded before and compared after, with the writes, the tellings and the titles: identical. `roster.test.ts`
  now pins them. A digest covers cast, plot and repetition as it did, so an ending's name, or the story around it, is no new version.
- **A deed still carries `trope:<key>`, the key being the ending's**, as the law's schedule and every ledger's `trope` column do. A chapter names the trope, so
  its reference reads that one trope's endings and no other. Tagging the trope as well would have gone stale the first time an ending was refiled, as the food-and-drink merge will (W5's note).
- **Manners** are a name, `manners: true` and one ending, with none of the five things a choice has: they had none, and no words were invented for them.
- ⛔ **One fence.** A trope in a home or a studio is served to nobody: not by its word, not on a page, not to the matcher (`TropeCatalogue`), tested to
  the write and the pay. (Not driven: nothing in the game files a trope in a home. The CMS makes a new document there a script, whoever saves it, and an
  `eval` over a home is refused the save. The drive's step 22b saved a script and proved nothing, and is gone.) `trope` words are unique, as a story's word had to be for `tells:`.
- `lint:tropes` refuses two endings with one key, an ending with a plot and no key, a trope with no endings, and a paid key no ending has.
  `lint:boundary-roles` is back to 53 of 53.
- **Words a player reads that changed** (besides a file's own path): *A trope is a **story** people keep finding themselves in* (the kit's page) and *The **tropes** are nobody's* (the
  faith's page).
- **Driven**, each on its own fresh world: `tropes.dirty` 12 of 12 and `standing-make-play.dirty` 23 of 23, restarts included; `religion.dirty`'s chronicle, wiki
  and kit steps 12 of 12. **Deploy:** content reset (paths moved).

### The audit's fixes, 2026-12-29

An agent with no part in the build audited the branch. Each fault below was shown by a test that failed first.

- ⛔ **Whose app it is.** `hostApp` took an app somebody else hosted, and `setHost` was anybody's to call, so a wizard could make a person's
  Books theirs and read the list. An app has one host for life now, only that host may say so, and it is kept where no field can be
  written over (`AetherHosted`). `ItsReader` also asked nothing of who was calling: any code running while she acted passed it. It
  admits `books`, `read` and `chronicle` alone now; no door can be shadowed or overridden. The Clock asks the same fact (`isHostedBy`). The Calendar and
  Rodney read it. Messages keeps nothing.
- **Stalls.** An excerpt's pattern had no start to hold it (quadratic on one long word), and naming a place asked the naming rule about
  every entry at every width (thirty seconds, on five thousand entries). Both are linear, excerpts are cut for the twenty places listed
  alone, and what one text may claim is capped at the parse (texts.md § *What one may claim*). ⛔ Found on the way: a run described from 2⁵³ never ended,
  and a contents list, or a line set apart in very many places, of a thousand or two was composed deeper than the stack: **a Bible could not be listed**.
- **One bad text** is passed over by every read of several, and its keeper is told once in `errors`; `language` and `presents` are checked at the save and
  the install (`checkPointers`, a new optional half of the check a kind's service makes).
- **A name taken at home** gives way to the book outside it, for `keep`, `read`, links, the places a trope is told in, and translations. `books find` still lists
  both, by title.
- **Paper** prints what everybody who may read the text may read (`DocumentApi.printText`). ⭐ Decided: a private text is printed only for a row its own
  holder keeps. Whoever holds a book reads it, so any other rule lets a row in one home print another's diary, by waiting for its writer to walk in.
- **The wiki's places** stop at twenty with the approved *and N more.*; its links are encoded.
- **Markup**: a part's title in a look, and a pasted page's words, are escaped. Two hits on one page are two rows.
- **The golden field record** is the tree as it was before one codemod, and its script stops at rows that spread another's (a dozen and more): the dead
  `FixtureMixin` entry is removed from it and from the tags' record by hand.
- ⚠ **Seen and not touched**: the naming rule adds up partial matches with no ceiling (`TIER_PARTIAL`, `api/grammar.ts`), so of five words typed, four that match and one that
  does not name a thing. It is the kernel's, for every name there is.

**Checked**: `test:near` 971 files of 971 green (10,499 tests), four packs, three typechecks, and 47 named gates (three were red: two were these fixes' own and
are repaired; `lint:whole-table` was red before them, and did not know that an override asking `super` is an owner reading its own table).
**Driven** on fresh worlds: the shelf, a restart included (10 of 10), the chronicle (7 of 7), the kit and the wiki (4 of 4), the phone (12 of 12) and a text of one's
own (4 of 4). New in it: *8e*, a wizard with an `eval` over the whole platform, her app in hand, refused by the app's own policy four ways; and *The Book of Jeruel* at
somebody's home. ⚠ The phone's step 7 had been wrong since *no greedy options* (*There is no Side in Low Water.*), and is right. ⚠ Such an `eval` can still destroy
somebody's app, as it can anything the platform holds; it cannot read it.

**Words a player sees that no document had recorded**, for the owner:

- *The wiki*: *No published book tells it yet.* · *The game cannot see any of these:* · *The game cannot see these:* · the table's heads, *Between · Who is in it ·
  Heard before · The choice · It sees · Your chronicle says · It changes · Again · The law · Its file* · the fold *the manners it notices* · *Its file is …* · what fills them: *then*, *never*,
  *the same …*, *within N game days*, *it counts N% as much*, *is more …*, *thinks less / more of*, *counts in …'s renown*, *whoever saw it*.
- *The reading page*: *Contents* · *Find* · *Find words in it* · *What is in it* · *Back to the page* · *Turn the page* · *Turn back a page* · *N missing* · *… is blank.*
- *The CMS*: *Start a text in …* · *What is it called?* · *Write the first line here.* (the new text's first line) · *There is already something at ….* · *not saved yet*.
- *What `help` says of each `books` subcommand and each `read` option*: the command sheet's meanings, in sentences of their own.
- *A save or an install that is refused* names the limit or the missing target in the author's words, never a player's: *5,000 parts at most*, *language '/nope' is no language*.

### Master merged: sweep-2 (!937, `9f979e0e5c`), 2026-12-30

The owner, 2026-12-29: *"When sweep-2 merges, merge master in, fix what breaks, and rerun the tests it touches … Stop before /finalize and don't merge."*

**Impact.** Sweep-2 changes how a record is read back, how documents are written in turn, how a session signs in and out, and who is found for an
authority. It reaches every religion step, most of all 20, 24, 25 and both 26s; the walk only through its sign-in; the suite through persistence,
documents, employment and warrens. The walk was not run again.

**The merge** is `4089263fe6`. Four files conflicted. `check-boundary-roles` and `check-silent-catch` took master's text; `Avatar` keeps master's
start for a landing that will not stand (#373); `PersistableLogic` keeps both, master's read behind the record's own writes and ours, that whoever
keys a host places it. ⚠ **Two joined cleanly and were wrong**: the sweep's `authorityCandidates` had an arm for the `account` authority this branch
deleted, and its new ship test came back by `restoreOrSeed`, which no longer asks where the record was (`materialize` now).

**What the new gates asked of us.** `lint:mixin-clusters`: an ending checks its own trait write in place, `madeAt` asks the declared rows,
`TextLayout` declares its two fields and `TextStanding` holds its numbers as one place. The soak drive signs out and waits before the clock moves (#462).
Silent catches 952 to 951. The two rises the owner approved (*"raise both limits"*) are a commit of their own, `6446426c6f`: commons 63 to 64, subcommand words 72 to 74.

⛔ **Four gates are red, and each is the owner's to decide:**

| gate | what | why it was not solved |
|---|---|---|
| `set-scans` | one new read: `grep` lists the documents under the path it is given | the whole set is the answer, as it is for `ls`, which has a LEGIT line; a line is a rise |
| `mixin-clusters` | `TpaTerminal` and `LoungeWarren`, 3 groups each over 2 | the terminal's place (`seatIn`, `booth`), and `roomKinds`, share nothing with the rest of their class; any tie would be made up |
| `folders` | 289 over 288 | `/religion`; known before the merge |
| `ceiling-rises` | refuses `99ecf24a80` | it raised both limits before a rise had to stand alone; only a rewritten history would clear it, or the merge of this MR |

**Checked.** Typecheck of the server, client, wire and the packs with code. `test:near` against `origin/master` (our changes on merged master, the set that asks
whether our code still works there): **996 files, 995 passed and one skipped; 10,982 tests, 2 skipped, 1 to do; 23 minutes.** The touched packs' own suites, all
green: panterasbox-lounge, tpa, test-fixtures (173 s), saxonberg, arcana, trade-printing, trade-farming, trade-ranching, trade-mining. morality-commons and eternal-city have
no tests of their own; test-fixtures reads the kit. ESLint on the files the merge changed by hand: no errors, nine unused-name warnings.

**Driven**, each on a fresh database, one world at a time:

| drive | result | time |
|---|---|---|
| ⭐ `religion.dirty`, whole, two restarts | **47 of 47** | 22 min |
| `alpha-places.dirty` (TPA travel, the lounge) | 12 of 12 | 13½ min |
| `the-exchange` (apps on a line) | 9 of 9 | 6 min |
| `hiring.dirty` (committees and authorities) | 22 of 22 | 8 min |
| `tropes.dirty` | 12 of 12 | 6 min |
| `standing-make-play.dirty` (what an ending pays) | 23 of 23 | 9½ min |
| `paths.dirty` (documents, readers, groups) | ⚠ 25 of 48 as shipped; 48 of 48 with one line of the harness changed, not committed | 14 min |
| `sweep-2.dirty`: sign-in, a guest, a circle, who is on, the hires, a restart | 15 of its 32 steps, all ✅ in two runs | 12 min |

By the requirements' steps: 1 to 24 and both 26s ✅; 25 ✅ in part, as at W11 (G1: one act cannot be handed on alone).

⚠ *Corrected 2026-12-30:* the whole file passes on master (3 of 3, the soak lane) and failed here, so the claim below is too strong; what reads the seat first on this branch was not found. The harness fix is in now, and the same patch gave 48 of 48 here.
⚠ **`paths.dirty`, as first judged: red on master, and not from this branch.** Its cast is seated by `testharness`'s `forceDocument`, which saves an election straight to the store; sweep-2's
`floor.seatHolder` tracker hears of one only through `TrackedApi.kindWritten`, so the seat stays vacant and everything that needs a Guild Master falls after step 10. Steps 11, 12 and 13 on
plain `9f979e0e5c`, in this worktree, fail in the same words. The fix is `TrackedApi.kindWritten(kind)` in `forceDocument` and `TestHarnessLogic` among that method's callers; with it the
drive is whole. Left for its owner, because it widens a gate in master's file. (Two of the 23 were this run's own: steps 18 and 19 need `WIRE_EXTRA_PACKS`.)

**For `/finalize`: named gates not run on the merged tree.** The new gates, the ones the sweep changed, and `texts`, `tropes`, `field-meta` and `whole-table` were. These were not:
`acidity` `act-effort` `act-nulls` `actor-claims` `anatomy` `antipatterns` `arg-kinds` `aromas` `authored-prose` `bills` `binder-models` `biome` 
`biome-sky` `blessed-bands` `books` `boundary` `capabilities` `carry-moves` `census` `characterization` `clock-fields` `clock-scale` 
`closed-vocabularies` `combat-dynamics` `command-views` `committees-are-players` `commons` `compellable` `completion-this` `condition-arms` 
`conditions` `content-refs` `contribution-keys` `controller-decisions` `controller-functions` `controller-gates` `controller-mutations` 
`controller-resolution` `controller-rows` `counters` `create-sites` `cultures` `data-ideas` `deploy-needs` `descriptors` `discipline-by-name` 
`dispositions` `document-kinds` `does-nothing` `doneness` `dossiers` `drive-scripts` `duck-typing` `envelope` `fraction-schedules` `gates` 
`get-or-create` `graph-walks` `greedy-object` `ground` `hand-matchers` `host-escapes` `identity` `identity-mints` `idle-cadence` `imports` 
`inert-weapon` `instanceable` `institution-verbs` `kept-animals` `light-sources` `lineage-keys` `location-graph` `locations` `mass` 
`material-classes` `menu-staff` `mixin-files` `mixin-names` `mixin-shadows` `module-scope` `multi-act` `no-authored-faucet` `no-degree` 
`one-word` `openings` `pack-extends` `pathogens` `perceived-surfaces` `perishable` `person-keys` `pm` `power-posture` `presentation` 
`reachability` `reason-rows` `reconcile-chains` `record-reads` `restrooms` `roster-stations` `scaling` `schema` `self-contributions` 
`shopfronts` `soak-drives` `species-classes` `spell-cost` `stuff-surface` `test-bootstrap` `test-content` `test-seams` `topics` `toxin-keys` 
`untitled` `verb-collisions` `view-keys` `water-citations` `water-plumbed` `water-posture` `wire-content` `wizard-axis`

**For later, not done here:** a tracker fed by `kinds: ['text']` may be the better home for what `TextCatalogue` remembers, and for the texts that tell a word and the translations it finds by card key.

(`sweep-2.dirty`'s restart step was red twice first, for want of steps 18 and 21, which open its accounts: a fault of the selection, not of the game. No game code changed after
the religion run, so it was not run again.)

### The owner's eight answers, 2026-12-30 — *"yes to all, go ahead"*

- `lint:folders` 289 · `set-scans` lists `grep`'s read · `TpaTerminal` and `LoungeWarren` at 3 groups: raised in a commit of their own.
- A book's page turns at once on a phone; its contents and its search still name their command first (`CommandSheet`, client-shell.md).
- Handing on one act of the kit alone waits. The source of a published text stays readable by `grep` and the CMS in any language. A private
  text is printed only for a row its own holder keeps.
- `forceDocument` tells `TrackedApi` of the document it files, and `DocumentWriters` admits the test harness (#465): `paths.dirty` needs it here.
- Still red until this lands: `lint:ceiling-rises`, on `99ecf24a80`, a rise made before the rule.
