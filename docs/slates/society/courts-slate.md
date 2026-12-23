# Courts slate — the pool, the clerk, the case, and the `court` verb

> **Maturity:** designed · 2026-12-03 (the moderation matter built in MR !774 → [court.md](../../subsystems/court.md); the fiction's courts are route 2)

> **Status: UNBUILT** — no case object, no jury pool, no docket, no
> courthouse. The substrate it rides ships: the harm-consent ledger with
> derive-on-read crime ([accountability.md](../../subsystems/accountability.md)),
> the office seat and its founder default
> ([governance.md](../../subsystems/governance.md)), seats-as-positions
> and locality jurisdiction ([civics.md](../../subsystems/civics.md)),
> bound channels whose audience is a group ([chat.md](../../subsystems/chat.md)),
> the notify policy, the append-only chronicle, contract breach as a
> durable row, and the per-instance chattel record.
> **Left:** a wizard's case under Access Act 6.1 (code written to get around a pen or to read what the law closes —
> 6.3's `state: uncodified`; the cms build named reading in 6.1) · the case object (matter · parties · fact record · claims ·
> verdict · remedy) · ⭐ the **pool** primitive — the venire, sortition at
> the moment of need, mechanical conflict exclusion, the widening rule,
> the founding pool of one · the **clerk** (an NPC seat executing rules)
> · the `court` verb and its lifecycle subcommands · the no-clock
> lifecycle (filed → served → answered → empanelled → decided → entered)
> · the two-sided append-only record (facts the clerk assembles · claims
> people add) · jurisdiction as situs, the `/compact` court on the same
> substrate · the closed matter vocabulary, **embezzlement first**, then
> the docket list (contested repossession · contested escheat · charter
> breach · condemnation · disbarment · Art. VI attestation) · the remedy
> menu + the judgment debt entered on the ledger · the docket card, the
> case card, the panel channel · the summons as a notification · the
> filing fee and the baseless-filing rule · the courthouse in Terminus ·
> appeal to the parent jurisdiction
> **Size:** a build
> **2026-12-02 (hiring review):** `CompactApi.inJuryPool` exists as the
> founding pool of one and moderation's judge asks it — the Courts build
> replaces its body.

> **Captured 2026-09-18**, out of the institutions conversation. It
> re-grounds the 2026-07-11 judiciary design (the pool as the anti-office;
> courts as the legitimacy substrate; a conserved remedy) against what the
> economic bootstrap and the institutions slate now produce — and moves
> **case #1 from condemnation to embezzlement**, because the bootstrap
> manufactures that case the day a player is hired at Goodkin. Design
> conversation, captured; not requirements.

See also:

- [institutions-slate](./institutions-slate.md) — a player at Goodkin
  holds a *position under a charter*; the court is where abuse of that
  position is decided. Its intake floor's "clean" reads this docket.
- [credit.md](../../subsystems/credit.md)
  — the ledger this court reads; repossession, escheat and default were
  all designed **not** to need a judge (Part 1 below says what is left).
- [enforcement-slate](./enforcement-slate.md) — *testimony as claims,
  never queries*; the two layers; and **where collection lives** — the
  court enters a judgment, enforcement collects it.
- [prison-slate](./prison-slate.md) — the far end of enforcement; not
  this slate's.
- [legal-code-slate](./legal-code-slate.md) — the law as content; a
  matter vocabulary is the seam between them.
- [attestation-slate](../platform/attestation-slate.md) — the Art. VI verification
  consumer: the same pool, the Compact's jurisdiction.
- [wizard-duty-slate](./wizard-duty-slate.md) — disbarment, the other
  Compact-jurisdiction case.
- [compact-political-science.md](../../compact-political-science.md) —
  Art. VI §§3–4: *a jury pool scaling from one to a sortition of equals*.
- [accountability.md](../../subsystems/accountability.md),
  [chronicle.md](../../subsystems/chronicle.md),
  [contract.md](../../subsystems/contract.md) (breach),
  [chattel.md](../../subsystems/chattel.md),
  [social-graph.md](../../subsystems/social-graph.md) (the summons is a
  notification), [card-surface.md](../../subsystems/card-surface.md).

---

## What the 2026-07 design settled, and still holds

