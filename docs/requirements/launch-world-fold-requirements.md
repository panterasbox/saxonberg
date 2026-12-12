# Launch-world fold — requirements

**Kind:** refactor/sweep
**Leads from:** content (no new kernel substrate; the test-only pack gate already exists)
**Scope estimate:** 3–4 waves · blocking drive 7 steps · ~13 packs touched (10 folded, plus the root pack list and the live packs whose references break) · no shared mechanism changes

The placeholder world (Terminus and every locality around it) was never meant to be public. The live world at alpha
is the lounge and Dave's Bar, and later a small Market Street. This build folds **every placeholder locality into the
one test-only reference pack, `test-fixtures`**, so the placeholder world becomes what the owner asked for: *"one
consistent reference implementation of all our systems that tests can use and its just there for tests and represents
nothing else but a reference to be validated."* Seed: [go-live-slate § The build queue](../slates/platform/go-live-slate.md)
item 3 (Market Street, which item 3 also names, is a later build).

## What already exists

- **`test-fixtures`** is already test-only: a world that is not a test world refuses it, and a live pack may not depend
  on it.
- **The placeholder packs:** terminus (506 rows), eternal-university, hearthworks, hearts-delight, hinkley-hills,
  hollow-mere, waponi-woo, rejection and newbie-wilds. **`world-seed`** is placeholder geography too: the
  rivers, lanes, seas and governments around Terminus, plus `north` and `falls-landing`.
- **No live pack depends on them as a pack.** Live rows still point into them by path:
  - the bar's 37 supply lines (the counting-house distributor);
  - the lounge terminal's route;
  - the Moderators' Guild and the show's business, both Terminus rows;
  - the Terminus Charter;
  - four ships and the reserve settings in the platform pack;
  - rows in trade-haulage, trade-textiles and trade-smelting;
  - a spike-pit trap and one wiki page;
  - Gus's gear.
- **Tests:**
  - about 200 wire drives name these packs by id (terminus 124, test-fixtures 78, world-seed 69, rejection 46, …);
  - about 20 packs' own unit tests read Terminus rows by path;
  - [test-world-lifecycle-slate](../slates/tech-debt/test-world-lifecycle-slate.md) and `lint:wire-content` already
    count the drives that name placeholder content.

**Therefore what is genuinely new here is:** one pack where there were ten. The live world boots without any of it, and
the breaks that leaves in the live packs become an honest list.

## Goals

- A live world boots **with no placeholder content at all**: the lounge, the bar and the live packs only.
- A test world gets the whole placeholder world **by naming one pack**, `test-fixtures`.
- **Every template path is unchanged.** A drive or test that reached a Terminus row by path still reaches it.
- **Every live row the fold breaks is listed** (in the doc and in an issue): that list is the go-live fix list.

## Non-goals

