# Images in the engine — requirements

**Kind:** feature
**Leads from:** kernel (first consumers in this build: the plain pen and the seven content pens, the labels of every image already shown, and
**Pilot**, the bar's lambret, as the first individual drawn from his species plate)

**Scope estimate:** about 6 waves · 16 blocking-drive steps + a browser walk · packs: platform (the plain pen),
saxonberg-lounge (the Deco pens, Pilot), saxonberg (the Beaux-Arts pen), the species and things rows' packs (their pens) · ⚠ one shared mechanism changes: what an illustration
carries to the client (the label line) — every card and tooltip that shows an image reads it.

Go-live build list #5. Images stop being made by scratch scripts in a design session and are made **by the engine**:
commissioned, drafted, approved and hung through the game itself, every one carrying a public **label** that says where
its pen came from and why. The state pays for them as one budget line; the Prime Minister's seat commissions until beta.
Seeded by [image-provenance-slate](../slates/platform/image-provenance-slate.md) §§ 1–12 (designed, the owner's rulings
recorded there).

## What an image is

**An image is authored content, like a room** — made once, kept, shown wherever its subject is shown, and replaced only
by a decision someone signs. It is a **render of the model**: the subject's facts (a species' body, a place's description
and contents) come from the game, never from free text; only the **pen** (how it is drawn) and the commissioner's
**statement** (why that pen) are chosen. A kind's image (a species plate) is the **reference** every individual of that
kind is drawn from, so a lambret looks like a lambret in any hand. Every image has a **label** — its wall text, out of
the fiction like a receipt — and a **history** that never ends. In every epoch it is the same thing: a picture beside
the text, never a mechanic.

## What already exists

- **Showing an image** — any described thing may carry an illustration; the client draws it in its card and tooltip, at
  its declared shape ([media.md](../subsystems/media.md)).
- **What it depicts** — the client is told which node an image belongs to; a thing with no picture of its own shows a
  chip to the nearest ancestor that has one (the species build, !889).
- **The recipe record** — each image's record holds what it depicts, the structured recipe that made it and the parent
  recipe it extends; fourteen species plates are backfilled. Nothing composes a prompt from it yet.
- **Generation** — an offline tool, now broken (it names a retired model); every current image came from scratch
  scripts calling the provider and uploading by hand.
- **The CMS** — cards in the play surface (`cms`, `git`, `studio`); none shows an image.
- **The MCP** — five tools, token scopes `read` · `write:*` · `run`; no image scope.
- **Offices** — the PM's seat is an office row; who holds it is a read.
- **The archive** — the precedent for a backend writer with its own credentials, out of reach of game code.

**Therefore what is genuinely new here is:** pens as rows; composing a prompt from a recipe chain; the commission →
draft → approve lifecycle with its history; the label shown to players; the `illustrate` verb, its CMS card and set,
and its MCP tool; the spend line; and labels for the images already shown.

## Goals

- The PM commissions an image of any subject from the terminal, the CMS or the MCP, and approves a draft to hang it.
- Every image a player sees opens its label: title, attribution, medium, commissioner, statement, recipe, history,
  where it is exhibited.
- An individual is drawn **from its kind's plate**, and its label records the chain.
- A replaced image is never lost — it moves into the subject's history.
- The cost of every image is on its record and the total is a public line.
- Nothing outside the prod box ever writes the public collection; the provider key is never readable by game code.

## Non-goals

- **Commissioning by whoever holds the pen over a subject**, and generation quotas → beta,
  [publication-slate](../slates/platform/publication-slate.md) (the owner: *"that's not till beta"*).
- **Regenerating the alpha's images** (the 16 species, the lounge, the bar, Market Street, Saxonberg, the NPCs, the
  things) → design sessions with the owner, through this tool, after merge.
