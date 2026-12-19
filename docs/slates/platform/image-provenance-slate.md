# The label — every image's provenance, shown (2026-12-12)

> **Maturity:** designed · 2026-12-17 — requirements: [images-requirements](../../requirements/images-requirements.md)
> **Status:** DECIDED in shape — the owner, 2026-12-12: *"this is great and I absolutely want this shit for alpha"*.
> Supersedes the *one house style* in [media.md](../../subsystems/media.md) § Generation (2026-12-11). Built for the alpha —
> [go-live-slate](./go-live-slate.md) § *The build queue*.

## Why

The owner: *"art has value to people because it has a narrative, a history, a context in which it can be interpreted. we still
have all these things. we just don't have live artists, we have LLMs. so what we need to do is give people the illustrations it
produces, but also give all the assets their story, their history … we can create our own vocabulary for describing these
assets and make everyone that uses our CMS speak it. I think maybe this would give people back some of the essentialism they
feel genAI assets lack."*

And where it stands: *"it's going to immediately answer the question of where we stand on AI … because I don't want to be
talking about genAI at all. I want to be talking about the Compact and the simulation, and LLMs driving the CLI if we talk
about anything AI."* — the label states the position once, plainly, on every image, so nobody needs to have the conversation.

The owner's frame (the same session): the LLM made **authors** the palette — a consumer now wields the original author's pen.
*"we can make a thomas kinkade orc portrait … the player will know what we're doing … they have to know we know they know that,
and we're leaning into it to create something new — a synthesis that previously could not have existed … the trick is to use
these tools to say something new about life, liberty, and the pursuit of happiness … the Compact can take these images and
throw them out the minute they assemble and that's fine, that's the system working. but before then I want them to see what I
see."*

## 1. A pen per subject, chosen for a reason

- **The pairing is the work** — a subject from our world rendered by a pen that never knew it existed (a cottage painter's orc,
  a woodblock master's courthouse, Turner's Tidewater). A good pairing is an argument about its subject: the Compact's
  courthouse by Daumier, who drew lawyers and judges as grotesques all his life.
- **A setting may have a default pen**, so hundreds of images do not each need a decision; the commissioner overrides wherever
  the pairing matters.
- **The pen is the commissioner's choice** — the power of the pen, applied to look. At alpha, the owner's.

## 2. The attribution grades

The auction houses' centuries-old scale (*by · attributed to · workshop of · circle of · manner of · after*), adapted to a
world where the hand is always a model:

| grade | means | the label reads |
|---|---|---|
| **after** | the author was named in the prompt | *after Thomas Kinkade* |
| **derived** | the author's style was described, not named (the provider refused the name, or the commissioner chose to describe) | *Thomas Kinkade (derived)* |
| **school of** | a movement or tradition, no single author | *school of Art Deco* · *school of ukiyo-e* |
| **original** | no author named or described — the model's own | *original* |

A grade is a fact about how the image was made, never a judgment of it.

## 3. The label — every asset's wall text

