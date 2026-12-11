# The first hour — `score` and the TPA's words — implementation plan

Executes [first-hour-requirements.md](../requirements/first-hour-requirements.md) (agreed 2026-12-10). **Kind:** feature.
**Lead end:** content (the guide's two pages are written and cannot be followed). Three packs: `platform` (the `score`
view and its kernel composer; `profile` retires to a default alias), `tpa` (the `tpa` board, `tpa register`, registration
on arrival; `register` retires), `wiki-starter` (one stale line). The kernel's `teleport` stops reading a board and stays
network-neutral: every word about the TPA reaches it over the `TravelNode` shape.

No new mixin, Api, logic singleton, document kind, collection or persisted field. The build is six reads made public or
single (the body's words, the load band, the carried holders, coin on hand, a settlement quote, a ride quote), two
protocol members, three controllers, four reason rows.

## Product gaps (P16) — for the owner, undecided

Everything below is something a person would perceive that the requirements' surface does not settle, or settles in a
way the shipped world cannot produce. The plan decides none of them. **G1–G3 change what gets built; G4–G12 are words.**
Each names what the waves do until it is answered (always: what ships today, unchanged).

**G1 — Registration by arrival has no reachable case. (Blocks W3's arrival half and drive step 11.)** A ride is refused
unless the destination is already on the pass (`FastTravel.ride`, `packages/content/tpa/src/lib/FastTravel.ts:645`), and
the born-with stops are on every pass from birth (`TravelCredential`, `lib/credential/Credential.ts:259`). So every stop
a ride can reach is already recorded, `registerFor` answers *already*, and *Your pass records X.* can never print. The
transcript's board shows the case the code cannot make: *Hearts Delight ⊙18 ✓* before Ana has been there, beside
*Hinkley Hills ✗ not yet*. Nothing in the requirements says what makes one unrecorded stop rideable and another not.
The shipped network (seven terminal rows, § Grounding) has exactly one stop that is not born-with: Hinkley Hills.
The owner's answer is one of: some rides do not need the stop recorded (which, and what marks them); or the born-with
stops are rideable but unrecorded until first arrival (the line prints, nothing else changes); or the mechanism ships
dormant for tickets (fast-travel-slate § *Carriers, tickets and mass*). **Until answered:** W3 lands everything but the
arrival call; step 11 asserts the fare half only.

**G2 — *needs a carrier pass* has nothing behind it.** No shipped route asks for anything a neighboring route does not.
The one carrier check is the whole terminal's (nothing you carry shows your line), and that is the no-pass line at the
top of the board. **Until answered:** the board never prints it.

**G3 — The pointer on a retired word.** The transcript has `register` answer *I don't know the verb "register". (At a
terminal: `tpa register`.)* Today an unknown verb says *I don't understand 'register'.* (`lib/command/CommandGiver.ts:121`),
and the dispatcher deliberately says nothing about a verb nobody affords (`:1576`, *a shadow affordance*). A pointer
needs a new mechanism for retired words: either a kernel table (which names a pack's verb, and is a legacy shim — P22),
or a new key on a view (a new author surface, which the requirements say this build has none of). **Until answered:**
`register` is an unknown verb, in the dispatcher's own words; step 13 asserts that.

**G4 — Board words for five refusals the gate has and the surface lacks.** Acceptance says nobody is refused for a
reason the board did not show first. The gate also refuses: an arrivals-only terminal (*this terminal is for arrivals
only*), a gate out of service or dark (*this gate is out of service — …*, *this gate is dark — …*), a hop the gate
cannot power (*this gate cannot cover that hop — …*), a body that cannot travel, and a channeled ride the traveller
cannot fuel (*you pour what you have into it, and it is not enough*). The first three are the whole terminal's; the
fourth is per stop; the last cannot be read ahead without a new read (§ Deferred seams). **Until answered:** a
terminal-wide condition prints once under the title in the gate's existing words; a per-stop one prints ✗ with the
gate's existing gloss.

**G5 — Board layout the transcript does not show.** (a) Departure times (today `[11:00, 14:00]` after the row).
(b) The fare's breakdown (today `⊙17 (15+2)`); with mana there are three parts. (c) The footer when you are set to
channel your own (today *You are set to channel your own reserve (`--meter` for this ride only).*); the transcript
rewords only the meter line. (d) An empty board (today `(no destinations)`). (e) The title: the transcript says
*Departures — the Crossroads terminal:*; today it is the fixture's own name, *Departures — Teleport Authority terminal:*.
(f) With no pass, whether each row still carries ✗. **Until answered:** (a) (c) (d) (e) as today; (b) the whole price
with no breakdown, as the transcript shows; (f) the no-pass line says it once and rows carry no mark.

**G6 — Carrying's words.** (a) The three load words between *light load* and *more than you can bear* (the sentences
today: *You are carrying a fair load.* · *You are well laden.* · *You are heavily burdened.*). (b) Hands full but a load
too light to name: no load word, or one. (c) *nothing else* (Dave's sheet) against *nothing in your hands* (the
rule): which, when. (d) A container holding one thing, or none (`i` says *one thing*, *empty*). (e) Whose hands on
somebody else's sheet: the transcript's author sheet says *a bar towel in **your** right hand* of Dave.
**Until answered:** the words sit in one table in `ScoreController` and the build fills it from the sentences `i`
already speaks (*fair load · well laden · heavily burdened*; *one thing*; *empty*), with *your* throughout.

**G7 — Money's edges.** (a) The name of a bank no corpo stands behind (the test scaffold's bank is one; `bank open`
says *the bank*). (b) An account and no coin: whether the line leads with anything. **Until answered:** (a) the bank's
own key; (b) the coin part is left out when there is none.

**G8 — What counts as work.** (a) A position with no holder's word (`Position.noun` is optional; its `label` is a
gerund, *tending bar*). (b) A business you own but hold no seat in (a proprietor has no employment record). (c) A seat
in one of the fiction's governments is an employment in a department, so it reads *position at department*; whether it
should read by the government's own seat label instead (that needs a read from a position back to the seat that points
at it, which nothing keeps). **Until answered:** (a) the label; (b) not listed; (c) *position at department*.

**G9 — `well` cannot print.** The shelf's row always leads with the breath word, so a body with nothing to say reads
*fresh* (the requirements' own author sheet shows `Body fresh`). `well` is kept for a body with no words at all, which
no shipped body is. Step 1 asserts *fresh*.

**G10 — Bare `teleport` away from any terminal.** The transcript gives the line at a terminal. Today, with no node,
it says *there is nowhere to travel from here*. **Until answered:** *Teleport where?* and nothing after it.

**G11 — The same line said twice on a second character.** `score` on a body that is not the Compact character already
prints *Make and Fund are your account's — they are shown on Ana, your Compact character.* under *Your standing*; the
new header says who speaks for the account. **Until answered:** both print.

**G12 — Verb names inside prose that already ships.** Not new copy: each sentence keeps its words and swaps the verb.
The terminal's `look` text (*Read the board with `teleport`* → `tpa`; *`register` adds it to your travel credential* →
`tpa register`), the gate's refusal (*reach it another way and `register` first* → `tpa register`), three place details
(Gate A's rail, the Crossroads hub, the terminal hall's board), `who`'s help (*`profile <name>`* → `score <name>`).
Listed so the owner sees them; the build makes them.

**Derived, not decided:** the `description:` and `help:` of the `score` and `tpa` views restate the command sheet's own
sentences.

## Grounding

Verified by opening each file on `build/first-hour` at `2863c8864d` (merged with master `ee40859574`).

### `score` and `profile`

