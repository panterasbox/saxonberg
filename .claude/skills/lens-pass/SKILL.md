---
name: lens-pass
description: Run the seven design lenses on a design question — at requirements, at a slate, or whenever a topic in a design conversation turns out to be a subsystem other content will sit on (brands, demand, power, capital, a trade). Surveys what ships, reads docs/design-lenses.md fresh, writes the pass in its format, and derives numbered rulings with their altitude. The procedure only — the rubric itself lives in docs/design-lenses.md and is never restated here.
---

# Lens pass

The **rubric is [docs/design-lenses.md](../../../docs/design-lenses.md)** — read it fresh every time, never from memory,
and never copy its lenses into your answer as a checklist. The lenses are deliberately abstract so they apply broadly;
this skill is only **how to run them**.

## When

- At every requirements doc (the `/requirements` skill's step 4) and in a slate.
- ⭐ **Without being asked**, whenever a design topic turns out to be **its own subsystem** — something other content or
  the whole game will sit on — rather than a venue detail. The owner, 2026-11-29: *"we should have been doing this
  earlier … its really its own subsystem."*

## 1. Lead with what ships

Survey the built surface for the topic first: the subsystem docs, the slates that touch it, and the code wherever a
claim matters. Delegate it when it is broad (an Explore agent: *what ships, what is designed, what is a gap, what is
stale*). Say plainly what exists, what is designed but unbuilt, and what is missing — and challenge a delegated report
before relaying it.

## 2. Read the rubric

Read `docs/design-lenses.md` in full: the seven lenses (3a and 3b split), each lens's opening question and its
2026-11-29 addition, the altitudes (invariant · grain · title), and *Running the pass*.

## 3. Write the pass

In the doc's own format — **seven short headings, a couple of sentences each**:

```
### Lens pass
1. Pedagogy — …
2. Expression — …
3a. Immersion — …
3b. Participation — …
4. Values — … (the tropes it plays: cast · venue · beats · the venue's norm · writes — or none)
5. Continuity — …
6. Economy — …
7. Governance — …
```

- **Answer twice** where it differs: the **launch reality** (what happens on day one — light on process) and the
  **long-term design** (recorded for later, never a stopgap).
- **Mark each answer's altitude**: *invariant* (law), *grain* (a default an author may change), or *title* (content).
- **A heading that is hard to fill is the finding** — write the gap down; do not write something that sounds fine.

## 3a. Optionally — the Schell deck, when the owner asks

**Only when asked** (*"check it against Schell"*): after the pass, interrogate the design with the Schell lenses we have
documents for — [docs/lenses/](../../../docs/lenses/README.md), one file per Schell lens, each **indexed by which of our
seven it sharpens**. It is **a box of instruments pointed at the rubric, never the rubric** (the deck's own README).

1. Read `docs/lenses/README.md`, then pick the entries indexed under the lenses this design leans on hardest — a handful,
   not the whole deck.
2. Ask each entry's questions of the design, and report **what holds up and what does not**, briefly, per entry.
3. A Schell finding that changes the design becomes a ruling like any other, **naming our lens it sharpened** (the Schell
   lens is the instrument, ours is the decision).

## 4. Derive the rulings

Turn the pass into **numbered rulings**, each saying **which lens decided it**. Lenses 1 and 2 decide forks: when they
do, **decide it and say so** rather than asking. **Ask the owner only the values questions** (lens 4 — what has no
derivable answer and must be decided anyway).

## 5. Before presenting — the method guards

Check the draft against the lessons that do not belong in the rubric:

- **Kinds before absolutes** — before writing *never*, *always* or *only*, ask whether the category has kinds that behave
  differently (a placement exam and a final exam; a state and a civilian moderator).
- **An example is not a test** — never turn one example the owner gave into a criterion for a whole category.
- **A plainly generic new name usually hides a duplicate** — check what already holds that shape.
- **Every X has exceptions** — list them before claiming a rule covers every agent, row or place.
- **Name a gap in one line; do not invent an answer to fill it.**
- **Players stay players; NPCs decide from who they are** — check any design that has something act for a person.
- **One topic at a time** — reason about each topic the owner listed on its own terms, in order.

## Output

The pass (and, when asked, the Schell findings), then the numbered rulings with their deciding lens, then only the
questions that are the owner's to answer.
Write nothing to disk until the owner rules.