1. **Title** — the subject (*Orc*, *Dave's Bar*).
2. **Attribution** — grade and author.
3. **Medium** — the machine, plainly (*gpt-image-2.6, 2026*).
4. **Commissioned by** — whoever held the pen (at alpha, the owner's Compact character).
5. **Statement** — why this pairing, a sentence or two from the commissioner: the context the viewer orients by.
6. **The recipe** — the prompt, published; the world shows its work.
7. **History** — what it replaced, the drafts that lost, when it went up; and later, if it comes to that, *retired by act of
   the floor*. The history never ends.
8. **Exhibited at** — every place and card it hangs on.

**Where players see it** — an illustration opens its label (tooltip and card). Out of the fiction, like a receipt.
**Where it lives** — `MediaAsset` already records the prompt, the model and a style version, read today only by authoring
tooling; it is **promoted to shown**, and gains the attribution, the commissioner, the statement and the history.

## 4. What stays shared

- ⭐ **The subject's truth.** Every image renders **the model**: the species' description, body plan and senses; the room's
  description and contents. The pen varies; the facts do not. (The generation is already model-driven — media.md.)
- **The format and framing:** one storybook plate beside text; a place with no people and no legible lettering; a portrait of
  one adult, full length.
- **Safe for work.**
- **The palette is no longer shared** — it belongs to the pen. (The interface's colors remain a suggestion, never a rule.)

## 5. The CMS speaks it

Commissioning an image in the CMS **is** filling in the label: the subject (its prompt composed from the model's facts), a
grade and an author, and the statement. **No image enters the game without saying where its pen came from and why.**

## 6. Consequences

- **The commissioner is an author.** A commissioned image is authored content like a room — it earns labor draw through the same
  record ([labor-standing-slate](../society/labor-standing-slate.md) § 9c), the label its receipt.
- **The old images get labels too.** The archived watercolors: *school of children's storybook watercolor, June 2026, retired
  2026-12-11*. The 2026-12-11 alpha set: *school of Art Deco* (engraving for places, poster for portraits). Their history is part
  of the collection.
- **The provider refuses some names** (living artists; some recently dead with active estates — de Chirico was refused for the
  samples). Then the prompt describes and the grade is **derived** — the label carries the legibility the prompt cannot.

## 7. The species portraits — the recipe (2026-12-12) **[DECIDED — the owner: *"this is actually perfect"*]**

Worked out with the owner in rounds (the human first, then the set). Label: **school of Art Deco** (poster), commissioned by the
owner's Compact character.

- **The constant thread** — every figure a **young adult just come of age** (everyone enters at the same age — maturity),
  full length, three-quarter; **jeans and 1960s-era sneakers** — *"the uniform of the state should be the clothes of the
  everyman"*: the Compact is every citizen, not an elite — **except where the body says otherwise** (the satyr's hooves in
  cut-off denim shorts; the halfling barefoot).
- ⭐ **Everything else varies, deliberately** — the owner: *"I wanna mix it up … these are all elements you can play around
  with."* Per species: **the top** (the species' own look), **the denim shade**, **the sneaker style and color** (same era),
  **the backdrop** (civic steps, a plaza, a canal bridge, a vineyard, a mine mouth — not every one has steps, water or
  zeppelins), and **the epoch** of the city behind them — Muscle, Draft, Wheel, Engine, Electric, Signal, Future, with magic as
  an extra touch on the most magical.
- **The kept elements the owner named:** the civic grandeur that reads as campus and capitol at once (the Palace of Fine Arts
  touch), the fantastical sky (the zeppelins), the shine.
- ⭐ **Figure and ground** — every figure gets a crisp dark contour, a cool rim light, and a backdrop pushed back by haze: on the
  bright ones the body blended into the scenery. **Full bleed** — no border or frame.
- **The human** — a faded chambray work shirt, very dark indigo raw denim, navy high-tops; broad steps up to brass doors, a
  rotunda by a lagoon, zeppelins (Engine).
- The per-species choices (the matrix) and every prompt are the generation record of the set — each image's **recipe** on its
  label.

⚠ **Body truth the portraits exposed** — six species have no size in their rows (kobold, ogre, troll, satyr, ghoul,
sensitive inherit the human's 1.75 m / 70 kg) and were prompted from their descriptions instead; the model added tails the
dragonborn and kobold rows never mention. Both belong to the species review (sizes; the missing anatomy — tails, scales,
hooves, horns; hearing, touch and taste; a body's own smell).

## 8. Places and things — the alpha's choices (2026-12-12) **[DECIDED — the owner]**

- **The bar is dim** — the owner: *"bars have the lights dimmed usually in my experience"*. The live bar is now the dim pass
  (most of the room in shadow, light in warm pools from beneath the slab, the backlit bottles and the neon); the evenly lit
  one is archived. **The lounge keeps its current image** — warm and well lit, the cushioned floor (the owner preferred it to a
  new pass). Both: *school of Art Deco* (engraving).
- ⭐ **Things — after the Encyclopédie.** The owner: *"probably the plate is the best. we can't have the busy background for
  things, and the 50s was very specific."* A thing is drawn **as a specimen**: precise copperplate line and hatching, the object
  whole on a plain paper ground, delicately hand-tinted — the 18th-century encyclopedia plate (*after the Encyclopédie* —
  long public domain, so named in the prompt). It suits the pedagogy: a thing you can study. The Deco advertisement and the
  1950s catalog were the other two pens tried. A kind of thing may still take another pen for a reason; this is the default.
- **Waiting:** the NPCs (the owner has not fully formed them), and Market Street and Saxonberg (after build-4's rooms merge
  and the owner reviews them).

## 9. ⭐⭐⭐ The kind and the individual — the image genealogy (2026-12-13) **[DECIDED — the owner: *"yeah let's get this written down"*]**

✅ **The data half is built** (species build, !889, 2026-12): `MediaAsset.depicts` · `recipe` (`ImageRecipe`, resolved
parent-first, never flattened) · `recipeParent`; the projection `{ key, depicts }`; no species fallback — a creature with no
picture of its own shows a chip to the nearest rung with a wiki page; the fourteen species plates backfilled. See
[media.md](../../subsystems/media.md). **Still open here:** prompt composition from a recipe, the pen rows, individuals'
portraits drawn from their species plate, commissioning (go-live #5).

Raised by Dave's lambret: the owner wants **two portraits** — one for the species (*not* Deco) and one for **Pilot** himself (Deco,
since he comes with the bar's pack) — *"but we need the portraitures to stay consistent so the species and Pilot match. this
applies to pretty much all NPCs in the game."* Tested: Pilot painted in Deco **from the Audubon species plate as a reference image**
comes out the same animal in another hand (the comparison is in the private lambret artifact).

### The two portraits

1. **The kind's portrait belongs to the species**, in the species' own pen — for animals and beasts a field-guide plate (the
   lambret: *after Audubon*); for peoples, the char-gen poster set (§ 7).
2. **An individual's portrait belongs to its home** — the pen of the pack or place it comes with (Pilot: the bar, Deco).
3. ⭐ **The kind's portrait is the reference for every individual of that kind** — each is generated *from* its species plate;
   that is how consistency survives a change of pen.
4. **Distinguishing marks are data on the individual's row** (age, a notched ear, a scar, clothes) — the prompt composes the
   species' body + those marks + the home's pen.
5. **An individual's first approved portrait becomes its own reference** — later portraits (another pose, a season, a regeneration)
   are drawn from it.
6. **The label records the chain** — *school of Art Deco, from the lambret species plate (after Audubon).*
7. **Who gets one:** **Cast** (named individuals — Dave, Pilot, the bartenders) get their own; **Extras** (role-fillers — *a porter*)
   do not: a role is not a person you would recognize.

### ⭐ Every image depicts exactly one node, and the client says which

The owner: *"you look at the porter and you see no picture, but you can see that it's a troll. so then you can click on troll and
that takes you to the card for the species, which shows the portrait. so you know exactly what you're seeing is an abstraction, and
you know which things have their own images and which don't … we want that to be the pattern … because we're building the game to
let players be makers, we want them to be fluent in this language and the GUI will help teach."*

- An illustration is **of** one node — the row or instance whose `illustration` holds it: its **depicts** path.
- **A thing with its own image shows it. A thing without one shows no picture** — a chip naming the **nearest ancestor that has
  one** (the porter's card: no image, a **troll** chip → the troll card and its portrait).
- **⛔ An inherited image is never presented as the thing's own** — whether it comes by species, by kind, or by `extends:`
  (template inheritance). The player always knows which things have their own picture and which show an abstraction — and learns
  the template tree by it (*the machine is a teaching surface* — lens 1).
- The projection to the client carries **`{ key, depicts }`**, never the key alone.

### ⭐ Each image carries the recipe that made it — and recipes inherit like rows

The label's recipe (§ 3.6) becomes **structured data on the asset's `MediaAsset` record**, not a prompt string:

| part | from |
|---|---|
| **subject facts** | derived from the model — description, body, size, senses |
| **marks** | the individual's own row data |
| **pen** | a **pen row** — the style, the grade and author, the framing and content rules (style and model in data — #287) |
| **references** | parent asset keys — the kind's portrait; the individual's first approved one |
| **model · size · quality** | the generation settings |

⭐ **A recipe `extends` its parent's recipe as a row extends its parent** — resolved at read, never flattened, stating only what is
its own. Pilot's extends the lambret plate's (overrides the pen, adds his marks and the bar, names the plate as reference); a later
portrait of Pilot extends Pilot's. The owner: *"attach to each illustration the payload that generates its illustration so that can
be inherited by the image generator for subclasses later (which then need to store their own payload for its descendants)."*

### Why the models stay consistent

- **The prompt is composed, never free-written** — code builds it from the recipe chain, so every generator (the CMS, the offline
  tool, an agent) composes it identically.
- **The only free text is the people's** — the commissioner's statement and the marks (data on the row).
- **Reference images carry the look** down the chain. Same recipe → same subject, same pen, same references; an LLM never authors
  the description, so it cannot drift. The owner: *"the Standard Model needs to allow for all of this in a way that the LLMs stay
  consistent."*

**Standard Model surface:** the illustration field; `MediaAsset` (depicts, the recipe and its parent, the label); the projection's
`depicts`; pens as rows.

**Altitude:** an image depicts one node; an inherited image is never shown as the thing's own; a recipe inherits and records its
chain — **invariant**. Which pens exist — **grain**. The marks and the statement — **title**.

## 10. The pipeline's architecture, and its governance (2026-12-13) — ✅ answered in § 11

The owner: *"at some point we need to talk about the image generation pipeline. I honestly have no idea how any of it works — I
just prompt you and then you serve the image. We actually need to have some discussion of architecture as it applies to governance
… I assume all these image generation scripts are just floating off somewhere and there's no parcel or committee or anything
accountable for them. that's fine for dev but long term this stuff needs to be governed like anything else."*

**What is true today, said plainly:**
- The repo's pipeline (`packages/server/src/tools/illustrate.ts`) is **broken** — it names a retired model — and has not made any
  current image.
- **Every image since 2026-12-11 was made by ad-hoc Python scripts in a design session's scratch directory**, calling the OpenAI
  image API with the key from `packages/server/.env`, uploading with the `aws` CLI to the public bucket. The scripts and the recipes
  of the shipped sets were preserved to `recipes/2026-12-13/` in the media bucket (the scratch directory is deleted with the
  session).
- **Nothing governs it:** no parcel holds the bucket or the pens, no office commissions, no record beyond the scripts, and the spend
  is the founder's card. Fine for development; **not** the destination.

**To design (its own conversation):** where generation lives (the CMS commission form — § 5; the offline tool; an agent); who may
commission and at whose cost (the commissioner pays — the credit-pool quota media.md defers); **who holds the pen over the pens**
(the pen catalogue as rows under a title — a committee, an office, or each locality's own); the provider key's custody (an executive
office's, like the archive's shares); and the bucket as governed property (who may write a live key — today anyone with the AWS
credentials).

## 11. ⭐⭐ Images in the engine — the pipeline moves in-house (2026-12-13) **[DECIDED — the owner]**

The owner: *"ideally the image generation itself would be happening in the engine at runtime through Api statics like anything
else. then everything is available to the kernel. it means we have to generate these images through a running gameserver … the
good thing is we're gonna build an MCP and we're gonna have a stable prod instance soon to use for routine things."*

### Where each piece goes — on precedents that ship

Outbound clients already live in `backend/` (`TwitchClient`, `KickClient`, `YoutubeClient`); the archive's S3 writes go through
`backend/ArchiveStore.ts` with write-only credentials of its own, behind `ArchiveApi` ([archive.md](../../subsystems/archive.md));
`MediaAsset` exists.

| piece | home | does |
|---|---|---|
| **`IllustrationApi`** (`api/illustration.ts`) | the gated forwarding shell | `commission(subject, { pen, statement })` · `approve(asset)` · `recipeOf(key)` · `labelOf(key)` · `shownFor(thing)` → `{ key, depicts }` (its own image, or the nearest ancestor's) |
| **`IllustrationLogic`** (`platform/idea/api/`) | the logic singleton | walks the recipe chain, composes the prompt, runs the job, writes the record |
| **the subject's facts** | ⭐ a method on the thing (an overridable hook on `Visible` hosts) | a place answers with its description and contents, a species with its body, a Cast NPC with its marks — a read that belongs to one object lives on it, and an author can extend it |
| **`MediaAsset`** | `lib/media/` (ships) | gains depicts, the recipe and its parent, the label, the status, the cost |
| **pens** | rows — a `pen` document kind | the style, the grade and author, the framing and content rules, the model |
| **`backend/ImageClient.ts`** | a backend client | the provider call; ⭐ **the provider key lives in backend config (SSM)**, out of reach of the mudlib and `eval` |
| **`backend/MediaStore.ts`** | the archive's pattern | writes the bucket with media-only credentials |

⭐ **No exception needed** (2026-12-17): a logic singleton may import `backend/` (CLAUDE.md § Go Through the API Layer — only `api/**`
and `platform/idea/api/**` import outside `src/mud/`), exactly as `ArchiveLogic` imports `ArchiveStore` and `KeyShares`. The key stays
in the backend client.

### The lifecycle — a job with a record, never blocking an act

Generation takes 30–120 s. **commissioned → generated (a draft) → approved → live.** Drafts go to **draft keys**; **only approval
writes a live key** — the review loop done by hand in the design sessions, made a rule. **Only the prod instance** (the box that
follows master) writes live keys; a dev box or a sandbox makes drafts.

### Surfaces — one Api, so everything is the kernel's

An out-of-fiction verb (like `standing`); the CMS commission form (which **is** the label form — § 5); ⭐ **the MCP tool**, so the
owner or an agent commissions routine images against the prod instance.

### ⭐ Who pays, who commissions — the owner's rulings

- **Who pays: the state.** The owner: *"right now I'd like this just to be a budget line item like our Claude subscription and
  AWS costs. so who pays is the state basically, through me as their agent."* Image generation is **an operating expense of the
  polity**, one budget line, paid by the Prime Minister as the state's agent; **each asset's cost is on its record**, so the line
  is auditable.
- **Who commissions: the Prime Minister alone, until beta.** The owner: *"I don't want anyone but me running image generation yet —
  that's not till beta when we allow content submissions."* At alpha `commission` is gated to **the PM's seat**; at beta it widens
  to **the pen** — `AccessApi.can(giver, 'illustrate', the subject's path)`, an image of what you hold title to — when content
  submissions open ([publication-slate](./publication-slate.md)). Who pays then (a quota of generation credits the polity grants;
  the commissioner) is beta's question.
- **Who approves:** the commissioner (at alpha, the PM); the moderation tools cover anything that breaks the content rules.

### What it replaces

The scratch scripts, the broken `illustrate.ts`, the `aws` CLI uploads. § 10's custody of the key, who may write a live key, and the
record are answered here; **the pen over the pens** (who may add a pen row) is the PM's at alpha with everything else, and is
beta's to widen.

## 12. ⭐⭐ The CMS face — the illustration card and the set (2026-12-13) **[DECIDED — the owner: *"sure we can do that"*]**

The owner: *"I'll need to use the CMS to actually preview the images now, not whatever you've been using to show them to me."* The
design sessions reviewed images on hand-built pages; the CMS shows none today (*inline preview* is on [cms-slate](./cms-slate.md)'s
left list). **What the hand-built review needed is the requirement:** variant grids (one subject, several pens or backdrops); before
and after (a rerun beside the live image); **the set** (a family at once, each one's choices captioned — consistency is judged
across it); in context (the image where it will be shown); the label; approve, with the replaced image archived; the lineage (the
kind beside its individuals).

In the CMS's card model (`cms`, `git`, `studio` are cards, each opened by its own verb — [cms.md](../../subsystems/cms.md)):

1. **`illustrate <thing>` opens the illustration card** for one subject: the current image (or the chip to the ancestor whose image
   it shows); its label; its **drafts as a variant grid**, before and after beside the live one; the commission form (pen,
   statement, marks); **approve**.
2. **`illustrate --set <path>` opens a set** — every image under a path as a captioned grid (all species, all the bar's things):
   where consistency is judged and reruns are queued.
3. **In context** — the card previews a draft in its slot (a portrait in the char-gen picker, a room on its Where card) before it
   goes live.
4. **The lineage** — a strip along the card: kind ▸ individual ▸ later portraits.
5. **Pens and marks are row data**, edited in the Studio's schema form; the card reads them.

**The alpha CMS, the owner's scope:** *"all I really need out of the CMS is a way to browse the trees and a text editor, plus now
this image stuff. all the different wizards and object creators and stuff can wait till beta."* The explorer and Monaco ship; the
illustration card and the set are 5a's; the per-type editors, the object creators and the wizards are **beta** (cms-slate). Until 5a
ships, review stays on hand-built pages — a stand-in, not the tool.

## 13. ⭐ Plain by default; every style is content (2026-12-17) **[DECIDED — the owner]**

The owner: *"I'd rather have really really vanilla defaults … and then ship the bar/lounge with the art deco styles … market
street and eternal city are supposed to stay, not non-descript but just very plainly stated and should have illustrations to
match. and saxonberg needs its own style to match its architecture."*

- **The engine's default pen is plain** — *original*: a clear, naturalistic illustration, even daylight, true colors, no
  stylization. Supersedes § 1's sense of a house default.
- **Packs choose**: the lounge and Dave's Bar → the two Deco pens; **Saxonberg → Beaux-Arts rendering** (the ink-and-wash
  presentation drawings the Capitol and the Mall were designed in); Market Street and the Eternal City → the plain pen.
- **The kinds keep their pens, as content** (owner: *"keep them, as content"*): the Deco portrait set for the peoples,
  Audubon for animal species, the Encyclopédie for things.

## Altitude

Every image carries a label with a grade, and the recipe is published — **invariant**. The four grade words — **grain**. The
pairing and the statement — **title**, the commissioner's.

## The alpha's work

1. **The build** — the label shown (tooltip and card), `MediaAsset`'s new fields, the CMS commission form, labels written for
   the archived and current images.
2. **The images** — done in the design session with the owner: the 16 species first (each species' look and its pen,
   reviewed one by one), then the lounge and the bar, Market Street, Saxonberg, the NPCs, and every kind of thing.