- Views: `packages/content/platform/content/platform/cmd/social/people/score.yaml` (no args, `requiresAnimate`) and
  `profile.yaml` (optional `target`, `scope: ["~reachable", "~contacts"]`, `requires: class:Agent`, `onExcess: prompt`).
  Both are afforded innately by `PersonaMixin.commandContributions.self`
  (`packages/server/src/mud/lib/character/Persona.ts:189-190`).
- Controllers: `platform/idea/cmd/social/people/ScoreController.ts` and `ProfileController.ts` are four-line subclasses
  of `ProfileControllerBase.ts`, which refuses a name that binds nobody (`:38-43`, *Nobody here or online goes by "…"*),
  calls `viewer.composeProfileCard(target)` and renders text MML on `act.deed`. Their rows:
  `packages/content/platform/content/platform/idea/cmd/social/people/{Score,Profile}Controller.yaml`.
- The composer: `NotifyPolicyMixin.composeProfileCard` (`lib/social/NotifyPolicy.ts:288`, Avatar-only, so the viewer is
  always a player) forwards to `ProfileLogic.composeCard` (`platform/idea/api/ProfileLogic.ts:157`). Recognition is
  `viewer.recognizes(target)`; privacy is the private `shows(target, kind)` (`:96`: an authored character is public; a
  player answers by `PrivacyMixin.showsTo`). `selfDigest` (`:313`) already resolves `CompactApi.compactCharacterOf` for
  the *shown on* line. The card type is `ProfileCard` in `api/social.ts:74` (server-side, not a wire type).
- It prints no body, carrying, money or work, and no header about the Compact character.
- The client sends `profile <header>` from a roster row (`packages/client/src/components/cards/CardBodies.tsx:1738`).

### The four reads

- **Body.** `Creature.subscribableFields` `bodyState` (`lib/creature/Creature.ts:401-417`) spreads
  `ExertingMixin.bodyState()` (`lib/exertion/Exerting.ts:449`; `EquanimityMixin` adds `mind`, `lib/mind/Equanimity.ts:994`)
  and adds `build`, `pain`, `asleep`. **The join into a line exists only on the client**
  (`packages/client/src/components/frame/Shelf.tsx:351-371`: asleep, breath, hunger unless full/fed, thirst unless fine,
  pain, sleepiness, mind). Four wire files read the payload's separate fields (`pain*.wire`, `organism-sleep`,
  `sleep.soak`, `nutrition-fitness`).
- **Carrying.** Hands: `Attired.handSlots()` / `heldThings()` (read by `Perceiver.youSection`,
  `lib/description/Perceiver.ts:421-429`). The `i` ledger buckets what is on a body in a **controller**:
  `QueryController.tiersOf` (`platform/idea/cmd/perception/QueryController.ts:306`), whose private `isHolder` closure
  (`:318`) is the only definition of *a carried container*. The load is `LoadBearing.burdenWords()`
  (`lib/encumbrance/LoadBearing.ts:389`): five full sentences over `getLoadRatio()`, `null` under 5%.
  `CarryingMixin` (`lib/slot/Carrying.ts`) composes on `Character`, `DraftAnimal`, `KeptAnimal`, `WorkingAnimal`.
- **Money.** Coin on hand is the private `cashOnHand(holder)` in `platform/idea/api/BankingLogic.ts:528` — the function
  cash settlement itself asks (`:1470`, `:1533`). Accounts: `BankingApi.accountIdsOf(ownerKey)` (public, ids only,
  `api/banking.ts:508`), `corpoKeyOf(id)`, `custodianOf(id)`, and `balanceOf(id)`, which **gates itself**: a player's
  balance answers only to that player and the system (`BankingLogic.ts:2916-2924`, `accounts-not-yours`); an account
  whose owner is not a player reads for anyone. A corpo bank is named `CorpoApi.getCorpo(corpoKey)?.label`
  (`cmd/banking/bank/BankOpenController.ts:25`). `BankingApi` is on `lint:object-verbs`' exempt list for exactly this
  shape (*the credential is a carried item, not a mixin on the actor*, `scripts/check-object-verbs.ts`).
- **Work.** `EmployedMixin.getActiveEmployments()` (`lib/employment/Employed.ts:503`, on `Character`, so NPCs too) gives
  `{ organizationPath, positionKey }`; an employment is worded today by loading the organization on use
  (`StuffApi.singleton(organizationPath)`), `EmploymentApi.organizationLabel(house)` and `house.getPosition(key)`
  (`cmd/employment/ClockController.ts:80-89`). `Position.noun` is what one holder is called (`lib/employment/Position.ts:109`).
  Compact offices: `CompactApi.officesOf(subject)` → keys, `CompactApi.office(key)` → `Office.displayName`
  (`api/compact.ts:206`, `:228`). A seat in a fiction government **is** an employment (`docs/subsystems/civics.md:8`).
