# Legal census — the law the shipped code already enforces

> **Status: CENSUS (2026-12-06).** The worklist for the received statutes. The
> owner: *"focus on what we actually have code for, and when we have code for
> the floor we'll write the legal code."* Three read-only sweeps (governance and
> justice · property and money · platform rights and measurement) listed every
> rule a player can be affected by that the code enforces today, with where it
> is enforced; key claims were spot-checked in code. Each rule here becomes a
> clause of a **received** statute (`process: founding`, in force since the code
> implemented it — draft constitution IX.4), with deliberation pointers to where
> it was decided. Designed-but-unbuilt rules (the floor, capital standing, the
> executive's six classes) are out until their code exists.
>
> Paths: `K/` = `packages/server/src/mud/`, `C/` = `packages/content/platform/content/`.
> ⚖ marks a rule that judges a person (lens 7: it needs a criterion and an appeal).

## Proposed statutes

| # | Statute | Covers | Rules |
|---|---|---|---|
| 1 | **Offices Act** | the eleven offices, founder default, seating, seat-held title, appointing authorities | §A |
| 2 | **Moderation Act** — drafted in class form (`law/moderation.yaml`); the Conduct Code is its own law; the Constabulary and the Moderators' Guild get their own **charters** (both built) | the Constabulary, holds and sentences, sanctions, notice, reports, the public log, the host filter, automod | §B |
| 3 | **Court Act** | moderation cases: filing, plea, contest, decision, lapse | §C |
| 4 | **Votes Act** | one ballot per account, secrecy, polls | §D |
| 5 | **Standing Act** | how influence is measured (II.1 *"as the law measures it"*) | §E |
| 6 | **Money Act** | conservation, currency, the mint lanes, banks, accounts, cash, fees | §F |
| 7 | **Treasury and Credit Act** | taxes, appropriation, the Arrival Note, the ladder, default, arrears | §G |
| 8 | **Estate Act** | absence: dormant, escheated, reclaimed (I.2's activity ground) | §H |
| 9 | **Title Act** | parcels and chattel | §I |
| 10 | **Commerce Act** | contracts and escrow, employment and hiring, retail and consignment | §J |
| 11 | **Access Act** | who may write what; the wizard axis; compulsion | §K |
| 12 | **Record Act** | what is kept about a person, resets, the sandbox, who may read what | §L |
| 13 | **Harm Act** | consent and the derivation of crime | §M |

⚠ **Not statutes:** measurement.md's kernel invariants that are physics of the
platform (conservation as arithmetic, no die between choice and outcome, the
server authoritative, transformation creates no matter) are **tier B — the
`Principle` record** (tech-tree-slate § 2a), not Compact law. Where an
A-article is about persons (derived-not-stored standing, readable measurement)
it lands in the Standing or Record Act. The constitution has no entrenched
schedule any more (VIII.2), so "amendable by nobody" is gone either way.

---

## A. Offices (→ Offices Act)

> ⚠ **Overruled 2026-12-06** (owner, data-and-backups-slate § 2): *"the founder is the PM, and that is the only rule
> that touches the founder"* — *"fix the founder default everywhere."* Items 2, 5 and 7 below (and B.3, and the jury
> pool's founder check) describe shipped code that the archive build changes: the founder holds the PM's seat, the PM
> seats every other office before ratification, and a vacant seat's duties rest with its appointing authority. The
> law receives the rule, not these lines.

1. Eleven offices, fixed in code: prime-minister, speaker-labor-house (renamed by the floor build), speaker-capital-house, speaker-consumer-house, central-bank-governor, minister-of-finance, minister-of-trade, registrar-of-corporations, high-constable, guild-master, show-owner. Each is `constituted` or `founder-established`. — `K/lib/governance/Office.ts` `OFFICE_APPARATUS`
2. An office no one was given is held by the founder's Compact character; vacating returns it to the founder; a seat is never empty. — `OfficeRegistry.holderOf` / `vacate`
3. Offices seat characters, never accounts; under `/compact` only an account's Compact character may be seated (the `polity` document at `/compact`, citing Offices Act 2.2), and the refusal never reveals which character that is. — `CompactLogic.seatRefusal` (`office-needs-compact-character`)
4. The founder is recognized only by an operator-set credential (`FOUNDER_GOOGLE_EMAIL` / `FOUNDER_TWITCH_HANDLE`), never shown; unset means no founder. — `OfficeRegistry.isFounder`
5. Only the founder may assign or vacate a seat. — `office.yaml` `requiresFoundingAuthority`
6. Anyone may read the roster. — `office list`, `CompactApi.officeRoster`
7. Outside seating, the jury pool and the default holder, no rule asks whether someone is the founder; authority goes through offices. — `isFounder` callers
8. The Governor alone mints and sets the reserve dials; the Minister of Finance alone appropriates from the treasury and sets the fiscal dials; the Prime Minister alone sets the Tier-B settings (`config`) and runs realm-wide `world:` queries. — `requiresGovernor` / `requiresFinanceMinister` / `requiresPrimeMinister`; `CompactApi.readWorldAs`
9. Whoever holds the Prime Minister's seat holds the platform's roots through the Office of the Prime Minister (`/compact/executive/organization/prime-minister`), and is an archwizard while seated (derived, never stored). — platform `pack.yaml`; `AccessRegistry.holdsPrimeMinister`
10. The High Constable appoints constables; the Guild Master admits guild members; the Sergeant at Arms (seated by the Speakers) appoints floor deputies. — `appointingAuthority` on the organization rows (the show-moderator seats were deleted — standing W4)
11. Every account acts in the Compact through exactly one Compact character (chosen, else the first); it cannot change while explicitly seated or holding an open conviction position; guests have none. — `User.compactCharacterId`, `CompactLogic.designateImpl`
12. Others see only an account's Compact character's name; the link between its characters stays closed. — `CompactApi.publicFaceOf`
13. A committee is whoever holds title over a subdivision; no one sits on every committee, the founder included; no titled group may enroll an NPC. — `CompactLogic.committeeOfImpl`; `lint:committees-are-players` (0)
14. The membership verbs (`court`, `office`, `committee`, `mod`, `conduct`, `government`) belong to every played body and no place can remove them. — `CitizenMixin`

## B. Moderation (→ Moderation Act)

1. Only a seat whose position carries a moderation grant may moderate: the High Constable ex officio and up to 5 constables; only Moderators' Guild members may be appointed constable (admission is reviewed). ⚖ — `ModerationLogic.coveringGrant`; `C/compact/executive/organization/constabulary.yaml` (`headcount: 5`, `hiring: members`)
2. The Constabulary's grant reaches the realm because a setting names it the realm organization; any other grant reaches only titled land. — `moderation.realmOrganization`
3. Only the jury pool (today the founder alone) may enter a sentence (permanent, account or network level). ⚖ — `ModerationLogic.mayJudge` → `inJuryPool`
4. Every act by a non-judge is a hold, clamped to the backstop (14d); for the pool, acts over `sentenceOver` (1d), account/network, or permanent are sentences. ⚖ — `classify`; `moderation.holdBackstop`, `moderation.sentenceOver`
5. A hold lapses on its own when its time ends; nothing is scheduled. — `Sanction.ts`
6. Default lengths: mute 10m, character ban 1d, network ban 7d; an account ban must state its length. ⚖ — `defaultSpan`
7. A moderator may act first and cite a rule within the cite window (10m); a cited rule must exist. — `amendImpl`, `moderation.citeWindow`
8. Emote-only and slow mode are forms of mute; a node-wide mode binds everyone there, moderators included. — `grantedAs`, `modeRefusalImpl`
9. Every act is recorded append-only with its seat (office or position, never a person's name); nothing in the fiction reads it. — `moderation_events`
10. The sanctioned person is told first: what, which rule, which seat, until when, how to contest — at once and at each sign-in while it stands. — `noticeNow`, `owedNotices`
11. A sanction falls on the account and binds all its characters (an unlinked relay chatter under their service id). ⚖ — `resolveSubjectImpl`
12. A mute refuses everything the person writes for others to read (say, emotes, DMs, channels, forum, press, wiki, status, polls, titles) at the node and everything it covers. ⚖ — `CitizenMixin.expressionRefusal`
13. A place ban stops entry by any means and puts the person out. An eject moves them to the nearest uncovered place (a realm eject ends their sessions); an eject has no duration and cannot go to court. A realm ban keeps the account at the door with only `court` and `conduct`. A network ban stops new accounts and guests from known addresses; it never locks an existing account in good standing. ⚖ — `beforeTraverse`, `wayOut`, `entryRefusalImpl`, `signupRefusalImpl`
14. No game verb or API ever shows an IP address. — `AccountAddress`
15. An account or network ban shows the evidence (account age, prior acts) and asks to confirm unless `--yes`; evidence never includes addresses or reporters. ⚖ — `evidenceImpl`
16. `mod delete` replaces a line with "removed by a moderator" wherever delivered. ⚖ — `RecordApi.retract` (gated to ModerationLogic)
17. A Twitch timeout or ban follows only if Twitch recognizes the seat holder as a moderator of that channel. ⚖ — `twitchPlan`
18. **The Conduct Code** (`C/conduct/current.yaml`, read by path, rule numbers never reused, readable without signing in): 1 go after ideas, not people · 2 no harassment · 3 no raids or brigading · 4 keep real lives out of it · 5 no hate movements or violent extremism · 6 no spam, scams, flooding or ban evasion · 7 nothing illegal; no sexual content involving minors · 8 play your own character; no AI agent plays for you. Crime inside the fiction is not covered. ⚖
19. Any player may report another, by line or by name, citing a rule; the report copies the reporter's own last 20 delivered lines, never third parties' private lines, and never a DM when reporting by name. No read reveals who reported. — `reportImpl`, `moderation.report.evidenceLines`
20. The queue holds unanswered reports and flags in a seat's reach; a seat may dismiss or mark a false positive. ⚖ — `queueImpl`
21. Every act and mode is in a public log with seat, node and rule, never the offender, reporter, notes, evidence or addresses; each person may read their own record; each seat's reversal rate is public. — `logRowOf`, `conduct mine`, `CourtLogic.reversalRates`
22. **Host filter:** the operator's slur list refuses matching whole words (look-alike and split spellings) on every shared surface and in every name; 1:1 DMs exempt; no seat can read or change it; repeated refusals (3 in 1m) flag a seat and the words are never kept. ⚖ — `HostFilter.ts`, `HOST_FILTER_FILE`
23. **Automod:** flood limit per person per node (burst 5, refill 12/min, repeats 3 in 1m) slows that person 1m and flags; first-hour accounts get burst 3, 4/min and no links; a node over 60 lines/min or 20 new accounts/min goes to slow mode until a seat lifts it (never the whole realm). A seat with a realm mute grant may move the dials within bounds, every override logged. ⚖ — `automodRefusalImpl`, `noteForBreaker`, `tuneImpl`

## C. The court (→ Court Act)

1. Any moderator's hold may go to court: the moderator files with `--propose`, or the accused with `court contest --entry`; one case per entry; only a live hold on one person qualifies. ⚖ — `CourtLogic.fileCase`
2. A proposed account or network ban takes effect only on uphold or plea; until then the hold is character-level. ⚖
3. Only the accused (the account the act fell on, from any character or the sign-in screen) may plead or contest. A plea accepts the proposal with no hearing. A contest needs a statement, happens once, and makes the case public under the accused's handle; before that the public sees "a player", and a pleaded case never names them. — `pleadInTurn`, `contestInTurn`
4. Only the jury pool may decide: uphold, lift, or vary to a stated length; every length the court enters is a sentence counted from the act. ⚖ — `CourtLogic.decide`
5. A verdict, plea or lapse is final; there is no appeal. ⚖
6. While a case is open or decided, no moderator may amend its act. A case lapses if its hold ends first (in practice the court must decide within 14d). — `amendRefusal`, `lapseEnded`
7. A contested case opens an advisory jury poll with hidden tallies; its totals are recorded beside the verdict and do not bind. — `contestCase` → `VoteApi.askFor`
8. Evidence is copied at filing only; a private line is shown only to the accused and the pool. Each party is told of each step once. Verdicts go on the overlay ticker; Court Day shows only on a pool member's overlay. — `fileCase`, `Case.told*`
9. The court hears moderation cases only; the fiction's governments have no trials. — `Case.matter = 'moderation'`

## D. Votes (→ Votes Act)

1. One ballot per account, whichever character casts it; re-voting replaces it until close; guests may not vote. — `VoteLogic.vote`, `Ballot` unique `(vote, voter)`
2. Every vote today is secret; when a vote closes by an act, only totals are kept and ballots are deleted. — `VoteLogic.open`, `end`
3. A vote has 2–6 answers. Only a running show's host (unmuted) may ask a poll; only its opener may end it; a court's vote ends only with its case. An ordinary poll's tallies show while open; a jury's stay hidden. — `Vote.ts`, `VoteLogic.ask`

## E. Standing (→ Standing Act)

1. Standing is shown only as a band (dormant · nascent · familiar · established · pillar; minimums 0/1/5/20/100), never a number. — `influence.bandThresholds`
2. Play standing = max(0, renown) × participation. Participation counts once per active 600s bucket with a recognized command. Make (labor) standing comes from others engaging with your released content, never your own, once per person per bucket. ⚖ — `ConsumerLogic.standingOf`, `ProducerLogic`
3. Standing decays in real time (participation and producer half-life 14d); renown in game time (esteem 7d, notoriety 30d); notoriety contributes nothing to governance. — settings `participation.*`, `producer.*`, `renown.*`
4. Renown is measured from reactions and being heard, never assigned. ⚖ — `RenownLogic`
5. Make and Fund belong to the account (summed across characters) and show only on the Compact character; Play belongs to each character. NPCs earn nothing, so the Compact is players-only by arithmetic. — `InfluenceApi.standingForHost`
6. A conviction position's weight ramps 0→1 over 7d and resets on a flip; every position carries the holder's whole standing; no verb uses it yet. — `ConvictionLogic`
7. Fund (capital) is **not yet earnable** — no stake ledger exists in code. (Capital Standing Act waits for its code.) — `StandingController`

## F. Money (→ Money Act)

1. No money is created or destroyed except by a mint or drain against the issuance sentinel; every other posting conserves. Only `postTransaction` writes the ledger, which is append-only. No posting takes a real account below zero. No leg crosses currencies, and no currency has an exchange rate. — `BankTransaction.assertConserving`, `BankingLogic.postTransaction`
2. One currency, the zorkmid; fiat, backed by nothing; amounts in hundredths, cash in whole zorkmids, coins of 1/5/25 that weigh something; an inexact cash payment is refused before money moves. — `Currency.ts`, `Coinage.ts`
3. No authored number may become money; a mint comes only from the perpetual, the discount window, the Governor's recorded override, or cash issuance. — `lint:no-authored-faucet` (0)
4. The perpetual mints to `moneyPerActiveMember` (10000) × active members on any treasury touch; the window advances principal less a 20% haircut at 8%/year; the Governor's override names its reason on the ledger; a retirement is in full with a reason, never over the balance. ⚖ (retire) — `reconcilePerpetualImpl`, `windowAdvanceImpl`, `overrideImpl`, `retire`
5. Cash enters only by issuance or withdrawal. Person-to-person cash is off the ledger and anonymous; payment by credential is recorded. Employment plays no part in moving money. Idle money never decays. — `settle`
6. An account belongs to an identity, one per owner per bank per currency. Only state organs bank at the Central Bank; a business banks where its `banksAt` says; no player is ever signed up without acting (an unbanked player's wage is skipped). — `actingActorKey`, `operatingAccountOf`
7. Opening, depositing and withdrawing are free; fees only on movement and convenience per the bank's Terms, with the corpo royalty (10%) off the top. A withdrawal may not go below the bank's minimum balance; cash withdrawals are capped per day (500; Circle members 2000). A branch pays only coin it physically holds. ⚖ (Circle cap) — `Terms.ts`, `withdrawalCapFor`, `floatTillImpl`
8. You may transfer only from your own account; a card has a spend cap and can be frozen; a proprietor's draw is refused if the business can't cover it; every leg has a kind from a closed list. — `PaymentCredential`, `payDrawImpl`, `LEDGER_KINDS`

## G. Treasury and credit (→ Treasury and Credit Act)

1. Every taxable sale pays sales tax (8%) collected from the seller; where the locality keeps a treasury, half goes there. On consignment only the commission is taxed; a creditor's share comes out after tax. — `salesTaxMinor`, `remitDemoTaxImpl`; `banking.salesTaxRate`, `banking.localTaxShare`
2. A paid fast-travel ride pays a network fee (15% + 1) to the transit authority, the rest to the city. — tpa `fasttravel.*`
3. The Minister of Finance may appropriate from the treasury to a named business or member; it moves money, never creates it. The Minister sets only fiscal dials and the Governor only capital controls and `reserve.*`; changes go on the setter's record. — `treasury appropriate`; `AppLogic.setSetting`
4. Every lending gate reads only the borrower's own ledger (rung 1: 3 completed terms purchases; rung 2: 2 repaid loans, cap 5000); an owed default bars both; each refusal names the numbers. Only a chartered bank with posted Terms lends. A loan has no due date: repaid as a share of inflow (10–50%), accruing per 360-day game-year. ⚖ — `ContractLogic.issueLoan`
5. A borrower with no inflows for 30 game-days while owing is in default when read, and the lender takes unbound goods on the pledged counter. A default stays on the record forever, but once satisfied the bar lifts. ⚖ — `reconcileLoansImpl`, `repossess`
6. Every newcomer gets an Arrival Note (20): no interest, no recourse, no labor owed, discharged by the first wage or after 30 active game-days. A business's first account gets a one-time interest-free opening advance (50). — `issueNote`, `openingAdvance`
7. A house pays arrears first, then a rung-2 draw if earned; otherwise the wage is refused and recorded as an arrear to the worker. A power bill that can't be paid posts nothing and becomes arrears — never interest, disconnection or seizure. — `payHouseWageImpl`, `writeArrears`

## H. Estate (→ Estate Act)

1. A member is active, then dormant after 30 real days absent, then escheated after 180; NPCs are never absent. ⚖ — `PlayerLogic.estateStateOf`; `estate.*`
2. A dormant or escheated member's (or closed house's) account refuses outflows; credits still land. A seat held by someone away 14 days is vacated for good (guild membership never). A house whose every keeper is dormant closes unless an NPC holds a position. ⚖ — `frozenReasonOf`, `vacateImpl`, `Business.isClosed`
3. An escheat: liens reconciled; the Note recovered from the balance without recourse; titles pass up the title tree or to an active beneficiary (with no parent owner, to the treasury); leases revoked; a kept house's account passes; the balance goes to the treasury as unclaimed property, reclaimable forever. Goods are never escheated. A returning member is paid every unclaimed row, which the treasury cannot refuse. ⚖ — `PlayerLogic.escheat`, `reclaimUnclaimed`

## I. Title (→ Title Act)

1. Title is written only by the gated parcel API and pack claims, never by content; authoring gives credit, never title. The owner of a path is the nearest covering parcel's holder (or the player in their own `/home`), else nobody — and every check refuses. A pack claim never displaces someone's title. — `ParcelRegistry`, `ParcelApi.ownerOf`, `grant`
2. Only the holder may subdivide, within its use's area band and the parent's floor space; unzoned land is `wild` and admits no use. — `refusalToSubdivide`, `landUseOf`
3. A title passes to a person only with the receiver's confirmation (to a group, the giver's authority suffices); every event is appended to a permanent chain of title. — `TitleTransferController`, `parcel_events`
4. A lease is a time-limited use right apart from title; keys are minted at sale, lease and provision and re-keyed on release. A buyer whose leased homes are below condition 0.5 may not buy or lease another. ⚖ — `grantUse`; residence `Ascent.ts`
5. Chattel: ownership is a row in a gated registry with a never-reused id; a good's owner is its stamp, else the covering parcel's holder, else its author; a made good belongs to the owner of its inputs (or of the vessel's contents); stacks of more than one bear no title; a bound title never moves; every transfer records its basis; holding another's good is custody, not ownership. — `ChattelRegistry`, `ChattelLogic.ownerOf`

### Decided for the Title Act — the lounge and the bar (owner, 2026-12-06)

Today both sit in one extent, `/world/lounge`, titled to the `lounge` group by the lounge pack (the bar's business is
`/world/lounge/idea/business`). The Title Act subdivides it:

- **The lounge → the Prime Minister's seat.** State property, a public place: public moderation (notice, the clause,
  an appeal, equal access, open records). ⭐ **The lounge alone is the backstop** newcomers can count on (it was
  "the lounge and Dave's Bar"); the one hard buffer.
- **Dave's Bar → the founder's Compact character.** Private property, the founder's *"personal Monticello"* to keep
  after standing the polity up (owner): full private latitude, house rules, the right to exclude. Transferred
  **before ratification, openly, in the chain of title**, so the members ratify knowing it.
- **The backstop for the bar's title** (owner: *"you need a backstop if I'm not a character in this domain"* —
  design for every instance): the bar is a subdivision whose parent is the lounge, so a holder who does not exist
  in an instance, or who escheats, passes the title **up the title tree to the lounge's holder, the PM's seat** —
  the escheat rule that already ships (§ H.3). ⚠ Gap to build: a pack title claim naming a person absent from the
  instance must fall to the parent parcel's holder rather than fail or vanish.

### The Offices Act drafted (2026-12-06)

`law/offices-act.yaml`. ✅ Paid by the floor build (2026-12-10): the Labor House's seat is `speaker-labor-house` in
code. ⚠ Still owed: the standing verb's "Make"; the **Guild Master and the Show Owner leave the office list** (private bodies' own heads); the Clerk of
the Courts is a constitutional office not yet in code.

