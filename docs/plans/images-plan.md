# Images in the engine — implementation plan

Executes [images-requirements](../requirements/images-requirements.md) (go-live #5; seeded by
[image-provenance-slate](../slates/platform/image-provenance-slate.md) §§ 9, 11, 12, 13). **Kind:** feature.
**Leads from:** kernel. Images stop being made by scratch scripts: they are commissioned, drafted, approved and hung
through the running game, each with a public label. Six waves (W0–W5), a 16-step blocking drive, a browser walk.

⛔ **Two things stop `/build` until the owner answers:** the product gaps below (G1–G4 block a wave each; the rest are
wording) and the P2 host flags in § Host placement.

## Product gaps (P16) — for the owner, not decided here

Each is something a person perceives that the requirements' surface does not settle. The plan names a **working value**
only where a wave cannot be written without one; the build does not ship a working value unanswered.

| # | gap | what was found | blocks |
|---|---|---|---|
| **G1** | **The document-kind name for an image pen.** | `pen` is already a document kind: `packages/content/platform/content/kinds/pen.yaml` — *a pen outside the game* (an account, a key, a bucket under `/ops`, archive D19). Kind names are global and a second `pen` is refused by the installer and `lint:document-kinds`. The player's word stays **pen** (`illustrate pens`); the kind key an author sees in the CMS needs another name. Working value: `illustration-pen`. | W0 |
| **G2** | **Six content pens or seven.** | The transcript's `illustrate pens` lists the plain pen plus **six** (Art Deco engraving · Art Deco poster · Beaux-Arts · Audubon · the Encyclopédie · storybook watercolor), with the poster pen drawing both the lounge's people and *the peoples' portraits*. Drive step 1 and *The examples it ships* say **seven** (*the Deco portrait set* as its own). If one row: the lounge pack's pen is the default for species-and-names' peoples, so a game without the lounge draws its peoples plain. If two rows: the second needs a name and a line in the list. | W0 |
| **G3** | **The lambret plate does not exist.** | `packages/content/species-and-names/content/stuff/idea/species/lambret.yaml` has no image; the fourteen plates are all under `…/hominidae/homo/`. The transcript (*shown as: lambret (after John James Audubon)*, *from the lambret plate*) and drive steps 4–6 assume it. Either the Audubon lambret from the slate § 9 test is uploaded and shipped as content, or the walk commissions it first (a second real spend the requirements do not list). The blocking drive can stage a placeholder plate; the label wording cannot be staged. | W1, the walk |
| **G4** | **Pilot is in no room.** | `packages/content/saxonberg-lounge/content/world/lounge/agent/pilot.yaml`: *"Placed nowhere yet: no room casts him until go-live #4"*; `place/bar.yaml` does not cast him. Drive steps 7–8 (*a player looks at Pilot*) and *Exhibited at: Pilot's card; Dave's Bar* need him in the bar. The drive stages a clone into the bar; casting him in `bar.yaml` is a change to the world. | W5 (the walk's wording) |
| **G5** | **Lines the transcript does not give.** | (a) a draft that fails for a reason other than a refusal (provider down, timeout, a job lost to a restart); (b) how a draft still being drawn reads in `illustrate <thing>`'s list; (c) the *Medium* of a placeholder draft (working word: `placeholder`); (d) `illustrate spend --since <date>` — the heading, and the date format accepted; (e) `illustrate --set <path>` — what the terminal prints; (f) `illustrate commission` on a role or a player (*the porter*, another player); (g) a subject with no image and no pictured ancestor; (h) `illustrate approve` on a draft that failed or is not ready; (i) commissioning with a retired pen; (j) `token issue … --scope illustrate` by someone who is not the PM, a token without the scope asked to commission, and the `token` help text's line for the scope. | W2, W4 |
| **G6** | **The pens' own words.** | Each pen row carries a statement (*why this pen*), a style description and the *what it draws* phrase. The requirements give the list phrases; the statements and descriptions are the commissioner's voice. W0 drafts them from the slate's own sentences (§§ 7, 8, 13) and media.md's recorded Deco strings; the owner reads them before the MR. | W0 (review) |
| **G7** | **The label outside the play surface.** | The char-gen picker, character select and the start screen show species plates where no command can be typed. Under this plan the label **line** shows wherever an image with a record shows (one shared component); the **click** exists only where there is a command line. A player's own mark (`avatar/…` keys, `PersonaMixin.avatarImage`) has no record and gets no line. | W3 |
| **G8** | **Exhibited at, beyond a card and a place.** | The one example is *Pilot's card; Dave's Bar*. A species plate also hangs on its wiki page and (a people) in the char-gen picker; the words for those entries are not given. The plan derives the card and the places, and adds the others only when worded. | W1 |
| **G9** | **Is hanging an image authorship?** | Slate § 6: *the commissioner is an author … earns labor draw through the same record*. The requirements are silent. Under this plan a hung image is a document, not a row write, so **no authoring event is recorded**. Recording one is a product choice. | — |

**Owner rulings (2026-12-17):** G1–G8 accepted as recommended — `illustration-pen`; **seven** content pens (the peoples'
portrait pen ships with species-and-names); the approved Audubon lambret shipped as content; Pilot a staged clone, his
*Exhibited at* his card only; the pens' words read by the owner before the MR; the line everywhere, the click only where a
command runs; wiki pages and the char-gen picker under *Exhibited at*. G5's lines are in the requirements' transcript.
**G9: record an authoring event on approve** (the commissioner; the labor record reads it later). **D18 stands** — images
hung on prod are kept there; the export waits for the content-packs round trip. Host flags **F1–F4 accepted**.

## Grounding

Verified by opening the files, 2026-12-17, branch `build/images` at `e8a9a9d2af`.

**The record and the recipe**
- `packages/server/src/mud/lib/media/MediaAsset.ts` — a `Document` in `media_assets`: `key`, `sourcePath`,
  `sourceContentHash`, `prompt`, `model`, `size`, `quality`, `styleVersion`, `width`, `height`, `status`
  (`'draft' | 'approved'`), `depicts`, `recipe`, `recipeParent`. Its only writer is the offline tool.
- `packages/server/src/schema/media_assets.yaml` — `reset: keep`, `sandbox: refuse`, `indexes: []`, invariant *written
  only by the offline CLI*. ⭐ `docs/subsystems/document-store.md` § *The audit result* already rules on it:
  **`media_assets` | move | 0 indexes; provenance records, addressable by asset** (should be a document kind).
- `packages/server/src/mud/lib/media/ImageRecipe.ts` — a value class: `subjectFacts` · `marks` · `pen` · `references` ·
  `model` · `size` · `quality`; `resolve(chain)` folds parents nearest-first. Composes no prompt.
- `packages/server/src/tools/recipes/species-2026-12-12.json` — fourteen plates' recipes and `depicts`;
  `src/tools/__tests__/recipe-backfill.test.ts` reads it.

**How an image is shown today**
- `packages/server/src/mud/lib/description/Visible.ts` — field `illustration` (`persistent`, `authorable`), setter
  (`setIllustration`, fires `SubscriptionApi.fireFieldChange`), `getIllustration()`, and the `illustration` descriptor
  whose **synchronous** `read` answers `{ key, depicts: stuff.getTemplatePath() }`. `illustrationShape` beside it.
- `SubscribableFieldDescriptor.read` (`packages/server/src/mud/api/subscription.ts:93`) is `(stuff, viewer) => unknown` —
  **synchronous**; an asynchronous record read cannot ride the projection.
- Seventeen rows author `illustration:`: fourteen species under
  `packages/content/species-and-names/content/stuff/idea/species/animalia/…/hominidae/homo/`, `place/bar.yaml` and
  `place/lounge.yaml` in `packages/content/saxonberg-lounge/content/world/lounge/`, and
  `packages/content/test-fixtures/content/world/terminus/eternal/duncan-hall/place/lobby.yaml`.
- The other server readers: `lib/species/Organism.ts:320` (`rungChipOf` — no chip when the body has its own picture),
  `platform/idea/cmd/charactergen/EmbodyController.ts:832` (the picker's plate), `platform/idea/Login.ts:633` and `:743`
  (the roster portrait), `lib/wiki/components/composition.ts:232` (⚠ reads the **row**: `tpl.own.data.illustration`),
  `lib/wiki/components/image.ts` (a wiki image by key).
- The client: `packages/client/src/config.ts` (`mediaUrl`), `components/cards/InspectionBody.tsx` (the plate, the rung
  chip), `components/cards/CardBodies.tsx` (`PlaceIllustration`), `components/doc/docs.ts` (`thingDoc` → `TooltipDoc.image`),
  `components/doc/blocks.tsx` (`DocImage`, 96 px), `components/CharGenStage.tsx`, `components/CharacterSelect.tsx`,
  `components/StartScreen.tsx`, `components/MmlRenderer.tsx`. Wire types `IllustrationRef` and `TooltipDoc.image` in
  `packages/types/src/index.ts` (1951, 2039).

**The offline tool** — `packages/server/src/tools/illustrate.ts` (+ `illustrate-preload.js`): names `gpt-image-1`
(retired), the Potter style string, shells to the `aws` CLI, reads `OPENAI_API_KEY` from `.env`, duck-types the mixins it
reads (`DescribedLike`, `ExitableLike`). `tools/imagegen/generate.mjs` is the older static harness.

**Precedents this build stands on**
- A logic singleton importing `backend/`: `platform/idea/api/ArchiveLogic.ts` imports `backend/ArchiveStore.ts` and
  `backend/KeyShares.ts`. `ArchiveStore.fromEnv` reads `ARCHIVE_*`; `@aws-sdk/client-s3` is already a server dependency.
- Pens outside the game are documents under `/ops` (`content/platform/content/ops/archive/bucket.yaml` and five more);
  the platform pack claims `/ops` (`packages/content/platform/pack.yaml:54`).
- Document kinds are declarations (`content/kinds/<kind>.yaml`): traits `shipped: { in-tree: <dir> }`,
  `catalogued: { by, load: per-path | whole | boot }`, `filed: <transport>`, `titled`, `fields:` with `index:`.
  `OfficeCatalogue` (`platform/idea/catalogue/OfficeCatalogue.ts`, `load: whole`) over `lib/governance/Office.ts` is the
  value-class-over-a-document shape. The `documents` collection is kept across the nightly reset
  (`schema/documents.yaml`: `wipe-except`).
- A roster an Api reads **synchronously** is declared in its `static readonly needs` and stood once by `AppBootstrap`
  (`api/containment.ts:180`; document-store.md § *Resident by construction*).
- The installer's three-way reconcile **fails a pack** that ships a file at a path holding a row no pack stamped
  (content-packs.md § *The three-way reconcile*): runtime-made content cannot later be shipped at the same path.
- The PM's seat: `CompactApi.holdsOffice(subject, 'prime-minister')` (`registry/AccessRegistry.ts:432`);
  `CompactApi.publicFaceOfOffice` gives *Bobalu Smallberries, Prime Minister*.
- Tokens: `TOKEN_SCOPES` in `lib/identity/AccessToken.ts:32` (closed, five); a token connection runs commands only with
  the `run` scope; REST admits a bearer on the five CMS routes (`backend/CmsRoutes.ts`,
  `AuthMiddleware.requireCaller`); `AccessApi.agentRefusal(need, path)` is asked first by every funnel. The MCP's five
  tools are in `packages/mcp/src/Tools.ts`, its REST client in `Rest.ts`, its wording in `Prose.ts`.
- Cards: `lib/connection/Cards.ts` — sources `mql` · `payload` · `client` · `prompt`; `CardPayload` in
  `packages/types/src/index.ts:1479`; a view declares `opens_card:` and `CardApi.open` throws otherwise.
  `CmsController` + `cms.yaml` are the card-opening verb; `token.yaml` is the subcommand shape; `which.yaml` is
  `fallthrough: true` with an optional object arg.
- An object arg binds to `model.<field>.stuff` **and** `.raw`; a miss is `stuff: null`, left to the controller
  (command-spec.md § `type:`).
- Species already carry `marks` (`lib/species/FieldMarked.ts` — `FieldMark`, composed by `Species` and `Clade`): what a
  sense reads of a **node of the tree**. Nothing carries an individual's marks.
- Pilot is `class: /platform/agent/KeptAnimal`, **not** `Cast`. 104 row files name `Cast`, 5 name `KeptAnimal`, of about
  4,234 row files.
- A content row written at runtime survives a restart (three-way: *same file, changed DB → keep*) but **not** a content
  reset at deploy, which pre-alpha deploys do routinely (review question P22).

## ⭐⭐ New substrate

| item | kind | ledger row (slate § 11) or *genuinely new* |
|---|---|---|
| `IllustrationApi` (`api/illustration.ts`) | Api | ledger: `IllustrationApi` |
| `IllustrationLogic` (`platform/idea/api/IllustrationLogic.ts`, template `/platform/idea/api/illustration`) | logic singleton | ledger: `IllustrationLogic` |
| `illustration` | document kind | ledger: `MediaAsset`, **generalized and retired** — the record becomes a document (document-store.md's standing audit verdict); `MediaAsset.ts` and `media_assets` are deleted in W1 |
| `Illustration` (`lib/media/Illustration.ts`) | value class over the document | ledger: `MediaAsset` (its fields, plus the label, the status, the cost, the hangings) |
| `IllustrationCatalogue` (`platform/idea/catalogue/`) | catalogue | the kind's `catalogued.by` — the shipped one-catalogue-per-kind rule |
| `illustration-pen` (G1) | document kind | ledger: *pens — a `pen` document kind* (the name collides; see G1) |
| `Pen` (`lib/media/Pen.ts`) + `PenCatalogue` | value class + catalogue | ledger: pens |
| `Visible.illustrationSubject()` | overridable hook (`@hook`) | ledger: *the subject's facts — a method on the thing*; five implementers (Visible, Location, Species, Creature, Portrayed) |
| `PortrayedMixin` (`lib/media/Portrayed.ts`) | mixin on `Cast`, `KeptAnimal` | *genuinely new* — searched `lib/species/FieldMarked.ts` (tree nodes only), `lib/npc/`, `lib/character/Persona.ts` (a player's chosen mark), identity.md (`register`), pets.md; nothing holds an individual's marks or says which bodies have a portrait of their own |
| `backend/ImageClient.ts` | backend client | ledger: `ImageClient` |
| `backend/MediaStore.ts` | backend store | ledger: `MediaStore` |
| `backend/IllustrationRoutes.ts` | backend routes | the `*Routes` family (`CmsRoutes`, `HelpRoutes`) |
| `illustration` filing transport (`DocumentApi.fileIllustration`) | a `filed` transport | the `access-token` / `program` transport shape |
| `illustrate` token scope | vocabulary entry | game-mcp-slate § 3b.2 |
| cards `illustration`, `illustration-set` | catalogue rows, payload source | card-surface.md's `payload` source |
| client `Illustration` component + `useIllustrationLine` | client | *genuinely new* — today each of eight sites renders its own `<img>` |

**P10–P13, per item**

| item | P10 metadata is a document | P11 no caller branches on the destination | P12 no synonym | P13 on the host whose sentence it fits |
|---|---|---|---|---|
| `illustration` kind | yes — a document, value class over it | n/a | replaces `MediaAsset`; none left beside it | n/a |
| pen kind | yes — nothing writes it at runtime; read by key | n/a | none | n/a |
| `IllustrationApi` statics | n/a | `commission` takes any subject; the subject answers `illustrationSubject()`, the logic never asks what it is | `hungKey` is the read `Visible.getIllustration()` forwards to, not a second door | Api forwards only |
| `illustrationSubject()` | n/a | the hook IS the destination deciding | not `getLongDescription` — it returns the recipe's parts (facts, marks, kind) and may answer *not a subject* | Visible: *how a thing looks* — the facts a picture is drawn from |
| `PortrayedMixin` | marks are row data, not a table | n/a | not `FieldMarked` (a tree node's marks, sensed) | *an individual with a portrait of its own* — Cast, KeptAnimal |
| `ImageClient`, `MediaStore` | n/a | one `generate`, one `put`; placeholder or real is decided inside | none | backend: the network |
| filing transport | n/a | n/a | not `DocumentApi.save` — one caller, one kind (P24) | DocumentApi's transports |
| `illustrate` scope | a vocabulary the engine defines (`TOKEN_SCOPES`) | n/a | none | `AccessToken` |
| cards | n/a | n/a | not `subject` — a different reading of a different record | `Cards.ts` |

**P17** — no new event. The ready/failed notice is a message to one body; an approval wakes subscribers through the
existing `SubscriptionApi.fireFieldChange` on the live instances of the subject.

## ⭐⭐⭐ The surface, by kind

### Api statics — `IllustrationApi` (new; no existing Api owns images — `media` has none)

`static readonly needs` = the two catalogues (the projection's read is synchronous).

| static | answers | gate |
|---|---|---|
| `hungKey(path): string \| null` | the key of the image hanging on the node at `path` — synchronous | public read |
| `lineOf(key): string \| null` | the tooltip line (*school of Art Deco · gpt-image-2.6, 2026*) — synchronous | public read |
| `labelOf(subject: Stuff \| string): Promise<IllustrationLabel>` | the whole label: title, shown-as, attribution, medium, commissioner, statement, recipe (chain + composed prompt), drafts, history, exhibited-at, `mayCommission` | public read |
| `setUnder(path): Promise<IllustrationSetEntry[]>` | every subject under a path, with its caption or its chip | public read |
| `pens(): readonly Pen[]` | the pens | public read |
| `spend(since?: Date): IllustrationSpend` | total, this month, by pen | public read |
| `commission(subject, { pen?, count?, statement? }): Promise<CommissionAnswer>` | starts the drafts; `{ ok: false, reason, facts }` on a refusal | `FromModule` the commission controller and `backend/IllustrationRoutes`; **no actor argument** — the logic derives the acting author from the execution context (CmsApi's anti-spoof rule), asks `AccessApi.agentRefusal('illustrate', path)`, then `CompactApi.holdsOffice(actor, 'prime-minister')`, at the act |
| `approve(subject, draft: number): Promise<ApproveAnswer>` | hangs a draft | the approve controller and the routes; same derivation and checks |

Every `IllustrationLogic` method: `@CallSecurity(FromModule('/api/illustration#IllustrationApi'))`.

**Other Apis touched**
- `DocumentApi.fileIllustration(path, data)` — the transport: gate `FromModule('/platform/idea/api/IllustrationLogic')`,
  pinned to the kind `illustration`, writes one document. (P24: one kind, one caller.)
- `AccessTokenApi` — no new static; `AccessTokenLogic.scopesOf` refuses `illustrate` unless
  `CompactApi.holdsOffice(holder, 'prime-minister')`.

### Mixin methods

| member | on | host set today | why here |
|---|---|---|---|
| `illustrationSubject(): IllustrationSubject \| null` (`@hook`) | `VisibleMixin` | everything described | the default answers `{ title, facts: { description }, marks: [], kind: null }` — any visible node can be drawn from how it looks |
| override | `lib/location/Location` | places | adds contents and ways out (what `illustrate.ts` duck-typed) |
| override | `lib/species/Species` | species | adds body plan, size, the species' own `marks` words, common name |
| override → `null` | `lib/creature/Creature` | every body | *a body is a member of its kind; it has no portrait of its own* — players, Extras, wild animals |
| override | `PortrayedMixin` | `Cast`, `KeptAnimal` | a proper-named individual: its own description, `illustrationMarks`, `kind` = its species path; `null` while it has no proper name |
| `getIllustrationMarks()` / `setIllustrationMarks()` | `PortrayedMixin` | `Cast`, `KeptAnimal` | the field `illustrationMarks: string[]` (`authorable`) — ⚠ not `marks`: `Species` composes `Visible` and `FieldMarked`, whose `marks` is a different shape |
| `getIllustration()` | `VisibleMixin` (kept) | everything described | now `IllustrationApi.hungKey(this.getTemplatePath())`; every caller is unchanged |
| `illustrationHung(previous: string \| null)` | `VisibleMixin` | everything described | fires `fireFieldChange(this, 'illustration', previous, now)`; gate `FromModule` the logic — how an approval reaches open cards |

### Value classes

- `Illustration` — one image of one subject: `key`, `depicts`, `draft` (its number on that subject), `status`
  (`pending` · `ready` · `failed`), `pen` (the pen's key), `grade` and `author` **as drawn** (a refusal makes it
  `derived`), `model`, `size`, `quality`, `costUsd`, `commissioner` (`{ identity, name, office }`), `statement`, `recipe`
  (`ImageRecipeData`), `recipeParent` (a key), `prompt` (as sent), `at` (real ms), `failure?`, `hangings`
  (`[{ at, by }]`). Methods: `attribution()`, `medium()`, `line()`, `isHung(latest)`.
- `Pen` — `key`, `name`, `grade` (`after` · `derived` · `school of` · `original`), `author`, `style` (the description
  used when the name is refused, and for `school of`/`original`), `framing`, `rules`, `model`, `sizes`
  (`{ wide, tall, square }`), `quality`, `statement`, `draws` (the list phrase), `retired`, `defaultFor`
  (`[{ under: <path>, kind?: StuffKind, statement? }]`).
- `ImageRecipe` — kept; gains `compose(pen: Pen, opts: { describeAuthor: boolean }): string`, the one prompt composer.
- `IllustrationSubject` — an interface: `{ title, facts, marks, kind }`.

### Documents, kinds and catalogues

- **`illustration`** — `content/platform/content/kinds/media/illustration.yaml`: `shipped: { in-tree: illustrations }`,
  `catalogued: { by: /platform/idea/catalogue/IllustrationCatalogue, load: whole }`, `filed: illustration`,
  `titled: { field: title }`, `dated: { field: at, unit: real-ms }`, `fields:` with `key` and `depicts` indexed.
  A pack ships one under any `illustrations/` directory; the engine files a commissioned one at
  `/platform/illustrations/<id>`. **Why a document, not an Idea:** nothing instances it, it is read by key and by
  subject, it grows with images and not with acts, and it has no revision log.
- **the pen kind** — `content/platform/content/kinds/media/<G1>.yaml`: `shipped: { in-tree: pens }`,
  `catalogued: { by: /platform/idea/catalogue/PenCatalogue, load: whole }`, `keyworded: { leaf: true, unique: true }`,
  `titled: { field: name }`. Not filed: adding a pen is an author's write under title.
- **Two `/ops` pens** (the shipped kind): `content/ops/media/bucket.yaml` and `content/ops/media/provider-key.yaml` —
  what each unlocks, where its secret is kept (SSM), held by the `/ops` holder. The archive's rule applied, no new kind.

### Fields, per host

| field | host | empty on |
|---|---|---|
| `illustrationMarks` | `PortrayedMixin` → `Cast`, `KeptAnimal` (109 row files) | all of them today; Pilot's are written with the owner |
| `illustration` | `VisibleMixin` | **retired** — see below |

### Retired

- `MediaAsset` (`lib/media/MediaAsset.ts`), `Collections.MediaAssets`, `schema/media_assets.yaml` and its generated
  policy rows; `MediaAssetStatus`.
- `Visible.illustration` (the field), `setIllustration`, its `fieldMeta` entry; the row key `illustration:` on seventeen
  rows (refused afterwards by `lint:instanceable`, a new invariant beside `container:` and `hydratorClass:`).
- `src/tools/illustrate.ts`, `illustrate-preload.js`, `src/tools/recipes/`, `src/tools/__tests__/recipe-backfill.test.ts`,
  `tools/imagegen/`, the `ILLUSTRATE_SKIP_IMAGE` switch, `STYLE`/`AVOID`/`STYLE_VERSION`/`MODEL` constants,
  `sourceContentHash` and `styleVersion` (the staleness audit is a non-goal; the recipe and the pen replace them).
- No shim reads `media_assets` (P22). Deploy note for the MR: drop the collection on the box.

### The command layer — `illustrate`, category `author`

View `packages/content/platform/content/platform/cmd/author/illustrate.yaml`: `verbs: [illustrate]`,
`fallthrough: true`, `opens_card: [illustration, illustration-set]`, option `set` (string), arg `thing`
(`type: object`, `required: false`, `requires: VisibleMixin`, scope = `look`'s scope plus the place you stand in).
Controllers in `packages/server/src/mud/platform/idea/cmd/author/illustrate/`, each with its controller row under
`content/platform/content/platform/idea/cmd/author/illustrate/`.

| the sheet's command | controller | does |
|---|---|---|
| `illustrate <thing>` · `illustrate --set <path>` | `IllustrateController` | `--set` → `setUnder`, opens `illustration-set`; else `labelOf`, prints the label, opens `illustration`. A `thing` that bound nothing and whose raw text starts `/` is passed as a path |
| `illustrate commission <thing> [--pen] [--count] [--statement]` | `IllustrateCommissionController` | `commission`; prints the line or `this.refuse(context, answer)` |
| `illustrate approve <thing> <draft>` | `IllustrateApproveController` | `approve`; `draft` is `type: number` |
| `illustrate pens` | `IllustratePensController` | `pens()` |
| `illustrate spend [--since]` | `IllustrateSpendController` | `spend()` |

- `--count` is `type: number`; the bound (*At most 4 drafts at a time.*) is the logic's refusal, not a view validator, so
  the MCP meets the same one.
- Controllers are IO: none checks the seat, the count, the pen or the draft number.
- Every refusal is a reason row under `content/platform/content/reasons/illustrate/` carrying the requirements' words:
  `not-prime-minister`, `no-such-draft` (`{ drafts }`), `too-many-drafts`, `no-such-pen`.
- Afforded beside `cms`: `lib/shell/Author.ts:205`'s `commandContributions` if `AuthorMixin` composes on every Avatar
  (it carries `cms`, which anyone may open), else `lib/character/Avatar.ts` beside `token.yaml`. W1 verifies which.

### Names checked

- **pen** — collides as a kind key (G1); as a word it also means title (*"pens are title"*, saxonberg `pack.yaml`).
- **illustration** — free as a kind and a card id; `IllustrationRef` and `IllustrationShape` already use the word.
- **draft** — `wiki edit --draft` and a bill's draft exist; both are flags or states of other things, no kind `draft`.
- **approve**, **commission**, **label**, **set** — no verb, kind or Api of those names (`set` is an option, `--set`).
- **Portrayed** — no mixin of that name; `Mixins.Portrayed` is added (`lint:mixin-names`).

## ⭐⭐ A shared mechanism changed — census its consumers

**The mechanism:** where a thing's image comes from. Today: a field on the row. After W1: the latest hanging among the
`illustration` documents that depict the node. `getIllustration()` keeps its name and its synchronous answer.

| consumer | file | changes | the step that touches it |
|---|---|---|---|
| the projection (`illustration` descriptor) | `lib/description/Visible.ts` | reads through the getter; wakes on `illustrationHung` | drive 7, 8 |
| the rung chip | `lib/species/Organism.ts:320` | none in code; a hung image now hides the chip | drive 7 (chip), 8 (gone), 14 |
| the char-gen picker | `EmbodyController.ts:832` | none in code | walk: the picker's plates and their line |
| the roster portrait | `Login.ts:633`, `:743` | none in code | walk: character select |
| the wiki composer | `lib/wiki/components/composition.ts:232` | ⚠ reads the row — moves to `IllustrationApi.hungKey(tpl.path)` | drive 13 (the set), plus `composition.test.ts`; walk: a species page |
| a wiki image | `lib/wiki/components/image.ts` → `MmlRenderer.tsx` | the shared client component | walk: a wiki page with an image |
| the Studio's schema form | `StudioLogic` (`@authorable`) | `illustration` leaves the form; `illustrationMarks` joins it on Cast and KeptAnimal | `StudioLogic.test.ts`; walk: Pilot's marks in the form |
| the inspection card's plate | `InspectionBody.tsx` | shared component: line, click | walk |
| the pre-segment subject body | `CardBodies.tsx` (`PlaceIllustration`) | shared component | unit test (no shipped path renders it) |
| the tooltip thumbnail | `doc/docs.ts`, `doc/blocks.tsx` | `TooltipDoc.image` gains `depicts`; shared component | walk; `tooltips.dirty.wire.test.ts` |
| character select, start screen | `CharacterSelect.tsx`, `StartScreen.tsx` | shared component (line only, G7) | walk |
| `mediaUrl` | `client/src/config.ts` | a `local/` key resolves to the server | walk: a placeholder draft renders |
| row queries of `illustration` (P20) | the wiki composer above; `scripts/__fixtures__/field-meta-golden.json`; `wiki-spoiler-fields.snapshot.test.ts` | regenerated | `test:near` |
| tests that assert the field | `Visible.illustrationShape.test.ts`, `rung-chip.test.ts`, `mql-subscription.fields.test.ts`, `mql-subscription.wake-matrix.test.ts`, `species-capabilities.golden.test.ts`, `wire/tests/species.dirty.wire.test.ts`, `wire/tests/tooltips.dirty.wire.test.ts`, client `InspectionBody.test.tsx`, `CardBodies.test.tsx`, `blocks.test.tsx`, `fixtures/inspection.ts` | staged through a document, not a setter | W1, W3 |

**P28 — what else produces "this node has an image":** only the offline tool (retired) and an authored row key
(retired). After W1 the single producer is a hanging on a document, shipped or filed.

**Not this mechanism:** `PersonaMixin.avatarImage` (a player's chosen mark) — untouched.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** The record: `MediaAsset`. A document served by a catalogue: `Office`/`OfficeCatalogue`.
  A backend writer with its own credentials behind a logic singleton: the archive. A card opened by a verb: `cms`. A
  sync roster: an Api's `needs`. A pen outside the game: the `/ops` kind. Subject facts: `look`'s own reads on the mixins.
- **C2 — unifying, or adding a head.** *Replaces* `MediaAsset`/`media_assets`: deleted in W1. *Replaces* the row key
  `illustration:`: deleted in W1 and refused by lint. *Replaces* `illustrate.ts` and `tools/imagegen/`: deleted in W1.
  Survivors: none. **The family joined:** one catalogue per document kind — the shipped doctrine (`catalogued.by`), not
  a family this build should fold. One Api for images (label, pens, commission, spend): one, not four.
- **C3 — generic names.** `Illustration` is the value of the kind `illustration`; no `*Record`, `*State`, `*Entry` class.
  `IllustrationSetEntry`, `IllustrationLabel`, `IllustrationSpend` are wire shapes in `@saxonberg/types`.
- **C4 — look-alikes.** (1) `Species.marks` (`FieldMark`, sensed, on a tree node) and `Portrayed.illustrationMarks`
  (words, on an individual): intended for now, **debt** when recognition gives individuals marks a sense reads
  (recognition-slate) — then the picture's marks derive from those. (2) Cards `illustration` and `illustration-set`: two
  readings (one subject; a path's many), not two layouts of one subject — intended. (3) `avatarImage` beside a hung
  illustration: intended (media.md).
- **C5 — deliberate divergence.** (a) From slate § 11's *draft keys / live keys*: every draft is one immutable object
  and approval moves a pointer (a hanging) — a copied live key would be cached by every browser and would lose the
  replaced image. (b) From slate § 11's *MediaAsset gains fields*: the record becomes a document, so packs ship labels
  and a fresh world reads them. (c) The pointer is **not** the row: a row write is lost at a content reset and makes
  every later edit of that row's file a reconcile conflict on the box.
- **C6 — fault lines** (for api-normalization-slate Part 8): `IllustrationApi.hungKey` is a synchronous catalogue read
  called from a `lib/` mixin; `DocumentApi` gains a fourteenth-odd transport static.

## Plan-level decisions

- **D1 — The image record is a document of kind `illustration`; `MediaAsset` is retired.** One store for what a pack
  ships (the labels of today's images) and what the engine files (commissioned drafts). Kept across the nightly reset
  and a content reset. document-store.md's audit already ruled the move.
- **D2 — What hangs on a node is the latest hanging among the documents that depict it.** `Illustration.hangings` is an
  append-only list; the catalogue answers `hungKey(path)`. The row carries nothing. ⭐ This makes slate § 9's rule
  structural: a row that `extends:` an illustrated row inherits no picture, because nothing is on the row.
- **D3 — `Visible.getIllustration()` stays, reading `IllustrationApi.hungKey`.** The catalogues are the Api's `needs`,
  stood once by `AppBootstrap`, because the projection's read is synchronous and per viewer.
- **D4 — One immutable object per draft.** Key `illustration/<id>.png` on a box with media credentials, `local/<id>.svg`
  otherwise. Nothing is overwritten or copied. A replaced image stays where it is; history is the hangings.
- **D5 — Draft numbers are per subject, across commissions, and include shipped images** (a shipped plate is draft 1 of
  its subject, so a replaced one can be hung again by number). Allocated inside one serial section per subject in
  `IllustrationLogic`; the catalogue refuses a duplicate `(depicts, draft)` at parse.
- **D6 — A commission writes the document first (`pending`), then schedules the job** with `ScheduleApi.schedule`; the
  job calls the backend, files the result (`ready` or `failed`, with cost), and tells the commissioner's body if it is
  loaded. A `pending` document older than ten minutes reads as failed (derived on read; nothing sweeps).
- **D7 — Real or placeholder is decided once, in `backend/`.** `ImageClient.configure(env)` runs at backend start: real
  only when `IMAGE_PROVIDER_KEY`, `MEDIA_BUCKET_URL` and the `MEDIA_AWS_*` credentials are all set. It keeps the key in
  a `#` slot and **deletes it from `process.env`**. `OPENAI_API_KEY` is not read, so a dev box with the old key stays
  placeholder. A placeholder draft has no bytes: `GET /media/local/<id>.svg` renders a labelled stand-in from its record.
- **D8 — The provider's money is the client's** (P27). `ImageClient.generate` returns `costUsd`, computed from the
  provider's usage and a price table in `backend/`; `IllustrationLogic` records a number and knows no provider.
- **D9 — A refused name is re-drawn once.** `generate` answers `{ ok: false, refused: true }` for a policy refusal. For
  a pen graded `after`, the logic composes again with `describeAuthor: true` (the pen's `style`, no name), calls once
  more, and records `grade: derived`. A second refusal, or a refusal of a pen that names no author, is a failed draft.
  The placeholder refuses any prompt containing a string listed in `IMAGE_PLACEHOLDER_REFUSES` (the drive's staging).
- **D10 — The default pen is the longest match.** Among every pen's `defaultFor` entries whose `under` is a
  segment-wise prefix of the subject's path and whose `kind` (a `StuffKind`: `location` · `agent` · `thing` · `idea`)
  matches or is absent, the longest `under` wins, a `kind` entry beating a bare one at equal length; the plain pen
  declares `under: /`. The statement is the entry's, else the pen's. The kind vocabulary is the four shipped branches —
  no new table.
- **D11 — References.** `subject.kind` (a species path) → the key hung on it, walking up the tree
  (`treeNode().parentPath`) to the first node with one; plus the subject's own hung key if it has one. None found: the
  draft is drawn without a reference and its label says no *from …* (a read that finds nothing skips).
- **D12 — Facts are read from a specimen.** A live instance at the path, else `StuffApi.singleton(path)` for a singleton
  class (a species, a place), else a clone made into nowhere and destructed in `finally` (the Studio's throwaway read,
  `StudioLogic.ts:1408`). ⚠ W2 proves the throwaway on Pilot's row and a `Cast` row; see Risks.
- **D13 — The label line is fetched by key, not projected.** A key is immutable (D4), so its line never changes:
  `GET /api/illustration/line?key=` (public, like `GET /api/help/topic`), cached for the session. `IllustrationRef`
  stays `{ key, depicts }`; the shared mechanism that changes on the client is **one component every site renders**.
- **D14 — The cards are `payload` cards.** The controller already computed the label to print it; the card carries the
  same object. `illustration` is keyed on the subject (`illustrate <path>`), pinned (a typed statement must not age
  out), re-run by its own buttons, which **send commands** (`illustrate commission …`, `illustrate approve …`) — no
  second authorization surface. `mayCommission` on the payload is a hint that hides the form.
- **D15 — The MCP tool speaks REST.** A token connection needs `run` to send any command, so an `illustrate`-only token
  cannot type the verb. `POST /api/illustration/commission|approve` and `GET …/label|pens|spend|set` run through
  `CmsSession.runAsSessionPlayer` (the token arm) and forward 1:1 to `IllustrationApi`. The scope is asked **in the
  logic**, so `run "illustrate commission …"` on a token without it is refused the same way.
- **D16 — Who may is re-read at the act.** The seat is asked in `commission` and `approve` every time; a token keeps its
  `illustrate` scope after its holder leaves the seat and is refused at the act (P29).
- **D17 — Exhibited at is derived on read:** the subject's own card, then the place of each live instance at the path.
  No row is searched for who cites it (P7).
- **D18 — Images made on a box are that box's.** Other boxes see what packs ship. Shipping a document a box already
  filed at the same path fails that pack there (the installer's rule), so a shipped copy takes a pack path of its own
  and the filed one is removed at that deploy. Stated on the MR; not automated.

## ⭐⭐ Host placement

| item | host | what composing it claims | share that answers yes |
|---|---|---|---|
| **F1** `PortrayedMixin` (field `illustrationMarks`, the `illustrationSubject` override) | `Cast`, `KeptAnimal` | every instance of these two classes may have a portrait of its own | 109 of ~4,234 row files are on these classes; every one may carry a portrait; **none** has marks authored today |
| **F2** `illustrationSubject()` | `VisibleMixin` | every described thing can be asked what a picture of it is drawn from | yes for every place, species, clade and kind of thing; **null** for every body that is not Portrayed (players, Extras, wild animals) — the requirements' own rule (*Extras do not*) as the answer, not a guard in the caller |
| **F3** `getIllustration()` (kept) | `VisibleMixin` | every described thing may have an image hung on its node | 17 nodes today. The claim is shipped (the field has been on `Visible` since media v1); this build removes the field and keeps the read |
| **F4** `IllustrationApi.needs` | boot | two catalogues stand at boot | every world, including one with no pens beyond the plain one — a sync read needs it (D3) |

- ⛔ **F1 and F2 are questions for the owner** (review question P2). The alternative to F1 is the field on `Visible`
  (beside `illustrationShape`), empty on everything but named individuals; the alternative to F2 is a caller that
  checks the class. Neither is planned.
- No guard re-narrows a host: `commission` refuses a subject whose `illustrationSubject()` is null; it never asks what
  the subject is.
- P13, the body test: marks are an individual's, on the classes for named individuals — an NPC and a kept animal have
  them; a player's portrait is char-gen's (a non-goal), so `Avatar` composes nothing here.
- P21: no class gains a cluster. `Visible` loses two members and gains two.

## Convention conformance

- `props:` / `cast:` — the drive stages Pilot with `clone`; no row is given `container:`.
- Locations, not rooms — the place override is on `lib/location/Location`.
- Paths — kernel classes under `/platform/idea/…`; documents under a pack's own tree (`…/illustrations/`, `…/pens/`).
- Module scope — `IllustrationApi` ends with `SecurityApi.decorateApiClass`; the logic singleton extends `ApiLogic`.
- Import boundary — only `api/illustration.ts` and `platform/idea/api/IllustrationLogic.ts` import `backend/`.
- No new module category, no free helper: prompt composition is a method on `ImageRecipe`; label wording is methods on
  `Illustration`; the placeholder SVG is a method on `ImageClient`.
- Verbs on objects — `subject.illustrationSubject()`, `instance.illustrationHung()`; no `IllustrationApi.x(host)` read
  of one object's state.
- **P3** — refusals are reason rows; a missing reference skips; a malformed document throws at parse; a failed job is
  filed as failed and said. **P4** — the retired tool's `*Like` casts go; overrides are typed. **P5** — the logic and
  the hooks decide. **P6** — one persisted family: `documents` (`wipe-except`, kept); it depends on no wiped collection
  (a commissioner is stored as name and office words beside the identity path, so a wiped account leaves the label
  whole); `illustrationMarks` lands in `content` (kept), empty on all rows today. **P7** — the catalogues are an Api's
  `needs`; a pen is found by key; nothing is searched. **P22** — no shim; `media_assets` is dropped at deploy.
  **P23** — the filed kind is written only by its transport, so no holder of `/platform` or a pack root can hang an
  image by saving a document; pens are ordinary titled documents, and a pen's `defaultFor` reaches any path, which is
  why adding one is the PM's at alpha (the requirement). **P24** — `fileIllustration` writes one document of one kind
  from one caller, inside the subject's serial section. **P25** — pens are rows; the second instance is Saxonberg's
  Beaux-Arts pen beside the lounge's, rows only. **P26** — W1 deletes `src/tools/recipes/`; the one test that builds
  that path goes with it. **P27** — D8. **P29** — D16. **P30** — the ready notice is not a secret (drafts are public)
  and goes to the body.
- **Gates this build must pass:** `lint:family` whole; by name `lint:instanceable` (new invariant), `lint:document-kinds`,
  `lint:schema` (a collection leaves), `lint:imports`, `lint:module-scope`, `lint:mixin-names`, `lint:mixin-clusters`,
  `lint:command-views`, `lint:one-word`, `lint:arg-kinds`, `lint:folders`, `lint:row-repeats`, `lint:data-ideas`,
  `lint:lib-statics`, `lint:untitled`, `lint:test-bootstrap`; the client's `noNativeTitle` test.

## Waves

Each ends at a pushed commit with `pnpm test:near`, the touched packs' vitest and `lint:family` green.

### W0 — pens
- **Goal:** pens exist as rows and can be listed. **Needs G1, G2.** Implements D10.
- **Files:** `lib/media/Pen.ts`; `platform/idea/catalogue/PenCatalogue.ts` (+ its singleton row);
  `content/platform/content/kinds/media/<pen kind>.yaml`; `api/illustration.ts` + `platform/idea/api/IllustrationLogic.ts`
  (`pens()` only) + the logic's row; the view, `IllustratePensController`, its row; the affordance.
- **Rows:** `content/platform/content/platform/pens/plain.yaml`; the lounge's two Deco pens under
  `packages/content/saxonberg-lounge/content/world/lounge/pens/`; Beaux-Arts under
  `packages/content/saxonberg/content/world/saxonberg/pens/`; Audubon (and the portrait pen, per G2) in
  `species-and-names`; the Encyclopédie in `generic-objects`; storybook watercolor (`retired: true`) in `base-library`.
  Market Street and the Eternal City ship none. Style strings come from media.md § Generation (the Deco registers) and
  the slate; statements are drafts for the owner (G6).
- **Acceptance:** `illustrate pens` prints the transcript's table; `Pen` and the default-pen match have unit tests
  (longest prefix, kind beats bare, plain as the floor, a duplicate key refused).
- **Commit:** `feat(images): W0 — pens as rows, illustrate pens`.
- ✅ **Done (acf76dab74).** Eight pen rows (the portrait pen named *the Deco portrait set*, from the requirements' own
  phrase; the lounge poster now draws *people* only, so the list has eight lines); the layout is the logic's
  (`penListing`) — `lint:controller-decisions` counts column arithmetic in a controller; `pens()` is async so the call
  gate stands the Api's need when nothing imported it before boot; no catalogue or logic row (rowless, as shipped);
  `PenCatalogue` declares no `boundaryRole` — `commons` raises the ceiling 46 → 47 (owner's call).

### W1 — the record, the label, the old pipeline out
- **Goal:** every image shown today reads from a document and has a label. **Needs G3's answer for the lambret.**
  Implements D1–D5, D17.
- **Files:** `lib/media/Illustration.ts`; `IllustrationCatalogue` (+ row); the kind declaration; the transport
  (`DocumentKind` `FilingTransport`, `api/document.ts`, `DocumentLogic`); `IllustrationApi` reads (`hungKey`, `lineOf`,
  `labelOf`, `setUnder`) and `needs`; `Visible.ts` (field and setter out, getter re-pointed, `illustrationHung`,
  the default `illustrationSubject`); `composition.ts`; `IllustrateController`; `@saxonberg/types`
  (`IllustrationLabel`, `IllustrationSetEntry`); `lint:instanceable`'s new invariant.
- **Content:** one document per shipped image — fourteen from `species-2026-12-12.json` into
  `species-and-names/content/stuff/illustrations/species/`, the bar and the lounge into
  `saxonberg-lounge/content/world/lounge/illustrations/`, the lobby into test-fixtures — each with its pen, model,
  date, commissioner, recipe and one hanging; then the archived sets (the storybook watercolors, the 2026-12-11 Deco
  set) as earlier drafts of the same subjects with their own hangings. Their keys and prompts are in the bucket's
  `recipes/2026-12-13/` (public read; `set2-prompts.json` is named in media.md). ⚠ If that record cannot be read or
  does not list the archived keys, stop and ask the owner for it — do not guess keys. Cut `illustration:` from the
  seventeen rows.
- **Deleted:** everything under § Retired; `pnpm gen:schema`.
- **Acceptance:** `illustrate the bar` prints the eight label parts; `illustrate --set /stuff/idea/species` lists every
  species; the bar's card still shows its picture; a row with `illustration:` fails lint; unit tests for hangings →
  `hungKey`, draft numbering, history order, a duplicate `(depicts, draft)` refused.
- **Commit:** `feat(images): W1 — illustrations are documents; labels for every image; the offline tool retired`.
- ✅ **Done.** 18 shipped `illustration` documents (14 plates from the recipe JSON before it went, the Audubon lambret with
  its prompt as sent, the bar and the lounge in the engraving pen, the lobby in the retired watercolor pen — the one
  watercolor still shown); the archived sets dropped (owner). `Visible.getIllustration()` reads `IllustrationApi.hungKey`
  (Visible imports the Api, so its two needs stand at boot — D3 holds); `fileIllustration` transport; invariant 20.
  Decided here: `labelOf(path)` not `(Stuff | string)` (lint:object-verbs); the set scans rows under the path (allowlisted
  in lint:template-scans as author tooling, 25 → 26 of 43); `illustrationSubject()` and `illustrationHung()` moved to W2
  with their first caller; label dates print UTC; *gpt-image-2.6* is the model id up to its version. Both catalogues
  `commons` (owner; ceiling 46 → 48). W0's shipped-pen test moved to `mud/world/__tests__/` (lint:test-content). (dbba3513dd)

### W2 — commission, draft, approve, spend
- **Goal:** the lifecycle, on placeholders. Implements D6–D9, D11, D12, D16. **Needs the G5 wording.**
- **Files:** `backend/ImageClient.ts`, `backend/MediaStore.ts` (+ tests), `backend/IllustrationRoutes.ts`
  (`/media/local/:id.svg`, `/api/illustration/line`), the wiring in `Backend.ts`; `lib/media/Portrayed.ts`,
  `Mixins.Portrayed`, composed in `platform/agent/Cast.ts` and `platform/agent/KeptAnimal.ts`; the overrides on
  `Location`, `Species`, `Creature`; `ImageRecipe.compose`; `IllustrationLogic.commission/approve/spend`;
  the three controllers and their rows; the reason rows; `content/ops/media/*.yaml`; a test-only pen in test-fixtures
  whose author the placeholder refuses.
- **Acceptance:** unit — composition is deterministic for one recipe chain and pen, and omits the author under
  `describeAuthor`; the seat gate, the count bound, the unknown pen, the missing draft; a refused name → `derived`; a
  second refusal → failed, no cost; two approvals → two hangings and the right `hungKey`; `spend` by month and pen;
  `process.env.IMAGE_PROVIDER_KEY` is undefined after `configure`. Staged — approve while the subject is unloaded, then
  load it: it shows the approved image.
- **Commit:** `feat(images): W2 — commission, drafts, approve, the spend line`.
- ✅ **Done.** Commission/approve/spend on the logic (seat + sandbox circle asked at the act), the job (`ScheduleApi`),
  `ImageClient` (placeholder unless key + bucket + `MEDIA_AWS_*`; key deleted from env; real path = provider edits/
  generations, stubbed-fetch tested only), `MediaStore`, `IllustrationRoutes` (`/media/local/<id>.svg`, `/api/illustration/line`),
  `PortrayedMixin` on Cast + KeptAnimal, `illustrationSubject()` hook (Visible default; Location, Species, Creature, **Avatar**
  overrides), `illustrationHung`, `ImageRecipe.compose`. Decided here: the hook answers `IllustrationSubject | refusal` (G5(f)
  needs two lines, so the subject says WHY — a role vs a player; Avatar is a sixth implementer) and carries `own` (its hung
  key, D11 — which also keeps `lint:mixin-clusters` at 42); hanging records the G9 event in the transport when `hangings`
  grows (the acting author = the approver); a shipped image hung again gets an engine copy `/platform/illustrations/pack-…`
  that the catalogue treats as the same image (D5 + D18 otherwise collide); commission refused inside a circle (R6: documents
  PASS unmarked, so a draft there would be the field's) with a DRAFT row; `--count` below 1 a DRAFT row; no test-fixtures pen —
  D9 staging uses `IMAGE_PLACEHOLDER_REFUSES=John James Audubon` so drive step 1 still lists eight pens; the `illustrate`
  scope / `agentRefusal` wait for W4; R1 — a throwaway clone of a KeptAnimal and a Cast row places nothing, ticks nothing and
  leaves nothing (no product line needed). Surprises: `StoredDocument` is mutated by the write, so `before` must be read first; `Visible` imports the Api, so the logic loads its heavy doors (compact, document, schedule, message, ImageClient) lazily or every described thing hits a load cycle. (64de0bd6fa)

### W3 — the client
- **Goal:** the label line everywhere, the two cards. Implements D13, D14. **Needs G7.**
- **Files:** `components/doc/Illustration.tsx` (the one `<img>`: shape, `contain`, the line beneath, click →
  `illustrate <depicts>`), `services/illustrationLine.ts`; the eight sites in the census moved onto it; `config.ts`
  (`local/` keys); `TooltipDoc.image.depicts`; `Cards.ts` rows `illustration` and `illustration-set`, `CardPayload`
  members, `CARD_IDS`; `components/cards/IllustrationBody.tsx` (lineage strip, live image and label, drafts grid with
  before/after, in context, recipe/history/exhibited folds, the commission form) and `IllustrationSetBody.tsx`.
- **In context** renders the client's own components with the draft's key: *as its card* is the inspection plate at the
  subject's shape; *in <place>* is the tooltip thumbnail; a people's species adds the picker plate.
- **Acceptance:** client unit tests for the component (line, no line for a key with no record, click sends the
  command), the card bodies from fixtures, `card-birth-path.test.ts` lists the two new kinds, `noNativeTitle` holds.
- **Commit:** `feat(images): W3 — the label line, the illustration card and the set`.

- **✅ W3 done (c21e16a6d0).** One `Illustration` figure across eight sites, the line fetched by key, the click only where a
  command line exists (character select puts the line in its detail panel; the 44 px roster row has none). Payload cards
  `illustration` (pinned) and `illustration-set`. The label gained `exhibited`, `madeOutside`, `lineage`/`later`, `kind`/`shape`
  and a seat-only `commission` hint (pens + default pen) in place of `mayCommission`. The owner's three lines (12-18): wiki page
  and picker under *Exhibited at*; `madeOutsideBefore` on the lambret's document; `not-here` (*You don't see any X here.*).
  Surprises: no reason row had the not-here wording; `illustration-set` is the first hyphenated card id. Open → done at the
  merge: `lineOf` answers `{ line, depicts }`, so a wiki image (key only) is clickable. ⚠ The set's no-image entry is a dashed
  box, not the species chip (`IllustrationSetEntry` carries no shown-as) — for the owner.

### W4 — the MCP
- **Goal:** the PM commissions through a token. Implements D15.
- **Files:** `lib/identity/AccessToken.ts` (`illustrate` in `TOKEN_SCOPES`, its refusal code), `AccessTokenLogic`
  (the seat check at issue), `token.yaml` help, reason rows; `IllustrationRoutes` (the six routes, `requireCaller`);
  `packages/mcp/src/Rest.ts`, `Tools.ts` (a sixth tool, `illustrate`, with `action`), `Prose.ts`, its tests.
- **Acceptance:** a non-PM is refused the scope at issue; a token without it is refused at `commission` by REST **and**
  by `run`; a PM token commissions and reads the label; refusals arrive in the server's reason words.
- **Commit:** `feat(images): W4 — the illustrate scope and the MCP tool`.

- **✅ W4 done (42355e8afc).** `illustrate` scope (seat-checked at issue, re-read at the act), `agentRefusal('illustrate', path)`
  first in `mayNot`, six routes via `NetworkBoundary`, MCP tool `illustrate`. Decided: a GET needs `read` at the door (the
  drive's PM token is `read,illustrate`); a session POST needs the CMS CSRF; the scope refusal is one whole line, never
  prefixed. Surprise: `env -u NODE_OPTIONS` drops tsc's heap cap (it ran out of memory). ⚠ access-tokens.md still says five
  scopes and five tools — the finalize sweep.

### W5 — the drive and the walk
- **Goal:** the exit criterion. `packages/wire/tests/images.dirty.wire.test.ts` (the sixteen steps) and
  `e2e/tests/images-walk.spec.ts`; each checkpoint made to fail once (B2). Then the full suite (code-complete), the MR,
  and — with the owner, on a box holding the credentials — Pilot from the lambret plate, once.
- **Commit:** `test(images): W5 — the blocking drive and the walk`, then the drive record appended here.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| read a label / the set | `illustrate` view (`fallthrough`) | innate — the contribution beside `cms` | shipped + filed `illustration` documents | `IllustrationApi.needs` | `thing`: `requires: VisibleMixin`; a `/` path passes as raw |
| pens | `illustrate pens` | same | pen rows in five packs | `needs` | none |
| commission / approve | subcommands | same view; who may is the logic's | pen rows; the subject's `illustrationSubject()` | the specimen (D12); the kind's plate by `hungKey` | `count`, `draft`: `type: number` |
| marks | — (row data) | `PortrayedMixin` on `Cast`, `KeptAnimal` | `illustrationMarks:` on the row | the applier | the Studio form (`authorable`) |
| the label line | — | the shared client component | `GET /api/illustration/line` | the catalogue | key only |
| the cards | `opens_card` on the view | `CardApi.open` in `IllustrateController` | the payload | — | `CARD_IDS` |
| the MCP | tool `illustrate` | scope `illustrate`, issued to the seat | the six routes | the token's loaded character | zod schema |
| placeholder images | — | `mediaUrl` (`local/`) | the document | `/media/local/:id.svg` | the id |

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| A player can open the label of any image they see; every image shown today has one | W1 (documents, `illustrate <thing>`), W3 (line, click) |
| Only the PM's seat commissions or approves; anyone reads | W2 (D16), W4 (the token arm) |
| An approved draft is what everyone sees at once; the replaced image is in the history | W2 (`illustrationHung`, hangings) |
| Pilot is drawn from the lambret plate and his label says so | W2 (D11), W5 (the walk) — ⚠ G3 |
| After a restart everything is as it was | W1 (documents are kept), drive 15 |
| No box but prod writes the public collection; the key is in no game-readable place | W2 (D7) |
| The offline tool and the scratch scripts are gone | W1 |

Nothing is unmapped. The scratch scripts were never in the repo (the slate, § 10); the repo's half is W1.

## Test & gate strategy

**Unit** — `Pen` and the match; `Illustration` (attribution, medium, line, hangings); `ImageRecipe.compose`; the
catalogue's parse refusals; `IllustrationLogic` against a stub `ImageClient`; `ImageClient` placeholder and refusal;
`MediaStore` against a `file://` stand-in (the archive's pattern); the token scope; the client component and bodies.

**The blocking drive** (`images.dirty.wire.test.ts`, a fresh world, placeholders):

| step | pace | staging |
|---|---|---|
| 1 pens | instant | — |
| 2 `illustrate the bar` | instant | a new player walked to Dave's Bar |
| 3 commission refused | instant | — |
| 4 `illustrate pilot` | instant | ⚠ staged: the PM seated (as `stream-arrival.wire.test.ts` seats one), Pilot cloned into the bar (G4), a lambret plate present (G3) |
| 5 commission two drafts | short | wait for the notice (placeholders answer in under a second) |
| 6 drafts and recipe | instant | — |
| 7 a player looks at Pilot | instant | — |
| 8 approve 2, look again | instant | — |
| 9 approve 1, history | instant | — |
| 10 three refusals | instant | — |
| 11 derived | staged | `IMAGE_PLACEHOLDER_REFUSES` set for the world; the test-fixtures pen |
| 12 spend as a non-PM | instant | — |
| 13 the set | instant | — |
| 14 the porter | instant | test-fixtures' `/world/testbed/agent/porter` (Hobb, a troll) cloned into reach |
| 15 restart | short, staged | the wire harness's world restart |
| 16 the MCP | instant | a PM token with the scope; a second character asks for it |

No step is a span; there is no soak drive. The staging tools exist: `clone`, the wire harness's `restartWorld`
(`packages/wire/src/harness/world.ts`), a world's env, and seating the PM as `wire/tests/stream-arrival.wire.test.ts`
does. The build owes no new one.

**The walk** (`images-walk.spec.ts`): the tooltip line; click → the card; the drafts grid, before/after, in context,
the lineage strip; commission and approve from the card; the set grid; the char-gen picker's plates; a wiki species
page. Then the real commission with the owner.

`pnpm test` runs at code-complete and at `/finalize` only.

## Risks & opens

- **R1 — the throwaway specimen (D12).** Cloning an agent row into nowhere may self-place or start a brain. W2 tests it
  on Pilot's row and a `Cast` row; if it has any effect on the world, an agent with no live instance is refused instead
  — which needs a line (add to G5).
- **R2 — a filed kind that packs also ship.** `release`, `edition` and `ship` are both `filed` and `shipped`
  (`content/platform/content/kinds/paper/release.yaml`), so the pair is shipped practice. W1 still confirms the
  installer writes a shipped `illustration` without going through the transport, and that a `whole`-load catalogue
  sees a document filed after it warmed (`forget` on the transport's write).
- **R3 — the sync read on a hot path.** `getIllustration()` runs for every projected thing; `hungKey` must be one map
  lookup. Bench `look` in a crowded room before and after (testing.md: nothing under 10% is real).
- **R4 — snapshots.** `Visible.illustration` was `persistent`; a body's stored snapshot may still carry the field. The
  applier must ignore a key with no field (P22: no shim) — W1 confirms a restore does not throw.
- **R5 — tooltips.md says a tooltip opens no card.** The requirements say an image opens its illustration card. The
  plan treats the picture in a locked tooltip as a command link (the doc's own grammar: *a command is boxed*) and
  leaves the thing's anchor alone. The owner should know the rule bends here.
- **R6 — the sandbox.** `documents` passes under the sandbox where `media_assets` refused. W2 checks a commission from
  inside a sandbox circle; it must not reach the real provider or file outside the overlay.
- **R7 — the provider's API.** Reference images need the provider's edit endpoint; the model id and the price table
  are the pen's and the client's. The real path is exercised only in the walk.
- **R8 — the three renamed plates** (`longaevus`, `robustus`, `parvus`) still 404 until the bucket objects are copied
  (owed by the species build's deploy). Their documents ship; their pictures do not load.
  **Deploy note (W1):** beside those three copies, upload the approved Audubon lambret
  (`~/.claude/jobs/40d413a4/tmp/art/lambret/lambret-audubon.png`, 1024×1024) to `species/lambret.png` — its
  `illustration` document ships in species-and-names; until the object is there the plate 404s. And drop
  `media_assets` on the box (R-retired).
- **R9 — images made on prod stay on prod (D18).** A content reset no longer loses them, but no other box shows them
  until a pack ships them, and shipping needs a deploy step.
- **Stop and ask:** the archived sets' record unreadable (W1); a lint ceiling that would have to rise; any gap above
  still open when its wave starts.

## Deferred seams

- **Commissioning by the pen over a subject, quotas** — `commission`'s one seat check becomes
  `AccessApi.can(actor, 'illustrate', path)`; publication-slate.
- **A player's portrait** — `Avatar` composes `PortrayedMixin` or its own; the char-gen design.
- **Recognition** — a disguise shadow overriding `getIllustration()`; individuals' sensed marks replacing
  `illustrationMarks` (C4); recognition-slate.
- **The staleness audit** — compare a fresh `illustrationSubject()` with a document's recipe; media.md § Deferred.
- **Shipping a prod image in a pack** — an export of a filed document to a pack path; publication-slate.
- **Chips beyond creatures** — `labelOf`'s shown-as walk already covers `extends:`; the client chip does not.

## Critical files

1. `docs/requirements/images-requirements.md`, `docs/slates/platform/image-provenance-slate.md` §§ 9, 11–13
2. `packages/server/src/mud/lib/description/Visible.ts`, `lib/media/ImageRecipe.ts`, `lib/media/MediaAsset.ts`
3. `packages/server/src/mud/lib/document/DocumentCatalogue.ts`, `DocumentKind.ts`, `api/document.ts`;
   `platform/idea/catalogue/OfficeCatalogue.ts`, `lib/governance/Office.ts`; `content/platform/content/kinds/office.yaml`
4. `packages/server/src/mud/platform/idea/api/ArchiveLogic.ts`, `backend/ArchiveStore.ts`, `backend/CmsRoutes.ts`,
   `backend/CmsSession.ts`
5. `packages/server/src/mud/lib/connection/Cards.ts`, `platform/idea/cmd/author/CmsController.ts`,
   `content/platform/content/platform/cmd/shell/token.yaml`, `…/shell/which.yaml`
6. `packages/server/src/mud/lib/identity/AccessToken.ts`, `platform/idea/api/AccessTokenLogic.ts`, `packages/mcp/src/Tools.ts`
7. `packages/client/src/components/cards/InspectionBody.tsx`, `components/doc/docs.ts`, `components/doc/blocks.tsx`
8. `packages/server/src/mud/lib/species/Organism.ts`, `FieldMarked.ts`, `Species.ts`; `platform/agent/Cast.ts`, `KeptAnimal.ts`
9. `docs/subsystems/document-store.md` (kinds, transports, the audit), `content-packs.md` (three-way), `card-surface.md`

## Time-to-merge ledger

| phase | started | ended | note |
|---|---|---|---|
| plan | 2026-12-17 | | gaps G1–G9, flags F1–F4 to the owner |
| W0 | 2026-12-17 20:50 | 2026-12-17 21:30 | build started; master 6e2afa7f11 merged (test-only soak fix); pens as rows, `illustrate pens` |
| W1 | 2026-12-17 21:27 | 2026-12-17 22:26 | the record, the label, the offline tool out |
| W2 | 2026-12-17 22:26 | 2026-12-17 23:19 | commission, drafts, approve, spend on placeholders |
| W3 | 12-18 00:00 | 00:43 | parallel with W4 |
| W4 | 12-18 00:04 | 00:40 | parallel with W3 |
| W5 — drive, walk | 12-18 01:00 | 03:40 | drive 16/16, walk 11/11, B2 all steps |
| suite + MR | | | |
| review | | | |
| finalize | | | |

## Drive record

**2026-12-18, at d7c43010eb (final source): blocking drive 16/16 requirement steps, walk 11/11 stations — green.**
`packages/wire/tests/images.dirty.wire.test.ts`, fresh `reset:db`, WIRE_PORT 2014, placeholders only (no provider key, no
spend), `IMAGE_PLACEHOLDER_REFUSES="John James Audubon"`, a throwaway `TOKEN_ENC_KEY` in the run's env (build-1's `.env`
has none). Final run 4m01 incl. the step-15 restart. Runs: 1 never booted (defect 1) · 2 no token key · 3 7/16 · 4 13/16 ·
5 16/16 · 6 an unrelated 30-min boot hang · 7 16/16. **No soak drive** — no span steps.

**B2 — every step broken once** (`IMAGES_B2`, batched, fresh DB each): A 1–3 · B 4, 14 · C 5 · D 6–13 · E 15–16; each went
red for its own reason.

**Walk** (`e2e/tests/images-walk.spec.ts`, 17 s green): lineage strip · commission from the card · drafts grid ·
before/after · in context · approve from the card · the tooltip's line · the tooltip click → Pilot's card · the set grid
→ the lambret card · a wiki species page's plate, line and click (troll) · the char-gen picker's plates with lines.

**Defects found and fixed:** the boot refused `IllustrationApi.needs` (gated logic called from outside — the needs now
stand the catalogues directly); *Pilot — no image of his own yet*; his/her from an organism's sex; a kind titled by its
common name (label, set, commission); a named row's own name before its path leaf; *In context* beside unhung drafts; the
card's wall text from the label's first line (a7e0468160, deabddf1bb).

**Staging that differs from the plan:** the scaffold's porter is Hobb, a named Cast (the *yet* form); the transcript's role
line is driven on a cloned stand-in (an Extra). Pilot is not kept across the restart (a clone); he is cloned back and his
label, drafts, history and hung image read back identical. The walk uses the troll page and the human/orc/troll picker
plates (the three renamed plates 404 until the bucket copy, R8).

**Pre-existing, outside scope:** a restart crash restoring Terminus's cash-and-carry (`setThermalClockStamp(-1.394)`,
intermittent); a 30-min wire boot hang in EmploymentLogic's house-card dealing; `GrammarApi.pronoun` ignores an organism's
sex; a React DOM-nesting warning in MmlRenderer's wiki table.

**For the owner (perceived, not in the requirements):** a second `illustrate pilot` opens a new card beside the pinned
one; *from the troll plate (school of the Deco portrait set)*; a hung subject lists no drafts (a later draft shows only as
*not chosen*); a species' prompt facts include *body: something* and *bands.; place*.