- ⭐⭐ **Courts need a second governance primitive, the POOL, opposite the
  office SEAT.** A seat is single-holder, persistent, appointed or
  elected, the locus of authority *to act*, and it concentrates power. A
  pool is many-eligible-few-seated, drawn **at random** from the
  enfranchised, ephemeral (one case, then it dissolves), the locus of
  impartial *judgment*, and it distributes power. **The jury is the
  anti-office. A chosen judge is a captured judge.** Seats for doing,
  pools for judging.
- **The founding pool of one** — every jury is the founder — and it is
  self-undermining by randomness: as the venire grows the founder's share
  of any panel falls toward zero. Cleaner than an office handoff; the
  founder is diluted out, not asked to cede.
- **Eligibility is the enfranchised human population** — the concrete
  consumer of per-human enfranchisement. A jury of sockpuppets is a
  captured jury.
- **Courts are the legitimacy substrate.** Layer 1 facts are the
  engine's; layer 2 legitimacy is the court's; layer 3 significance is
  human. A case = matter + parties + engine-facts + verdict + a
  **conserved remedy**.
- ⭐⭐ **The court writes verdicts into the ledger; it does not swing the
  bailiff.** Enforcement is a separate institutional act.

---

# Part 1 — What is left for a court, after the bootstrap

The economic bootstrap and the institutions slate were shaped so a rule
reads the ledger and nobody judges. Default is revealed (inflows stopped
for the horizon). Repossession is a lien-holder taking what was pledged.
Charter breach is a ledger-checkable duty whose remedy is renewal.
Escheat is a treasury act after notice. The Note is non-recourse. The
ladder's gates are counts. **None of that wants a court, on purpose.**

What the engine cannot settle is **intent, authority, legitimacy and
consent** — and those sessions produced five dockets of exactly that
kind, plus the three constitutional ones already known:

| docket | the question only a panel can answer |
|---|---|
| ⭐ **embezzlement** by a player officer | the legs are on the ledger; *did the position's authority cover them?* |
| contested repossession | was the lien validly created; were the goods taken the goods pledged? |
| contested escheat | *I was not dormant; the notice never reached me; that dog was mine* — the property floor's due process needs somewhere to be said |
| charter breach before renewal | a rival with standing who says *Veshko is in breach now* wants a forum before five game-years pass |
| the intake floor's "clean" | presupposes a docket exists to be clean on |
| condemnation | the 2026-07 case #1 — takings; stays the constitutional showpiece, comes second |
| disbarment | wizard-duty's *the successor disbars them* |
| Art. VI attestation | verification before a law's build goes live |

⭐ **Case #1 is embezzlement** — more precisely *abuse of position*, of
which embezzlement is the money-shaped instance. It is the case the
current build produces first; the ledger gives the panel everything
except the one thing a panel is for; and its remedy is the conserved
shape the design already wants — restitution is a ledger leg, removal is
an order to an appointing authority.

---

# Part 2 — Constraints the surface inherits

- **No verb moves money or property.** A verdict *enters* a judgment;
  collecting it is enforcement.
- ⭐ **No clocks.** A case has states that advance when parties act — the
  contract system's observe-first shape. No trial date, no
  default-after-N-days. A respondent who never answers has said something
  the panel sees; the complainant may still move for the panel.
- **Sortition at the moment of need.** The panel does not exist until a
  party moves for it.
- **Facts are the engine's; testimony is claims.** The record has a
  **fact side** the clerk assembles and a **claim side** people add; the
  panel weighs. A claim is never a query.
- **Judgment seats human, mechanical seats NPC.** There is **no judge**.
  There is a **clerk** — an NPC in a position at the courthouse,
  executing rules: files, serves, assembles the record, draws the panel,
  records the verdict, enters the judgment. Everything a judge does that
  is not judging.
- **The docket is public.** The intake floor and the credit ladder's
  "clean" read it. A pending case is therefore a fact about a person,
  which is why filing has a cost (Part 6).
- **Jurisdiction is situs.** A matter has a place — the account, the
  parcel, the room — and the longest-prefix walk names the locality
  whose court hears it. The Compact's Art. VI court is the same substrate
  with `/compact` as its jurisdiction. One verb, one substrate; where you
  file falls out of what you file about.