### Charters drafted (2026-12-06)

- **The Charter of the Constabulary** (`law/constabulary-charter.yaml`) — its Schedule's three values live in the
  Constabulary's ROW (`headcount`, `wageRate`, `requires.member`), so the law-holds-the-number projection reaches
  content rows as well as settings; the qualifying-guild list is a list in law, one guild in the row today.
- **The Model Guild Charter** (`law/model-guild-charter.yaml`, status `model`) and **the Charter of the Moderators'
  Guild** adopting it. ⚠ Owed to the code: the Guild Master leaves the Compact's office list (`Office.ts`) — the
  guild is private (owner) — and becomes the guild's own head, elected by its members.

## J. Commerce (→ Commerce Act)

1. A gig's reward is held in escrow at posting, or the gig is not posted; only engine-verifiable conditions (delivery, supply, clean) may be escrowed; you may not claim your own gig; an exclusive claim lapses after 48 game-hours; payment only on request after the engine verifies; a breach returns escrow and permanently names the claimant. ⚖ — `ContractLogic`, `Condition.validate`
2. A wage is rate × game-hours on shift, paid at shift end; only the worker's own `clock on` starts a shift; a proprietor is never paid for covering their own house; a hired NPC unpaid 3 game-days quits. — `settleShiftWage`
3. Hiring may require only completed gigs, a discipline, a band, or guild membership — never species, lineage, trait, renown or wealth; every refusal names what is wanted and held. Only the appointing authority appoints or dismisses. ⚖ — `POSITION_REQUIREMENT_KEYS`, `lint:openings`
4. Cash tips go in the jar off-ledger; EFT tips go to the on-shift server; only an on-shift worker empties the jar. — `TipController`
5. A shop hands over nothing until payment clears. Consignment moves custody, not ownership (the consignor must own it, hold an account, and stay under the cap of 24); a sale pays a 15% commission. Terms counters price supplier ask + 25%; stocking prices rise with scarcity; an import asks a backstop until a local piece is shelved. A market stall rents for 5 from one of 12 pitches; a boat hire is paid up front, and overdue is a fact, never a penalty. — `ForSale.sell`, `ConsignmentShelf`, `Stock`, `MarketStalls`

