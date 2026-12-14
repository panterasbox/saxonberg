# Media

The engine's model of **non-text renderable content** — the images (and,
later, audio/video/embeds) the client surfaces beyond the MML text stream.
Text rides the messaging/rendering subsystem; *this* covers everything
non-text. The organizing principle: the engine never *renders* this
content — it carries a **reference** to it (and, for content we generate
ourselves, a provenance record); the client does the rendering.

Two flavors, one umbrella:

- **Hosted assets we produce** — generated illustrations, hosted in S3,
  referenced by a bucket-relative key, and tracked (`MediaAsset`).
- **External sources we embed** — Twitch, third-party video, lesson
  media. Carried by provider + id/URL, no provenance. *Not yet built*;
  the subsystem is named for the umbrella so they have a home.

## The reference: `Visible.illustration`

An illustration is a *visual description*, so it lives on
`VisibleMixin` (`lib/description/Visible.ts`) next to
`shortDescription` / `longDescription` — a nullable, key-valued property:

```ts
getIllustration(): string | null
setIllustration(value: string | null): void   // setter invariant: "" → null, strips leading slash
```

The value is a **bucket-relative key** (`location/duncan-hall-lobby.png`),
never a URL. The server stays bucket/CDN-agnostic; the bucket can move
without touching content. `Species` composes `Visible`, so a *kind*
carries its portrait the same way an instance does (the char-gen race
picker reads `species.getIllustration()`).

### ⭐ The declared shape — `illustrationShape`

A picture has a shape, and the client never crops it (client-surface
D10, AC 10). `VisibleMixin` carries `illustrationShape?:
IllustrationShape` — `'wide' | 'tall' | 'square'` (`ILLUSTRATION_SHAPES`
in `@saxonberg/types`), persistent and authorable, validated by its
setter (an unknown shape throws). `getIllustrationShape()` answers the
field, else the **branch default** off the host's own branch predicates:
a place (`isPlace()`) is `wide`, an agent (`isAgent()`) is `tall`,
anything else `square`. No `MediaAsset` change — the generator is not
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
carries the **key**, same as it carries `longDescription` prose.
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
  it; `alt` from `shortDescription`.
- `CharGenStage.tsx` — the race picker's portrait plate is **4:5**,
  `object-fit: contain`, rendering `mediaUrl(option.image)`.

⚠ The pre-segment subject body in `CardBodies.tsx` (`PlaceIllustration`)
still crops a room to a 6.5rem band with `object-fit: cover`. It renders
only for a subject card that carries no segments and is not drilled,
which no shipped path produces — but it is the one place left that
breaks the no-crop rule.

## Provenance: the `MediaAsset` Document

`lib/media/MediaAsset.ts` — a plain `Document` (collection `media_assets`),
**not a Stuff and not on the render path**. The game shows a picture from
the key on the content; this is a parallel record *about* the asset,
joined by the same key. Written by the generation pipeline; read only by
authoring / staleness tooling — the runtime render never touches it.

It earns its place once you need to *manage* the library rather than show
one image: `sourceContentHash` (sha256 of the model-derived prompt) makes
drift detectable when the model an image was rendered from changes;
`styleVersion` lets a style-bible bump sweep "regenerate everything older
than vN"; `prompt` + `model` + `size`/`quality` make a regenerate
deterministic. All fields are scalars (no marshaller wired).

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
- **Provider**: OpenAI image API. ⚠ `gpt-image-1` was retired — the pipeline
  is broken until it names a current model (`gpt-image-2.6-sunburst` made the
  2026-12-11 set). The style strings and the model belong in **data**, not in
  `illustrate.ts` (#287).
  `OPENAI_API_KEY` in `packages/server/.env`.
- **Serving**: S3 bucket `panterasbox-media` (us-west-2, public-read).
  Content stores the key; the client builds the URL.

### The pipeline (offline tooling)

Not part of the server runtime. `packages/server/src/tools/illustrate.ts`
(via `illustrate-preload.js`, which registers the call-security loader
hook first) boots the engine against an isolated scratch DB
(`<db>_media`), resolves a content Stuff, builds the model-derived prompt,
generates, uploads to the content's own key via the `aws` CLI (keeping the
AWS SDK out of the server deps), and upserts the `MediaAsset` record.
`ILLUSTRATE_SKIP_IMAGE=1` does a record-only backfill. `tools/imagegen/`
holds the earlier static (seed-reading) harness. Generated PNGs live only
in S3 — never in git (`tools/imagegen/samples/` is gitignored).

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
  `sourceContentHash` and flags images whose model drifted.
- **External embeds** — Twitch / third-party video as `Embed` reference
  value-types + an embeddable mixin (the second flavor above).
- **CloudFront + custom domain**; **in-CMS on-demand generation + a quota
  system** (per-author credit pool — the only place generation cost needs
  metering; offline generation is one-time and self-controlled).

## History

- **Client surface (2026-10-31)** — `illustrationShape` (declared, with
  a branch default) and a client that letterboxes to that shape instead
  of cropping. See `docs/plans/client-surface-plan.md` (D10, B27) until
  it is retired at the sweep.