---

# Part 3 — Roles

| role | who | how |
|---|---|---|
| complainant | anyone with **standing** — a relation the ledger shows to the matter (the account's owner, its committee, its appointing authority) | files |
| respondent | a principal — player or NPC | answers, or does not |
| the clerk | an NPC seat at the courthouse | mechanical |
| the panel | drawn from the venire; conflicts excluded | decides |
| witnesses | anyone | testify — claims on the record |

**The venire** is the enfranchised human population of the jurisdiction,
minus mechanical exclusions run *before* the draw: the parties; anyone
holding a position in the respondent's organization; anyone on the
respondent's or complainant's committee. ⚠ At dozens of players that can
empty a locality's pool for a Goodkin case, so the draw needs a
**widening rule**: exhaust the locality, widen to the parent
jurisdiction, and so on up to the realm — the same walk situs takes.

---

# Part 4 — The case, without a calendar

```
filed → served → (answered) → empanelled → decided → entered
```

Every arrow is an act. *Served* is the clerk's. *Answered* is optional.
*Empanelled* happens when a party moves for it. *Decided* when the
panel's rule is met. *Entered* is the clerk writing the judgment into the
ledger. Nothing advances by time; nothing expires.

**The record** has two sides and both are append-only:

- **facts** — engine state the clerk pulled or a party exhibited: ledger
  legs by transaction id, a position and its tenure, a chattel and its
  chain of title, a chronicle row, a contract's breach row;
- **claims** — pleas and testimony, attributed, never verified by the
  engine.

---

# Part 5 — The `court` verb

One verb, subcommands as the lifecycle axis — the `job` shape. Category
**civics**: it is the fiction's court, and the Compact's is the same
verb at `/compact`.

| form | who | does |
|---|---|---|
| `court` | anyone | the docket of this jurisdiction — open cases and their state. Public. |
| `court file <respondent> for <matter> [of <subject>]` | complainant | opens a case. **`<matter>` is a closed vocabulary** — `embezzlement` first; `breach`, `condemnation`, `nuisance` later — exactly as `job post` admits only checkable condition templates. The clerk checks standing mechanically, **assembles the fact record**, and takes the filing fee. A matter the clerk cannot assemble a record for cannot be filed. |
| `court answer [id] <plea>` | respondent | a claim, on the record |
| `court testify [id] <statement>` | anyone | a claim, on the record, attributed |
| `court exhibit [id] <thing>` | any party | attaches an engine fact the clerk did not pull |
| `court empanel [id]` | either party | moves for the panel; the clerk draws from the venire |
| `court recuse [id]` | a drawn juror | steps out; the clerk redraws |
| `court serve` | a juror | the cases you have been drawn to; `court serve [id]` opens the record |
| `court decide [id] <verdict> [<remedy>…]` | a juror | a vote. The case decides when the panel's rule is met — unanimity for small panels, a Schedule row |
| `court appeal [id]` | the losing party | to the parent jurisdiction, a larger panel. Named now, built later |

**Deliberately absent:** no judge; no bailiff verb; no fine outside the
closed remedy menu; no calendar; no jury-instruction engine (the fact
record *is* the instruction); no free-form matter.

## What the clerk assembles for embezzlement

- the respondent's **position** on the account's organization, its
  scope, and its tenure;
- every **ledger leg** the respondent authored against that account
  during tenure;
- the position's **rule** — what the charter or the ladder permitted that
  seat to do;
- **who appointed** them.

The record is *these movements, under this authority, during this
tenure*, and the question to the panel is exactly one: **were these
within the position's authority?** Verdict: `liable` / `not liable`.

## The remedy menu

Closed, per matter. For embezzlement:

| remedy | what it is | who executes |
|---|---|---|
| **restitution** | a **judgment debt** entered on the ledger, respondent → the account, capped at the legs proven | enforcement collects; from the estate, non-recourse beyond it, never labor |
| **removal** | an **order** to the appointing authority | the showrunner fires; if they do not, that is a fact about the corpo — charter-breach material |
| **a docket mark** | the outcome stays on the respondent's record | what "clean" reads |
| **a fine** | to the jurisdiction's treasury | a legitimate sink; the clerk enters it as a debt like restitution |

The court never moves the money. The clerk enters debts; the estate pays
them; enforcement is what happens when it does not.

---

# Part 6 — The cost of filing

A public docket makes filing a weapon: file against a rival and their
standing is questioned while the case pends. Two rules, both mechanical:

- ⭐ **The filing fee is forfeit if the panel finds the filing baseless**,
  and a baseless filing is itself a docket mark on the *complainant*. The
  fee is a Schedule row — small enough that a real grievance files, large
  enough that harassment costs. It goes to the jurisdiction's treasury.
- **The intake floor reads *decided* marks, never pending ones.** Pending
  is visible on the docket; it does not disqualify anyone.

---

# Part 7 — Where it lives on screen

- **The case is a card** — an Idea, laid out by the subject card:
  parties, state, the fact record, the claims, the panel.
- **The docket is a list card**, the roster shape.
- ⭐ **The panel deliberates in a bound channel** — the committee-channel
  mechanism with the panel as its audience, ephemeral, dissolving with
  the case. *The record is public; deliberation is private; the verdict
  is public.* Jury secrecy for free.
- **Filing happens at the courthouse.** The clerk affords the verb; the
  act has weight; Terminus gets a building. **Serving happens anywhere**
  — a juror who has to travel will not, and the venire is thin; the
  channel and the card are the jury room.
- **Being drawn is a notification**, through the notify policy — not a
  summons you can miss.

---

# Open questions

1. **Panel size after one.** One at founding is the design; the question
   is when it becomes three and whether that is a population threshold
   or a polity act. *Leans a Schedule row the polity raises*, so the
   founder's dilution is a decision somebody made rather than a surprise.
2. **Is the drawn panel named?** Athens said no; modern practice says yes.
   Hidden protects against pressure; named makes recusal checkable.
   *Leans named to the parties, hidden from the docket* until the verdict.
3. **The widening rule's stopping point.** Up to the realm, or does a
   Compact-jurisdiction case draw realm-wide from the start? *Leans the
   latter.*
4. **Does an NPC respondent answer?** A brain can be given a plea (the
   dialogue substrate), or NPC respondents simply do not answer and the
   panel decides on the record. *Leans the latter for v1.*
5. **Appeal.** One appeal, to the parent, larger panel — or none until a
   consumer wants it? *Leans named-not-built.*

# The drive

A scene, because the whole thing is one:

1. A player holds the loan-officer position at Goodkin. They move money
   from the branch's operating account to their own — a leg the position's
   rule does not cover.
2. Goodkin's showrunner (a committee member holding no position) walks
   into the Terminus courthouse and `court file <officer> for embezzlement
   of <the branch account>`. The clerk takes the fee, checks standing,
   and the case card shows the record already assembled: the position,
   the tenure, the legs, the rule.
3. `court` from anywhere shows the docket with the case pending. The
   officer's "clean" flag is unchanged.
4. The officer `court answer`s with a plea. A teller `court testify`s.
5. The showrunner `court empanel`s. With a founding pool of one the
   founder is drawn, notified, and `court serve` opens the record; the
   panel channel exists with one member.
6. The founder `court decide liable restitution removal`. The case
   decides; the verdict is public; the clerk enters a judgment debt on
   the officer and an order of removal in the showrunner's queue.
7. The showrunner fires the officer. The debt sits on the officer's
   estate; `court` shows the case entered; the officer's record carries
   the mark, and the intake floor now reads it.
8. A second, baseless filing by the officer against the showrunner is
   decided `not liable`; the officer's fee is forfeit and the mark lands
   on them.

---

# Reuse ledger for the plan (court build, 2026-12-03)

For the court build (MR !774; its requirements and plan retired at its sweep, now [court.md](../../subsystems/court.md) and [votes.md](../../subsystems/votes.md)) — the moderation matter, the realm's court, and polls.
Every row is one the plan must account for: reuse it, generalize it, or say why it is genuinely new.

| concept the build needs | what already does it (shipped or designed) | reuse / generalize |
|---|---|---|
| the judge | `CompactApi.inJuryPool` — the founding pool of one (MR !766), asked in one place (`ModerationLogic.mayJudge`) | reuse: `court decide` asks it; nothing else may ask who the founder is (issue #198) |
| a hold, a sentence, the line between them | `ModerationLogic.classify`, the `moderation.holdBackstop` / `sentenceOver` settings, `--for` / `--extend` / `--entry` amendments | reuse: a verdict amends the act's entry as the judge would; never a second sanction path |
| the act a case is about | the append-only `moderation_events` record and its entry numbers (`mod entry <#>`) | reuse the entry as the case's subject; whether a case is its own collection or rows in this record is the plan's (P10/the document rubric) |
| the appeal | `conduct appeal` → an `appeal` row in the `mod` queue, *awaiting a second reviewer*, undecidable (`mod dismiss` refuses it) | retire into `court contest`; open appeals migrate |
| the evidence | a report's evidence lines (up to 20 from the reporter's record) and the act's cited line | reuse; the case shows what the act already recorded |
| notices, at once or at sign-in | hiring's told-once rows (`owedHiringNotices`, `Avatar.enter`) and moderation's `owedNotices` (repeated while in force) | reuse hiring's told-once shape; api-normalization § 8.7 item 3 names the three *owed to this person* reads — do not add a fourth shape |
| the public log and per-seat numbers | `conduct log`, `GET /api/moderation/log`, the web view — a frozen projection that never names the offender | generalize: add the case outcome and the seat's reversal rate to the projection, still nameless |
| one vote per account | the Compact character / account key (governance.md: *the account's one vote*, a deferred ballot seam); `forum vote` is an up/down reaction, not a ballot | the poll is **genuinely new** (no poll, ballot or tally ships); key it on the account the governance seam names |
| who may open a poll | the host — the program's pen (`requiresProgram`, livestream.md); a show moderator while clocked on (`clock` state, employment.md) | reuse both reads; no founder check |
| the overlay | lower-third panels are rows (`content/lower-third-panels/`); the overlay ticker carries `stream-event` kinds (one today: a new player) | reuse: one panel row (Court Day), one event kind (a verdict) |
| a staged hold end (drive step 9) | the moderation clock / the test world's clock seams | reuse; a tool the build owes if none stages a hold's end |
| the fiction's court later | Odile and the Magistrate desk at the Terminus Registry; `Government/terminus-city`'s `magistrate` seat | untouched now; the same `court` verb later, with the courthouse's clerk affording `court file` |


# Which court, and from where (court build review, 2026-12-04)

The owner asked how jurisdictions play together once a city publishes an app.
The design this slate's fiction courts build to:

- **One `court` verb, never a jurisdiction prefix.** `terminus court plead 7`
  would be three words deep. The jurisdiction is an option with a default:
  `court --at terminus`. Bare `court` reads every court that reaches you,
  each line labeled with its court; `--at` narrows it. Filing later is
  `court file … --at <jurisdiction>`, defaulting to where you stand.
- **Case numbers are unique across courts** (one record, one counter; the
  case carries its court), so acting on a case never needs a jurisdiction.
- **Reach:** the realm's court always reaches you (`CitizenMixin`, the
  person's membership in the Compact; no app, nobody stranded). A fiction
  court reaches you where you stand in its jurisdiction, or remotely through
  that locality's app: [locality-app-slate](./locality-app-slate.md).

## ⭐⭐ Names, sealing, alts — and the staffing question it opened (2026-12-04) **[the owner; partly OPEN]**

Raised designing the go-live legal documents (the privacy rungs: the **person** · the **player** · the **character in
the world**).

1. ✅ **The government uses your player name** (in a **contested** case — holds and pleas stay unnamed, § 14a; reconciled
   2026-12-05) — the owner: *"the government will always use your player name unless
   it's specifically under seal for some reason and then it'll be Jane/John Doe."* The public record names **the
   character who acted**; enforcement reaches the **account** through the sealed link (`mod ban --account`, conduct rule
   6), so minting a new character to do the dirty deed is not an escape.
2. ✅ **Sealing is a human judgment under a standard, never automatic by law** — the owner: *"saying seals happen
   automatically by law is just begging the question … you've … take[n] human judgement out of it, which I'd say is
   actually a bad thing."* The standard (US precedent: records presumptively open; closure needs findings that a specific
   interest outweighs openness, narrowly tailored):
   - **open is the default**; closing takes a **specific, stated reason** that outweighs the public's right to see;
   - **as narrow as possible** — *Doe* (name withheld, case public) before a seal; part before whole; for a time before
     forever;
   - **the decision and its reason are public** even when the content is not;
   - anyone with a stake may ask; the other side may appeal.
   **At go-live** the jury pool is its founding pool of one, the founder, who decides seals with reasons on the record.
   (Sealing also happens outside the courts in the real world — legislatures' clean-slate laws, agencies' statutory
   exemptions.)
3. ⚠ **OPEN — not for go-live: standing panels, tenure and jury selection.** The owner: *"if we have different kinds of
   juries with different responsibilities and, more importantly, tenures, we have to figure out jury selection … drawing
   juries from the entire pool only works because most cases are quick and asynchronous … a jury or judge that's just
   perpetually seated is really a new thing and the game isn't yet built for it. I think building an entire working court
   system on short term contracts is probably naive. we already saw that we need a court clerk which is a permanent
   position and we haven't even heard a case yet."* A sealing panel (the grand-jury instinct) is the first body that
   needs one. ⚠ This reopens the 2026-12-02 ruling (*no seat judges; a `magistrate` office rejected*): which court work
   is quick sortition, and which needs a standing seat with a tenure — and how a standing seat is selected without
   becoming a captured judge.
4. **The alt link** — a player-facing setting (privacy palette): the owner *"would vote"* to mandate transparency
   (*"that's the deal we make for allowing multiplaying"*) but wants a switch for the cases a player can justify. Default
   and whether a conviction for evading through a hidden alt makes the link public: open.

## ⭐⭐⭐ Who judges — the pools, the drawn term, and the ladder into them (2026-12-04) **[DECIDED — the owner]**

A lens pass on court staffing, after the owner: *"I think building an entire working court system on short term
contracts is probably naive."* Keeps the founding rule — *seats for doing, pools for judging; a chosen judge is a
captured judge* — and adds the continuity it lacked.

### Three primitives

| primitive | filled | lasts | for |
|---|---|---|---|
| **a seat** | appointed or elected | ongoing | **doing, never judging** — the clerk (a permanent position: it administers, it does not decide), the docket, notices, the record |
| **a pool** | drawn by lot | one case | **most judging** — quick asynchronous cases; appeals (a larger pool); long cases (drawn once, serving until the case ends) |
| ⭐ **a drawn term** | drawn by lot | a fixed term, staggered, no back-to-back | **judging that needs consistency** — the sealing panel first; whatever else the small pool turns out to be for (the owner: *"it'll be interesting to see what we use the small pool for"*) |

Precedent: US grand juries drawn for terms (up to 18 months); Athens' Council of 500 by lot, a year, at most twice;
citizens' assemblies. **The drawn term is the new engine piece** — an office seat filled by sortition for a term.
Art. VI's two faces: the spirit face draws from the citizenry; the verification face from those whose transcripts show
the relevant competence.

### Two tiers, and the way between them

- **The large pool** — everyone but guests and newcomers who **opts in** (interest), is past a **tenure threshold** as an
  active member of the Compact (standing — Art. VI names one), and has read **the jurors' guide** (readiness; the
  university's course replaces it later). A drawn juror may decline a case. **Serving here is the probation** — the
  owner: *"a probationary period it's easy to get into where they can make some rulings and show us their commitment
  before we cement them into the pool."*
- **Review** — after **five** pool cases, a person reads your opinions and admits you to the small pool or not, with a
  reason on the record, appealable. At go-live the reviewer is the founder (as the pool is); later the small pool's
  own members. The moderation ladder's rule: **the assessment is the promotion**.
- **The small pool** — sealing, process, appeals; drawn for terms; **the only tier that pays** (zorkmids from the
  treasury, per term served).

### A vote shows its reasoning — against the rubber stamp

The owner: *"the failure case is juries that handwave or rubber stamp their decisions."* Art. VI §4's rules of sound
reasoning, made the shape of a vote — a bare *uphold* or *lift* is refused; a vote carries:
1. **grounding** — the facts in the record it relies on (pointed at: evidence lines, the statement, the act);
2. **completeness** — the other side's best point, and why it does or does not carry;
3. **conformance** — the rule that decides it.

Plus: **no vote before the record is opened**, and **the reasons are published with the verdict**, anonymized. At
go-live the founder is the pool and gives the three answers aloud on Court Day.

### No perverse incentives — numbers are reasons to look, a person decides

| incentive | guard |
|---|---|
| pay attracts the wrong people | pay **per term served, never per ruling**; modest; entry by a person's review of real opinions |
| "justice served quickly" | only **decided within the case's window — yes or no**; faster earns nothing |
| reversal on appeal as a score | a **reason to look**, never a number in the review (it breeds conformity) |
| opinion length | a person reads them; nothing counts words |
| following the crowd | votes secret, tallies hidden until close (the court build) |
| entrenchment | terms, no back-to-back; losing your place is an assessment too |

### One branch at a time — "two masters" (the owner)

*"We're represented in all three but we should really only be doing regular work in one … there's a 'two masters' sort
of thing that happens if you're involving yourself in the politics of multiple branches at the same time."*

1. **Regular work — a seat or a term — is in one branch at a time.** Citizenship is open in all three: voting, filing a
   case, standing for the large pool. Changing branches is easy: leave one seat, take another.
2. **The large pool recuses by branch:** a person holding an executive seat (a constable) sits on no case about an
   executive act — and moderation cases are exactly those.
3. **A small-pool term is judicial:** no executive or legislative seat while it lasts.
4. **Rank-and-file moderators may serve several bodies *within one branch*** (narrowing separation-of-powers'
   *"several bodies"* ruling).
5. ⭐ **Private is private** — the owner: *"you can work privately for whoever you want."* The Post, the show's crew, a
   business are no branch; the Editor in Chief stays incompatible with state seats (the four-top-seats rule).
6. **Disclosure at certain levels** — the owner: *"if you do have private interests we may want disclosure policies at
   certain levels of government."* **[LEAN]** The four top seats and small-pool terms list their private employments
   publicly — **derived from the employment record**, no form to file — and recuse from cases touching their employer.
   Which levels: open.

## Private courts (2026-12-04) **[DECIDED — the owner]**

A private owner's court is **this court's process with the owner's settings** — who decides, its rules, final on its
own property — and the Compact hears a private case only after the owner's process and only on narrow grounds (beyond
its reach · broke its own published rules · below the conduct code's floor · the owner is the accused). Arbitration is
a trade: an owner may hire an arbiter. Full ruling: [moderation-slate § 23 *Private latitude*](./moderation-slate.md).

## The court's independence — a clause, then statute and code (2026-12-04) **[DECIDED — the owner]**

The owner: *"all of this is driven by the code which means its owned by the executive by power of the pen. how do we
ensure the courts stay independent"* — and: *"what I want is a simple constitution like the federal one, not one with
thousands of provisions like state constitutions. that's what the code itself is for, along with statutory law written
by the legislature."*

- **In the constitution — one clause** (draft Art. VI §8, after the federal Article III's *good behaviour* and
  *compensation not diminished*): *the judiciary keeps its own record and its own rules of procedure, and no other branch
  may alter either; pay for judicial service may not be diminished while it is being served.*
- **In statute** (the legislature's; the founder's provisional versions until then): changes to the court's code are
  **verified before they go live** (Art. VI's verification face — and if self-review proves bad, the legislature
  changes the statute); the record's **append-only** mechanism ([record-integrity-slate](../platform/record-integrity-slate.md));
  who holds the **clerk's seat** (the judiciary's, not the executive's); panel sizes, windows, the sealing standard,
  reasoned votes.
- **In code** — the court substrate **reads the court's rules as documents titled to the judiciary**, so *its own rules*
  is literally true: the executive's pen cannot edit a document the judiciary holds title to. A verdict the executive
  will not enforce shows on the record as **entered and unenforced**.
- **Before ratification** the founder holds the executive pen and a majority: independence is **a promise kept,
  made checkable** — the record append-only, the rules the court's documents, every change to court code public (the
  AGPL) and attested. Ratification turns the promise into structure.