## K. Access (→ Access Act)

1. Every permission check fails closed (no registry, a null or non-avatar subject); capability is title over a resource, never a tier; the nearest title decides; NPCs fail every check. — `AccessLogic`
2. The wizard axis means authoring TypeScript only, asked in exactly two places: writing a code file and `eval`. A code-file write needs the axis and title; any other write needs title; `eval` runs only inside a parcel you hold. Only an archwizard confers or revokes the axis; the world ships with no wizards. — `isWizard`, `sourceWriteRefusal`, `lint:wizard-axis`
3. Reading source and content is open to any signed-in avatar; running a query is not a capability; naming a class in a row is content (publishing a class is code trust). Installing packs needs title over `/compact/executive/organization/prime-minister`. The raw error console is the Prime Minister's alone. — `CatController`, `requiresPackInstaller`, `ErrorsRawController`
4. One body may make another run a command only if both view and controller allow it, and the body's own player is asked every time; speech, conferral, membership, giving money and meta-commands are never compellable. — `lint:compellable` (1)
5. Free movement is allowed only inside a single extent you hold; a lease is not authorship. — `TeleportController`, `heldExtents`

## L. Record (→ Record Act)

1. Nobody, wizards included, may read another player's stored frames; the server keeps a bounded window (2000); guests have nothing recorded; only moderation may rewrite frames (a retraction). — `RecordApi`
2. Every collection has a reset disposition; the nightly reset wipes all player state and keeps bans, ballots, votes, court cases, hires, the moderation record, documents, world content, the clock and settings; an enforcing reset may not arm unless the front door states the policy. ⚠ temporary (data-and-backups ruling 2). — `ResetPolicy.ts`, `ResetWarden.arm`
3. Sandbox: every collection has a write disposition; the circle scope rides the frame, never a parameter; only contacts merge out of a circle; money inside a circle never touches real balances; harm inside a circle convicts no one; the sandbox never opens code trust. — `CollectionPolicy.ts`, `SandboxLogic`
4. Nobody may read another's contact lists; nobody is told they were ignored or blocked; your notification rules never leak; online presence is public, the status word gated by `privacy.showStatus`; country of origin public, the IP never; the profile card's name, bio and chronicle show only to a viewer who recognizes you; your private opinion of someone shows only on your own view. — `ContactsGroupProvider`, `ProfileLogic`
5. Any measurement the platform makes of you is one you can read; traits show to their owner as pole + band, never a number; a player's competence and chronicle are theirs to show (an NPC's are facts). ⚖ — `standing`, `TraitsController`, `CompetenceController`