- **Rescuing anything into a live pack.** The Moderators' Guild, the show's business (to become Pantera's Box Studio),
  the bar's supplier and the lounge terminal's route are left broken. The owner: *"if you have to break the bar or
  lounge for a while, just let the break. fixing them will be how we figure out if we're ready to go live. the
  moderators guild can break too."* **Destination:** Market Street (queue item 3, after the bug sweep) and the launch
  walk (item 8).
- **Rewriting drives so they name no placeholder content.** **Destination:**
  [test-world-lifecycle-slate](../slates/tech-debt/test-world-lifecycle-slate.md); `lint:wire-content`'s ceiling may
  only fall.
- **Moving trade packs' own venue rows.** **Destination:** a later sweep (go-live-slate item 3).
- **Rebuilding Terminus and the university.** **Destination:** beta (go-live-slate § The phases).

## Placement

- **Where the placeholder content goes:** all of it moves into `test-fixtures`, which keeps its test-only flag. Its
  roots become the union of the folded packs' roots, and its `src/` takes their classes.
- **The kernel:** nothing new. One kernel class, Gus, builds his gear from a Terminus path. It is resolved either by
  having his gear named on his row, or by leaving him working only in a test world; the plan decides which.
- **A private copy of the game:** it gets a world with no placeholder content by default, which is what it wants.

## Collisions

- **The bar and the lounge:**
  - the bar loses its supplier, so it does not restock;
  - the lounge terminal has no destination.
  - Both break deliberately (see Non-goals).
- **The Moderators' Guild and the show's business:** absent in a live world. Hiring, moderation seats and the show's
  payroll that name them fail there.
- **The Terminus Charter:** **stays in the law pack** — the law is real while the place is dark, and Terminus returns at
  beta. ⚠ Decided by default; the owner may move it into the test pack instead.
- **Other live rows that name placeholder paths:**
  - the four platform ships and the reserve counters;
  - the trade-haulage depot, the trade-textiles bale store and the trade-smelting die;
  - the spike-pit trap and the `beast` wiki page.

  Each one either breaks on reference in a live world and is listed, or moves into the test pack when only test content
  uses it. The plan sorts them; none is fixed by inventing a live replacement.

## The surface

- **The command sheet:** none.
- **How a person gets the verb:** none.
- **The transcript:** none new. A live world's player meets the breaks: the bar does not restock, and the lounge terminal
  lists no destination.
- **What others see:** none.
- **Names:** none. The pack names `terminus`, `world-seed` and the rest disappear from the pack list.
- **Defaults and settings:** a live world's default boot no longer includes any placeholder pack; a test world boots
  them by naming `test-fixtures`.
- **Costs and who may:** none.
- **What happens on its own:** none.
- **The law's notes:** the Terminus Charter stays law while its city is offline.
- **The author's surface:** an author writing a test names `test-fixtures` instead of `terminus`, `rejection` and the
  rest.
- **Who carries it:** none.
- **The examples it ships:** none.
- **The screen:** none.

## Lens pass

1. **Pedagogy:** nothing a player learns changes. It is grain: the reference world stays whole for tests.
2. **Expression:** one consistent reference world for every test author, instead of ten partial ones. This is the
   limb that decided the fold.
3. **Immersion and participation:**
   - 3a. The live world stops showing places nobody built for players, which improves immersion.
   - 3b. Participation is a gap until Market Street exists: the bar cannot restock in the meantime.
4. **Values:** the owner ruled that the breaks are accepted and that fixing them is the go-live test.
5. **Continuity:** template paths stay, so every capability the drives prove survives the move.
6. **Economy:** the live economy loses its only distributor until Market Street (a known gap, listed).
7. **Governance:** the Terminus Charter stays law (see Collisions). Offices that name the Moderators' Guild are vacant
   in a live world.

## The drive

### Blocking drive

1. `instant` · staged — Boot a **test world** naming only `test-fixtures` (and the platform). `goto` a Terminus room, a
   Rejection room and a Newbie-Wilds room, and `look` in each. Each loads by its old path.
2. `instant` · staged — In the same world, Gus is present and dressed. The Moderators' Guild and the show's business
   rows load.
3. `instant` · staged — Re-run three existing drives that name old placeholder pack ids, now naming `test-fixtures`:
   hiring, first-hour and one trade drive (smelting). All are green.
4. `instant` · player — Boot a **live world** (no test packs; the deploy's own pack list). It boots with no errors
   that name a missing pack. A new player arrives in the lounge and walks to the bar.
5. `instant` · player — In the live world, `look` at the lounge terminal and the bar's stock. Each break reads as an
   honest refusal or an empty list, never a crash or a raw path.
6. `instant` · staged — In the live world, no row path under `/world/terminus`, `/world/newbie-wilds` or `/world/north`
   resolves.
7. `short` · player — Restart the live world, log back in, and the player is still in the bar.

### Soak drive

None: nothing here runs on the clock. The soak lane's existing drives move to `test-fixtures` along with everything
else.

## Acceptance criteria

- A live world's pack list contains none of: terminus, eternal-university, hearthworks, hearts-delight,
  hinkley-hills, hollow-mere, waponi-woo, rejection, newbie-wilds, world-seed.
- Those packs no longer exist as packs; their rows load in a test world at their old paths.
- A new player in a live world reaches the lounge and the bar, and no command there crashes on a missing row.
- Every live row left pointing at folded content is on one list: an issue labeled `go-live`, linked from the MR.

## Cross-references

- [go-live-slate § The build queue](../slates/platform/go-live-slate.md) (item 3), § Roundup gap 4, § The phases
- [test-world-lifecycle-slate](../slates/tech-debt/test-world-lifecycle-slate.md)
- [docs/testing.md § lint:wire-content](../testing.md)
- [content-packs.md](../subsystems/content-packs.md) — test-only packs