- **A player's own portrait** → the char-gen design (go-live #3's remainder).
- **Disguise hiding a portrait** → [recognition-slate](../slates/engine/recognition-slate.md).
- **The CMS's per-type editors and wizards** → beta, [cms-slate](../slates/platform/cms-slate.md).
- **A staleness audit** (images whose model drifted) → media.md § Deferred.
- **A git mirror of the collection, CloudFront, a custom domain** → media.md § Deferred.

## Placement

Kernel. A private copy of the game wants images and labels as much as we do; the pens it ships are content any copy
replaces. Pens are rows a pack may add (a pack's places can name their own default pen). A second commissioner, a second
pen or a second species needs no code.

## Collisions

- **Every card and tooltip that shows an image** — it now carries the label line and opens the card.
- **The species plates** — their records already hold recipes; they gain labels and pens. The three renamed plates
  (`longaevus`, `robustus`, `parvus`) still 404 until the bucket objects are copied (deploy, owed by the species build).
- **Pilot** (the bar's lambret, saxonberg-lounge) — the first individual; today he shows the lambret chip.
- **The bar and the lounge** — their live images get labels (the dim bar; the warm lounge).
- ~~**The archived sets** (the storybook watercolors, the 2026-12-11 Deco set) — labelled, retired.~~ **Dropped (owner,
  2026-12-17):** *"I actually just want to delete all that old shit I dont even really care about archiving them."* No
  document, key or history line for either set; the watercolor pen row stays as the transcript has it.
- **The offline tool and the scratch scripts** — retired.

## The surface

### The command sheet

One verb, `illustrate`, category `author` (out of the fiction, beside `cms` and `studio`).

| command | does | who |
|---|---|---|
| `illustrate <thing>` | open the subject's illustration card; the terminal prints its label | anyone |
| `illustrate --set <path>` | open the set: every image under a path, captioned | anyone |
| `illustrate commission <thing> [--pen <pen>] [--count <1–4>] [--statement "<why>"]` | draft new images of the subject | the PM's seat |
| `illustrate approve <thing> <draft>` | hang a draft: it becomes the subject's image | the PM's seat |
| `illustrate pens` | list the pens, each with its grade, author and default subjects | anyone |
| `illustrate spend [--since <date>]` | the image budget line: total, this month, by pen | anyone |

- `--count` defaults to **1**; up to 4 for a variant grid (owner).
- `--pen` defaults to the subject's **default pen** (below).
- `--statement` defaults to the pen's own statement for that kind of subject; given, it replaces it on this image's label.
- `<thing>` is anything you can name: a target in reach, or a path (`/stuff/idea/species/lambret`).
- `<draft>` is the draft's number on that subject (`1`, `2`, …), numbered across all of the subject's commissions.

### How a person gets the verb

Innate, every person: reading labels and sets is public. `commission` and `approve` are the **PM's seat's** — held by the
office, not the character; whoever holds the seat has them. Through the MCP, a token with the **`illustrate`** scope, which
only the PM's seat may issue.

### The transcript

```
> illustrate commission pilot --count 2 --statement "The bar's own animal, in the bar's own hand."
Commissioned 2 drafts of Pilot — school of Art Deco (poster), from the lambret plate (after Audubon). About a minute.

  [a minute later]
Drafts 1 and 2 of Pilot are ready. illustrate pilot to see them.

> illustrate pilot
Pilot — no image of his own yet; shown as: lambret (after John James Audubon).
Drafts:
  1  school of Art Deco · gpt-image-2.6 · 2026-12-20 · $0.19
  2  school of Art Deco · gpt-image-2.6 · 2026-12-20 · $0.19
Recipe: the lambret plate ▸ Pilot — marks: <Pilot's, from his row>; pen: Art Deco (poster); place: Dave's Bar.

> illustrate approve pilot 2
Pilot's image is now draft 2. Draft 1 is kept in his history.

> illustrate pilot
Pilot
  school of Art Deco (poster), from the lambret plate (after John James Audubon)
  Medium: gpt-image-2.6, 2026
  Commissioned by: Bobalu Smallberries, Prime Minister
  "The bar's own animal, in the bar's own hand."
  Recipe: the lambret plate ▸ Pilot — <the composed prompt, in full>
  History: draft 2 hung 2026-12-20 (draft 1 not chosen).
  Exhibited at: Pilot's card; Dave's Bar.

> illustrate approve pilot 1
Pilot's image is now draft 1. Draft 2 is kept in his history.

> illustrate spend
Images — the state's budget line
  This month: $0.57 (3 images)   All time: $0.57
  By pen: Art Deco (poster) $0.57

> illustrate pens
  plain                  original                                    everything, unless its content names a pen
  Art Deco (engraving)   school of Art Deco                          the lounge and Dave's Bar: places
  Art Deco (poster)      school of Art Deco                          the lounge and Dave's Bar: people; the peoples' portraits
  Beaux-Arts             school of Beaux-Arts architectural rendering  Saxonberg
  Audubon                after John James Audubon                    animal species
  the Encyclopédie       after the Encyclopédie                      kinds of things
  storybook watercolor   school of children's storybook watercolor   retired
```

Refusals and empty cases:

```
> illustrate commission the bar                      (not the PM)
Only the Prime Minister commissions images until beta.
> illustrate approve pilot 7
Pilot has no draft 7 (drafts 1–3).
> illustrate commission pilot --count 6
At most 4 drafts at a time.
> illustrate commission pilot --pen kinkade
There is no pen called kinkade. illustrate pens lists them.
> illustrate the porter                               (an Extra; a role has no portrait)
The porter has no image of its own; shown as: troll (school of Art Deco).
> illustrate spend                                    (nothing commissioned)
Images — the state's budget line
  Nothing commissioned yet.
```

A draft the provider refuses outright: *"Draft 2 of Pilot failed: the provider refused it (no charge). illustrate
commission pilot to try again."* — to the commissioner only.

**The rest of the lines** (G5 — drafted for the owner's read, 2026-12-17):

```
  (a draft fails for another reason — to the commissioner)
Draft 2 of Pilot failed: the provider did not answer (no charge). illustrate commission pilot to try again.
Draft 2 of Pilot was lost to a restart (no charge). illustrate commission pilot to try again.

> illustrate pilot                                    (drafts in every state)
Drafts:
  1  school of Art Deco · gpt-image-2.6 · 2026-12-20 · $0.19
  2  failed — the provider did not answer
  3  drawing… (commissioned 14:02)

> illustrate pilot                                    (on a box without the provider key)
  Medium: placeholder — no image is drawn on this box

> illustrate spend --since 2026-12-01                 (dates are YYYY-MM-DD)
Images — the state's budget line, since 2026-12-01
  $0.57 (3 images)
  By pen: Art Deco (poster) $0.57

> illustrate --set /stuff/idea/species                (the card opens; the terminal says)
The set: /stuff/idea/species — 16 subjects, 14 with an image of their own.
  longaevus   school of Art Deco · 2026-12-12
  lambret     after John James Audubon · 2026-12-13
  troll       no image of its own
  …

> illustrate commission the porter
The porter is a role; a role has no portrait of its own. Commission its kind: illustrate commission troll.
> illustrate commission <a player>
A player's own portrait comes with char-gen, not a commission.
> illustrate the barstool                             (no image, and nothing it comes from has one)
The barstool has no image, and nothing it comes from has one.
> illustrate approve pilot 3
Draft 3 of Pilot is still being drawn.
> illustrate approve pilot 2
Draft 2 of Pilot failed; there is nothing to hang.
> illustrate commission the bar --pen watercolor
The storybook watercolor pen is retired. illustrate pens lists the pens in use.

> token issue laptop --scope illustrate               (not the PM)
Only the Prime Minister's seat may issue the illustrate scope.
  (a token without the scope, through the MCP)
This token cannot commission images: it lacks the illustrate scope.
  (token help)
  illustrate — commission and approve images (the Prime Minister's seat only)
```

### What others see

- **The image's tooltip** gains one line under the picture: the attribution and medium (*school of Art Deco ·
  gpt-image-2.6, 2026*). Clicking the image opens its illustration card.
- **Hanging an image** changes what everyone sees of the subject at once; no announcement.
- Drafts, the label, the history and the spend are readable by anyone (`illustrate <thing>`) — the world shows its work.

### Names

`illustrate` · **pen** · **draft** · **commission** · **approve** · **label** · **the set** · the grades **after** ·
**derived** · **school of** · **original** · the pens' names above · *the state's budget line*.

### Defaults and settings

- ⭐ **The engine's default pen is plain** (owner: *"really really vanilla defaults"*): **original** — no author named, a
  plain, clear, naturalistic illustration in even daylight, true colors, no stylization. A copy of the game that ships no
  pens draws everything this way.
- **Packs choose their own pens**, and a subject uses the nearest pen its content names, else the plain one:

  | content | pen | grade |
  |---|---|---|
  | the lounge and Dave's Bar (their places and people, Pilot included) | Art Deco (engraving) for places, Art Deco (poster) for people | school of Art Deco |
  | **Saxonberg** (the capital) | **Beaux-Arts rendering** — the ink-and-wash presentation drawings the Capitol and the Mall were designed in; pale washes, precise line, monumental (owner) | school of Beaux-Arts architectural rendering |
  | Market Street and the Eternal City | the plain pen — *"not non-descript but just very plainly stated"* (owner) | original |
  | the peoples' portraits (char-gen) | Art Deco (poster), the approved set | school of Art Deco |
  | animal species | Audubon | after John James Audubon |
  | kinds of things | the Encyclopédie | after the Encyclopédie |
  | the archived storybook set | storybook watercolor (retired) | school of children's storybook watercolor |

- **Drafts per commission**: 1 (up to 4).
- **A box without the media credentials** (every dev box, every test world) draws **placeholder drafts** — a labelled
  stand-in, no provider call, no spend — and keeps its images to itself. Only the prod box, with the provider key, draws
  real images and writes the public collection (owner).

### Costs and who may

- Each image's provider cost is on its record and its label's line in `spend`; a placeholder costs nothing.
- **Who pays: the state** — one budget line, paid by the PM as the state's agent (owner).
- **Commission and approve: the PM's seat** until beta. Reading anything: everyone.
- **Pens are the PM's** at alpha (adding a pen row is an author's write, in the PM's extent).

### What happens on its own

- A commission runs in the background (30–120 s each) and never blocks an act; the commissioner is told when the drafts
  are ready or failed.
- **A named author the provider refuses** (a living artist, an active estate): the draft is re-drawn from the pen's
  **description** of that style instead, and its grade becomes **derived** (*Thomas Kinkade (derived)*). Recorded on the
  label.
- **An individual's references**: its kind's approved plate always; once it has its own approved image, that too.
  Nothing to choose.

### The law's notes

None. The law pack says nothing of images; commissioning is executive spending, and the spend line makes it auditable.

### The author's surface

- **A pen row**: name, grade, author (or movement), the style described in words (used when the name is refused), the
  framing and content rules, the model and size, its statement per kind of subject, the subjects it is the default for.
- **Marks** — an individual's distinguishing marks are data on its row. ⚠ Pilot has none authored yet — his marks are written with the owner before the walk's real commission.
- **A pack's default pen** for its places and people.

### Who carries it

- **Cast** individuals (named — Dave, Pilot, the bartenders) may have their own image.
- **Extras** (roles — *the porter*) do not: a role is not a person you would recognize; they show their kind's chip.
- **Species, places and kinds of things** have images.
- **Players' own portraits** — not in this build (the char-gen design).

### The examples it ships

| example | the story it tells | lens |
|---|---|---|
| **The plain pen** — the engine's default | a game with no opinions still draws its world, plainly | 2, 5 |
| **Seven content pens** — two Deco (the lounge and bar), Beaux-Arts (Saxonberg), the Deco portrait set, Audubon, the Encyclopédie, the retired watercolor | every pen is a place's or a kind's choice, with a reason; the retired one keeps its history | 4, 2 |
| **Labels for every image shown today** (the 14 species plates, the bar, the lounge) — the archived sets dropped (owner, 12-17) | the label is on everything from the first day | 1, 5 |
| **Pilot, drawn from the lambret plate** (in the walk, with the real provider) | a kind is the reference for its individuals; the label records the chain | 1 |

### The screen

The **illustration card** (`illustrate <thing>`):

```
┌ Pilot ─────────────────────────────────────────────────────────┐
│ [lambret plate] ▸ [Pilot · live]  ▸ (later portraits)    lineage │
│ ┌──────────────┐  school of Art Deco (poster), from the lambret  │
│ │  live image  │  plate (after John James Audubon)               │
│ │              │  gpt-image-2.6, 2026 · Bobalu Smallberries, PM  │
│ └──────────────┘  "The bar's own animal, in the bar's own hand." │
│ Drafts:  [1]  [2 ✓]  [3]        ← before/after beside the live   │
│ In context: [as his card] [in the bar]                           │
│ Recipe ▸ (expands: the chain and the composed prompt)            │
│ History ▸   Exhibited at ▸                                       │
│ ── Commission (PM) ── pen [Art Deco (poster) ▾] count [1] why […]│
│                                        [Commission]  [Approve 2] │
└──────────────────────────────────────────────────────────────────┘
```

The **set** (`illustrate --set /stuff/idea/species`): a grid of every subject under the path, each captioned with its
pen and date, a subject with no image shown as its chip; clicking one opens its card.

## Surface decisions

- **The engine's default is plain; every style is content** (owner) — the lounge and bar ship Deco, Saxonberg ships
  Beaux-Arts to match its architecture, Market Street and the Eternal City are plainly stated in the plain pen, and the
  kinds keep their approved pens (the Deco portrait set, Audubon, the Encyclopédie) as content, not engine defaults.
- **The planner's gaps, ruled** (owner, 2026-12-17 — *"accept all"*): the pen's document kind is `illustration-pen` (the
  player's word stays *pen*); seven content pens, the peoples' portrait pen shipping with the species, not the lounge;
  the approved Audubon lambret ships as content (labelled as made before the engine — no second spend); the drive stages
  a clone of Pilot, and his *Exhibited at* lists only his card until go-live #4 casts him in the bar; the owner reads the
  pens' words before the MR; the label line shows on every image, the click only where a command can run (char-gen and
  character select show the line); *Exhibited at* also names wiki pages and the char-gen picker.
- **Hanging an image is authorship** (owner — *"record it now"*): approving writes an authoring event for the
  commissioner, which the labor record reads when the standing build lands (slate § 6).
- **Images hung on prod are kept on prod** (owner — option 1): they survive content resets and deploys; fresh worlds
  see only what packs ship; the repo gets them when the general content export (the content-packs round trip) lands.
- **Drafts per commission** — 1 by default, `--count` up to 4 (owner).
- **The spend line is public** (owner) — the state's books are readable (lens 7).
- **Off prod, placeholders** (owner) — drives and dev boxes never spend; the walk commissions once for real.
- **Drafts, history and labels are public** — the world shows its work (slate § 3; lens 7).
- **The statement comes from the pen by default**, so hundreds of images do not each need writing; a commission may
  replace it (slate § 1, *a setting may have a default pen*; lens 2).

## Lens pass

1. **Pedagogy** — the label teaches what an image is made of; the chip and the lineage teach the template tree (*you know
   which things have their own picture*). The recipe published is the machine as a teaching surface.
2. **Creative expression** — the ordinary case is one command with every default; the bespoke case is a pen, a statement
   and marks, all data. A pack adds a pen with no code.
3. **Immersion / participation** — the label is out of the fiction, like a receipt, so it never breaks it. Participation
   waits for beta, when the pen widens to whoever holds a subject.
4. **Values** — the position on AI is stated once, plainly, on every image: who drew it, after whom, and why. Grades are
   facts, never judgments.
5. **Continuity** — an image survives a change of pen because the kind is its reference; history never ends.
6. **Economy** — the state pays, one line, every cost on its record. ⚠ Gap: no budget ceiling — the PM is the only
   spender at alpha; a ceiling is beta's, with quotas.
7. **Governance** — commissioning is the PM's seat, on the record, auditable by anyone; the court and the floor can
   retire an image (*retired by act of the floor* — a history line, written by whoever acts).

## The drive

### Blocking drive

All on a box with placeholder drafts. Pace `instant` unless noted.

1. `illustrate pens` lists the plain pen and the seven content pens, each with its grade and what it draws. *player*
2. In Dave's Bar, a new player types `illustrate the bar`: the label — title, *school of Art Deco*, medium, commissioner,
   statement, recipe, history, exhibited at. *player*
3. The same player types `illustrate commission the bar`: *"Only the Prime Minister commissions images until beta."*
   *player*
4. The PM types `illustrate pilot`: no image of his own, shown as the lambret. *player*
5. The PM commissions two drafts of Pilot; a line says so at once; within a minute, *"Drafts 1 and 2 of Pilot are ready."*
   `short` *player*
6. `illustrate pilot` lists both drafts; the recipe shows the chain from the lambret plate, the bar's pen and Pilot's
   marks. *player*
7. A player `look`s at Pilot: still the lambret chip. *player*
8. The PM approves draft 2; the player looks again: Pilot's own image, which depicts Pilot. *player*
9. The PM approves draft 1; `illustrate pilot`'s history has both hangings. *player*
10. Refusals: a draft number that does not exist; `--count 6`; an unknown pen. *player*
11. A pen whose author the provider refuses (staged: the placeholder provider refuses that name): the draft's grade reads
    *derived*. *staged*
12. `illustrate spend` as a player who is not the PM: the totals (placeholders at $0). *player*
13. `illustrate --set /stuff/idea/species`: every species, captioned; the three renamed plates present. *player*
14. `illustrate the porter`: no image of its own; shown as troll. *player*
15. **Restart**: Pilot's image, his drafts, history and label all read back the same. `short` *staged*
16. **The MCP**: the PM issues a token with the `illustrate` scope and commissions through it; a non-PM's request for that
    scope is refused. *player*

**The walk** (browser): the image's tooltip line; clicking opens the card; the drafts grid, before/after, in context, the
lineage strip; commission and approve from the card; the set grid. Then **once with the real provider key**, with the
owner: Pilot drawn from the lambret plate.

### Soak drive

None — nothing here runs on the clock.

## Acceptance criteria

- A player can open the label of any image they see, and every image shown today has one.
- Only the PM's seat commissions or approves; anyone reads labels, drafts, history and spend.
- An approved draft is what everyone sees of the subject, immediately; the image it replaced is in the history.
- Pilot's image is drawn from the lambret plate, and his label says so.
- After a restart, every image, draft and label is as it was.
- No box but prod writes the public collection; the provider key is in no game-readable place.
- The offline tool and the scratch scripts are gone.

## Cross-references

- [image-provenance-slate](../slates/platform/image-provenance-slate.md) — the design (§§ 1–12)
- [media.md](../subsystems/media.md), [cms.md](../subsystems/cms.md), [tooltips.md](../subsystems/tooltips.md),
  [access-tokens.md](../subsystems/access-tokens.md), [archive.md](../subsystems/archive.md) (the backend writer precedent),
  [governance.md](../subsystems/governance.md) (the PM's seat)
- [game-mcp-slate](../slates/platform/game-mcp-slate.md) § 3b (the `illustrate` scope)
