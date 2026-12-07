# Backstops owed slate — the conversations the soak session's fixes did not have

> **Status: UNBUILT** — written 2026-11-27, after the owner read the soak session's
> report (MRs !669 and !670, worked while the owner was away). Several fixes in those MRs
> settled a question by a RULE or by a NUMBER the session picked, not by the honest model.
> The owner: *"if the physics are honest and they're dying, then the problem isn't the
> physics, it's the content. And if the content is right and they're still dying, then
> something about the physics or rules of the game are wrong that we need to talk about
> what the real 7 lens solution is for it… the backstops aren't bad but they can be really
> really bad if they prevent me from ever dealing with the issues for real."*
> **In requirements:** §§ 1, 2, 4 → cast-in-winter (2026-11-28; the reuse ledger is at the end).
> **Left:** one conversation per section below. The headline is § 1 (the world's cast
> dying). The others are calibrations and decisions to confirm or overturn.
> **Size:** a tail per section; § 1 may be a build (the cast's daily life)

Each section says **what shipped**, **why it is a backstop or a guess**, and **the
questions** — physics first, then content, then the lenses.

## 3. ⭐⭐ A badly handled animal's blow: the per-kg factor was picked, and blunt reaches organs

**What shipped (!669):** the handling hazard's blunt energy went from `mass × risk × 0.6`
to `mass × risk × 0.02`. A wild cow now lands ~6 (the strongest authored trap is 6), and a
ewe ~0.7.

**Why it is a guess:** **0.02 is my calibration** against the content's trap energies. The
deeper finding is in the harm model. One blunt shove of energy 20 to the torso left five
trauma wounds and an exsanguination: the carcass-chain knacker was dead a step after
handling his ewe. Since organism-biology the torso holds the organs, and a blunt blow
reaches them.

**The questions:** is there ONE energy scale (traps, fists, weapons, animals), and where
is it written down? Should a blunt torso blow bleed internally at that energy? What does a
shove from a 60 kg animal honestly do?

## 5. ⭐ A long hand act is the body's share (#144) — the session decided it

**What shipped (!669):** a quern grind the body cannot finish whole is cut to the share it
can ("Your arms give out before the grain does; the rest stays in the sack"). exertion.md
was updated. The issue had asked the owner which rung was intended. The session chose the
soft-limit reading without asking.

**The question:** confirm or overturn. Should the share generalize to every long hand act,
or stay a quern decision?

## 6. ⭐ The condenser carried dry (#145) — a content decision

**What shipped (!669):** the condenser's mass went from 90 to 20 kg, so a player can carry
it and set up the retort chain. The issue listed four options (a placing act for heavy
fittings, a lighter condenser, several hands or a hoist, author it seated). The session
picked the lighter condenser.

**The question:** confirm, or build the heavy-fitting act (several hands, `fit`, a hoist)
that a 90 kg copper worm in a water jacket honestly needs.

## 7. ⭐ A failing restamp no longer exits the world

**What shipped (!669):** `Thermal.restamp` catches its own failure and logs it (server log
plus diagnostics) instead of rejecting unhandled, which exited the process. Two real
defects had each killed a whole world this way.

**Why it is a backstop:** a test world exits on any unhandled rejection *on purpose*
(break loudly). The catch keeps the world up, and it also makes the next failure a log line
nobody reads.

**The question:** what is the policy for an object's failure in a running world: exit,
quarantine the object, or log loudly to somewhere that is actually read? Does the answer
differ between a test world and the live instance?

## 8. ⭐ A room that answers to the name of a thing in it (#138)

**What shipped (!669):** the Rejection fuel yard no longer answers to `clamp`. A content
edit for one room. The engine rule, that a room and a thing in it tie on the same word and
prompt, is untouched, and the Wharfside bank's `river` still ties.

**The question:** should the engine resolve that tie (the thing outranks the room it
stands in), or is it each author's job not to give a room its contents' names?

## Not backstops (recorded so nobody hunts for them)

- The open-sky pull (!670, #139): under the sky, the pull side reads the weather. That's
  an honest model fix. No drive has proven it yet (ceramics-a's setup times out on master).
- `PersistenceManager.whenQuiet` with no database answers at once: test infrastructure.
- A dog eats one portion of a carcass (`takeBite`): the honest model, already there.

## Left by cast-in-winter (2026-11-29)

§§ 1, 2 and 4 were built by cast-in-winter (MR !739): the cast lives by a
heat budget, the places it may use and the towns' commons, and
`diesOfNeglect` is deleted. What it left:

- **Herd turn-out as play.** `Herdbook.housed` is staged only
  (`stage(<book>, 'setHoused', …)`); turning a herd out and bringing it in
  is a ranching verb or a dusk routine nobody has designed.
- **Posts with no supply** — expect reported neglect deaths in soak, each a
  finding for its post: a warm place beside each of the 36 open-sky roster
  slots (only Hollow Mere's shanty was built), the commons of Waponi Woo,
  Rejection, the campus and the other localities, public water in the
  Delight and at Hollow Mere, the bar's staff water, pizza and shift drink
  (the pizza has no row), the byre's own share of the Delight commons.
- **The blocking drive's waived steps** (owner, 2026-11-29: build 9, 14, 15;
  waive the rest): 3 the dairywoman dressing from her pegs, 4 a chilled hand
  walking to warmth and back, 8 six unwatched hours of needs and supplies,
  11 summer shedding layers, 12 a newcomer's first winter (the dorm room is
  a minted unit with no standing path), 13 the cold bench (the gym job).
  ⚠ Step 12 is spreading as workarounds (2026-12-02): !742's
  `aether-devices.dirty` drive now takes its players OFFLINE across long
  clock jumps *"because the winter world froze them"* (build-1), on top of
  the soak drives that dress their characters in a greatcoat. Each such
  workaround hides a newcomer's winter rather than answering it.
  The same goes for sleep: !771's place-rows drive logs its bodies out
  across jump steps. A body left online for ~36 game hours fell asleep, and
  `analyze` then answered *"I don't understand"* (build-2, 2026-12-02).
  ⚠ Corrected 2026-12-06: sleep does not cause that. `analyze` carries
  `requiresAwake` (since 11-29), which refuses a sleeper with *"You are
  asleep."*, and no affordance path reads sleep. The 12-02 line came from
  elsewhere, most likely the drive's reply capture after the jump. The
  workaround still hides what a sleeping, online body meets: rerun the
  drive without it and read its diagnostic dump.
- **The tinker's round has no fire of its own**: his `stokes` duty went with
  the first-burner fallback (he lit the smelter's).
- **Off-shift clothes** (D14): a seat's kit stays on while the seat is
  held; the work/off-shift change at the shift boundary is not built.
