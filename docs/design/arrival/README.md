# Arrival — character select, character creation, lineage, in-world chrome

Design pass of 2026-12-12, aimed at the alpha. The working canvas is the
Claude artifact *Login, character creation and global nav*; these files are
its boards, saved so the build has a fixed reference. The front page is not
here — its design is settled ([../front-page/](../front-page/)) and only
needs building.

⭐ **Built to be implementable before alpha.** Every board shows only what
the client and server can already do, plus the few additions named below.
A value in `[brackets]` is a placeholder for data the screen reads from the
server, or for content (images, species text) being regenerated.

Each board has a **Tweaks** switch for its states — `live` (the show is on
air), `firstCharacter`, `lineage`, `speciesRandom`, `console`.

## The boards

| File | Screen | Phase |
|---|---|---|
| [character-select.dc.html](./character-select.dc.html) | the returning member's roster | `character-select` |
| [character-creation.dc.html](./character-creation.dc.html) | one screen: species, name, sex, pronouns | `char-gen` |
| [lineage.dc.html](./lineage.dc.html) | your family — only if lineage is built for alpha | `char-gen` |
| [in-world-chrome.dc.html](./in-world-chrome.dc.html) | top bar, rail, watch mode | `in-world` |

## Decisions

### Membership, not enrollment

- **"Articles of Enrolment" is retired.** Nobody enrolls — there is no
  university at launch. A player joins **the Compact** as a **member**
  (the constitution's word, Art. I; `CitizenMixin` keeps its name).
- What the screen may say is only what is true today: **one voice in every
  debate from day one** (Art. II §3); **a vote that grows with what you do**
  in Make, Fund and Play, starting at nothing, never bought or transferred
  (Art. II); **the jury with time** (account tenure, `court.juryTenure`);
  **one membership per person, kept unless due process removes it**
  (Art. I). There is no enfranchisement threshold — the franchise is
  explicitly open in the Compact (Art. I, "on terms the law sets").
- **Membership is the account's**, and it speaks through one character —
  the **Compact character** (`User.compactPlayerId`, governance.md). The
  first character an account makes is that character, so creation says
  so once; a later character gets one line naming who still casts the vote.
- Character creation carries one line on this, not a panel — *"just get
  them in the game."*

### Character creation is one screen

- **Species, name, sex, pronouns**, in any order, then *Step into
  Saxonberg*. Classes and stats are not a thing; the species dossier is the
  one piece of reading.
- **All ten playable species** from `mud/config/char-gen.yaml`, plus
  **Random**. **Sex** offers Random too. A random roll is shown the moment
  it is made (*Rolled at random: Gnome · roll again*) so the player sees
  what they got before entering.
- **The species panel**: navy like every other panel, the illustration
  alone on a **paper mount** (the theme's `paper` tokens exist for exactly
  that — an author's illustration). Below it the dossier the server already
  builds (`SpeciesLogic.buildDossier`): binomial, description, the
  classification ladder, Biology, Anatomy, and Composition with its
  spoiler rows collapsed. Two other directions (a full field-guide plate,
  a brass ledger) were considered on the canvas and not taken.
- ⚠ `char-gen.yaml`'s human description still says *"the striving
  majority of the **campus**"* — university copy; every description wants
  a pass with the image regeneration.

### The console is the real one

The "console" on character creation **and** character select is not a new
widget. It is what `CharGenStage` already mounts:

- **`Terminal`** in a `TerminalStrip` — the server's frames, output only,
  under the *What you are typing* header;
- **`StatusBar`** — the command preview on hover;
- **`CommandBar`** — the full-width input at the foot of the screen.

Character select mounts none of the three today; giving it the console is
wiring (`App.tsx` passes it the frames and handlers it already passes
`CharGenStage`), not a component.

### The stream

Every pre-world screen leaves a place for the one `StreamPlayer`'s dock
(16:9, ≤ 22rem) — top right on creation, under the roster on select — and it
**vanishes with no gap off air**. When live, creation offers *Enter, keep
watching* (`embody confirm --watch`) and select *Play, keep watching*
(`play <id> --watch`). In the world, **Watch** mode is the stream's home,
as shipped.

**New for alpha:** a **LIVE · Watch the show** button in the top bar
while off the Watch mode — it sends `cockpit mode watch`. Check first that
the front page's live flag survives into the in-world store.

### Character select

- Header: *Member of the Compact*, the account's Make and Fund.
- The Compact character is tagged **VOTES**; on any other, *Play, and vote
  as …* sends `play <id> --compact`.
- *Make another character — same membership, its own standing.*
- Dropped because nothing supplies them: a "member since" date and the
  jury status — the roster payload has neither.

### In-world chrome

The shipped top bar order and pieces (seal · connection chip · account ·
shelf · Views · Settings), the rail of modes as words, Watch mode as it
ships, the status bar and tray. The only addition is the LIVE button above.

### Lineage — only if it is built for alpha

The spec is [lineage-slate § The demo](../../slates/society/lineage-slate.md).
This design adds two things to it:

1. **Three ways in**, chosen at the top:
   - **Surprise me — 0 ⓩ.** Everything rolled; you keep all your money.
     *Roll everything again* costs 5 ⓩ so random is not a free shuffle.
   - **Pick your parents — 10 ⓩ**, marked *what most people pick*. Three
     fathers and three mothers, one pin per side, one free redraw per side.
   - **Full control — pay as you go.** The model below.
2. **Two levels of pinning** in full control: a **standing father** and a
   **standing mother** built only of pins (trait poles, one workplace);
   *Draw 3* gives three cards that each carry the standing parent's pins
   plus random cells; pick one per side; then **you are rolled** from the
   pair, and *Roll again from these two* (a sibling) costs 3 ⓩ.

Rules carried from the slate: names and people are never pinnable; the
draw price rises superlinearly with pins (`4 · (1 + pins)^1.5` here);
species belongs to the family (a random species is one pinnable cell above
both sides); the screen tells the story and never lists what was seeded.

⚠ **One departure from the slate:** a draw replaces all three cards — the
slate keeps the chosen one. Keeping a parent you like is what pinning is
for.

When lineage is on, the surname moves from creation to the family, and
creation's button becomes *Next: your family*.

## Open

- **The money**: 10 ⓩ for the standard path, 5 ⓩ for a random re-roll, one
  free redraw and one pin per side — placeholders until the budget says
  what the standard path should cost.
- **Random species/sex** needs either a client-side pick that sends the
  normal `embody species <key>`, or `embody species random` on the server
  (keeps the roll on the record).
- **Lineage commands** (`embody fathers draw`, `embody pin mothers
  patient`, `embody family standard`, `embody roll`) are proposed names;
  lineage has no verbs.
- From the slate, still open: declaring a species free or priced; the
  sibling cost and no-odds rule; whether the player chooses among what they
  are drawn to; how a parent's trait stories (tropes) are drawn.
- `court.juryTenure` is unset, so creation says *"members with enough time
  on the record"*, not a number of days.
