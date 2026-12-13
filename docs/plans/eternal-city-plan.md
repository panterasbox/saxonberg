# Eternal City: Market Street — implementation plan

Builds Market Street as a new live pack (`eternal-city`, rooted `/world/eternal-city`): eleven rooms, four
self-service trade-only state shops, Goodkin's machine branch, an intertie and feeder, two TPA booths; repoints the
lounge at it; and adds the small code its content needs — the counter's trade-only rule, the TPA booth, a hitched
hand truck riding the TPA, fares per place (#283) and Dave's ticket. Executes
[eternal-city-requirements](../requirements/eternal-city-requirements.md). **Kind:** content. **Lead end:** content.
Built on `build/launch-world-fold`, after the fold's W0–W4; one `/finalize` covers both. It closes #290 items 1, 2, 3
and 9.

## ⭐ Owner rulings (2026-12-12, by `/build` on the proposals) — these override anything below

**Gaps answered:**
- **G1** — occupied booth: *"Someone is in the booth."*
- **G2** — show-out, after an arrival who stays: 1 game-minute idle → *"The console chimes."*; another minute →
  *"The console chimes twice and the door folds open."* and they are shown out. Booths only.
- **G3** — trade-only lines: Grocer *"The register stays silent. A card in its window reads: TRADE ONLY."* ·
  Greengrocer *"The little doors stay shut. A card reads: TRADE ONLY."* · Merchant *"Nobody answers the tube. A card
  reads: TRADE ONLY."* · Restaurant Supply *"The tube stays silent. A card reads: TRADE ONLY."*
- **G4** — ice at the Grocer, 2z a bag; every glassware line at Restaurant Supply; collins and rocks 2z, mug 3z.
- **G5** — premium = an unbranded premium of each of the five spirits, plus premium red and premium white wine.
- **G6** — nominal person 80 kg; a loaded hand truck is one place up to 300 kg; plate max 400 kg (corner booth) and
  1000 kg (freight console); board totals sum per place (⊙2 for rider + truck).
- **G7** — bartenders: *"Dave handles that. Hang on."* / *"Dave's gone home. He's in from noon."*; the room sees *"Dave
  comes out from the back."*; a listed runner hears *"You're on the list. The board's by the door."*
- **G8** — the ticket prints the shipped board label (*The Pantera's Box Lounge → Market Street*).
- **G9** — the hand truck is kept in the bar's cellar.
- **G10** — a state-owned **Market Street Carriers**: the carter only, no dispatcher.
- **G11** — accepted: no command reads the runners' list; the drive stages it.
- **G12** — the keg line's reward covers the keg plus both fares (35z).

**Other rulings:**
- **P2:** `tradeOnly` on `ConsignmentShelfMixin` — yes.
- **Correction from master (`54683078dc`, fast-travel-slate § The TPA console):** the terminal is always the console;
  a booth is an optional enclosure.
  - Market Street's **corner** console is enclosed in a booth; the **freight** console on the dock **stands free** (no
    booth).
  - Free-standing lines: *"Sasha pulls the lever at the TPA console. It chimes, and she's gone."* · *"The TPA console
    chimes, and Sasha is standing beside it."* The booth lines are unchanged.
  - One-at-a-time and show-out apply to a booth only.
- **Ticket agencies (master `34d47b4889`, fast-travel-slate § Ticket agencies):** Dave's Bar holds an agency grant on
  the TPA Authority (*may issue tickets to Market Street, to its runners*), as data on the Authority. Dave hands the
  ticket out through the shipped `TicketWindow`/`TravelTicket` issuing surface (`FastTravel.sellTicket`'s tail),
  replacing D-plan's bespoke `tpa-ticket` dialogue effect where they differ. The Moderators' Guild's automatic agency
  is out of this build (the guild is folded; Saxonberg is unbuilt).

## Product gaps — for the owner before `/build` (P16)

Each is something a person would read, or a number they would pay, that the requirements' surface does not give. None
is decided below; where the build can proceed without the answer the plan says what it does meanwhile.

| # | gap | what the plan does until ruled |
|---|---|---|
| G1 | **The booth's "occupied" line.** Drive 9a needs `go booth` refused while it is occupied; no line is written. | blocks W2's refusal text |
| G2 | **The show-out's first line and its two waits.** The slate says an occupant who stays is *asked* to step out, then shown out *after a short wait*. Only the show-out line is written. How long before the ask, how long before the show-out, and the ask's words. | blocks W2's timer values |
| G3 | **Trade-only lines for three shops.** Only the grocer's is written (*The register stays silent. A card in its window reads: TRADE ONLY.*). The greengrocer, the merchant and Restaurant Supply have their own machines. Also: no generic line exists for a trade-only counter whose row writes none. | a trade-only row with no line fails at hydrate (D3); the three rows wait |
| G4 | **Ice and glassware.** The bar's 37 supplied lines include **ice** (10 kg par); § 6d prices no ice and no shop sells it. The bar's nine **glassware** par lines have no supplier; § 6d prices seven glasses at Restaurant Supply (tumbler, highball, pint, coupe, wine, flute, copper mug) and none for *collins*, *mug* or (unless tumbler means it) *rocks*. Requirements say 37 lines repoint. | 36 lines repoint; ice waits; the showroom stocks § 6d's seven glasses and the bar's glass lines keep no supplier |
| G5 | **Premium spirit (18z) and premium wine (8z).** § 6d prices them; the bar's par sheet names no premium category, and the only premium rows shipped are branded (a non-goal). Which goods are they? | not stocked |
| G6 | **The tariff's numbers** (#283): the nominal mass of a person's place (the "typical lift" the fare averages), the freight weight bands, and the plate's maximum load for the corner booth and for the freight booth. Also the transcript's board line shows a total of ⊙1 beside *you ⊙1 · hand truck ⊙1*; the plan's total is the sum (⊙2). | blocks W2's settings values; mechanism is number-free |
| G7 | **Dialogue words.** The bartenders' answer to *"Looking for work?"* when Dave is in and when he is not (the slate says they say *when he will be* — that needs his next start read off the roster, or an authored line); Dave's lines before *"On the house. Don't get lost."*; what the room sees when he hands the ticket; what a runner already on the list hears on asking again. | W5 hides the choice from a listed runner; the rest waits |
| G8 | **The lounge's name on paper.** The board says *The Pantera's Box Lounge* (the shipped `boardLabel`); the transcript's ticket says *The Lounge → Market Street*. A ticket prints the gate's board label. | ticket reads *The Pantera's Box Lounge → Market Street* |
| G9 | **The bar has no back door.** Its rows have a way south (the lounge) and a hidden way north (the office). "Kept by its back door" needs either a door in the bar's prose or another spot. | the hand truck is a prop of the bar place; its prose names no door |
| G10 | **The Market Street carrier.** The carter's house needs an owner, a name, and a ruling on its dispatcher (today the carrier's appointing authority is an NPC dispatcher who would stand on a street "with nobody in it"; § 6o item 9 also says deliveries are never seen). | blocks W4's carrier row |
| G11 | **Nothing reads the runners' list.** Drive 12a says the list names the newcomer; the command sheet has no way to read it. | the drive reads the document as staged |
| G12 | **The keg line's reward.** The keeper pays a flat 30z per delivered line (shipped); a keg is 30z and the carter pays fares both ways, so the carrier loses money on every keg. No number in the surface covers it. | ships as is; noted in the drive record |

## Grounding

Verified by opening the files, 2026-12-12, on `build/launch-world-fold` at `33440bcaca`.

**Counters and the sale**
- `packages/server/src/mud/lib/attendant/Attendant.ts`: `staffingPolicy: "close" | "self-service"`, `skin`
  (per-row lines over `DEFAULT_SKINS`, read by `getSkin(key)`), `businessPath`. `requestAttention` answers `closed`
  when the house `isClosed()`; with `attendDurationMs` 0 (the default) service is instant whatever the policy.
- `Business.isClosed()` is written only by `closedSignImpl` (`platform/idea/api/EmploymentLogic.ts:969-1000`):
  closed needs at least one **player** principal and no NPC. A house appointed by an office with no positions has no
  principal, so it is **never closed**.
- The sale is `Stock.sell` (`lib/retail/Stock.ts:466`) over `ConsignmentShelfMixin` (`lib/retail/ConsignmentShelf.ts`):
  `ensureOperatorAt(counter)` → `requestAttention` → `sellShelfGood` / `sellListing` / `sellWhereItLies`. Each settles
  through `EmploymentApi.settleSale` (`EmploymentLogic.ts:4042`), which tries **credential, then cash**; the payer is
  the acting person's wallet. `ForSale.purchaserOf` (`lib/retail/ForSale.ts:105`) reads the receipt afterwards: a
  credential whose account owner is a live Business bought for the house. Refusals are `SaleOutcome { ok: false, line,
  note }` — the sale's own shape, not reason rows. `bought()` and `refused()` live on `ConsignmentShelfMixin`.
- Composers of `ConsignmentShelfMixin`: kernel `lib/retail/Stock.ts`, `trade-shopkeeping/src/thing/ConsignmentShelf.ts`.
  Other callers of `settleSale` (not counters): `Menu.ts:179`, `RentController.ts:92`, `Payable.ts:96`, `Store.ts:1053`,
  transport's `FerryExit.ts:288` and `HullBook.ts:242`.
- Stock row shape: `test-fixtures/content/world/terminus/city/general-store/counter.yaml` (`stockLines`, `prices`,
  `businessPath`). The state-owned precedent is `test-fixtures/.../terminus/idea/crown-outfit.yaml`
  (`appointingAuthority: { kind: office, office: prime-minister }`), which is test-only.
- **No rule anywhere limits a sale by who pays.**

**The bar's supply**
- `lib/behavior/restocks.ts`: the keeper posts a carriage bounty per short line; `counterRoomOf` (`:279`) needs the
  supplier to be a Business with a **place** in `operatingLocations` that holds a counter.
- `trade-haulage/src/behavior/hauls.ts`: the carter covers an untaken gig; `buyAtOrigin` (`:268`) runs
  `wallet use house` then `buy` — he pays on the **carrier's** account, so a trade-only counter serves him. He buys
  **one** unit. He moves by `journey to <path>` (`:257`).
- **`journey` does not ride the TPA.** Routing (`NavigationLogic`) has no travel edges, no lane row keyed `tpa`
  exists, and `docs/subsystems/logistics.md:121` logs the derived TPA lane as *not done*. The lounge has no ground
  link to anything. So the shipped carter cannot reach the bar from any city, and no test covers that leg
  (`logistics.wire.test.ts` never names the lounge).
- `saxonberg-lounge/content/world/lounge/idea/business.yaml:264-300`: 37 supplied par lines, all naming the Terminus
  distributor; eight carry no `exemplar` (two vermouths, three wines, ale, lager, vinegar); one is ice; nine glass
  lines carry no supplier. `banksAt: goodkin`. The keeper's `reward: 30`.
- `trade-haulage/content/trade/haulage/idea/{carrier,depot}-business.yaml` name the estuary towpath and the Terminus
  job board; the carter is cast by `test-fixtures/.../goods-yards/yard.yaml`. Citers of the eight venue paths: 2–6
  files each (works-board 21, receiving-bench 14, both of which stay).
- Materials exist for `ale`, `lager` (`trade-brewing`), `red`, `sparkling` (`trade-winemaking`); the build greps for
  `white`, the vermouths and a potable vinegar. Bottle and keg kinds exist (`wine-bottle.yaml`, `keg.yaml` — the
  shipped keg is 30 L). A good's "label" is prose in its `longDescription`.

**The bank**
- `platform/thing/BankCounter.ts` (`BankMixin(Holder)`; registers the `bank-circle` dialogue effect in `onCreate`).
  Row and branch Business: `test-fixtures/.../counting-houses/{bank-counter,business}.yaml`. `corpo-goodkin` ships no
  branch rows. An account's custodian is valid without a live branch when it is the default custodian
  (`BankingLogic.ts:399-404`), which is why the bar banks today.

**The TPA**
- `tpa/src/thing/TpaTerminal.ts`: `Display(Persistable(Singleton(Fixture(FastTravel(ManaPowered(Slotted(Charged(
  Reserved(Conduit(Holder))))))))))`; `seatIn` seats it (`FixtureMixin.seatSelf` →
  `ContainmentApi.resolveLanding` → `singletonOrClone`); `bornWithCell`; the status line and board hint are computed.
- `tpa/src/lib/FastTravel.ts`: `getArrivalRoom()` is the node's **container** (`:524`); `priceRide` (`:689`) =
  route `fee` + arrival surcharge + mana (`costTau × manaRatePerTau`, where `costTau` is
  `MagicApi.relocationCost` — the lift `m·g·Δh` of **this traveller's** mass, zero with no elevation delta);
  `quoteRide` blocks; `ride` (`:873`) draws, settles, takes a ticket, then `traveller.teleport(arrivalRoom)`;
  `sellTicket` mints through `setTrip`, which is gated to `FastTravelMixin`. `getDestinationLabel` uses `boardLabel`
  first.
- `lib/spatial/Mobile.ts:531` `teleport(destination, { silent })`: **severs a hitch** (`detachForTeleport`), ripples
  slot occupants, narrates from the location hooks `getTeleportOutMessage` / `getTeleportInMessage` or the
  `messages.movement.teleport*` settings.
- `lib/boundary/ExitableVessel.ts` (a `lib/` class; subclasses: `Coach`, `Boat`, `DivingBell`): its `in`/`out` exits
  are cloned rows bound with fixed prose; `entryMediaIn()` is the override for what may board (empty = walkers only);
  `Exitable` offers `canEnter`, `onEntered`, `onExited` (`lib/boundary/Exitable.ts:213-219`); `Exit` has
  `setMessageIn` / `setMessageOut`.
- `Avatar.teachOnce(key, line)` (`lib/character/Avatar.ts:2119`): at most twice, on different days, on its own topic.
- `LocationGraphRegistry.travelOf` (`:1269`) reads a travel stop as data: a row with `seatIn` **and** `routes`, placed
  at the `seatIn` path.
- `fasttravel.bornWithNodes` ships only in `test-fixtures/content/settings/fasttravel.yaml`. Settings are
  merge-missing and packs install in dependency order; `test-fixtures` depends on `saxonberg-lounge`.
- Kernel `platform/thing/Cart.ts` + `HaulerMixin` (`getHauledCart`, `slipFrom`); `LocomotionLogic.ts:349` loads the
  cart's passage mode at a way. One cart row ships live: `generic-objects/.../gear/handcart.yaml`.

**Dialogue**
- `lib/npc/DialogueConversation.ts`: facts `regard`, `trait:`, `time:hour`, `state:`, `position:<org>` (`:338`);
  effects `set-state`, `regard`, `assert`, `say`, `emote`, `goto`, `end`, `dispatch`, else a handler from
  `DialogueEffectRegistry` (`lib/npc/DialogueEffects.ts`; registrants today: `BankCounter.onCreate`, the test
  `Realtor`). The conversation is opened inside `runAsSelf` on the NPC (`Behaved.ts:271`).
- Dave's tree (`saxonberg-lounge/.../agent/dave.yaml`) carries the comment that removed *Looking for work?*. All four
  bartenders have a tree. Dave's roster: the `owner` seat, stationed in the office.
- The 86 list (`lib/behavior/enforces.ts:150-185`) is a venue record document under
  `<operating location>/records/`, written under `AccessRegistry.canWriteVenueRecord`. Its kind,
  `venue-eighty-six`, is declared nowhere, and `documents.yaml` says an undeclared kind is refused; the write's
  failure is caught and logged. **Finding, not fixed here:** the 86 list may never have persisted — file an issue.

**Power**
- `energy/src/thing/Intertie.ts`; rows `test-fixtures/.../goods-yards/thing/intertie.yaml`,
  `.../terminus/idea/grid/{terminus-main,terminus-power}.yaml` (a `Feeder` with `sources` and `nodes`; a `Utility`
  with `feeders`, `margin`, `banksAt`); loads are props on a place (`general-store/shop-floor.yaml:59-63`).

**Packs**
- A title holder is `{ group }` or `{ organization }` (`PackLogic.ts:482-490`). The executive is
  `/compact/executive` (`platform/pack.yaml`), which holds `/world`.

## ⭐⭐ New substrate

| new | ledger |
|---|---|
| **`TpaBooth`** — class, `tpa/src/thing/TpaBooth.ts` (`/system/tpa/thing/TpaBooth`) | generalizes the coach's shape (`Sealable(ExitableVessel)`); *genuinely new* as a class because a booth keeps a house rule (one at a time, show-out) and a plate limit. Searched: `ExitableVessel` subclasses, `sandbox.md` public booth (a rule, no class). |
| **`TeleportOptions.narration`, `TeleportOptions.hauling`** — two options on `Mobile.teleport` | extend the one call; no new method |
| **`RidePrice.places`** — per-place parts on the shipped price value | extends `RidePrice` |
| **`tradeOnly`** — field on `ConsignmentShelfMixin`; skin keys `tradeOnly`, `sale` | the field is new; the lines reuse `Attendant.skin` |
| **`ForSale.payingHouse(buyer)`** — method | the pre-settle twin of `purchaserOf`; `purchaserOf` is rewritten over the same owner read |
| **`tpa-ticket`** dialogue effect (a static handler on `TpaTerminal`) | `DialogueEffectRegistry`, third registrant |
| **`venue-list`** and **`call-out`** dialogue effects (`lib/employment/VenueEffects.ts`, exported handler constants, registered in `Business.onCreate`) | `DialogueEffectRegistry`; the shape of `lib/banking/BankDialogueEffect.ts` |
| dialogue facts **`listed:<path>`** and **`shift:<agent>`** | two arms in `DialogueConversation.readFact`, beside `position:` |
| document kind **`venue-list`** (`platform/content/kinds/`) | *genuinely new*: the 86 list's shape, declared for the first time |
| `Avatar.teachOnce` gains `opts.times` | extends the shipped method |
| settings `tpa.place.personKg`, `tpa.place.freightBandsKg` | the shipped dial idiom (`tpa.manaRate.*`) |
| hauls config `gates:` | config on the shipped brain |

No new mixin, Api, registry, catalogue, hook or verb.

**Per item, P10 – P13 (and P17):**
- `TpaBooth` — P10 n/a (a thing). P11: no caller branches on it; the ride asks its node's housing one question
  (D8). P12: no synonym. P13: a booth is a vessel you step inside; its rule and its plate are about that sentence.
- `narration`, `hauling` — P11: they exist so a caller does **not** stage around `teleport`. P12: options, not verbs.
  P13: `Mobile.teleport` is "relocate without an exit"; who narrates and what stays coupled are that act's.
- `RidePrice.places` — P13: the price is the gate's.
- `tradeOnly` — P10: one boolean on a row. P11: decided inside `sell`; no caller asks. P13: `ConsignmentShelf` is
  "the counter `buy` settles at".
- `payingHouse` — P12: not `purchaserOf` (that reads a receipt); this reads the wallet before money moves.
- the three effects and two facts — P10 n/a. P12: `dispatch` cannot do them (no command exists and none may be
  added). P13: a ticket is the gate's; a venue's list and calling its owner out are the house's.
- `venue-list` kind — P10: yes, a document.
- P17: **no new event or broadcast.** Every new line is a scene to the mover, the booth's occupants or the booth's
  own surroundings.

## ⭐⭐⭐ The surface, by kind

**Api statics** — none.

**Mixin and class methods**

| member | host | why not P1 / P12 / P13 |
|---|---|---|
| `payingHouse(buyer): Promise<(Stuff & Business) \| null>` | `ForSaleMixin` (hosts: every seller) | the question "whose money would this be" belongs beside `purchaserOf`; any seller may ask it |
| `isTradeOnly()` / `setTradeOnly(v)` | `ConsignmentShelfMixin` (hosts: `Stock`, the pack's `ConsignmentShelf`) | the counter's rule, beside its listings |
| `canEnter`, `onEntered`, `onExited` (the shipped `Exitable` hooks), `noteArrival(mover)`, `clearForArrival()`, `chime()`, `overloadedBy(kg)`, `entryMediaIn()` override | `TpaBooth` | a booth's own house rule and plate; nothing else has them |
| `housing(): TpaBooth \| null` (private) | `FastTravelMixin` | the node's container when it is a booth; the one place the ride reads it |
| `priceRide` / `quoteRide` return places; `ride` charges and carries them | `FastTravelMixin` | the shipped members, extended |
| `teachOnce(key, line, opts?)` | `Avatar` | shipped; a player-only host is right (a hint is a session's) |

**Protocols** — none new. `TravelNode`, `ForSale`, `Exitable` are used as shipped.

**Value classes** — none new. `RidePrice` gains `places: { label: string; gate; network; arrival; mana; total }[]`;
`RideQuote.blocked` gains the reason `overloaded`.

**Documents and kinds** — `venue-list` (`{ subjects: string[] }`, identity paths), one document per list at
`<operating location>/records/<list>`. A document, not an Idea: nothing but the house writes it and it is read by
path (P10).

**Fields**

| field | host | empty on |
|---|---|---|
| `tradeOnly: boolean` (false) | `ConsignmentShelfMixin` | every counter but Market Street's four — a rule most counters do not have; see Host placement |
| `plateMaxKg: number`, `entryMedia: string[]`, `arrivalWaitS` / `showOutWaitS` (G2) | `TpaBooth` | none: both booth rows state them |
| `gates` (brain config) | the carrier's `hauls` duty | — |

**Retired** — `test-fixtures/content/settings/fasttravel.yaml` (the key moves, D12); the Terminus lines in
`trade-haulage`'s two business rows (the rows move, D14); the *no Looking for work?* comment in `dave.yaml`.

**The command layer** — no view, controller, argument or option is added or changed. `tpa`, `teleport`, `buy`,
`bank`, `go`, `out`, `hitch`, `unhitch`, `talk`, `measure`, `look` reach the new objects through the shipped
contributions: `TpaTerminal`'s `peers`/`environment` (the console is in the booth with you), the counters'
`ForSale`, `BankMixin`, the vessel's entry exit. Controllers stay IO: `BuyController` and the teleport controllers are
untouched.

**Names checked** — `TpaBooth` (no `Booth` class exists; sandbox's "public booth" is prose); `tradeOnly` (no
collision); `venue-list` (no kind of that name; `venue-eighty-six` is the undeclared neighbor); `call-out` (employment's
`call:` rule is which hand answers an order — different word, same family, intended); `places` (not `Placement`,
which is where a thing sits in its container — the field is `RidePrice.places`, never a class).

## ⭐⭐ A shared mechanism changed — census its consumers

**1. The counter's sale** (`ConsignmentShelf` / `Stock.sell`). The rule is off unless a row sets it, so the census is
of what reads the changed code path: every `Stock` and `ConsignmentShelf` row (grep `class: /trade/shopkeeping/thing/`
— the general store, the cash-and-carry, the trade venues' counters) and the stall counters minted at rent. Unit:
`Stock.staffing.test.ts`, `stocks.test.ts`, `HousePar.test.ts` stay green. Drive: step 6 (refused), step 7 (served),
and the bar's own `order` (step 11) proves `Menu`'s separate path is untouched.

**2. `purchaserOf`** is rewritten over the shared owner read: consumers `ConsignmentShelf.sellListing`,
`Stock.sellShelfGood`, `Stock.sellWhereItLies`, `HullBook`. `test:near` covers; the drive's step 7 asserts the bar's
account is charged and the goods are the house's.

**3. `Mobile.teleport`** gains two options, both default-off. Callers that must behave as before: the kernel
`teleport` verb's three forks, `EmploymentLogic.moveForShift` / `placeOffShift`, `GotoController`, login spawn, the
sandbox crossing. The **hitch** behavior changes only for a TPA ride. `docs/subsystems/logistics.md` § *Teleport
ripples what is on you and severs what you are attached to* gains the exception.

**4. The TPA's fare and arrival** (`priceRide`, `quoteRide`, `ride`, `renderDepartures`, `sellTicket`). Readers:
`TpaBoardController`, `TicketWindow.ticketFor`, the first-hour drive's tickets and board
(`wire/tests/first-hour*.wire.test.ts`), the testbed's five terminals (`wire/src/harness/scaffold.ts:166-177`), the
`hundredth` drive, `LocationGraphRegistry.travelOf`, the map's published stops. With no cart hitched and no elevation
delta every price is byte-identical; where there is a lift, the mana part moves from the rider's own mass to the
place's nominal mass — the first-hour unit tests that assert a mana price by mass are re-based (grep
`manaRatePerTau`, `priceRide` under `tpa/src/__tests__`). Drive: steps 1, 2, 9, 12b–12d.

**5. Where a terminal lives.** The street's two consoles sit in a vessel, not a place. Walks over "the terminal's
room": `getArrivalRoom` (wanted), `getDestinationLabel` (the row authors `boardLabel`), `publishedStops`
(`arrivalRoomPath` becomes a booth's path — the map's reader must take the booth's place; fix in `publishedStops` by
answering the housing's container), `LocationGraphRegistry.travelOf` (reads `seatIn` as a place path — D9 keeps that
true by data), `settleFare`'s `ensureOperatorAt(terminal path)` (fixture-keyed, unaffected).

**6. `fasttravel.bornWithNodes` changes pack.** Readers: `Credential.ts:57`. Tests that ride to a stop they never
registered: `hundredth.dirty.wire.test.ts`, the two `teleport crossroads` drives, `CredentialWallet.test.ts`,
`Credential.test.ts` (unit; they set the value themselves — confirm).

**7. `trade-haulage`'s venue rows move** (P26). Literal citers: grep the eight paths in Grounding. Composed paths:
grep `'haulage'` with `agent`, `idea`, `depot` in `trade-haulage/src/__tests__/haulage-fixtures.ts`,
`Depot.test.ts`, `pack-rows`-style readers and `check-reachability.ts`.

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** A terminal: `TpaTerminal`, unchanged, as the booth's console. A thing you step
  inside: `ExitableVessel`. A machine counter: `Stock` + `self-service`. A list a house keeps: the 86 list. An NPC
  doing its job in a conversation: dialogue effects. A carter doing a player's job: literal verbs. A state house:
  the crown outfit. Power: `Utility` / `Feeder` / `Intertie`.
- **C2 — unifying or adding a head.** The booth does not replace the pillar terminal; the lounge's stays (a
  non-goal). Two housings for one node class, no second node class. `purchaserOf` and `payingHouse` share one read.
  The venue list leaves **one survivor**: `enforces.ts` keeps its private read/write of the same `{ subjects }`
  shape. Its retirement: the third list (the Authority's repeat-blocker list, fast-travel-slate § The TPA booth
  item 5) folds all three onto one reader. The family question: dialogue effects are a registry by design, not a
  one-per-X family.
- **C3 — generic names.** `venue-list` is generic on purpose: it is the kind, and the path says which list.
  `places` is checked above.
- **C4 — look-alikes after this build.** `crown-outfit` (test-only) and `/world/eternal-city/idea/state-outfit`
  (live): the same three lines in two worlds, intended — a live row may not extend a test row. Terminus's carrier
  (test) and Market Street's (live), both extending one kind: intended.
- **C5 — deliberate divergence.** The trade-only refusal is a `SaleOutcome` line from the row's `skin`, not a reason
  row: four machines say it four ways, and every other sale refusal has that shape. The first-jump line uses
  `teachOnce` with `times: 1` rather than its shipped twice.
- **C6 — fault lines** for api-normalization Part 8: `SaleOutcome` carries prose where the rest of the game carries
  a reason; `LocationGraphRegistry.travelOf` still reads the tpa pack's field names; `AppSettingKeys` in the kernel
  holds the tpa pack's keys.

## Plan-level decisions

**D1 — Trade-only lives on the counter mixin, decided in `sell`.** `ConsignmentShelfMixin.tradeOnly` (authorable,
default false). `Stock.sell` and `ConsignmentShelfMixin.sell` check it after the closed check and before anything
resolves or settles: `payingHouse(buyer)` null → `refused(skin line, "trade-only", word)`.

**D2 — "Trade" is the wallet's account.** `payingHouse` = `BankingApi.activeCredential()`'s active account →
`BankingApi.ownerKeyOf` → a live Business that is not the buyer. No new owner-kind predicate. Because `settleSale`
falls back to cash, a trade-only sale also requires `BankingApi.quoteSettle(price, counter)?.by === "credential"`;
otherwise the shipped `refusedBroke` answers. `purchaserOf` becomes the same owner read applied to the receipt.

**D3 — The machine's lines are the row's `skin`.** `skin.tradeOnly` is the refusal; `skin.sale` is prepended to the
buyer's sale line in `bought()` when present. A row with `tradeOnly: true` and no `skin.tradeOnly` throws a
`ContentError` in `onCreate` (no silent default; G3).

**D4 — The booth is a vessel with the shipped terminal inside it.** `TpaBooth = SealableMixin(ExitableVessel)` +
`SingletonMixin` + `FixtureMixin`, `fixedInPlace`. The console is an ordinary `TpaTerminal` row with
`seatIn: <the booth>`; the booth row has `seatIn: <its place>`. So `getArrivalRoom()` is the booth with no code, a
remote route load stands up console → booth → place in that order (`resolveLanding`), and `TpaTerminal`'s
composition does not change. A new terminal anywhere is two rows (booth, console). The slate's "one row in a place's
props" is met for the booth by also listing it in the place's `props:` (a singleton already placed is skipped), so a
place still lists its furniture.

**D5 — One at a time is the booth's `canEnter`.** Occupied by a body → veto with the row's line (G1). A hitched cart
rides its hauler's crossing and is not an occupant. `entryMediaIn()` returns the row's `entryMedia`: empty on the
corner booth (walkers only — a hand truck is refused at the door by the shipped haulage gate), `[ground]` on the
freight booth.

**D6 — Show-out.** `noteArrival(mover)` (called by the ride) marks the occupant as arrived and schedules, on the
**game clock**, the ask and then the show-out (G2's two waits; cancelled in `onExited`). Showing out is
`LocomotionApi.traverseWithDefault(occupant, outExit)`; if the guard refuses, `ContainmentApi.move` to the booth's
place. Either way the booth says the show-out line to its surroundings and its occupant. `clearForArrival()` shows
out whoever is inside at once; the ride calls it on the destination's housing before the move, so an arrival never
fails.

**D7 — The jump's lines are the ride's; the street's lines are the booth's.**
- `ride` passes `narration: { out: { self: "The console chimes." }, in: { self: <empty> } }`; peers' lines stay the
  shipped defaults (the lounge is unchanged).
- First jump: if the traveller is an `Avatar` and `teachOnce("tpa.first-jump", <the long line>, { times: 1 })`
  speaks, the chime is omitted for that ride.
- Entering: the booth sets its entry exit's `messageOut` once, in `onCreate`: *{{ mover }} steps into the TPA
  booth.* On a departure the ride calls `housing().chime()`: a scene from the booth to its place — *The console
  chimes.*
- Arriving: `noteArrival` sets the out exit's `messageIn` to *The console in the TPA booth chimes, and {{ mover }}
  steps out.*; `onExited` restores the vessel's default. One occupant, so one exit's prose is one person's.
- The show-out line is a scene from the booth, to its occupant and its place.

**D8 — The ride asks its housing, never the caller.** `FastTravelMixin.housing()` is the node's container when it is
a `TpaBooth` (same pack, a class check, no duck typing). `quoteRide` asks the departure housing
`overloadedBy(totalKg)`; `ride` calls `chime()`, the destination's `clearForArrival()` and `noteArrival()`. A node
with no housing skips all four — the lounge's pillar behaves as shipped.

**D9 — The location graph keeps seeing a place.** `travelOf` reads `seatIn` as a place. The console's `seatIn` is a
booth, so the projection would drop Market Street's stop. Fix in the projection, by data and one hop: when the
`seatIn` row's own data has a `seatIn`, use that. No pack import.

**D10 — A hitched cart rides.** `TeleportOptions.hauling: "sever" | "carry"` (default `sever`, the shipped
behavior). `carry` moves the hauled cart to the destination with the mover and leaves the hitch standing. Only
`FastTravel.ride` passes it. The gate draws the true lift for the rider and for the cart (`relocationCost` each) —
the physics stays in the mana.

**D11 — Fares per place.** `priceRide(traveller, ref, powered)` returns `places`: the rider, then a hitched cart.
Each place pays the route's `fee`, its network share and the destination's surcharge; its mana part is the lift of
that place's **nominal** mass (`tpa.place.personKg` for a person; for freight, the first band in
`tpa.place.freightBandsKg` at or above its real mass) × the gate's rate — nobody is weighed for the fare. A load
above the last band, or a total above the housing's `plateMaxKg`, blocks with reason `overloaded` and the gate's
words *The console stays dark: the plate is over its load.* `total` is the sum. A ticket covers the rider's place
only; a cart's place is paid at boarding. What is carried is in the rider's place and free. The board prints, after
the fare, `you ⊙n · <cart> ⊙m` on a row when the reader has a cart hitched; the parts line under the board stays one
line per stop, summed.

**D12 — The born-with floor ships with the lounge.** `fasttravel.bornWithNodes: /world/lounge/thing/terminal` goes
in `saxonberg-lounge/content/settings/lounge.yaml` (the realm's backstop is the lounge's to state, beside
`defaultStartLocation`). `test-fixtures`' copy is deleted: one merge-missing key in two packs is won by whichever
installs first, and the lounge always precedes `test-fixtures`. The tests in census 6 register the stop they ride
to.

**D13 — Dave's ticket is bought by Dave.** The `tpa-ticket` effect (`{ gate, stop }`) runs
`gate.sellTicket(npc, ref, gate)` — the conversation runs as the NPC, so the buyer is the actor — then moves the
ticket from the NPC to the player with `ContainmentApi.move` and says the hand-over line to the player. The meter's
price is what the house pays: nothing while the hop out is free. If the sale is refused the effect records a
diagnostic and hands nothing.

**D14 — The carrier splits into a kind and two houses.** `trade-haulage` keeps an abstract
`/trade/haulage/idea/kind/carrier` (positions, duties, kit). Terminus's carrier, depot, dispatcher, warehouseman and
depot counter move by `git mv` into `test-fixtures` under `/world/terminus/coast/estuary/`; Market Street's carrier
is `/world/eternal-city/idea/carrier` (G10), its carter cast on the Trade Court.

**D15 — The carter rides the TPA by verbs.** `hauls`' `travel()` gains a leg from config
`gates: [{ from, to, at, enter, stop }]` (extent prefixes, the place the gate stands in, the keyword to `go`, the
stop's keyword): when `journey` cannot reach and a gate matches, he journeys to `at`, `go <enter>`,
`tpa register`, `wallet use house`, `teleport <stop>`, `out` when inside a vessel, and journeys on. No import of the
tpa pack. His row carries a travel card (`/system/tpa/thing/travel-card`) so the gate sees a line.

**D16 — The runners' list is a venue record.** `/world/lounge/place/bar/records/runners`, kind `venue-list`. The
`venue-list` effect (`{ path }`) adds the player's identity path, written as the NPC (the proprietor, under the
shipped venue-records carve-out). The fact `listed:<path>` reads it. P24: one entry added per call; the read and the
write are one `DocumentApi` read-then-save inside the handler; only a conversation's own NPC writes, and only where
the carve-out admits that NPC.

**D17 — Fetching Dave.** The `call-out` effect (`{ who }`) on a bartender's choice: if the live `who` is on shift
for a house that operates where the speaker stands, he walks there by his own `go` (`new BrainMoves(who, {}).goTo(
place)`). The bartender's branch is chosen by the fact `shift:<agent path>`. Dave's roster is not changed (his day
stations are the NPC content pass's).

**D18 — The pack.** `eternal-city`: `root: /world/eternal-city`;
`maintainers: { organization: /compact/executive }`; `title: [{ extent: /world/eternal-city }]` (the executive's by
default — the Compact owns the ground, the Prime Minister's office appoints). No sub-claim for the bank: Goodkin's
authority is its Business row's (`appointingAuthority: { kind: committee, parcel: /corpo/goodkin }`,
`parentOrganization: /corpo/goodkin`) on state ground. `dependsOn` by `package.json`: platform, tpa, energy,
trade-shopkeeping, trade-haulage, corpo-goodkin, and each trade pack whose rows the imports extend. No `src/`. No
`boot:` entry: every row loads by reference (the lounge terminal's route, a par line's supplier, a room's props).

**D19 — Imports are the shops' own rows.** Each good a shop sells is `/world/eternal-city/thing/<shop>/<good>`,
`extends:` the trade pack's row (or its bottle/keg kind), and states its own description with the importer's label.
The eight goods nothing makes are new rows there over existing materials; a missing material is a row under
`/world/eternal-city/idea/material/`. Packs follow § 6d (a bag is a `Package` with `props:`). The lounge's par lines
name the shop's Business as `supplier` and the import row as `exemplar`.

**D20 — The battery.** The consoles run on a cell (`bornWithCell`); capacity is set from the gate's standby draw so
a full cell outlasts the nightly snapshot wipe, which reseats a full one. One number per row, computed in W3 from
`ManaPowered`'s standby formula and recorded beside it.

## ⭐⭐ Host placement

| new | host | what it claims of the host's other composers | yes-share |
|---|---|---|---|
| `tradeOnly` | `ConsignmentShelfMixin` | every counter *may* be trade-only; it is a shop rule a private copy of the game would want (requirements, Placement). No guard re-narrows. | 4 of the live counters answer yes. **Flag for the owner (P2):** a quiet "no" on most counters, accepted by the requirements' own Placement line ("a value on the counter's row"); confirm. |
| `payingHouse` | `ForSaleMixin` | every seller can ask whose money it is; `purchaserOf` already sits there | all |
| `plateMaxKg`, `entryMedia`, the waits, occupancy | `TpaBooth` | nothing else composes it | 2 of 2 |
| nothing | `FastTravelMixin`, `TpaTerminal` | — a plate limit on every node would be "no limit" on the lounge, the testbed's five and Terminus's; it is the housing's instead | — |
| `narration`, `hauling` | `Mobile.teleport` options | no state on any body | — |
| the runners' list | a document under the bar's records | no field on `Business` (one house would use it) | — |
| the first-jump hint | `Avatar` settings (`hints.*`) | shipped store; an NPC is never taught (P13: only a session can be) | — |

No new state of a body or person. No field on a base class.

## Convention conformance

- `props:` / `cast:` on places; no `container:`; no `populates:`. Places are `Location` rows with `enclosure:` /
  `roof:` where § 6o's room is indoors.
- Paths `<root>/<branch>/`: `/world/eternal-city/{place,thing,idea,agent}/…`; folders ≤ 25 (`lint:folders`) — the
  imports sit in a folder per shop. A row states only its own (`lint:row-repeats`): shops extend `state-outfit`,
  imports extend their trade row.
- No name *Eternal City* in any prose, label or board (§ 0b); the path may show.
- Module scope, the import boundary and pack-specifier imports hold for `TpaBooth` and the brain. No new module
  category: `lib/employment/VenueEffects.ts` exports handler **constants** (the `BankDialogueEffect` precedent), no
  function.
- Verbs on objects: every new behavior is a method on the counter, the booth or the node.
- **P3** — trade-only refuses; a booth entry refuses; an overloaded plate refuses; a missing skin line throws at
  hydrate; a refused ticket sale or an unloadable passage is a diagnostic; `listed:` on an absent document is false
  (a skip).
- **P4** — the brain speaks verbs; the ride's `instanceof TpaBooth` is in-pack; the projection reads data.
- **P5** — `sell`, `canEnter`, `quoteRide` decide; no controller changes.
- **P6** — new persisted content: the runners' document (`documents`, `reset: keep`; depends on nothing wiped; one
  row); `hints.tpa.first-jump` (the avatar's settings, on its snapshot). Booth occupancy and the arrival mark are
  runtime only, by intent: a restart empties a booth. Every Market Street row is staged; the counters restock on
  standup.
- **P7** — nothing boots. Console → booth → place by `seatIn`; shops by the par line's `supplier`; the bank by its
  room.
- **P18, P20** — no value moves off a row. **P21** — the booth's cluster is its own class. **P22** — no shim: moved
  haulage rows and the moved setting are cleared by the content reset the fold's MR already calls for. **P23** — n/a
  (no carve-out added; D16 uses the shipped one). **P25** — no code table: shops, the utility, the carrier and the
  tariff's dials are rows and settings. **P27** — n/a.
- **Gates this build must pass:** `lint:instanceable`, `lint:folders`, `lint:row-repeats`, `lint:shopfronts`,
  `lint:counters`, `lint:content-refs`, `lint:reachability`, `lint:location-graph`, `lint:locations`,
  `lint:presentation`, `lint:authored-prose`, `lint:light-sources`, `lint:power-posture`, `lint:water-posture`,
  `lint:untitled`, `lint:document-kinds`, `lint:boot-entries`, `lint:pack-extends`, `lint:duck-typing`,
  `lint:controller-decisions`, `lint:field-meta`, `lint:mixin-clusters`, `lint:closed-vocabularies`,
  `lint:dossiers`, `lint:no-authored-faucet`, `lint:wire-content`, `lint:drive-scripts`, `lint:test-content`.

## Waves

Each ends at a commit, staged by name, with `test:near`, the touched packs' vitest and the moved gates green.

### W0 — the fold's audit leftovers

✅ **Done.** Thirteen comments now name `test-fixtures` (several plan line numbers had drifted; Contacts lives in
`lib/social/`). Both Rejection checks scan all of `test-fixtures/src` for code that sits in or names Rejection.

Comments only, plus two tests. Fix the stale Terminus / world-seed wording at: `lib/contacts/Contacts.ts:73`,
`test-fixtures/src/city/wharfside/agent/Tinker.ts:12`, `scripts/check-reachability.ts:133,180`,
`scripts/check-presentation.ts:193`, `scripts/check-identity.ts:327`, `test-fixtures/readme/terminus.md:6`,
`compact-law/.../moderators-guild-charter.yaml:18` (the source citation), `backend/AppBootstrap.ts:129`,
`lib/config/AppSettings.ts:526`, `lib/credential/Credential.ts:53`, `PackLogic.ts:1519`, `platform/agent/Extra.ts:19`,
`platform/agent/Beast.ts:25`. Restore the "Rejection ships no TS" checks in
`trade-mining/src/__tests__/exemplar.test.ts` and `trade-dairying/src/__tests__/venues.test.ts` to scan the whole
Rejection tree under `test-fixtures`.
**Accept:** both pack suites green. **Commit:** `chore(launch-world-fold): audit leftovers`.

### W1 — the counter sells to the trade only (D1 – D3)

✅ **Done (checks owed).** `tradeOnly` + `tradeRefusal` + `settleHere` (one settle path that refuses a cash fallback) on
`ConsignmentShelfMixin`; `payingHouse` on `ForSale`. The missing-line throw is `requireTradeLine`, asked in `Stock.onCreate`
and at every sale — a new mixin `onCreate` would rise `lint:on-create`. **Owed (box overloaded):** `tsc --noEmit`,
`pnpm test:near`; the new test and 22 lint gates are green (`act-nulls` red on master, `Conduit.ts` untouched).

`lib/retail/ForSale.ts` (`payingHouse`; `purchaserOf` over the same read), `lib/retail/ConsignmentShelf.ts`
(`tradeOnly`, the check in `sell`, `skin.sale` in `bought`, the hydrate throw), `lib/retail/Stock.ts` (the check in
its `sell`). Tests beside `Stock.staffing.test.ts`: a person on coin is refused and no ledger row is written; a
person on their own account is refused; a house buyer is served and charged; a house buyer whose account cannot
cover it gets the shipped broke line, never a cash sale; a row without the line throws.
**Accept:** the tests; `lint:counters`, `lint:mixin-clusters`. **Commit:** `feat(retail): a counter may sell to the
trade only`.

### W2 — the booth, the cart and the fare (D4 – D11, D13)

✅ **Done (checks owed).** `TpaBooth` (one at a time, show-out on the game clock, arrival priority, the lines) seated by
its console's `onCreate` (`lint:on-create` at its ceiling, so the booth has none); `teleport`'s `narration` + `hauling`;
fares per place with `plateMaxKg` on the CONSOLE (the owner's correction: the freight console stands free — no booth
`plateMaxKg`/`entryMedia`); `settleFare` takes the network share per place; D9 lives in `check-location-graph.ts`
(the real reader); `hints.tpa.first-jump` declared on `Avatar`. **D13 moves to W5** (the ticket-agency ruling).
**Owed (box overloaded):** `tsc --noEmit`, `pnpm test:near`, `lint:location-graph`; 16 + 3 + 1 new tests and 13 cheap
lints green. **Gap for W3/owner:** a cart hauled to a console in a booth is carried inside the walkers-only booth.

- Kernel: `lib/spatial/Mobile.ts` (`narration`, `hauling`); `lib/character/Avatar.ts` (`times`);
  `LocationGraphRegistry.travelOf` (D9); `lib/config/AppSettings.ts` (two keys).
- tpa: `src/thing/TpaBooth.ts`; `src/lib/FastTravel.ts` (`housing`, places in `priceRide` / `quoteRide` / `ride` /
  `renderDepartures` / `sellTicket`, `publishedStops`); `src/thing/TpaTerminal.ts` (the `tpa-ticket` handler and its
  registration in `onCreate`); `content/settings/fasttravel.yaml` (the two dials — values from G6);
  `content/system/tpa/thing/` a booth **kind** and a console **kind** (abstract rows carrying § The TPA booth
  item 3's prose and details: cabinet, tube, gauge, screen, lever, plate) so a street's rows state only where they
  sit and where they go.
- Tests (`tpa/src/__tests__`): arrival lands inside the booth; a second body is refused; an arrival shows an idle
  occupant out first; the timers run on the game clock and cancel on exit; the street hears the three lines and the
  occupant is not listed from outside; a hitched cart arrives hitched and is charged its place; carried goods are
  free; overload blocks before any draw or charge; a ticket rider with a cart pays only the cart's place; the first
  jump's line is said once per character; a node with no housing prices and narrates as before (the regression
  pin). Kernel tests beside `Mobile`: `hauling: "carry"` keeps the hitch, the default still severs and says so.
- Verify while building, and record: an occupant inside a shut booth can `out` and a walker can `go booth` (the
  coach's shape); if a shut seal blocks either, the booth stays open and hides its occupants by the read the test
  names. `look plate` inside resolves a booth detail; if not, the plate is a detail of the console.
**Accept:** the tests; first-hour's TPA unit tests re-based and green; `lint:duck-typing`, `lint:instanceable`.
**Commit:** `feat(tpa): the booth, a hitched cart on the plate, fares per place`.

### W3 — the street (D18 – D20)

✅ **Done (checks owed).** Pack `eternal-city`: 10 places + booth/console + free freight console, 4 trade counters (a
`kind/trade-counter`), 53 imports, Goodkin's branch, intertie/feeder/Compact Utility, Locality under
`Locality/terminus/` (the family folder was at its cap); row test `server/src/mud/world/eternal-city/__tests__/`.
**Owed:** owner OK for ratchet rises (`lint:row-repeats` thing +5 · idea +13 · place +1; `lint:folders` subject +10)
— not raised; `tsc`, `test:near`, `lint:location-graph`, `lint:reachability`, `lint:locations`; Goodkin's *"Hello,
neighbor."* lines need a `skin` on `BankCounter` (code) — not written.

New pack `packages/content/eternal-city/` (`pack.yaml`, `package.json`, `README.md`; add it to the root
`package.json`). Rows, all prose from § 6o under its prose rule:
- zone `content/world/eternal-city.yaml`; a Locality `/stuff/idea/Locality/market-street` named *Market Street*.
- **places** (10): three street rooms (each *Market Street*), Goodkin's branch, the Greengrocer, the Grocer, the
  Wine and Spirits Merchant, the Trade Court, Restaurant Supply, an Alley — with § 6o's lookable details as
  `details:`; **booths** (2, with their consoles): the TPA booth on the corner (the eleventh room), the freight
  booth on the dock (`entryMedia: [ground]`). Consoles: `boardLabel: Market Street`, keywords for `teleport market street`,
  `routes: [{ to: /world/lounge/thing/terminal, fee: 1 }]`, the cell (D20).
- `idea/state-outfit` (abstract; the office appoints); four shop Businesses extending it (no positions, `banksAt:
  goodkin`, `operatingLocations: [room, counter]`); four `Stock` counters (`staffingPolicy: self-service`,
  `tradeOnly: true`, `skin`, `stockLines`, `prices` from § 6d) described as each shop's machine; the import rows
  (D19) in a folder per shop.
- the bank: a `BankCounter` (`corpoKey: goodkin`, the test row's `terms`) described as the wall of machines, its
  plain lines in `skin`; the branch Business (`charter: [bank]`, no positions). The card kiosk is a detail.
- power: the `Intertie` in the alley, one `Feeder` down the street, the `Utility` (*Compact Utility*, extending
  `state-outfit`), electric lights as loads in every room and lampposts on the three street rooms, the
  greengrocer's cold case. Follow `docs/subsystems/energy.md` §§ Feeders, Street lighting, Terminus as shipped.
**Accept:** the content lints in Convention conformance; a pack test (`eternal-city` has no `src/`, so in
`trade-shopkeeping/src/__tests__/pack-rows.test.ts`'s style under the server's content tests) asserting every § 6d
line present at its price and every counter trade-only. **Commit:** `feat(eternal-city): Market Street`.

### W4 — the lounge and the carter point at the street (D12, D14, D15)

✅ **Done.** All 46 par lines name a street shop + import exemplar (kegs `rewardPerUnit: 2`/L = 40z a keg, the nearest
whole rate over G12's 35z); lounge terminal → both street consoles; born-with key in the lounge's settings; hand truck in
the bar (no cellar room — G9 gap). Haulage: kind `/trade/haulage/idea/kind/carrier`, Terminus venue rows into
test-fixtures (the carter and warehouseman stay in the pack); Market Street Carriers (extends `state-outfit`) + carter
with a travel card; `hauls` gains the gate leg, category buying to measure, and delivery onto a fixture. Imports moved
into family folders; shops `Hall`, yards `Locale` (W3's `destination-is-a-kind`). #292 filed (86 list).
**Checks (2026-12-12):** `tsc --noEmit` (server, all packs) clean, 1:33; `test:near` 8:39 → 7 failures, all fixed and
re-run singly (row-repeats/location-graph census tests, logistics, PackLogic.discover 69→70, two Terminus
integration tests); packs: trade-haulage 40 (11s), tpa 65 (14s), transport 160 (28s), test-fixtures 298 (63s),
trade-hospitality 35 (19s); lints `location-graph` 1:07, `reachability` 13s, `locations` 17s, `row-repeats` (ceilings
lowered: thing 846, idea 1723, place 422) and 20 more green. **Red:** `lint:folders` subject 847/841 — the new pack's
own root and four branch folders and W3's `Locality/terminus`; no ceiling raised. **Owed:** the fold's
`launch-world-fold-live` step 5/6 (the lounge now lists Market Street); the carter's lounge legs (`journey` inside the
lounge warren) are unproven until W6's drive.

- `saxonberg-lounge`: par lines' `supplier` and `exemplar` (G4, G5 bound which); the terminal's route →
  the corner console; `settings/lounge.yaml` gains the born-with key; a hand truck row (a `Cart`, extending the
  commons handcart) as a prop of the bar (G9). `package.json` gains `eternal-city`.
- `test-fixtures`: delete `settings/fasttravel.yaml`; fix census 6's tests.
- `trade-haulage`: extract the carrier kind; `git mv` the Terminus venue rows to `test-fixtures` (census 7, then the
  P26 grep); `hauls.ts` gains the gate leg, with a unit test over a two-extent fixture.
- `eternal-city`: the carrier house and its carter on the Trade Court (blocked on G10), with `gates:` for the
  street ↔ the lounge and the travel card.
**Accept:** `lint:content-refs`, `lint:reachability`, `lint:wire-content`; no live row names `/world/terminus`
among #290 items 1, 2, 3, 9 (a grep with a positive control); `logistics.wire.test.ts` green against the moved
Terminus rows. **Commit:** `feat(lounge): the bar buys, banks and rides at Market Street`.

### W5 — Dave takes on runners (D13, D16, D17)

✅ **Done (checks owed).** First check passed: a domain effect runs AS THE NPC (`converse` opens as self; pinned). Re-planned in place: `call-out` cannot compel Dave's body (keeper rule), so `NPC.answerCall` walks him as himself; the agency grant is the realm-authored `tpa.agencies` dial read by `FastTravel.issueTicket` (the TPA pack names no realm), not a field on the Authority row; effects registered in `NPC.onCreate` (no new `onCreate`). **Owed:** `test:near`, wire drive of steps 12a–d. **Gap:** Dave's roster starts at 10, the line says noon; his 20–21 out-front stretch is the NPC content pass's.

`platform/content/kinds/venue-list.yaml`; `lib/employment/VenueEffects.ts`; registration in
`platform/idea/Business.ts` `onCreate`; two fact arms in `lib/npc/DialogueConversation.ts`; rows: the four
bartenders' *Looking for work?* choice (branching on `shift:/world/lounge/agent/dave`, with `call-out`), Dave's
choice (guarded `listed:… eq false`) whose node runs `venue-list` then `tpa-ticket` and says *"On the house. Don't
get lost."* (G7 for the other words). Before coding, confirm with one test that a domain effect runs with the NPC as
acting author; if it runs as the player, stop and re-plan this wave in place.
**Accept:** unit tests for the three handlers and two facts; `lint:document-kinds`; `docs/subsystems/npc-dialogue.md`
names the new effects and facts. **Commit:** `feat(lounge): Dave takes on runners and hands the ticket`.

### W6 — the drive, the walk, docs, the MR

✅ **Done (drive 11/17; six steps blocked — owner decisions below).** Master merge: already current (0 behind,
nothing to merge — ledger: no impact). Fold live drive step 5 now asserts the lounge board lists Market Street; step 6
unchanged. `packages/wire/tests/eternal-city.dirty.wire.test.ts` drives all 17 steps in the narrowed live world;
`e2e/tests/launch-world-fold-walk.spec.ts` extended. Docs: fasttravel (console/booth, fares per place, carts, agencies
as the `tpa.agencies` setting — a departure for review), retail (trade-only), logistics (the cart exception, the
carter's gate leg), content-packs (the pack; 70 packs). **The drive found, and W6 fixed:** every street way was a
named way inside one zone, refused at load (no street room ever stood up) → cardinal ways, all `media: [ground]`; the
title cited no feeder → `powerBand: commercial`, `feeder: market-street-main:middle`; the main and the utility sat
outside `idea/grid/` so the grid never compiled → moved; `GridPowered` read a missing catalogue as `undefined` (every
metered room's look threw in a world nobody had stood the grid up in) and never loaded it → loads on use; the consoles
had no fare operator (*"this gate has no operator to collect the fare"*) → the Compact Utility operates both (a
departure for review); the carter's `out` is no verb → `go out`; a dialogue ending on an error was silent → logged;
the harness may stage a house's `appoint` and name a character (`$character`).

`packages/wire/tests/eternal-city-live.dirty.wire.test.ts` (the fold's live-world boot, `declareFile` packs plus
`eternal-city`); extend `e2e/tests/launch-world-fold-walk.spec.ts` to ride out, walk the street and ride back. Docs:
`fasttravel.md` (the booth, places, the cart), `retail.md` (trade-only), `logistics.md` (the exception; the carter's
gate leg), `content-packs.md` (the pack), new `docs/subsystems/market-street.md`; slates compacted at `/finalize`.
One full suite here. **Commit:** `docs(eternal-city): the drive record`, then the MR.

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| trade-only | `buy` (shipped) | the counter's `ForSale` | `tradeOnly`, `skin` on four rows | the room's `props:`; the par line's `supplier` | none new |
| the booth | `go booth`, `out` (shipped) | the vessel's entry exit, found by the booth's keyword | the booth row's `seatIn` and the place's `props:` | route → console → booth → place | `canEnter` |
| the ride from inside | `tpa`, `teleport` | `TpaTerminal`'s `peers` / `environment` — the console shares the booth with the rider; `nodeHere` searches `~reachable` | console row, `routes` | the lounge terminal's `armNetwork` | the stop's keyword on the console row |
| the cart's place | `hitch`, `teleport` | `HaulerMixin` (shipped) | the hand truck row; the freight booth's `entryMedia` | the bar's `props:` | the passage mode at the booth's door |
| the ticket | `talk` | Dave's tree | the effect names the gate and the stop | `StuffApi.singleton(gate)` in the handler | the choice's guard |
| born-with floor | — | — | the lounge's setting | settings install | — |
| the bank | `bank` | `BankMixin` | the counter row | the room's `props:` | — |
| the meter | `measure` | the intertie's reading (shipped) | the intertie row | the alley's `props:` | — |

Each fails closed and silent; W6's drive touches every row of this table.

## Acceptance-criteria coverage

| criterion | waves | drive |
|---|---|---|
| ride out, walk eleven rooms by day and night, ride back | W2, W3, W4 | 1 – 4, 9, 9a |
| every shop shows prices; a person refused, a trade buyer served | W1, W3 | 5 – 7 |
| open an account, deposit, read a statement | W3 | 8 |
| the bar restocks a short line and serves from it | W3, W4 | 10, 11 |
| #290 items 1, 2, 3, 9 closed | W4 | 1, 10; the W4 grep |
| goals beyond the criteria: Dave's ticket, the hand truck, fares per place, the overload | W2, W4, W5 | 12a – 12d |
| restart | — | 12 |

Unmapped: none. Bounded by gaps: G4 (ice is not restocked), G10 (step 10 needs the carrier row).

## Test & gate strategy

- **Unit:** W1, W2, W4 (the brain's leg), W5 as listed. **Lints:** the list above, per wave, never `lint:family`
  mid-build.
- **Only the drive can prove:** the live pack set boots with the street; the cascade load from the lounge; the
  carter's whole round trip; the restart.
- **The blocking drive** is all 17 steps, in a live world. Paces and staging:

| step | pace | staged by |
|---|---|---|
| 1, 2, 3, 5, 6, 8, 9, 9a, 11, 12b | instant | — (9a opens a second session; its show-out uses the row's wait, see below) |
| 4 | short | `stage` sets the world clock to night |
| 7 | instant | `stage` links the bar's account to the buyer's wallet (the keeper's `wallet use house` state) |
| 10 | short | `stage` removes a line's stock from the rail and advances the clock past the gig window |
| 12a | instant | `stage` sets the clock inside Dave's hours |
| 12c | instant | `stage` puts a keg on the merchant's shelf and buys it on the bar's account |
| 12d | instant | `stage` puts mass in the hand truck past the plate's limit |
| 12 | short | `restartWorld` |

  9a's show-out and 10's window are waits on the game clock: the drive advances the clock, it never sleeps. If the
  live world's harness cannot advance the clock, that tool is owed by this build (W6).
- **B2:** each checkpoint is made to fail once (a personal buyer served, a second body admitted, a cart left
  behind, the plate arming over its load, a dark room at night with the feeder cut).
- **Soak drive:** none of its own (requirements).
- `pnpm test` runs once at code-complete (W6) and once at `/finalize`.

## Risks & opens

- **The carter's round trip is new behavior.** Nobody has seen an NPC ride the TPA. Unknowns the build must settle
  in W4: whether a `Cast` NPC shows a line to a gate with a travel card; whether he can carry a 20 L keg in his arms
  (if not, the keg line is unserved and that is a finding for the owner, not a rescue rule); whether
  `job post --of` accepts an import row whose category matches by material tag.
- **Cash fallback at a trade-only counter.** D2 closes it by quote; a race between the quote and the settle could
  still clear in coin. Assert in the test that it cannot, and if it can, stop and ask (the money audit owns
  `settleSale`).
- **The acting author inside a dialogue effect** (W5's first check).
- **A sealed vessel as a booth** (W2's recorded check).
- **Size.** The booth's door and interior must fit a person, and the freight booth a loaded hand truck
  (`fitRefusal`); the rows author dimensions and W2's tests prove both.
- **Pack sizes against the par sheet.** A bag of ten limes must count as ten on `house stock`; if the sheet does not
  see into a bag, the greengrocer's lines fall back to single fruit at a posted price and the owner is told (§ 6d
  is theirs).
- **The 86 list finding** — an issue, not this build.
- **`master` moves.** Merge promptly; a sibling touching `FastTravel.ts` or `ConsignmentShelf.ts` is the likely
  conflict.
- **Deploy.** Content reset (already owed by the fold); `eternal-city` joins the deploy's pack set.

## Deferred seams

- The market run's money (grant, list, fee, receipts, match) → the market-run build; attach points: the runners'
  document, the hand truck, the freight booth.
- The Authority's repeat-blocker list, and folding the three venue lists onto one reader →
  [fast-travel-slate](../slates/engine/fast-travel-slate.md) § The TPA booth item 5.
- The lounge's terminal as a booth → the next TPA content pass (a booth row and a `seatIn` change).
- A derived TPA lane, so `journey` plans across the network and the brain's `gates:` retire →
  `docs/subsystems/logistics.md:121`, logistics-slate.
- Mana priced by the supply's owner → fast-travel-slate § Whose mana.
- Dave's day stations → the NPC content pass (daves-bar-slate § Meeting Dave).
- Clerks, brands, the card kiosk's fixture → their slates, unchanged.

## Critical files

- `docs/requirements/eternal-city-requirements.md`; `docs/slates/world/eternal-city-slate.md` § 6d, § 6o;
  `docs/slates/engine/fast-travel-slate.md` § The TPA booth
- `packages/content/tpa/src/lib/FastTravel.ts`, `src/thing/TpaTerminal.ts`, `src/thing/TravelTicket.ts`
- `packages/server/src/mud/lib/boundary/ExitableVessel.ts`, `lib/boundary/Exitable.ts`;
  `packages/content/transport/src/thing/Coach.ts`
- `packages/server/src/mud/lib/spatial/Mobile.ts` (`teleport`, `detachForTeleport`); `lib/slot/Hauler.ts`
- `packages/server/src/mud/lib/retail/{ForSale,ConsignmentShelf,Stock}.ts`; `lib/attendant/Attendant.ts`
- `packages/server/src/mud/lib/npc/{DialogueConversation,DialogueEffects}.ts`; `lib/banking/BankDialogueEffect.ts`;
  `lib/behavior/enforces.ts:150-185`
- `packages/content/trade-haulage/src/behavior/hauls.ts`; `packages/server/src/mud/lib/behavior/restocks.ts`
- `packages/content/saxonberg-lounge/content/world/lounge/{idea/business.yaml,thing/terminal.yaml,agent/dave.yaml}`
- `packages/content/test-fixtures/content/world/terminus/city/{general-store,counting-houses}/` and
  `.../terminus/idea/{crown-outfit.yaml,grid/}` (row exemplars)
- `packages/wire/tests/launch-world-fold-live.dirty.wire.test.ts` (the live-world drive's shape)
- `docs/subsystems/{fasttravel,retail,attendant,energy,npc-dialogue,logistics,content-packs}.md`

## Time to merge (estimate)

| part | work | hours |
|---|---|---|
| W0 | comments, two tests | 1 |
| W1 | one rule, five tests | 2 – 3 |
| W2 | the booth, the cart, the fare; the largest code wave | 7 – 9 |
| W3 | about 100 rows of content and prose | 6 – 8 |
| W4 | repoint, the haulage split, the brain's leg | 5 – 7 |
| W5 | three effects, two facts, five trees | 3 – 4 |
| W6 | 17-step drive, walk, docs, one suite, MR | 5 – 7 (spent ~8; 6 steps await the owner's gaps) |

About four build days to an open MR, once the gaps that block (G1, G2, G6, G10; G3 and G7 for their rows) are
answered. Review is likely to be about W2 (the ride's shape) and W5 (effects on `Business`); `/finalize` adds one
suite and covers the fold as well.

## Drive record

W6, 2026-12-12, one narrowed live world (every non-testOnly pack, 69; WIRE_PORT 2033), `eternal-city.dirty.wire`
then `launch-world-fold-live.dirty.wire` (21 min). **11 / 17 steps driven green.**

| step | result |
|---|---|
| 1 | ✓ board lists Market Street *free* (and The Trade Court) — marked *✗ not yet* for a newcomer (gap 1) |
| 2 | ✗ by ticket (12a); the arrival at the corner is driven via a staged second newcomer and in 9a/9 |
| 3 | ✓ eleven rooms, all lit by day |
| 4 | ✓ lit at 22:00 (street + Grocer + Greengrocer); B2: intertie contract to 0 → *The lights go out. It is pitch dark* |
| 5 | ✓ four counters, § 6d lines and prices |
| 6 | ✓ the Grocer's TRADE ONLY line, balance unchanged |
| 7 | ✓ staged buying seat: *The register rings. You buy a bottle of tonic water for Dave's Bar. (2 zorkmids)* |
| 8 | ✓ `apps install goodkin`, `bank open`, `bank deposit coins` (20 staged coin), statement (no *Hello, neighbor* — W3 owed) |
| 9a | ✓ console + plate read (`look lamp` is ambiguous with the corner's lampposts); *Someone is in the booth.*; *The console chimes.* then *…twice and the door folds open.* and shown out |
| 9 | ✓ ⊙1 paid from the account, Market Street ✓ on the pass |
| 10 | ✗ no keeper in the bar at 08:00 on a weekday (`--on mara` matched nothing) and no house money (#295) |
| 11 | ✗ follows 10 |
| 12a | ½ — off shift *"Dave's gone home. He's in from noon."* ✓; on shift the bartender's lines and *Dave comes out from the back.* ✓, Dave walks in ✓; **Dave's choice fails**: the runners' write is refused (*you don't have permission to write that document*) — the acting author inside a dialogue is the PLAYER (labor plane), so `venue-list` and `tpa-ticket` run as the player (gap 2) |
| 12b | ✗ follows 12a (no ticket) |
| 12c | ✗ the hand truck cannot leave the bar: the lounge↔bar way admits feet only (*You can't drag the cart that way.*) — the way is wired in `LoungeWarren` code; a kind with `media: [ground]` was tried and broke the way, reverted (gap 3) |
| 12d | ✗ follows 12c |
| 12 | ✓ restart, the street stands, the account is as left |

Fold live drive: 6 / 6 ✓ (step 5: the lounge terminal lists Market Street). B2: steps 4 and 6/7 (refused vs served)
and 12a's off-shift half each shown failing once in this run; the rest were shown failing in the iteration runs, not
re-staged.

**Gaps for the owner:** (1) a new player can't reach Market Street except on Dave's ticket (the board's *not yet*),
and a fresh character has no money for the ⊙1 ride home — stranded without staging; (2) dialogue effects that write
as the house (W5) meet the authorship doctrine — decide whether the house's act inside a talk is authored by the NPC;
(3) the bar has no back door (G9) and its one way takes no cart — where does the hand truck leave from?; (4) the
transcript's unquoted `teleport market street` is refused (*quote a name with a space*) — `teleport market` works;
`out` is `go out`; (5) houses boot at zero in a live world (the bar can't fund a bounty, the carrier can't buy).

**Verification (W6, once, after the fixes):** live world as above. Default test world (51 min): launch-world-fold.wire
3/3 ✓, first-hour 18/19 (step 19's restart timed out at 10 min), aether-devices 25/28 (12, 13 a dorm charger never
powers; 18 a gate) and logistics.wire 9/12 (the Wharfside depot and the yards read *something* — unlit), hundredth
skipped. A rerun filtered to those steps was not chainable and is not evidence. Whether the aether/logistics reds are
this build's `GridPowered` change is **not settled**: the change reads the catalogue as before in a test world (it
stands), so the suspect is time of day, but it was not proven. Browser walk (live packs, NODE_ENV=test for the clock
route): lounge → bar → menu → order → the lounge board lists Market Street ✓; it stops at the bartender's chip (*Dave
comes out* not seen) — the walk's Dave half follows gap 2. `test:near` (9 min): 2 ratchet reds, both fixed and re-run
green (duck probes 446 → 445, re-pinned; wire-content 130 → 131, a test-only rise for this drive). Pack suites: tpa 73,
test-fixtures 298, trade-haulage 40, energy 186 ✓ (eternal-city, saxonberg-lounge have no `src/` tests).
`lint:family` (14 min): 8 of 131 red → fixed here `duck-typing`, `water-posture` (`waterSource: none`),
`reachability` (`stop` is a citation), `test-content` (W5's tests on `/test/` paths); **still red:** `folders` 848/841
(the owner question), `act-nulls` 171/169, `mass` 228/205 (W3's import rows and consoles state no mass), `openings`
(the Market Street carter's seat states no `hiring` — an owner call under G10).

### Fix round 1 (2026-12-12)

- **Regression check, default test world.** *aether-devices* 25/28 → **28/28**. The cause was the branch's: the Terminus
  intertie stood up **twice**. The grid's `singleton` read raced the goods-yards props clone, and the server log said
  *"did not stand up … found 2"*. Logs from worlds built on master show no duplicate. With that, the main ran on the
  aqueduct house alone, and the dorm charger's 10 W shed the premises whole (*The lights go out.*). Fix: `Intertie`
  composes `SingletonMixin`, as a TPA terminal does. *logistics.wire* stays **9/12**, and those reds predate the
  branch (#300): the quay and the yards read dark at the boot hour, and `ship implant` ships something no avatar is
  born with since aether-devices.
- **Lints.** `mass` 228 → 188, re-pinned. The fixes sit on the kinds: the spirit-bottle kind states its glass, the
  city-gate kind 400 kg, Market Street's trade-counter kind and bank wall a mass. `act-nulls` 171 → 169: the W1
  `tradeRefusal` null is an `@nothing`. Owner rulings applied: `folders` ceiling 841 → 848 (+7 at the eternal-city
  pack), and the carter's seat is `hiring: reviewed` with no ad, so it is closed to players.
- **Transcript.** `teleport market`, `go out`.
- **`look lamp` at the corner.** The console kind's tube keyword `lamp` became `gate lamp`.
- **12a, authorship (coordinator A).** Inside a talk the acting author is the player, because `runAsSelf` sets only
  the actor. `venue-list` now files the list **as the house** (`DocumentApi.saveAsBusiness`, kind `filed: business`).
  The house is the one operating where the speaker stands. The list moved to `/world/lounge/idea/business/records/
  runners`. The W5 test was rewritten inside a player command frame: it was red before the fix with the live refusal,
  and is green after.
- **The hand truck's way (B).** The lounge↔bar way gets `media: [ground]` where `LoungeWarren` wires it. It was a
  kind row in the first runs; a new kind row raised `row-repeats` by one, so the medium is now set in code. Unit test:
  the haulage gate's two questions both ways, red before the fix. In the live drive the truck rode out of the bar
  (*out with the truck: The console chimes. Market Street…*). Why W6's kind attempt "removed the way" was not
  reproduced: in this round's runs the kind-row version wired and crossed.
- **Step 10 staging (C).** The reserve overrides are gone, so the houses fund the live way, by the opening advance.
  The keeper's beat fires on Mara's live body by path: `--on mara` missed her while she was live and posting. With the
  overrides gone, every post is refused (*you can't fund that reward*) and the grocer's keg sale too (*You can't
  cover a keg of ale*). That is #295, the owner item. Steps 10, 11, 12c (the keg), 12d (follows 12c) are red for it.
- **Walk (D).** The clock is staged after login, then one game hour for the roster tick. The look-register assertion
  expected TRADE ONLY, which only the refusal says. **Walk ✓** (1.1 min): lounge → bar → Dave's ticket → Market
  Street → home.
- **Live drive** (narrowed live world, three runs; the last is authoritative): **20/25**. Red: 10, 11, 12c and 12d
  (#295), and **12, the restart**. After the restart the account's roster came back empty (*no character on the
  roster*), with the newcomer at Market Street and the hand truck hitched. **Not diagnosed. Open.**

### Fix round 2 (2026-12-12)

- **Merge of origin/master (18 commits).** What it brought: docs and slates only, seven `docs/slates/**` files and no
  non-doc file. None of the drives' flows go through them, so every earlier run still stands.
- **Step 12, the restart. The character is not lost.** After the drive, the DB still had the account's
  `playerIds: [uFZxJ8…]` and its `holder_snapshots` row, saved at shutdown at `/world/eternal-city/place/merchant`.
  The character that failed was the staged street newcomer (`ec-street`), not the ticket runner. Its hitch had also
  failed (*"That takes both hands"*), so there was no hitched truck. In a re-login against that state, with temporary
  timing logs, `PlayerLogic.materializeAvatar` took **29.3 s**, then **57.2 s**. The time goes into
  `PersistableApi.materialize(PrimaryAvatar)`. The cold restore stands up Market Street: the merchant's 96-clone boot
  stock alone is 7.2 s, then the grocer, restaurant-supply and greengrocer counters, the consoles and the lounge
  terminal. `Login.enter` fully materializes every body before it sends the roster frame, and the harness waits 30 s
  for that frame. **Master has the same path:** the branch does not change it, and first-hour step 19 timed out the
  same way. The fix is not small: build the roster without materializing the body. Filed **#303 (critical)**, not
  fixed here. Step 12 stays red. The W6 run was green because the character was then restored at the corner.
- **House money (#295). No money code or setting was changed.** Ledger amounts are in minor units, 100 per zorkmid.
  - The opening advance **fires**. The bar: `advance` 5000 to `tmAKY3…`, contract `ENr8WS…`, at game t=371 s.
  - At t=54240 Dave's beat escrowed **3000**: a 6 L gin supply bounty, `offXNV…`, still unclaimed. Step 7's tonic
    took 182 + 18. That leaves the bar **1800 (18 zm)**.
  - Every restock post wants a 30 zm reward escrowed (`ContractLogic` escrowHold → *you can't fund that reward*).
  - 12c's keg is bought on the bar's house wallet at 30 zm (`merchant-counter` prices), which is more than 18 zm.
  - Market Street Carriers (`G4Ts…`) got its advance of 5000 at t=165669 and still holds 5000. It never bought,
    because no post existed.
  - So the float is smaller than one restocking beat, by design (treasury.yaml). Steps 10, 11, 12c and 12d are left
    red for the owner.
- **Runs.**
  - eternal-city live drive (reset:db, 20.2 min): 14/19 `it`s green. Red: 10, 11, 12c, 12d (#295), 12 (#303).
  - fold-live drive (reset:db, 19.0 min): **6/6**.
  - `lint:family` (`.build-phase` suite, 40.2 min): **131/131**.
  - `test:near` and the pack suites were not re-run. No source changed this round: all instrumentation was reverted,
    and the merge brought docs only.

### #303 — the roster before the body (2026-12-12)

- **The defect.** `Login.enter` called `PlayerApi.loadAvatarsForUser`, which materialized every body (and its whole
  surroundings: Market Street's counters, the merchant's 96 clones, the consoles) before `presentRoster` sent the
  frame. 29.3 s and 57.2 s measured; the harness's `awaitRoster` gives up at 30 s.
- **The fix.** The roster stands nothing up. For each `user.playerIds` entry, in order:
  - a **resident** body (multiplexing, a linkdead return, a sign-out still settling) is claimed (`claimForLogin`) and
    read live, exactly as before — it stays on `rosterBodies` and retires at Login's destruct if not chosen (D30);
  - every **other** body is read off its record: `PlayerApi.storedRosterBodyOf` → one `PersistableApi.storedViewOf`
    read of `holder_snapshots` (Named's name parts, `Organism._speciesPath`, `Visible.shortDescription`,
    `Avatar.lastSeen`, and the record's `place`). Species and standing are the same reads the live path made; the
    last location is the place's live presentation if it stands, else its row's proper name or description in its
    register (nothing stood up). The account figures read `User.accountSubjects()` (the body's
    `getAccountSubjects` now delegates to it).
  - **One difference:** the practice digest is omitted for a cold body — it is a fold over a live owner, and a body
    restored a moment before the roster had not folded it either.
- **Materialize happens at the pick only:** `Login.playCharacter` → `PlayerApi.loadAvatarForUser(user, playerId)`,
  the same per-body path `loadAvatarsForUser` ran (resident reuse + claim, else the shared in-flight clone of the
  seed row under `asIdentityPath`). `ConditionApi.reembody` and the test hooks also stand up only the one body now.
- **Census — readers of a body being live between login and the pick.** Before the fix the roster bodies were
  resident but never connected, and were retired at Login's destruct (D30), so no reader could rely on them past
  the pick; each reader below already serves a signed-out character.
  - presence / `who` (`PresenceLogic`, `connectedAvatars`): connected bodies only — roster bodies never counted.
  - contacts (`ContactsGroupProvider`, contacts controllers): durable identity paths; offline names via
    `storedNameOf` — unchanged.
  - social-graph relays + `notify` (`SocialLogic`): fire on `Avatar.enter`, which is the pick — unchanged.
  - reconnect machine / linkdead / the two-hour drop hold: the linkdead body is resident → live path + claim, as before;
    the sandbox circle reconnect runs before any load — unchanged.
  - the multi-body family (Primary/Shade/Sandbox): keyed on the playerId; the pick loads the primary and
    `ConditionApi.embodyForSession` makes the shade — unchanged.
  - `ConditionApi.reembody`: now loads only the identity's own body (siblings stayed records — before, it stood up
    and claimed every body on the account).
  - sleep (logout is a night): billed from `leftAtS` at the restore, which is the pick — unchanged; the roster no
    longer restores-and-recaptures unchosen bodies (it used to settle and re-save each one at Login's destruct).
  - mail and DMs to an offline character (`CommsMixin` held queues, court notices): delivered from the record at
    the pick's materialize; a sender between login and pick sees the character as offline, as for any signed-out
    character.
  - moderation / court / Compact / offices / votes / standing / streams (`findAvatarByPlayerId` readers): all have
    an absent-body path already (they serve signed-out characters) — unchanged.
  - estate (`touchEstate`): touched by acts and `Avatar.enter`, never the roster — unchanged.
- **Tests.** `Login.test.ts`: the roster is sent off the records in `playerIds` order with no load and no clone (red
  before: 4 failing against the old `Login.ts`); a resident body is read live and claimed; the pick loads only the
  chosen body. `player.test.ts`: `loadAvatarForUser` clones exactly as before and refuses an unowned id;
  `storedRosterBodyOf` reads the record in `Named.fullName`'s layout and matches a live body's `getFullName`.
- **/finalize re-runs:** eternal-city step 12 (the restart: re-login against a restored body at the merchant) and
  first-hour step 19 (the same timeout on master); any drive step that re-logs in (`awaitRoster`).

### /finalize drive (2026-12-12, after the audit fixes and the master merge)

One narrowed live world on a fresh local DB, run 6 (682 s): Eternal City **12 / 17**. Green: 1, 2 (via 12b), 3, 4, 5, 6, 7, 8, 9, 9a, 12a, 12b. Steps 12a and 12b turned green only after the answerCall and issueTicket gates moved to the acting NPC. Runs 1, 3 and 4 had the frame-caller gate, which denied Dave's call-out. Waived by the owner: 10, 11, 12c, 12d ("yes I waive whatever", 2026-12-12, the money audit). **Not driven, no waiver: 12.** After the restart, `look` timed out in run 6. Step 12 was green in runs 2 and 4. The flake is #305. Fold live 4–7 green in run 6 (fold step 7 red in runs 1–3 and 5, #305).
