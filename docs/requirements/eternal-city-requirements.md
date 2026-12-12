# Eternal City: Market Street — requirements

**Kind:** content
**Leads from:** content. One small kernel or pack rule, the counter's trade-only check; its first consumer is Market
Street's four shops.
**Scope estimate:** about 4 waves · blocking drive 12 steps · one new pack (`eternal-city`), plus saxonberg-lounge,
trade-haulage, tpa settings and trade-shopkeeping (the check) · no shared mechanism changes except the counter's check,
whose consumers the plan censuses.

**Built on the same branch as the launch-world fold** (owner, 2026-12-11: *"yes, build eternal city on this
branch"*). One verification covers both. The fold left the live world with a bar that cannot restock and a terminal
that goes nowhere ([#290](https://gitlab.com/panterasbox/saxonberg/-/issues/290)). Market Street is where the bar's
supplies come from, and it is the first stop on the lounge's terminal. Seeds:
[eternal-city-slate](../slates/world/eternal-city-slate.md) § 1–6o, especially **§ 6o (the rooms, decided room by
room)**, § 6d (prices), § 6e (the bank), § 6f (the terminal), § 6i–6k (counters, no clerks, state-owned).

## What already exists

- **Self-service counters.** A counter can attend a buyer with nobody behind it (the bar counter and the haulage depot
  already do). Prices are posted per line and the reset sweep restocks a counter to par.
- **The bar's supply lines.** The keeper reads the par sheet and posts a carriage job per supplier. A player or the NPC
  carter buys at the supplier's counter, delivers to the receiving bench and is repaid. Today all 37 lines name the
  Terminus distributor, which the fold made test-only.
- **Goodkin's machine counter** (banking with no teller) and Goodkin's app listing.
- **TPA terminals and routes.** The lounge's terminal exists; its one route points at test content.
- **Power.** An intertie and a feeder are rows; loads sit on a place's meter.
- **Nothing** exists at `/world/eternal-city`. **No rule** limits a counter to trade buyers.

**Therefore what is genuinely new is:**
- the street, its eleven rooms and its four state-owned shops, as rows;
- the item rows for the eight bar lines nothing makes yet;
- the lounge repointed at the street;
- one rule: a counter may sell to the trade only.

## Goals

- A live world has **Market Street**: eleven rooms as § 6o writes them, lit and powered, reached from the lounge by
  TPA.
- **The bar restocks again.** All 37 of its supply lines name a Market Street shop, and a short line is bought and
  delivered.
- **The bar banks at Goodkin's Market Street branch**, and any player can bank at its machines.
- **Market Street sells to the trade only.** A business's buyer is served; a person buying for themselves is refused,
  politely, by the counter's own rule.
- **A new player is born with the lounge's terminal**, and a first ride to Market Street registers it.

## Non-goals

- **The booth-shaped terminal and the freight terminal**, carts riding the TPA, and fares per place or freight
  (#283). A plain terminal stands on the corner for now. **Destination:** a TPA build (fast-travel-slate § The TPA
  booth).
- **The market run as a player job:** the spending grant, the list as paper, the fee per shop, receipts, the keeper's
  three-way match, substitution, Dave's ticket and the runners' list. Until it ships, the NPC carter restocks the bar,
  because trade-only turns a player's own wallet away. **Destination:** the market-run build, after the money audit
  (it moves the bar's money).
- **The NPC float sweep.** **Destination:** the money audit or 0c.
- **Brands on the merchant's bottles.** **Destination:** branding-slate. Goods are unbranded, labeled by importer.
- **Rescuing the Moderators' Guild and the show's business.** **Destination:** Saxonberg's B Street.
- **Swapping the TPA's battery as a player job.** **Destination:** eternal-city-slate § 6f (left).

## Placement

- **A new pack, `eternal-city`, rooted at `/world/eternal-city`** (slate § 1, § 6n). It is a live pack, not test-only,
  and permanent: the market district of the real Terminus.
- **The trade-only rule belongs to the counter**, beside the self-service policy. It is a value on the counter's row,
  so a second trade-only shop is rows only. A private copy of the game would want it, since it is a general shop
  rule.
- **The carter's live home moves to Market Street's trade court** (its rows name Terminus today: #290 item 9).
- **Ownership:**
  - The shops and the utility are owned by the Compact, with the Prime Minister's office appointing (§ 6k).
  - The bank branch is Goodkin's.

## Collisions

- **The lounge and the bar:** their supply lines, bank and terminal route change. The keeper, the bartenders and the
  cellar are unchanged.
- **The haulage carter:** gains a home on the trade court; it now buys at Market Street.
- **#290's break list:** items 1, 2, 3 and 9 are fixed. The rest stay listed.
- **The Terminus distributor** (test-only) is unchanged; tests still use it.

## The surface

**The command sheet:** no new verbs or options. Existing verbs at new places:
- `buy` and `look` at the four counters;
- `bank` at Goodkin's machines;
- `tpa` and `teleport` at the two terminals;
- `measure` at the intertie's meter.

**How a person gets the verbs:** as today. A shop counter's asks come from the counter; the bank's from its machines;
the TPA's from its terminal.

**The transcript:**

```
> tpa                                   (at the lounge terminal)
  Market Street      ✓
  Ride with `teleport <stop>`.
> teleport market street
  …the jump…
  Market Street
  [the corner: grey slabs, green iron lampposts, unbroken shopfronts…]
> go <shop> / look counter               (the grocer)
  THE REGISTER WILL ATTEND YOU
  [the lines and their prices — tonic water 2z …]
> buy tonic water                        (a player on their own money)
  The register stays silent. A card in its window reads: TRADE ONLY.
> deposit 5                             (at Goodkin's)
  Hello, neighbor.  …  There you go, neighbor.
```

A trade buyer's purchase reads as each shop's machine line (*The register rings.* · *The whistle shrills down the
tube.* / *The dumbwaiter rises.* · *The tube thumps.* / *Something rattles down the rollers.*), then the existing
sale line.

**What others see:** the existing lines for arrivals, purchases and the jump. Nothing new.

**Names:**
- the stop and every street room: **Market Street**;
- the shops: **the Greengrocer**, **the Grocer**, **the Wine and Spirits Merchant**, **Restaurant Supply**;
- the bank: **Goodkin's, Market Street Branch**;
- the other places: **the Trade Court**, **an Alley**;
- each good's label: *Imported by <shop>, Market Street*.

**Defaults and settings:**
- the live `fasttravel.bornWithNodes` names the lounge's terminal;
- the street's terminal has one big battery, sized never to reach grey (§ 6f);
- the counters are open around the clock.

**Costs and who may:**
- prices as § 6d's list, in whole zorkmids;
- the ride out from the lounge is free; the ride back is the TPA's posted price;
- the shops sell to the trade only;
- the bank is open to everyone.

**What happens on its own:**
- the reset sweep restocks the counters to par;
- the keeper posts carriage jobs when the bar runs short;
- the carter covers what no player takes. All of this ships as is.

**The law's notes:** the shops are Compact property (§ 6k). The Terminus Charter is unchanged. Nothing is owed to the
code here.

**The author's surface:** a counter row gains a trade-only value. A second shop is rows only.

**Who carries it:** no new state of a body or person.

**The examples it ships:** four self-service, trade-only, state-owned shops, plus one machine bank branch. Each tells
§ 6o's story: *the street that runs itself.* Lens 2 decided it: everything is rows.

**The screen:** none.

## Surface decisions

- **The trade-only rule ships now** (owner, 2026-12-11), not with the market run, to protect the launch economics.
  Until the run exists, the carter restocks the bar.
- **A plain terminal on the corner** (owner, 2026-12-11) stands in until the booth.
- **Prose follows § 6o:**
  - plain lines for anything read repeatedly;
  - rich descriptions with lookable details;
  - no prose that claims a changing state (#108).

## Lens pass

1. **Pedagogy:** a real pour cost (20–25%) sets the prices. An import price is a ceiling (grain).
2. **Expression:** a second street, shop or bank is rows only. This limb decided the trade-only value on the row
   rather than in code.
3. **Immersion and participation:**
   - 3a. A street with nobody in it, said honestly: machines, no clerks.
   - 3b. Players can't do the run until the market-run build; recorded as a gap.
4. **Values:** trade-only. The owner ruled it now.
5. **Continuity:** the plain terminal is replaced by the booth with the same commands. The street stays when
   Terminus is built.
6. **Economy:**
   - The bar's restock loop closes again.
   - The state's shops' takings are the state's.
   - Imports are free of money.
7. **Governance:**
   - The Compact owns the shops, and the Prime Minister's office appoints.
   - Goodkin is a corpo bank on state ground.

## The drive

### Blocking drive (a live world: the deploy's own pack set)

1. `instant` · player — At the lounge terminal, `tpa` lists Market Street. A new player was born with the lounge's
   terminal.
2. `instant` · player — `teleport market street` arrives at the corner; `look` shows § 6o's corner.
3. `instant` · player — Walk all eleven rooms by their ways and `look` in each. Each describes itself, and none is
   dark.
4. `short` · staged — At night (the clock staged), `look` on the street and in two shops: lit.
5. `instant` · player — At each of the four counters, `look counter` lists its lines and § 6d prices.
6. `instant` · player — A player buying on their own money is refused with the trade-only line, and no money moves.
7. `instant` · staged — A trade buyer (staged: the bar's account) buys at the grocer. The machine line shows, the
   goods are in hand, and the bar's account is charged.
8. `instant` · player — At Goodkin's: `bank open`, `deposit`, `statement`.
9. `instant` · player — `teleport` back to the lounge (paying the posted fare). Market Street is on the rider's pass.
10. `short` · staged — The bar runs short of a line (staged). The keeper posts the job; the carter buys it at Market
    Street and delivers it to the bench; it reaches the shelf.
11. `instant` · player — At the bar, `order` a drink whose stock came from step 10: served.
12. `short` · player — Restart the world, and log back in. The street, the account and the delivered stock are as left.

### Soak drive

None of its own: the bar's weekly restock cadence already runs in the soak lane's bar drives.

## Acceptance criteria

- A player in a live world rides from the lounge to Market Street, walks its eleven rooms by day and night, and rides
  back.
- Every shop shows its prices. A player buying for themselves is refused; a trade buyer is served.
- A player can open an account, deposit and read a statement at Goodkin's.
- The bar, left to run, restocks a short line from Market Street, and a drink made from it is served.
- #290's items 1, 2, 3 and 9 are closed.

## Cross-references

- [eternal-city-slate](../slates/world/eternal-city-slate.md) § 1–6o
- [fast-travel-slate](../slates/engine/fast-travel-slate.md) § The TPA booth (deferred)
- [launch-world-fold-requirements](./launch-world-fold-requirements.md) (same branch)
- [retail.md](../subsystems/retail.md), [attendant.md](../subsystems/attendant.md),
  [banking.md](../subsystems/banking.md), [fasttravel.md](../subsystems/fasttravel.md),
  [energy.md](../subsystems/energy.md), [logistics.md](../subsystems/logistics.md)
