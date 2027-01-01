# Media

The engine's model of **non-text renderable content** — the images (and,
later, audio/video/embeds) the client surfaces beyond the MML text stream.
Text rides the messaging/rendering subsystem; *this* covers everything
non-text. The organizing principle: the engine never *renders* this
content — it carries a **reference** to it (and, for content we generate
ourselves, a provenance record); the client does the rendering.

Two flavors, one umbrella:

- **Hosted assets we produce** — generated illustrations, hosted in S3,
  referenced by a bucket-relative key, and recorded as `illustration`
  documents (their labels).
- **External sources we embed** — Twitch, third-party video, lesson
  media. Carried by provider + id/URL, no provenance. *Not yet built*;
  the subsystem is named for the umbrella so they have a home.

## The reference: what hangs on a node (images W1)

An illustration is a *visual description*, so it is read on
`VisibleMixin` (`lib/description/Visible.ts`) next to
`shortDescription` / `longDescription`:

```ts
getIllustration(): string | null   // IllustrationApi.hungKey(this.getTemplatePath())
```

⭐ **The row carries nothing** (images plan D2). An image is an
`illustration` document (below) that `depicts` a node; what hangs on the
node is the **latest hanging** among the documents that depict it. The
read is synchronous — the image catalogue is `IllustrationApi`'s need,
stood at boot — and one map lookup. The value is a **bucket-relative
key** (`location/bar.png`), never a URL. `Species`
composes `Visible`, so a *kind* answers its plate the same way an
instance does (the char-gen race picker reads
`species.getIllustration()`). The authored `illustration:` row key is
retired (`lint:instanceable` invariant 20).

⭐⭐ **An illustration is a thing's OWN** (species D18;
[image-provenance-slate](../slates/platform/image-provenance-slate.md)
§ 9). A member never borrows its species' picture — there is no
fallback, and the `Organism` override the old comments promised was never
written. A body with no picture of its own shows **none**, and the card
names the rung of the tree the viewer reads it at instead (the porter: no
picture, a **troll** chip). An inherited image is never presented as the
thing's own — by species, by kind or by `extends:` (a census on
2026-12-16: none of the 17 illustrated rows inherits its key).

### ⭐ The declared shape — `illustrationShape`

A picture has a shape, and the client never crops it (client-surface
D10, AC 10). `VisibleMixin` carries `illustrationShape?:
IllustrationShape` — `'wide' | 'tall' | 'square'` (`ILLUSTRATION_SHAPES`
in `@saxonberg/types`), persistent and authorable, validated by its
setter (an unknown shape throws). `getIllustrationShape()` answers the
field, else the **branch default** off the host's own branch predicates:
a place (`isPlace()`) is `wide`, an agent (`isAgent()`) is `tall`,
anything else `square`. No record change — the generator is not
asked for a shape.

## ⭐ A player's own mark: `PersonaMixin.avatarImage`