## M. Harm (→ Harm Act)

1. A death is a crime when a sentient was killed under lethal terms they did not consent to; a non-combat harm is a crime when the sentient did not consent; derived on read, so changing the law re-scores history. ⚖ — `deriveBlame`
2. The platform records harm rather than forbidding it; a snare is never agreed to; blame names the person and party, the actor's institution only on a crime. ⚖ — `AttackController`, `killerFor`
3. A splash weapon is refused unless every other sentient in the splash already stands under consented terms with the thrower (bystander share 0.15). ⚖ — `CombatLogic.mayDeliverToImpl`

---

## Conflicts the census found

### Code against the constitution (decide before the statutes)

1. ✅ *Decided: Labor (owner, 2026-12-06).* **The Labor House had its old chamber name in code** (and "Make" in the standing verb). The constitution names it the Labor House. One name must win. ✅ The seat is `speaker-labor-house` since the floor build (2026-12-10).
2. **Taxes and appropriation are ministers' acts in code.** The Minister of Finance sets the sales-tax rate and appropriates from the treasury; the Governor mints by override. III.7: *only the legislature may levy the polity's taxes or appropriate its money.* Pre-ratification this is fiat; at ratification these become either delegated discretion within a range the legislature grants (the deferred executive question) or legislative acts.
3. **The founder is the whole jury pool and the default High Constable** — files holds, enters sentences directly, decides contests of their own constables' acts, no recusal, no appeal. Legitimate below ratification (V.8 *pool of one*, IV.6 *once the law so provides*); the Court Act should say so plainly rather than leave it implied.
4. **The host filter refuses words** on every shared surface. VII.1: *no member may be sanctioned for the content of political expression.* A refusal is arguably not a sanction (no penalty; the flag after three is); the slur list is the manner of speech, not its politics. Worth a line in the Moderation Act.
5. **Conduct rule 7 says "not amendable".** VIII.2: no part of the constitution is beyond amendment — and the conduct code is statute, lower still. The rule is compliance (real law binds anyway), so the words "not amendable" should go.
6. **Seats are written directly** (`office_holders`), so seat-holding is not derivable from a ledgered act — VI.1's known gap.
7. **The nightly reset erases ledgers** — VI.2 (*never erased, only closed*). Temporary; ends with the livestream and predates ratification.

### Code against code, or doc against code (fix in the statute or the code)

8. **Privacy:** the profile card shows anyone a player's competence bands and renown band (and a recognizer the chronicle's last 5 deeds), while `competence <player>` and `chronicle <player>` refuse as "theirs to tell". Hiring reads an applicant's band with no presentation step.
9. **Votes:** any character of an account may cast its ballot; the doc says only the Compact character does.
10. **Show moderators** hold a position with no moderation grant — they confer nothing.
11. **Conduct rule 6** ("an alt used to dodge a sanction extends it") has no code.
12. **Docs out of date:** the `office` help says nine offices (eleven); banking.md describes an overdraft and retired float/opening capital; contract.md cites a breach regard penalty that doesn't exist; `reserve.*` is settable by the PM too (credit.md says the Governor only); record-layer.md's reset survivors list is stale; access.md says `config` needs the wizard axis (it needs the PM seat); measurement.md lists A2, A10, A15, B5 as enforced with no code or lint (A6 is combat-only; A16 convention only).