- **Extent.** `AccessApi.canAtPath(subject, action, path)` asks the holder of the **covering** title
  (`ParcelApi.ownerOf`: a parcel, else the self-home, else the state; `api/access.ts:302`). `heldExtents` is any-prefix
  (what `teleport`'s free move uses). `ParcelApi.coveringParcelOf(path)` returns the covering parcel and its `extent`.

### The TPA

- The pack: `packages/content/tpa`. Views `content/system/tpa/cmd/movement/register.yaml` (`category: movement`) and
  `cmd/tpa/procure-card.yaml` (`category: tpa`). Controllers `src/idea/cmd/movement/RegisterController.ts` (words its
  own three refusals, notes `controller-rejected`) and `src/idea/cmd/tpa/ProcureCardController.ts`.
- `FastTravelMixin` (`src/lib/FastTravel.ts`) composes the kernel's `TravelNodeMixin`
  (`packages/server/src/mud/lib/travel/TravelNode.ts`; its only implementer). `renderDepartures` (`:505-557`) prints
  fee + surcharge and **no mana**, and *— not yet registered* only when the viewer has a credential. It also feeds
  `TpaTerminal.readScreen` (`src/thing/TpaTerminal.ts:260`): `look <terminal>` is the same board.
- `ride` (`:577-765`) gates in this order: carrier (`traveller.lineReach(node).ok()`) → departures → status → route →
  registered → mobile → armed → `noteRideCost` (which **sets the amber light**, `TpaTerminal.ts:309`) → channel →
  `gate.draw` → `settleFare` → `traveller.teleport`. The mana charge is `ceil(costTau × manaRatePerTau × 100)` minor
  units, zero when channeled (`:749-752`); `costTau` is `MagicApi.relocationCost({ traveller, to })`, whose own doc
  names *a departures board* as a caller (`api/magic.ts:126`).
- **Affordability is decided by trying.** `settleFare` (`:813`) calls `BankingApi.settle` by credential, then by cash,
  and words whatever fails as *you can't cover the fare*. It runs **after** the mana is drawn. `BankingApi.canSettle(amount)`
  exists (`api/banking.ts:595`) but takes no `reader`, while the fare's charge carries `reader: <terminal>` (`:910`), so
  a traveller whose only carrier is a travel card passes one and fails the other. Cash pays a total rounded to a whole
  zorkmid (`Coinage.cashTotal`); a credential pays exact.
- `registerFor` (`:295`) needs no carrier and never checks who is acting. `ride` does not call it.
- Both `FastTravelMixin.commandContributions` (`:233`) and `TpaTerminal.commandContributions` (`:141`, which replaces
  it) name `register.yaml`.
- The pass: `TravelCredential` rides `CredentialWalletMixin.credentials` (`lib/credential/CredentialWallet.ts:87`,
  persistent), on the Avatar's snapshot (`docs/subsystems/exchange.md:131`). **`docs/subsystems/fasttravel.md:705`
  (*Credential caveat*) is stale**: registration does survive a restart. `holder_snapshots`, `bank_accounts` and
  `bank_ledger` are all `reset: wipe`.
- The network as shipped — seven rows of `/system/tpa/thing/TpaTerminal`: the lounge (both; → city arrival, free),
  Gate A (departures; → lounge 0, → Crossroads 15 + its surcharge 2, → Hinkley Hills 5), Gates B and C (out of service),
  the city arrival terminal (arrivals), Hinkley Hills (both; → city arrival 5), the Crossroads (both; → city arrival 0).
  Born-with (`packages/content/world-seed/content/settings/fasttravel.yaml:20`): city arrival, lounge, Crossroads.
  **The lounge's board has one stop.** The board with a free stop, a priced stop and an unrecorded stop is Gate A's.
- The kernel verb: `teleport.yaml` (bare) → `TeleportBoardController` (renders the node's board, then
  `giver.learnTimetable(stops)`); `teleport-destination.yaml` → `TeleportController`. Both over
  `TeleportControllerBase.nodeHere` (the node found by shape). `command-binder-shapes.test.ts:93` pins the two views.

### Words that go stale

`guide/new-here.md:26`; `who.yaml:19`; `score.yaml` and `teleport*.yaml` help; `TpaTerminal.ts:112,119`;
`FastTravel.ts:646`; `terminus/…/terminal/place/departure-gate-a.yaml:28` and `hall.yaml:59`;
`newbie-wilds/…/crossroads/hub.yaml:80`. `guide/getting-around.md` and `guide/typing.md:21` already match the
transcript; `guide/you-and-your-character.md` names `player compact` and no retired word.

### Tests that type the retired words

`packages/wire/tests/privacy-holes.dirty.wire.test.ts:471,698,709,713` and `e2e/tests/privacy-holes-walk.spec.ts:121,123`
(`profile`); `hundredth.dirty.wire.test.ts:390` and `aether-devices.dirty.wire.test.ts:507` (`register`);
`e2e/tests/hinkley.spec.ts:155` (the refusal's words); the pack's `RegisterController.test.ts`,
`tpa-identity-binding.integration.test.ts` (*not yet registered*, `:320`), `mana-ride.integration.test.ts:379`
(an affordance containing `register`); `ProfileController.no-subject.test.ts`; `Shelf.test.tsx:234-271`.

### The drive's ground

The wire scaffold (`/world/testbed`, `packages/content/test-fixtures`, constants in
`packages/wire/src/harness/scaffold.ts`) has a plaza with a greeter, an **independent** bank (`testbed-bank`, no
corpo), a hall with three seats, and an annex under its own title (`testbed-annex`) inside the testbed's. It has **no
terminal**. `lint:wire-content` refuses a new wire file that names placeholder content. Harness: `standIn`,
`fundedAccount`, `standInNpc`, `hand`, `stage`, `tire`/`nourish`, `restartWorld`, and `Session.open`'s `committees:` and
`offices:` (`session.ts:210-223`). Two characters on one account: `front-page-sources.dirty.wire.test.ts`.

## New substrate

| # | new | ledger row | P10 document? | P11 caller branches? | P12 synonym? | P13 host's sentence |
|---|---|---|---|---|---|---|
| 1 | `Creature.bodyWords(): string[]` + `words` on the `bodyState` payload | the body line — *the BODY row's own words, the same order the shelf joins*; **moves** the client's join, does not copy it | n/a, a read | no | no: the client join is deleted in the same wave | *a living body*; the pain, sleep and mind words are already joined on `Creature` |
| 2 | `LoadBearing.burdenBand(): BurdenBand` | carrying — `burdenWords` | n/a | no | no: `burdenWords` becomes a wording of it | the carry-weight gauge |
| 3 | `Carrying.carriedHolders(): (Stuff & Container)[]` | carrying — the ledger's reads; **moves** `tiersOf`'s `isHolder` | n/a | no | no: `tiersOf` reads it | *what a body that carries knows about the things on it* |
| 4 | `BankingApi.cashOnHand(holder): Money` | money — *coin on hand has no public read*; exposes the private function settlement uses | n/a | no | sibling of `BankMixin.getTillLiquidity()` (a counter's vault); same private function | the Api whose mandate is carried money (the exempt-list reason) |
| 5 | `BankingApi.quoteSettle(amount, reader?): SettleQuote \| null`; `canSettle` gains `reader?` and becomes its projection | the fare — *reuse how affordability is decided at the gate* | n/a | no | `canSettle` is the boolean of it, one implementation | settlement |
| 6 | `ProfileCard.compact?`, `.glance?`, `.authored?` (+ type `ProfileGlance`) | the card — *extend, don't fork* | n/a, a composed read | no | no | the card |
| 7 | `TravelNode.boardHint(): string \| null` (default `null`) and `TravelRideOutcome.report?` | *genuinely new* on a shipped protocol. Searched: `TravelNode.ts` (three members, none says anything after a ride or without a stop), `SupplyReporting` (the pattern), `MobileMixin` | n/a | no: the verb asks every node the same | no | *a stop on some travel network — it shows its board … and takes them where they named* |
| 8 | `FastTravel.quoteRide(traveller, ref, spec): Promise<RideQuote>` (+ `RideQuote`, `RideBlock`) | the board, the fare — the gate's own arithmetic, read without acting | n/a | no | no: `ride` is rebuilt over it | a node in the network |
| 9 | `TpaBoardController`, `TpaRegisterController` (pack); `TeleportBareController` (kernel, a rename) | registration — `register`'s controller; the board — bare `teleport`'s | n/a | n/a | n/a | controllers, IO only |
| 10 | view `tpa.yaml` | the command sheet | a `command-view` document | n/a | n/a | n/a |
| 11 | reason rows `/system/tpa/reasons/{no-terminal,only-sends,no-pass}`, `/platform/reasons/travel/teleport-where` | registration — the refusals `RegisterController` words today | `reason` documents | n/a | n/a | n/a |
| 12 | three terminals and their operator in `test-fixtures` | test scaffold only | rows over the pack's class | n/a | n/a | n/a |

P17: no new event or broadcast. The shelf's poke is unchanged.

On #7 and P1's *a hook with one implementer*: the protocol exists so the kernel never names a pack, and it has had one
implementer for all of its members since it was written. The alternative to `boardHint` is the kernel's reason row
saying `tpa`, which is the thing the protocol is for preventing.

## The surface, by kind

### Api statics

| static | on | not P1 / P12 / P13 because |
|---|---|---|
| `cashOnHand(holder: Stuff): Money` | `BankingApi` → `BankingLogic.cashOnHand` | the one definition of *coin on a body* is already in `BankingLogic`; a second in `ProfileLogic` would let the sheet and the till disagree. First statement: when the holder is a player, `AccessApi.requireReader([holder.getIdentityPath()], 'accounts-not-yours')` — `balanceOf`'s rule, word for word |
| `quoteSettle(amount: Money, reader?: Stuff \| null): SettleQuote \| null` | `BankingApi` → `BankingLogic` | answers *which leg would clear, and for how much* (`{ by: 'credential' \| 'cash'; pays: Money }`): the board must show the cash-rounded total to a coin payer. The preconditions are **moved** out of `settleLegs` into private functions both call, never copied |
| `canSettle(amount, reader?)` | `BankingApi` | existing; gains the reader `Charge` already has; `quoteSettle(…) !== null` |

No new Api. Work needs none: it is two shipped reads joined where the card is composed (D6).

### Mixin and class methods

| method | on | hosts that mixin/class already has | reason |
|---|---|---|---|
| `bodyWords()` | `Creature` (class) | every living body | where the row's parts are already joined |
| `burdenBand()` | `LoadBearingMixin` | `Creature` | the band `burdenWords` computes inline |
| `carriedHolders()` | `CarryingMixin` | `Character`, `DraftAnimal`, `KeptAnimal`, `WorkingAnimal` | the definition leaves a controller |
| `quoteRide(…)`, `passLine(done)` | `FastTravelMixin` | `TpaTerminal` | the node decides; board and gate read |
| `registerFor(traveller)` | `FastTravelMixin` | — | existing; becomes async, gains the pass gate and `AccessApi.requireActor(traveller)`, returns the stop's board label in its facts; `no-identity` becomes a thrown `ContentError` |
| `boardHint()` | `TravelNodeMixin` → overridden in `FastTravelMixin` | one implementer | the protocol |

### Protocols

`TravelNode` (kernel, `lib/travel/TravelNode.ts`). Implements: `FastTravelMixin`. Asks: `TeleportController` (renders
`report` after a ride that ran), `TeleportBareController` (asks `boardHint`).

### Value shapes

`BurdenBand` (`'none' | 'light' | 'fair' | 'laden' | 'heavy' | 'over'`, beside `LoadBearing`). `SettleQuote`
(`api/banking.ts`). `ProfileGlance` (`api/social.ts`): `body: string[]`; `hands: { slot: string; holds: Stuff | null }[]`;
`holders: { holder: Stuff; count: number }[]`; `load: BurdenBand`; `coin: Money | null`;
`accounts: { bank: string; balance: Money }[]`; `work: ({ kind: 'job'; position: string; at: string } | { kind: 'office'; title: string })[]`.
`RideQuote` (`FastTravel.ts`): `{ fare: Money; legs: { fee; surcharge; mana }; costTau: number; powered: boolean; blocked: RideBlock | null }`,
`RideBlock = { reason: string; gate: string; board: string | null; whole: boolean }` (the gate's sentence, the board's
words, and whether it is the whole terminal's).

### Documents, kinds and catalogues

None new. One `command-view` (`tpa`), four `reason` rows.

### Fields

No field on any class or row. `ProfileCard.glance` is absent on every card but your own and an authored character's read
by the holder of its ground; `compact` is absent for a guest and for anyone else's card.

### Retired

`profile.yaml`; `ProfileController.ts` and its row; `ProfileControllerBase.ts` (folded into `ScoreController`);
the `profile.yaml` line in `Persona.commandContributions`; `register.yaml`; `RegisterController.ts`, its row and its
test file; `RegisterRefusal`'s `no-identity` arm; `TeleportBoardController.ts` and its row (renamed); the client's join
in `Shelf.tsx:358-370`; `QueryController.tiersOf`'s `isHolder` closure; the `noteRideCost` call on the board's path
(it stays on the ride's).

### The command layer

| sheet row | view | controller | args | afforded by |
|---|---|---|---|---|
| `score`, `score me`, `score <who>` | `platform/cmd/social/people/score.yaml`: gains `profile.yaml`'s `target` arg verbatim and `defaultAliases: [{ name: profile, description: … }]` | `ScoreController` (kernel) | `target?` | `PersonaMixin` `self` (unchanged) |
| `profile` | none | — | the alias body is the verb, the player's words are appended (`shell-alias.md:55`) | reaches a player while `score` does |
| `tpa` | `tpa/content/system/tpa/cmd/tpa/tpa.yaml`, `category: tpa`, `subcommands: { register }` | `TpaBoardController` at `src/idea/cmd/tpa/` | none | `FastTravelMixin` and `TpaTerminal` `peers` + `environment` |
| `tpa register` | the same view's subcommand | `TpaRegisterController` | none | same |
| `register` | deleted | — | — | — |
| `teleport` (bare) | `platform/cmd/movement/teleport.yaml`, help rewritten | `TeleportBareController` | none; the two options stay declared (the bind note at `teleport.yaml:54`) | `MobileMixin` (unchanged) |
| `teleport <stop>` | `teleport-destination.yaml`, help line | `TeleportController` | unchanged | unchanged |

Controllers stay IO: `ScoreController` words a card it is handed; `TpaBoardController` prints the node's board and tells
the reader's map; `TpaRegisterController` passes the node's answer to `this.refuse` or prints `node.passLine`;
`TeleportBareController` refuses with one row and one fact.

### Names

`tpa` — already a command category (`procure-card.yaml`) and the pack's id; no verb, alias or builtin has it.
`score` — exists. `profile` as an alias name: no view or builtin has it once the view is deleted (`lint:one-word` (c)).
`glance` — used nowhere in `lib/` or `api/` as a type. `quoteSettle` / `quoteRide` — `quote*` is the house word for a
price read ahead (`quoteInstall`, `prepareCast`'s quote). `boardHint` — no `hint` member on any protocol.
`cashOnHand` — the private function's own name. `carriedHolders` — *holder* is the ledger's word (`tiersOf`:
*a holder has an inside of its own*). ⚠ `shell-alias.md:44` says a view alias is *a one- or two-character MUD-standard
shortcut … and nothing else*; `profile` is the requirements' dated exception and the doc says so at `/finalize`.

## A shared mechanism changed — census its consumers

| mechanism | what changes | every reader (by grep) | drive step |
|---|---|---|---|
| the `bodyState` payload | gains `words`; the client prints them | `Shelf.tsx`, `Shelf.test.tsx`, `Cards.ts:511`, wire `pain`, `pain.soak`, `organism-sleep`, `sleep.soak`, `nutrition-fitness` (all read separate fields, which stay) | 2 (shelf words = score's) |
| `LoadBearing.burdenWords` | rebuilt over `burdenBand`, same five sentences | `QueryController:457`, `Perceiver.youSection:432` | 2 (`i`), walk (the Explore card's *you*) |
| the `i` ledger's bucketing | `isHolder` read from `Carrying` | `QueryController.tiersOf` only | 2 |
| `BankingApi.canSettle` | optional `reader` | `HullBook:209`, `HasLine:508`, `ConsignmentShelf:477,485`, `PricedOffer:319` — calls unchanged | 3 (a deposit, a purchase unaffected), 15 |
| `settleLegs` | preconditions moved into shared private functions | every settlement in the game | 11 (a fare by coin), 3; the banking suites under `test:near` |
| `FastTravel.ride` | rebuilt over `quoteRide`; **the fare is checked before the mana is drawn** | the pack's four integration suites, `hundredth` step 8, `aether-devices`, `e2e/hinkley` | 11, 15 |
| `FastTravel.registerFor` | needs a pass; checks the actor; async | `RegisterController` (retired), `hundredth:390` and `aether-devices:507` — both register before they are handed a card: confirm each character carries a phone, else hand the carrier first | 12, 14 |
| `renderDepartures` | new rows; also what `look <terminal>` shows | `TpaTerminal.readScreen`, `TeleportBoardController` (retired), `tpa-identity-binding:318-321` | 10, walk (`look terminal`) |
| the `TravelNode` protocol | one hook, one outcome field | `FastTravelMixin`; `TeleportController`, `TeleportBareController`; `Perceiver.learnTimetable` is unchanged and now called from `TpaBoardController` | 10 (the map learns the stops), 13 |
| the `profile` view | gone | the client's roster row, `who` help, `privacy-holes` wire + walk | 9, walk (a roster row click) |
| `FastTravelMixin` / `TpaTerminal` `commandContributions` | `register.yaml` → `tpa.yaml` | `mana-ride.integration.test.ts:376-385` | 10, 12 |

No host gains a mixin. No value moves off a row (P20: nothing to census).

## Convergence and divergence

- **C1 — what already does this.** Every line of the glance is a shipped read (§ Grounding). The board is the shipped
  board. The reason rows are the failure model's. The alias is the `i` precedent.
- **C2 — unifying or adding a head.** *`score <who>` replaces `profile`*: the view, controller, row and base are deleted
  in W1; the survivor is the alias, which the requirements decide and a player removes. *`tpa` replaces bare
  `teleport`'s board*: `TeleportBoardController` is deleted in W3; `look <terminal>` still reads the board and is the
  display's door, not a verb's. *`tpa register` replaces `register`*: deleted in W2, no survivor. *One join for the body
  line*: the client's is deleted in W0. *One definition of a carried container*: the controller's is deleted in W0.
  *One decision for a ride*: `ride`'s inline gates become `quoteRide` in W2. Nothing survives without a retirement.
- **C3 — generic names.** `ProfileGlance` is the requirements' own word for the four lines. `RideQuote`, `SettleQuote`
  say what is quoted.
- **C4 — look-alikes.** `cashOnHand(holder)` beside `BankMixin.getTillLiquidity()`: one private function, two doors (a
  body, a counter's vault); intended. `procure` stays a bare verb beside `tpa register`: the command sheet does not move
  it; noted for fast-travel-slate. `quoteSettle` beside `canSettle`: one implementation.
- **C5 — deliberate divergence.** The author's read uses the **covering** title (`canAtPath`), where `teleport`'s free
  move uses any held ancestor (`heldExtents`). D5 says why.
- **C6 — fault lines** for api-normalization-slate Part 8: `BankingApi` now has four acting-person reads (`accountsOf`,
  `myAccountAt`, `canSettle`, `quoteSettle`) and by-key or by-holder twins of two of them (`accountIdsOf`, `cashOnHand`);
  an authored character's balance is readable by anyone at the Api tier while a player's is not.

## Plan-level decisions

- **D1 — The body line is joined once, on the server.** `Creature.bodyWords()` returns the ordered words (asleep,
  breath, hunger unless `full`/`fed`, thirst unless `fine`, pain, sleepiness, mind). The `bodyState` payload gains
  `words`; `Shelf.tsx` prints `b.words.join(' · ')` and its own join is deleted. The payload keeps its separate fields:
  four wire files and the unit suites read them. `score` prints the same array; an empty one prints `well` (G9).
- **D2 — The load is a band; words are the reader's.** `burdenBand()` on `LoadBearing`; `burdenWords()` maps it to the
  five sentences it speaks today; `score` maps it to the short words.
- **D3 — What a carried container is leaves the controller.** `Carrying.carriedHolders()` returns the holders on the
  body, ready then packed, including one sitting in a worn garment's pocket (what `tiersOf` calls a holder today).
  `QueryController.tiersOf` asks it. The glance counts each one with `PerceptionApi.visibleContentsOf(subject, holder)`
  — the subject's own view, as the ledger does.
- **D4 — Money goes through the bank, by the subject's key.** `ProfileLogic` reads `BankingApi.cashOnHand(target)`, then
  `accountIdsOf(target.getIdentityPath())` and, per account, `balanceOf` and the bank's name (`corpoKeyOf` →
  `CorpoApi.getCorpo(…)?.label`, else `custodianOf`; G7a). One path for yourself and for an authored character. Nothing
  is loosened: `balanceOf` and `cashOnHand` each refuse a player's money to anyone but that player, whatever the sheet
  decided, and an authored character's account has always read for anyone at this tier.
- **D5 — The author's read asks the covering title, as a write.** A card gets the whole sheet when the subject is an
  authored character (`getPlayerId() === null`, checked first) and
  `AccessApi.canAtPath(viewer, 'write-template', <the template path of the place it stands in>)`. The action is
  `write-template` because the requirements rest the read on *whose authority already lets them edit the NPC*, and
  because a later per-action rule for `read` would be public. The covering title, not any ancestor: *the extent it
  stands in* is one extent, and a home's cast is its member's (P23). The line names
  `ParcelApi.coveringParcelOf(place)?.extent`, else the viewer's own home.
- **D6 — Work is joined in the card's composer; no seats read is added.** `getActiveEmployments()` → load the
  organization on use → its label and the position's `noun` (else `label`, G8a); then `CompactApi.officesOf` →
  `office(key).displayName`. A new `seatsOf` static would have one caller and two institutions inside it.
- **D7 — `ScoreController` is the one controller.** It takes `ProfileControllerBase`'s body and `profile`'s subject rule
  (`model.target?.stuff ?? viewer`). The no-subject refusal and its words are unchanged.
- **D8 — The card and the standing block are byte-for-byte today's.** The transcript's `Make: —` and missing deeds are
  illustration of lines this build does not touch. New lines only: the header's tail, the author's first line, the four
  glance lines (after the chronicle, before *Your standing*). The glance's label column is padded with spaces as the
  transcript shows; if the browser walk finds the transcript's font makes it ragged, it becomes an `Mml.table` with the
  same words (and the board's rows with it).
- **D9 — One decision for a ride: `quoteRide`.** It runs the gate's checks in the gate's order and acts on nothing: the
  pass (`presentCredential('travel', node)`), departures, status, registered, mobile, armed, the hop against the gate
  (`stateForDraw`, the pure read — never `noteRideCost`), then the fare through `BankingApi.quoteSettle(total, node)`.
  It always answers the fare when the route resolves, and the first block if any. `ride` calls it with the ride's own
  spec, returns `blocked.gate` when blocked, then acts (channel, draw, settle, move). The board calls it per route with
  an empty spec, so the traveller's `tpa.power` setting prices it. `quote.blocked === null` is what ✓ means.
- **D10 — The fare shown is the amount that leg will take.** `quoteSettle` says which leg clears; a coin payer's fare is
  the cash-rounded total. A fare of zero prints `free`.
- **D11 — A pass is one predicate.** *You carry a travel pass* is `traveller.presentCredential('travel', node) !== undefined`
  — the ride's first gate. The board's no-pass line, `tpa register`'s refusal and the ride all ask it. This is forced
  by drive step 14 (the same staged player must see the line and be refused): every Avatar has a line, so a pass that
  meant *has a line* could never be missing. It **changes registration**: today `register` needs nothing carried.
- **D12 — The node writes, the verb renders.** `TravelRideOutcome.report` carries what a node says after a ride that
  ran; `TeleportController` tells it after the arrival. `boardHint()` carries what a node says to someone who named no
  stop. The TPA's are *Your pass records X.* and *Name a stop — at a terminal, `tpa` reads the board.*; the kernel's row
  says *Teleport where?* and appends the hint.
- **D13 — Bare `teleport` keeps its own view.** Two shapes, two views, two controllers is the shipped convention
  (`teleport.yaml`'s header; the binder test). The controller is renamed for what it now does.
- **D14 — New refusals are rows.** `tpa register`'s three and `teleport-where` go through `this.refuse`;
  `lint:reason-rows`' legacy count falls by the two retired controllers. The ride's own refusals stay prose on the
  protocol, as shipped.
- **D15 — The tpa half of the drive stands on a scaffold line.** `test-fixtures` gains three terminals (plaza: both;
  hall: both; annex: departures-only) on cells, with an operator so a fee can settle, and their constants in
  `scaffold.ts`. A new wire file naming Gate A would raise `lint:wire-content`. The browser walk uses the real lounge
  and Gate A.
- **D16 — Help text is derived.** Each view's `description:`/`help:` restates its command-sheet row and transcript.

## Host placement

| new member | host | what it claims of everything else on that host | share answering |
|---|---|---|---|
| `bodyWords()` | `Creature` | every living body has a body line | all; an animal's has no mind word, as today |
| `burdenBand()` | `LoadBearingMixin` (on `Creature`) | every bearer has a band | all (`none` is a band, and what `burdenWords` returns `null` for today) |
| `carriedHolders()` | `CarryingMixin` | a body that carries may carry a bag | all four composers can; an empty list is no bag, not no capability |
| `quoteRide`, `passLine` | `FastTravelMixin` | a node quotes its own rides | 1 of 1 |
| `boardHint()` | `TravelNodeMixin` | a network may say how its board is read | 1 of 1 implementers; the default `null` is a network with nothing to add |
| `ProfileCard.glance` | the card | — | present on your own card and an authored character's for its ground's holder |
| `ProfileCard.compact` | the card | — | players' own cards; an account's fact, so `Avatar`-only by meaning |

No guard re-narrows a host. The third test: every glance read is on `Creature`/`Character`-level substrate or takes any
`Stuff`, so an NPC has what a person has; only the Compact header is a player's, and it is about the account.
**No P2 flag is raised.** The nearest candidate is `boardHint` (one implementer of a one-implementer protocol).

P21: `ProfileLogic` gains one private `glanceFor` and its four readers (a logic singleton, about eighty lines); no
composition class gains a cluster.

## Convention conformance

- `props:`/`cast:`: the scaffold terminals seat by `seatIn:` as every terminal row does; no `container:`.
- Locations, not rooms; `<root>/<branch>/`: `/system/tpa/cmd/tpa/tpa`, `/system/tpa/idea/cmd/tpa/Tpa{Board,Register}Controller`,
  `/system/tpa/reasons/*`, `/platform/reasons/travel/teleport-where`, `/world/testbed/thing/terminal-*`.
- Module scope declares; the pack imports the kernel by package specifier only; no `lib/` file, no free helper, no Api
  in the pack.
- Verbs on objects: the three new reads are methods; the two Api statics are on an exempt Api for its stated reason.
- **P3** — refuse: `tpa register`'s rows, `teleport-where`, a blocked ride. Skip: a board row whose node will not load
  is skipped as `publishedStops` does, and recorded (`DiagnosticApi`), not swallowed; an employment whose organization
  will not load is left off Work the same way. Throw: a node with no template path (`ContentError`); `cashOnHand` of
  another player (`Refusal`).
- **P4** — no `?.()` or structural cast added; `node.publishedStops?.()` leaves the kernel controller with it.
  `ProfileLogic` narrows with `instanceof Creature` and `MixinApi.isX`.
- **P5** — the node decides ✓; the composer decides who gets the sheet; controllers word and print.
- **P6** — no new persisted field. Registration writes one entry of the existing `credentials` field
  (`holder_snapshots`, wiped nightly, as are the bank's collections; nothing kept mirrors them).
- **P7** — an employer is loaded by the path on the employment; a route's node by the path on the route; an office by
  its key's row. No search, no boot entry.
- **P16** — § Product gaps. **P18, P20, P25** — nothing deleted from a row, moved off one, or added to a code table.
- **P19** — `tpa`'s view copies `bank`'s shape (a noun, a bare read, transactions under it): the reason — an
  institution's acts go under its noun — holds. `report` copies `refusal` (the node writes): holds. `cashOnHand(holder)`
  copies `linkAccount(actor)` (money is carried, not composed): holds.
- **P22** — no shim. `register` leaves nothing behind (G3). The three retired controller rows are `content` (kept): if
  the pack reconcile does not remove a row its pack no longer ships, the MR says *reset content at deploy*.
- **P23** — the rule opens an authored character to the holder of the covering title. A holder of an ancestor is not
  admitted unless the covering title's own holder admits them; a home's covering title is its member's, never `/home`'s
  holder. A player is never the subject: the player check comes before any title read, in the composer, and again in
  `balanceOf` and `cashOnHand`.
- **P24** — one new write: the arrival call to `registerFor`. It adds one path to one set, on the live body that is
  acting, and `AccessApi.requireActor(traveller)` is its first statement (which also closes today's door: any caller
  could register anyone).
- **P26** — tests that build a moved path from pieces: `mana-ride.integration.test.ts` (matches an affordance by the
  substring `register`), `RegisterController.test.ts` and `tpa-identity-binding` (`registerCtl()`),
  `command-binder-shapes.test.ts` (`movement/teleport.yaml`: stays). Before W1 and W2 commit, grep `people`, `movement`
  and `Register` as bare segments under `__tests__` and `packages/wire`.
- **Gates:** `lint:family` whole. The ones this build can trip: `one-word`, `command-views`, `controller-rows`,
  `contribution-keys`, `subcommand-words`, `verb-collisions`, `reason-rows`, `controller-decisions`,
  `controller-resolution`, `controller-functions`, `duck-typing`, `silent-catch`, `mixin-clusters` (`Carrying`,
  `LoadBearing`), `object-verbs`, `lib-statics`, `thin-forwarder`, `actor-claims`, `person-keys`, `world-reads`,
  `wizard-axis`, `reachability`, `wire-content`, `drive-scripts`, `test-bootstrap`, `authored-prose`, `imports`,
  `module-scope`. No ceiling rises.

## Waves

### W0 — the reads

Goal: every read the glance and the board need exists once, with its old door rebuilt over it. No surface changes.
Decisions: D1, D2, D3, D4 (banking half), D9 (banking half), D10.

- `packages/server/src/mud/lib/creature/Creature.ts` — `bodyWords()`; the `bodyState` read adds `words`.
- `packages/types/src/index.ts:2707` — `words: string[]`. Rebuild types (`pnpm -C packages/types build`).
- `packages/client/src/components/frame/Shelf.tsx` — print `b.words`; delete the join. `__tests__/Shelf.test.tsx`.
- `lib/encumbrance/LoadBearing.ts` — `BurdenBand`, `burdenBand()`, `burdenWords()` over it.
- `lib/slot/Carrying.ts` — `carriedHolders()`; `platform/idea/cmd/perception/QueryController.ts` — `tiersOf` asks it.
- `api/banking.ts`, `platform/idea/api/BankingLogic.ts` — `cashOnHand`, `quoteSettle`, `canSettle(amount, reader?)`;
  the credential and cash preconditions of `settleLegs` extracted into private functions both paths call.

Acceptance: the Shelf's old join cases pass as server tests of `bodyWords`; `burdenWords` returns its five sentences at
the same ratios; the `i` ledger's suites are unchanged; for a matrix (balance enough · short with coin · neither ·
frozen · a card as the only carrier, with and without the reader) `quoteSettle` is non-null exactly when `settle`
clears, and `pays` is what was taken; `cashOnHand` refuses another player and answers yourself and an authored
character. `test:near`, lints.
Commit: `feat(first-hour): W0 — the body's words, the load band, carried holders, coin on hand, a settlement quote`.

### W1 — `score`

Goal: the command sheet's first three rows. Decisions: D4–D8, D16.

- `api/social.ts` — `ProfileCard.compact`, `.glance`, `.authored`; `ProfileGlance`.
- `platform/idea/api/ProfileLogic.ts` — `composeCard`: `compact` for your own card (from `compactCharacterOf`);
  the author's test (D5); `glanceFor(target)` when self or authored-and-held.
- `platform/idea/cmd/social/people/ScoreController.ts` — the whole controller; delete `ProfileController.ts`,
  `ProfileControllerBase.ts`; rename the no-subject test.
- `packages/content/platform/content/platform/cmd/social/people/score.yaml` — the arg, the alias, help; delete
  `profile.yaml` and `idea/cmd/social/people/ProfileController.yaml`; `who.yaml:19`.
- `lib/character/Persona.ts:189` — drop the `profile.yaml` line.
- `packages/client/src/components/cards/CardBodies.tsx:1738` — `score ${row.header}`.
- `packages/wire/tests/privacy-holes.dirty.wire.test.ts`, `e2e/tests/privacy-holes-walk.spec.ts` — `score <name>`.

Acceptance: `ScoreController`'s render matches each transcript block string for string (own, own on a second
character, stranger, introduced, authored). `ProfileLogic`: no glance on another player's card **even when the viewer
holds the ground that player stands on**; none on an authored character for a viewer who holds only an ancestor of a
separately titled extent (the annex); one for its holder. `profile iffy` reaches `score iffy` by the alias;
`alias unset profile` removes it. `score me` binds yourself (confirm `me` resolves under the arg's scopes; if not, the
view's scope list gains what `look me` uses). `test:near`, the platform pack's tests, lints.
Commit: `feat(first-hour): W1 — score reads anyone; the glance; profile retires to an alias`.

### W2 — the board, `tpa`, `tpa register`

Goal: the board states the whole price and whether you can go; the TPA's acts are under its noun. Bare `teleport`
still reads the board until W3, so this wave lands alone. Decisions: D9–D11, D14–D16.

- `packages/content/tpa/src/lib/FastTravel.ts` — `quoteRide`; `ride` over it; `renderDepartures` rebuilt (title, the
  no-pass line, one row per route from its quote, the power footer, *Ride with `teleport <stop>`.*); `registerFor`
  (pass gate, `requireActor`, async, label in facts, `ContentError`); `passLine`; `commandContributions`;
  the refusal at `:646`.
- `src/thing/TpaTerminal.ts` — `commandContributions`; the two hint strings (G12); the `readScreen` comment.
- `src/idea/cmd/tpa/TpaBoardController.ts`, `TpaRegisterController.ts`; rows under
  `content/system/tpa/idea/cmd/tpa/`; view `content/system/tpa/cmd/tpa/tpa.yaml`; reason rows
  `content/reasons/{no-terminal,only-sends,no-pass}.yaml` (the Exchange pack's `works-down` is the exemplar:
  `new Refusal("/system/tpa/reasons/…")`).
- Delete `cmd/movement/register.yaml`, `idea/cmd/movement/RegisterController.yaml`,
  `src/idea/cmd/movement/RegisterController.ts`, `src/__tests__/RegisterController.test.ts` (its cases move to a
  `TpaRegisterController.test.ts`). `README.md`, `pack.yaml` description.
- `packages/content/test-fixtures` + `packages/wire/src/harness/scaffold.ts` — the three terminals, their operator,
  their constants, the header map (D15).
- Citers: the pack's three integration suites; `hundredth.dirty:390`, `aether-devices.dirty:507` (`tpa register`, and
  the carrier before it); `e2e/tests/hinkley.spec.ts:155`.

Acceptance: for a matrix of travellers and stops, `quote.blocked === null` exactly when `ride` runs, and `quote.fare`
is the amount that left the traveller, by credential and by coin; a blocked ride draws no mana and takes no money;
reading the board never changes the terminal's light; the board with no pass carries the line and every fare;
`tpa register` twice says *records* then *already*; each refusal comes from its row; `tpa` puts the stops on the
reader's map. The pack's vitest, `test:near`, lints.
Commit: `feat(tpa): W2 — the board's whole price, tpa and tpa register; register retires`.

### W3 — `teleport` is only the act; arriving records the stop

Goal: the kernel stops reading a board and says nothing about any network; a ride says what the node hands it.
Decisions: D12, D13, D14. **The arrival call waits on G1.**

- `packages/server/src/mud/lib/travel/TravelNode.ts` — `boardHint()` on the interface and the mixin (default `null`);
  `report?` on `TravelRideOutcome`.
- `platform/idea/cmd/movement/TeleportBareController.ts` (from `TeleportBoardController.ts`) —
  `this.refuse(context, { ok: false, reason: 'teleport-where', facts: { hint } })` (a platform code is bare; the row
  sits in a folder as `reasons/boundary/locked.yaml` does), the hint from the node here or empty; its row under `content/platform/idea/cmd/movement/`; `teleport.yaml` controller, header comment, help,
  examples; `teleport-destination.yaml:13`.
- `platform/idea/cmd/movement/TeleportController.ts` — tell `out.report` after a ride that ran; the fork-4 fallback's
  dead `!raw` branch goes.
- `packages/content/platform/content/reasons/travel/teleport-where.yaml`.
- `packages/content/tpa/src/lib/FastTravel.ts` — `boardHint()`; in `ride`, after the move:
  `destNode.registerFor(traveller)` and `report: passLine(done)` when it was not already there (G1).
- Place prose (G12): `terminus/…/place/departure-gate-a.yaml:28`, `hall.yaml:59`, `newbie-wilds/…/hub.yaml:80`.

Acceptance: bare `teleport` at a terminal prints the transcript's line and renders no board; with a node that answers
`null`, and with no node, *Teleport where?*; `grep -ri tpa packages/server/src/mud` finds no player-facing string;
`command-binder-shapes` still lands both shapes. `test:near`, both packs' tests, lints.
Commit: `feat(first-hour): W3 — teleport is the act; the node says the rest`.

### W4 — the guide, the drive, the walk, the docs

- `packages/content/wiki-starter/content/wiki/guide/new-here.md:26` — `tpa` reads the board.
- `packages/wire/tests/first-hour.dirty.wire.test.ts` — the sixteen steps (§ Test & gate strategy); `DIRTY_REASON`:
  opens and funds accounts, takes a seat and an office, rides paid routes, restarts the world.
- `e2e/tests/first-hour-walk.spec.ts`.
- Subsystem docs, where a shipped sentence is now false: `fasttravel.md` (bare `teleport`, `register`, the stale
  credential caveat, the quote), `social-graph.md` (`profile`), `exertion.md` (the row's words are the server's),
  `banking.md` (`quoteSettle`, `cashOnHand`), `carrying.md`, `shell-alias.md` (the dated exception), `testing.md`
  (the scaffold's terminals). `CLAUDE.md`'s category list is an index line: left to the sweep.
- Drive record appended below.

Commit: `test(first-hour): W4 — the drive, the walk, the guide's line`. Then the full suite once, the MR.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `score` / `score <who>` | `score.yaml` | `PersonaMixin` `self` (every Character) | the card; `glance` only when composed | employers and offices load on use in `glanceFor` | `target`: `class:Agent`, `~reachable` + `~contacts`, optional |
| `profile` | the alias on `score.yaml` | reaches whoever reaches `score` | — | read at lookup | the alias body must begin with the view's verb |
| `tpa` | `tpa.yaml` | `FastTravelMixin` **and** `TpaTerminal` statics (the most-derived replaces: change both) | routes on the terminal row | each route's node by `StuffApi.singleton(route.ref)` | none |
| `tpa register` | `tpa.yaml` `subcommands.register` | same | the traveller's `credentials` | — | none; `requiresAwake` |
| bare `teleport` | `teleport.yaml` | `MobileMixin` | the node here, by shape | — | none; the two options stay declared |
| arrival registration | `teleport-destination.yaml` | `MobileMixin` | `report` on the outcome | the destination node is already loaded by the ride | unchanged |
| the reason rows | — | — | `content/reasons/…` in each pack | loaded on use by the emit sweep | each row declares its facts (`hint: text`) |
| the scaffold line | — | — | `test-fixtures` rows, `testOnly` | the plaza terminal's `armNetwork` loads the others | — |

Each fails closed and silent, so each has a test that would fail: a `lint:controller-rows` pass for the three controller
rows; a wire step that types each verb at a terminal and away from one; a unit test that a `TpaTerminal`'s affordances
contain `tpa.yaml`.

## Acceptance-criteria coverage

| criterion | wave | proved by |
|---|---|---|
| body, carrying, money, work from `score` alone, no number for the body | W0, W1 | steps 1–4; `bodyWords` is words only |
| `score <anyone>` shows another player no more than `profile` did | W1 | W1's composer tests; step 6; `privacy-holes` wire unchanged but for the verb |
| an author sees an NPC's full sheet; nobody else | W1 | steps 7, 8; the annex case |
| nobody refused for a reason the board did not show | W2 | the quote ≡ ride matrix; **partly open: G4** |
| the fare on the board is the amount charged | W0, W2 | steps 10–11, by coin and by account |
| a ride's destination is a stop the rider can ride back to | W3 | **open: G1** |
| `register` and the bare board gone; `profile` works until unset; the guide names the three | W1–W4 | steps 9, 13; **`register`'s pointer open: G3** |

## Test & gate strategy

Unit and integration tests are named in each wave's acceptance. The full suite runs once at code-complete and once at
`/finalize`; between, `pnpm test:near`, the `tpa` and `platform` packs' vitest, `pnpm -C packages/server lint:family`.

**The blocking drive** — `packages/wire/tests/first-hour.dirty.wire.test.ts`, every step `instant`, on the scaffold.
There is no soak drive.

| # | as | where | what it types and asserts |
|---|---|---|---|
| 1 | player | default landing (asserts nothing about where) | `score`: *— your Compact character*; the card; `Body fresh` (G9); `Carrying nothing in your hands`; Money: coin and *no bank account*; `Work none yet`; *Your standing* |
| 2 | staged (`tire`/`stage` for hunger; `hand` a lantern and a satchel of three) | plaza | `score`'s Body equals `query('me', { fields: ['bodyState'] }).words` joined; Carrying names what `i` names in hand and the satchel with three |
| 3 | player | the testbed bank, then the plaza | `bank open`, `bank deposit`; `score`: the coin left and the balance with the bank's name (G7a) |
| 4 | staged (a hall seat by the shipped hire; `offices: […]`) | hall | Work lists the seat as *position at house* and the office by its title |
| 5 | player | — | a second character on the account (`front-page-sources` is the precedent): the header names the first and `player compact` |
| 6 | player ×2 | plaza | `score <stranger>`: no name, no glance, no standing; after `introduce`, name and bio |
| 7 | player | plaza | `score <the greeter>`: the public card |
| 8 | staged (`committees: ['/world/testbed']`) | plaza, then the annex with a stood-in NPC | the first line and the whole sheet; in the annex, the public card only (the covering title is the annex's) |
| 9 | player | plaza | `profile <x>` equals `score <x>`; `alias unset profile`; `profile` is unknown |
| 10 | player | the plaza terminal | `tpa`: a stop registered on foot ✓ and free, a priced stop ✓, an unrecorded stop ✗ with the words; the priced fare is kept for step 11; the stops are on the map |
| 11 | player | plaza → hall | coin before and after the ride differ by the board's fare; again by account; the *records* half waits on G1 |
| 12 | player | walk to the hall terminal; then the annex's | `tpa register`: *records*, then *already*; at the departures-only one, the row's refusal |
| 13 | player | the plaza terminal | `register`: unknown (G3); bare `teleport`: *Teleport where?* naming `tpa`; away from a terminal, without it |
| 14 | staged (the phone and any card taken away) | the plaza terminal | `tpa`: the no-pass line and every fare; `tpa register`: the row's refusal |
| 15 | staged (no coin, an empty account) | the plaza terminal | the priced stop reads ✗ *you can't cover it*; `teleport` to it is refused and the gate's charge is unchanged |
| 16 | staged (`restartWorld`) | — | both registered stops are still ✓; `score`'s Money and Work read as before |

Born-with stops are not on the scaffold; the floor keeps its unit coverage (`lib/credential/__tests__/Credential.test.ts`, `CredentialWallet.test.ts`) and the walk
rides it. Each checkpoint is made to fail once before it is trusted (B2).

**The browser walk** — `e2e/tests/first-hour-walk.spec.ts`, once at code-complete: in the lounge, `score` and the
shelf's BODY row say the same words, and the glance's columns read as a column; a roster row's click sends `score`;
`tpa` at the lounge terminal; `look terminal` shows the same board; ride to the city; from
`startLocation: …/departure-gate-a`, `tpa` shows a free stop, a priced stop and Hinkley Hills ✗ with its words; ride
home; bare `teleport`.

## Risks & opens

- **G1** decides whether W3's arrival call ships and what step 11 asserts. **G3** decides whether a retired-word
  mechanism joins the build; if it does, it is a shared-mechanism change (the unknown-verb path) and gets its own wave
  and census.
- **D11 changes registration** to need a carrier. Two shipped drives register before being handed a card; W2 checks
  each character's phone first.
- **The author's read follows the NPC, not its row.** A cast member who walks onto ground someone else holds is read
  in full there, money included. That is the requirements' *stands in*, put to the owner with the plan.
- `quoteSettle` must be the same code as `settle`'s preconditions. If the extraction cannot be made without touching
  how a settlement posts, stop and re-plan W0's banking half rather than write a second predicate.
- `cred.authorize` (a frozen or capped credential) is part of the credential leg and must be part of the quote.
- A channeled ride can still be refused at the gate for want of mana; the board cannot read that ahead (G4).
- `score me`: unverified that `me` binds under `~reachable`/`~contacts`.
- The label column in a proportional font (D8).
- The reconcile's handling of the three removed controller rows (P22).
- The scaffold operator must let a fee settle with Terminus absent (`tools/wire-indifference`).
- `relocationCost` per route makes a board read load every destination's arrival place; the shipped board already
  loads every destination node.

## Deferred seams

- `route` showing a TPA hop's needs: `quoteRide` is the read it would call → fast-travel-slate.
- A read-ahead for a channeled ride (*could this traveller pour N τ into this gate*) → fast-travel-slate.
- More `score` views as options: each is a filter over `ProfileGlance` → go-live-slate.
- `procure` under the TPA's noun; whether an authored character's balance should be gated at the bank's tier →
  api-normalization-slate Part 8 (C6).
- A pointer left by a retired word (G3), if the owner wants the mechanism → its own slate.

## Critical files

1. `docs/requirements/first-hour-requirements.md` — the surface; every string.
2. `packages/content/tpa/src/lib/FastTravel.ts` — `renderDepartures`, `ride`, `settleFare`, `registerFor`.
3. `packages/server/src/mud/platform/idea/api/ProfileLogic.ts` and `api/social.ts` — the card.
4. `packages/server/src/mud/platform/idea/cmd/social/people/ProfileControllerBase.ts` — the render to keep.
5. `packages/server/src/mud/platform/idea/api/BankingLogic.ts` — `cashOnHand` (`:528`), `canSettleImpl` (`:1462`),
   `settleLegs` (`:1498`), `balanceOf` (`:2916`).
6. `packages/server/src/mud/lib/travel/TravelNode.ts` and `platform/idea/cmd/movement/Teleport*.ts`.
7. `packages/server/src/mud/lib/creature/Creature.ts:401` and `packages/client/src/components/frame/Shelf.tsx:351`.
8. `packages/server/src/mud/platform/idea/cmd/perception/QueryController.ts:306`, `lib/slot/Carrying.ts`,
   `lib/encumbrance/LoadBearing.ts:389`.
9. `packages/content/tpa/src/thing/TpaTerminal.ts` — the second `commandContributions`.
10. `packages/wire/src/harness/scaffold.ts`, `session.ts:210`, `packages/content/test-fixtures/pack.yaml`.
11. `docs/subsystems/response-envelope.md` § `refused`; `shell-alias.md`; `command-spec.md` § subcommands;
    `fasttravel.md`; `access.md`.

## Drive record

*(appended at build time)*