Distinct from an illustration (front-page-sources, owner review
2026-11-29). An **illustration** is how a thing LOOKS in the world —
perceived, in the fiction, on `VisibleMixin`. An **avatar image** is the
mark a player CHOSE to stand for their character out of the fiction (the
founder's is the NetHack `@`), so it lives with the self you author and
claim: `PersonaMixin.avatarImage` beside `bio` (`lib/character/Persona.ts`),
set with `player avatar <key>` / `--clear`.

- **A media key, never a URL**, by the same rule as illustrations — and
  for a second reason: the front page shows it to anonymous visitors, so a
  URL a player names would send every visitor to that player's host. The
  setter refuses (`avatar-not-a-key`) anything but plain path segments
  ending in an image extension — no scheme, no host, no `..`.
- **Keys live under `avatar/`** in `panterasbox-media`
  (`avatar/bobalu-smallberries.png` is the founder's, from
  `docs/design/brand/bobalu/`). Uploading is by hand today; a player upload
  path is not built.
- **Read without loading the character**: the masthead's
  `CompactApi.publicFaceOfOffice` takes the live body's value, else the
  stored field (`PersistableApi.storedField`).

## The wire: it rides the existing projection

`illustration` is one entry in `DETAIL_FIELDS`
(`api/subscription.ts`); `VisibleMixin` contributes the
`SubscribableFieldDescriptor` exactly as the descriptions do, and it
lands on `StuffDetailRecord.illustration` (`@saxonberg/types`). The wire
carries **`{ key, depicts }`** — never the key alone: `depicts` is the
path of the node whose own `illustration` holds the key (the thing's row).

⭐ **`rung`** rides beside it (`StuffDetailRecord.rung`, a per-viewer
`OrganismMixin` descriptor): for a creature with no picture of its own,
`{ folkName, node, page? }` — the rung `OrganismMixin.rungFor(viewer)` reads, and
the wiki page the chip opens. ⭐ **G14: the nearest rung at or above the
read that has a page**, found through `WikiApi.pageAbout` (a synchronous
read of the wiki registry's template-subject index); with none anywhere
above, the chip has no `page` and opens nothing. Omitted for a thing with
its own picture, a thing that is not alive, and one the viewer cannot
place.
`illustrationShape` rides beside it the same way — a `DETAIL_FIELDS`
entry, a `subscribableFields` descriptor on `VisibleMixin`, and
`StuffDetailRecord.illustrationShape?` (present for any Visible
subject, because the read answers the branch default).

## The client: key → URL → render

`packages/client/src/config.ts` owns the base URL —
`MEDIA_BASE_URL` (overridable via `VITE_MEDIA_BASE_URL`, default the S3
bucket) and `mediaUrl(key)`. **Server emits keys; the client prepends the
base** — one contract for every surface:

- `components/cards/InspectionBody.tsx` — the inspection card's plate,
  at the **aspect of its declared shape** (`wide` 16:9, `tall` 4:5,
  `square` 1:1) with **`object-fit: contain`**, never `cover`: the picture
  is letterboxed on paper, never cropped. At unit width a tall or square
  picture floats beside the prose and a wide one spans the card; cut to
  fit, the picture collapses to *picture ▸* first (B27). `onError` hides
  it; `alt` from `shortDescription`. With no picture of its own, a
  creature's card shows the **species chip** from `rung` — a button that
  sends `wiki <page>`, or, with no page, the same words inert.
- `CharGenStage.tsx` — the race picker's portrait plate is **4:5**,
  `object-fit: contain`, rendering `mediaUrl(option.image)`.

⚠ The pre-segment subject body in `CardBodies.tsx` (`PlaceIllustration`)
still crops a room to a 6.5rem band with `object-fit: cover`. It renders
only for a subject card that carries no segments and is not drilled,
which no shipped path produces — but it is the one place left that
breaks the no-crop rule.

## The record: the `illustration` document (images W1)

`packages/content/platform/documents/kinds/media/illustration.kind.yaml` — one image of
one subject and its **label** (image-provenance-slate § 3): `title`,
`key`, `depicts`, `draft` (its number on the subject), `status`, the
`pen` and its `grade`/`author` as drawn, `model`/`size`/`quality`,
`costUsd`, the `commissioner` (caption words only — `{ name, office? }`; who did it is the authorship ledger's), the
`statement`, the `recipe` (`ImageRecipe`), `recipeParent`, the `prompt`
as sent, `at`, and `hangings` (append-only — a `ledger: { grows }`
field). Served whole by `IllustrationCatalogue` (`lib/media/Illustration.ts`
is the value). A pack ships one under any `illustrations/` directory — the
fourteen species plates, the lambret, the bar and the lounge ship this
way; the engine files a commissioned one at
`/platform/illustrations/<id>` through `DocumentApi.fileIllustration`
(`filed: illustration`). It replaces the retired `MediaAsset` /
`media_assets` collection (document-store.md's audit verdict).

`illustrate <thing>` prints a subject's label; `illustrate --set <path>`
lists every subject under a path, captioned. ⭐ A set is a family, never
the world (#365): it reads at most 500 rows under its path, and a path with
more is refused (`set-too-large`, *name a narrower path*) before any row's
class is loaded — the command and `GET /api/illustration/set` alike. Nothing retired is kept:
the June watercolors (the Duncan Hall lobby's included), the 2026-12-11
Deco set and the watercolor pen were deleted, not labeled (owner,
2026-12-17/18). A pen has no retired state — a pen nobody uses is
deleted.

## Generation: model-driven

> ⚠ **Superseded 2026-12-11 → 2026-12-12:** the *one house style* below is replaced by **a pen per subject, chosen for a
> reason, and a label on every image** — [image-provenance-slate](../slates/platform/image-provenance-slate.md). The
> Deco strings below remain the record of how the 2026-12-11 alpha set was made (its label: *school of Art Deco*).

Images are generated **from the internal model**, not hand-written
prompts — the same composed state the `look` pipeline reads (a location's
description + contents + exits + door state; a species' description +
bodyplan + material). The image is a render of the standard-model.

- **Style** ⭐ (owner, 2026-12-11 — replaces the Potter watercolor): still a
  **storybook** — one plate beside a lot of text — but dressed to match the
  Civic interface: **Art Deco over Greco-Roman civic, whimsical and gently
  surreal, with ample saturated color** (the old plates' biggest lack). Two
  registers, each one locked string shared verbatim:
  - **Places — Deco engraving.** Fine engraved line and cross-hatching, boldly
    hand-colored; Deco geometry everywhere (sunbursts, chevrons, stepped forms,
    fluted columns, brass and bronze); neoclassical civic grandeur, played
    straight. No people, no legible lettering.
  - **Portraits — Deco poster.** Bold simplified shapes, clean geometric
    contours, airbrushed gradients, a monumental neoclassical Deco backdrop.
    One ADULT, full-length three-quarter, the same framing for every species
    so the picker reads as a set; everyday clothes of the city — **never a
    toga, armor or weapons** (the classical feel lives in the rendering and the
    architecture, not the costume).
  - **The palette, in both:** ultramarine and lapis, brass and gold,
    verdigris and malachite, terracotta and ochre, a little crimson, ivory —
    the interface's own colors. Luminous and jewel-toned, never sepia.
  - ⚠ Deco in general, never a recreation of any one game's look. Name no
    living-copyright artist in a prompt (the provider refuses it); describe
    the style instead.
  - The comparison that chose it (eight looks × bar, human, orc) is a private
    artifact; the chosen strings are in the generation record of the alpha
    set.
- **Provider**: OpenAI image API, reached only by `backend/ImageClient`
  (images W2). The style strings and the model are **data** — the pen rows.
  ⚠ `OPENAI_API_KEY` is no longer read: the key is `IMAGE_PROVIDER_KEY`, set
  on the prod box only (see *The pipeline*).
- **Serving**: S3 bucket `panterasbox-media` (us-west-2, public-read).
  Content stores the key; the client builds the URL.

### The pipeline (images W2)

The offline tool (`src/tools/illustrate.ts`) and `tools/imagegen/` are
retired (images W1). Images are commissioned through the running game:
`illustrate commission <thing>` → `IllustrationApi.commission` →
`IllustrationLogic`, which asks **at the act** that whoever is acting holds
the Prime Minister's seat (never the controller), refuses inside a sandbox
circle (documents are not overlaid there), reads the subject's
`illustrationSubject()` (the hook on `VisibleMixin`: a place adds its things
and ways out, a species its body, a body with a proper name its own description, place
and marks — `Visible.illustrationMarks`; any other body — and a player —
answers why it has no portrait), picks the pen (D10), finds the kind's plate (D11),
files each draft `pending` at `/platform/illustrations/<id>` and schedules the
job. The job composes the prompt (`ImageRecipe.compose`, the one composer),
calls `ImageClient.generate`, re-draws a refused `after` name once from the
pen's words (`derived`), files the result and tells the commissioner.
`illustrate approve` appends a hanging (and records an authoring event — G9);
a shipped image hung again gets the engine's copy of its record, beside the
pack's. A draft still drawing ten minutes on reads as lost to a restart.

**Real or placeholder** is decided once, at backend start
(`ImageClient.configure`): real only with `IMAGE_PROVIDER_KEY` **and**
`MEDIA_BUCKET_URL` + `MEDIA_AWS_REGION` + `MEDIA_AWS_ACCESS_KEY_ID` +
`MEDIA_AWS_SECRET_ACCESS_KEY`; the key is kept in a `#` slot and deleted from
`process.env`. Every other box draws **placeholder** drafts — key
`local/<id>.svg`, no bytes, cost $0, served as a labeled stand-in by
`GET /media/local/<id>.svg` — and `IMAGE_PLACEHOLDER_REFUSES` (`|`-separated
names) makes the placeholder refuse a name, the drive's staging. Both secrets
are `/ops` pens (`/ops/media/bucket`, `/ops/media/provider-key`).

## Char-gen integration

The race picker shows a species portrait + a structured **dossier**. Both
are *presentation derived from the species model*, so they live in
`SpeciesApi.buildDossier(species, path)` (`api/species.ts`), not the
controller. `EmbodyController` pre-warms a per-species card (`{ dossier,
illustration }`) — the dossier from `SpeciesApi`, the illustration from
`species.getIllustration()` — and surfaces it on `CharGenOption`. See
[char-gen.md](./char-gen.md).

## Deferred

- **Recognition / disguise gating.** An illustration is viewer-perceived
  presentation and should eventually ride recognition's
  `getPresentation()` (a hooded figure shouldn't flash their portrait).
  v1 ships it as a flat projected field — safe, because v1 content (rooms,
  species-*kind* portraits) doesn't disguise. Retrofit when recognition
  lands and per-instance NPC portraits exist. See
  [recognition slate](../slates/engine/recognition-slate.md).
- **Cohesion post-process** — a shared palette LUT + paper-grain pass over
  every generated image. Trigger: only if generated cohesion visibly
  drifts at library scale.
- **Staleness audit** — a tool that recomputes a content item's
  subject facts (`illustrationSubject()`) against an image's recipe and flags drift.
- **External embeds** — Twitch / third-party video as `Embed` reference
  value-types + an embeddable mixin (the second flavor above).
- **CloudFront + custom domain.**
- **Commissioning beyond the seat, with quotas** — `commission`'s one seat
  check becomes `AccessApi.can(actor, 'illustrate', path)` (publication-slate).
- **A player's own portrait** — `Avatar.illustrationSubject()` answers
  otherwise today; the char-gen design decides it.
- **Shipping a prod image in a pack** — an export of a filed `illustration`
  document to a pack path. ⚠ The installer refuses a pack file at a path a
  filed record holds, so the export takes a pack path of its own and the
  filed one is removed at that deploy (images D18; publication-slate).
- **Chips beyond creatures** — `labelOf`'s *shown as* walk covers `extends:`;
  the client's chip does not.
- **Sensed individual marks** — when recognition gives individuals marks a
  sense reads, the portrait's `illustrationMarks` derive from them instead
  of being authored beside them (recognition-slate).

## History

- **Images in the engine (2026-12-18, !903)** — the offline `illustrate.ts`
  tool, `MediaAsset`/`media_assets` and the `illustration:` row key were
  retired. An image is an `illustration` document (the latest hanging on a
  node is what shows), pens are `illustration-pen` rows, and the PM's seat
  commissions and approves in the game (`IllustrationApi`). At review the
  build's `PortrayedMixin` folded away (the marks are `Visible`'s, the
  named-individual rule `Creature`'s); the commissioner became a caption
  (attribution is the authorship ledger's); and nothing retired is kept
  (the watercolor pen and its sets deleted). See the MR for the drive.

- **Client surface (2026-10-31)** — `illustrationShape` (declared, with
  a branch default) and a client that letterboxes to that shape instead
  of cropping. See `docs/plans/client-surface-plan.md` (D10, B27) until
  it is retired at the sweep.
