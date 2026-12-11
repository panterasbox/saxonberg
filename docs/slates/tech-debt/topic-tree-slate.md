# Topic tree slate — narrowing the catch-all subjects

> **Status: PROPOSED** — opened 2026-12-11 from the GitLab issue triage (ideas live in slates; issues are for
> defects only). See [topics.md](../../subsystems/topics.md).


## From GitLab #85 — Topics: `act.deed` is a catch-all (310 emit sites); narrow the subject tree (moved 2026-12-11)

> Filed 2026-10-17; moved here when issues became defects only. The issue text, as filed:

## What happens
`act.deed` carries nearly every action in the game: forging, brewing, buying, milking, felling, treating. It is emitted at **310 sites across 202 files**, in every trade pack. The tree is 7 roots and 31 leaves, at most two levels deep. `sense.survey` is the same kind of catch-all for every looking verb, whatever the channel.

## Why narrowing is consistent with topics.md
The 89 → 29 collapse took **facets** out of paths (who / whom / how loud). It never ruled out **subject** depth. The governing rule is *the tree carries subject matter*, and forging vs brewing is subject matter. Hierarchy makes depth free for coarse filters: muting `act` still catches `act.craft.smithing.forge`.

**The test for a segment:** it is subject matter, and someone would plausibly want to watch or mute it on its own. It is never a facet (topics.md's test) and never an **instance** (a channel, a player, a room are addresses).

## Shape
- `act.craft.<trade>.<step>` · `act.commerce` (buy/sell/order/pay) · `act.labor` (shifts, hiring) · `act.care` (treat, bandage) · `act.husbandry` (milk, shear, feed) · `act.move.walk / ride / sail / swim / teleport`
- `sense.survey.sight / hearing / smell / touch / taste` (the modality is the subject here); `sense.reading.<channel>`
- `self.body.hunger / thirst / warmth / wound / exertion` ("You're shivering" → `self.body.warmth`)
- Packs own their subtrees under the core roots (trade-brewing adds `act.craft.brewing.*`). The roots stay closed.

## What makes it affordable
- **Family inheritance (tier 2)**: a new leaf inherits its parent's facets and prose, so authoring one is a key and a label unless its attention shape differs.
- **The totality gate** still requires every emitted key to be authored, so a typo can't become a topic.
- Idea: a **command view declares its topic** (`topic: act.craft.brewing.mash`), authored beside the verb rather than buried in controller code.

## How: census, then ratchet (lint-family.md)
Add a census of `act.deed` emit sites, gate today's count (310) as the **ceiling** (it may fall, never rise), then sweep trade by trade. Each trade pack's sweep can ride that trade's next build.

## Side note
`senses.md` still lists `sense.survey.smell / listen / feel / taste` as the single-sense verbs' topics, but they were folded into `sense.survey`. This sweep would make the doc true again.

---
_Found in the 2026-10-17 live usability pass on mud.panterasbox.com._