- ⚠ The draft's Art. VI is already long (seven dense sections, nearer a state constitution than the federal one);
  trimming it to federal style is its own pass, not started.

## ⭐⭐ Courts by path — a court is a document, its cases under it (2026-12-12) **[DECIDED — the owner: *"yes, write it up"*]**

> ✅ **Built in part** by the paths build (W7, MR !905, 2026-12-18): items 1 (the Compact's court, a `court` document at
> `/compact/court`), 4 (cases at `<court>/cases/<n>`, numbered per court; `court_cases` retired), 6 (the jury's poll at
> `<case>/jury`), 7 (`court … --in <court>`) and 9 — and a case's readers are the court's holder and the accused
> ([court.md](../../subsystems/court.md)). **Left:** a second court (a guild's — rows, once a body establishes one); item 3,
> a court declaring its shape as data (who judges, the pool as a group — the jury keeps `account`); item 5, jurisdiction
> following who acted (only the Constabulary's acts file today); appeals as nesting; item 8, a clerk per court.

From the path audit ([api-normalization-slate](../tech-debt/api-normalization-slate.md) § *The path audit*, candidate 3) and
the handle audit (finding 2 — courts at a body's path). What ships ([court.md](../../subsystems/court.md)): one realm-wide
court; `court_cases` one row per case, each about **one moderation act**, at most one case per entry; the judge is the jury
pool (account tenure); cases filed, contested or pleaded, then decided or lapsed.

1. **A court is a document at a path** — **the Compact's at `/compact/court`**, shipped by the law pack as the bodies are.
   A guild that disciplines its members has **its own court under its own path** (`/guild/moderators/court`) — the
   handle audit's guild that ejects a member and needs a court to appeal to.
2. ⭐ **A court is its own document, never part of a body** (the owner: *"yes"*) — a body's law or a guild's charter may
   **establish** one, but no body has one automatically: some groups discipline by a vote on the floor, some by one
   arbiter, some not at all. (§ *Private courts* above is the same freedom, made addressable.)
3. **A court declares its shape as data** — **who judges** (§ *Who judges*: a seat, a pool, a drawn term), **the pool as a
   group by path** ([grouping.md](../../subsystems/grouping.md), built by paths !905 — the Compact's tenure pool, or a guild's
   roll); **what it hears** (the acts within its jurisdiction); **where its appeals go** (its parent court's path — the
   ladder as nesting, built later).
4. **Cases live under the court — `<court>/cases/<n>`, numbered per court**, as bills moved to `<body>/bills/<n>`. The
   state machine is unchanged; the record (filings, decisions) stays on the ledgers, keyed, pointing at the case's path.
5. **Jurisdiction follows who acted** — a Constabulary seat's act goes to the Compact's court, a guild moderator's to the
   guild's court; *one case per moderation entry* stays.
6. **The jury's poll is a vote under the case's path** — the path audit's votes candidate, here first.
7. **Commands name a court with `--in <court>`**, defaulting to the Compact's — the rule bodies use. The owner's docket is
   the Compact court's cases.
8. **Each court has its clerk** — the office the constitution already gives the Compact's court.
9. **No legacy shims** — cases reset at deploy, as pre-alpha content does.

## What the court build shipped, and what it left for the next one (2026-12-04)

**MR !774 (885e06eee0)** — the realm's court for moderation cases (`court`, `court case | plead | contest | decide`,
lapse-on-read, the reversal rate in the public log); one vote substrate (`Vote`/`Ballot`, `votes.md`, secret or public
by projection) and `poll`; `CitizenMixin`; the Court Day panel and the verdict ticker line. New slates:
`locality-app-slate`, separation-of-powers § 7u.

**Not in it — the next courts build:**
- **sealing** (§ *Names, sealing, alts*): a contested case names the player; *John/Jane Doe* when a case is sealed.
- **reasoned votes** (§ *Who judges*): grounding · completeness · conformance.
- ✅ **Reconciled (the owner, 2026-12-05: *"a is fine"*): § 14a wins for holds and pleas** — they stay **unnamed** in
  the public log; *contesting is the choice that puts a person on the stand*, and an anonymous plea is a reason to
  settle. *The government uses your player name* applies to **contested cases**, unless sealed (*Doe*). What !774
  built is correct; only Doe-under-seal and reasoned votes remain for the next build.
