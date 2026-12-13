# The label — every image's provenance, shown (2026-12-12)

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

## Altitude

Every image carries a label with a grade, and the recipe is published — **invariant**. The four grade words — **grain**. The
pairing and the statement — **title**, the commissioner's.

## The alpha's work

1. **The build** — the label shown (tooltip and card), `MediaAsset`'s new fields, the CMS commission form, labels written for
   the archived and current images.
2. **The images** — done in the design session with the owner: the 16 species first (each species' look and its pen,
   reviewed one by one), then the lounge and the bar, Market Street, Saxonberg, the NPCs, and every kind of thing.
