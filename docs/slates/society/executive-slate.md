# Executive slate — the log, the levers, the civil service, and the reports

> **Status: PARTIAL** — the branch is *running*: five offices with founder
> default, the Office of the Prime Minister (`/compact/executive/organization/prime-minister`
> since the paths build; `/compact/executive` is the branch's folder) holding the platform roots, the
> operator-axis verbs (`reserve`, `office`, `config`, `pack`, `eval`,
> `reload`, `wizard`, `cms`, `git`), AppSettings, the diagnostics store,
> pack status, the reconcile, and the whole build cycle (requirements →
> plan → build → MR → finalize → deploy). What does not exist is any
> **record** of an executive act: ten `*_events` ledgers ship and the
> executive has none.
> **Left:** the **executive log** (append-only; principal · authority
> invoked · act · authorization · sunset) · the **Schedule of
> Parameters** as a live, tiered control surface (AppSettings + a tier per
> row; `config` re-gated from wizard to tier) · **emergency acts** as
> logged, sunsetting overrides · the **civil service as public charters**
> (the same primitive as the corpos') · the **reports** the branch owes
> (the faucet/sink statement · the census · the docket · the log digest) ·
> the agent-session principal · the fiat-phase handover record · ⭐ **dockets** (Part 8: how a
> player reaches each office — bugs to engineering via GitLab, typos to the content's author,
> ideas to the legislature, complaints to the courts; one filing shape for all) ·
> ⭐ **the Ministry of Engineering** (Part 9: one holder for the platform's code — `/lib`,
> `/api`, the kernel's `/platform` code and the repository's merge rights — at
> `/compact/executive/engineering`, headed by a Minister the PM seats and may dismiss;
> Offices Act S.9; the rows and claims ride build-3's paths build)
> **Size:** a build (the log + the tiers are Stage A and small; charters
> and reports ride the institutions and bootstrap builds)

> **Captured 2026-09-18.** The Compact has almost no code because the
> constitution is a draft; the user's read is that the executive can be
> designed now because — unlike the other branches — *it is already
> running, between the founder and the coding agents.* This slate says
> what that branch is, what it has, what it lacks, and what to build
> first. Design conversation, captured; not requirements.

See also:

- [draft-constitution.md § Art. V](../../compact/governance/draft-constitution.md)
  — the branch's text; §3 (executes only what is authorized), §4 (a civil
  service of chartered institutions), §6 (programming the machine is an
  executive function; the judiciary verifies), §7 (human enforcement is
  bounded, recorded, recusal-gated, reviewable), §9 (administration is
  human; the polity tunes the levers). Art. XI (what binds the founder:
  code, publication, exit). Art. XII (every emergency act logged,
  auto-sunsets, reviewable). Art. VII (the record).
- [institutions-slate](./institutions-slate.md) — the charter primitive
  (grant · duty · term); Part 3's *no authored field may create money*;
  the intake floor that reads a docket.
- [courts-slate](./courts-slate.md) — the Compact-jurisdiction cases
  that read the executive log (disbarment, Art. VI attestation,
  contested emergency acts).
- [attestation-slate](../platform/attestation-slate.md) — the judiciary's
  verification leg (§6), which makes the SDLC constitutional rather than
  habitual.
- [wizard-duty-slate](./wizard-duty-slate.md) — *a covert operator act
  produces no event*; wizardry as a fiduciary role. The log is its
  missing half.
- [credit.md](../../subsystems/credit.md)
  — the first build that mints Schedule rows in numbers; the reserve's
  three instruments are the first report.
- [measurement.md](../../measurement.md) — *the mirror shows you*; the
  no-gauge rules a report must respect; layer 3's entrenchment tiers,
  which the Schedule's tiers mirror.
- [app-settings.md](../../subsystems/app-settings.md),
  [governance.md](../../subsystems/governance.md),
  [access.md](../../subsystems/access.md) (the operator axis; the
  executive organization), [content-packs.md](../../subsystems/content-packs.md)
  (`pack_installs` — the one executive act that already leaves a record),
  [diagnostics.md](../../subsystems/diagnostics.md),
  [press.md](../../subsystems/press.md) (the Gazette prints what is
  public), [docs/workflow.md](../../workflow.md) (the build cycle).

---

## The mapping — Art. V already describes the workflow

> *"The executive implements the legislature's requirements and enforces
> the law by code… Programming the machine is an executive function,
> requiring specialized knowledge; that the implementation conforms to
> the requirements is verified by the judiciary."* — Art. V §6

| Art. V says | what it is today |
|---|---|
| the legislature's **requirements** (§3, §6) | `docs/requirements/<x>-requirements.md` — the bill |
| the executive **implements** (§6) | `/plan` → `/build` → the MR — the founder and the coding agents |
| **enforces the law by code**, uniformly, without discretion (§6) | the lint family, the gates, call-security, the reconcile, the conservation chokepoint |
| the judiciary **verifies conformance** (§6, Art. VI) | the MR review, the drive, `/finalize` — habitual today; constitutional once the attestation slate's go-live predicate exists |
| a **civil service of chartered institutions** (§4) | five offices; `/compact/executive` holding the roots; the reserve; the TPA authority; the press office; the pack maintainers |
| **the deliberation surface** (§8) | the forums' Subject layer + argument organizer |
| **administration is human** (§9) | the founder, in a chair, deciding what to build next |

⭐ **The branch is not missing. It has power without legibility** — and
every other clause of Art. V is about legibility: *bounded, recorded,
recusal-gated, reviewable* (§7); *every emergency act logged,
auto-sunsets, reviewable after the fact* (XII); *what binds the founder
before ratification is code, publication and exit* (XI).

## ⚠⚠ The gap, in one fact

Ten append-only event ledgers ship: `accountability_events`,
`authoring_events`, `chattel_events`, `contract_events`,
`disposition_events`, `forum_events`, `parcel_events`,
`consumer_events`, `producer_events`, `renown_events`. **There is no
executive one.** `reserve mint`, `office assign`, `config`, `pack
install`, `eval`, `reload`, `wizard`, a CMS publish, a `git` push from
inside the game — every act on the operator axis produces no row saying
who did it, under what authority, or why. The wizard-duty slate already
named it: *a covert operator act produces no event.* Art. V §7, VII, XI
and XII all forbid exactly this, and it is the cheapest thing in this
slate to fix. (`pack_installs` is the one exception — a pack install
already leaves a record with applied-by and the maintainers line. It is
the exemplar, not the rule.)

---

# Part 1 — The executive log

An eleventh ledger, `executive_events`, in the house shape (append-only;
current state derivable from it; refused under the sandbox; a dispute is
answerable here, which is the only reason any current state can be
trusted). One row per act on the operator axis:

| column | meaning |
|---|---|
| **principal** | who acted — an identity path; for an agent session, the session's principal (Part 5) |
| **authority invoked** | *which* office, mandate or title the act was performed under — `office:central-bank-governor`, `title:/compact/executive`, `wizard`, `charter:reserve` |
| **act** | the verb and its resolved arguments, as the command line the record layer already captures |
| ⭐ **authorization** | the thing this act *executes* — a requirements doc path, a bill, a Schedule row, a court order. **Empty is legal and meaningful**: it means the act was discretionary |
| **sunset** | for an emergency act (Part 3): when it lapses unless re-authorized |
| **effect** | the durable ids it produced — a ledger `txId`, an `office_holders` row, a pack-install id, a settings revision |

Three consequences:

- ⭐⭐ **§3 becomes a column.** *Executes only what the legislature has
  authorized* is checkable: an act with an authorization is executing;
  an act without one is discretion, and discretion is either within the
  seat's mandate (Part 4) or an emergency act (Part 3). There is no third
  kind.
- **It closes the wizard-duty hole.** The covert act now produces a row.
  That does not make it impossible — runtime guards constrain code that
  goes *through* the framework, and a wizard has left it by definition —
  but the *framework-mediated* operator surface, which is all of the
  verbs above, is recorded, and an act that bypasses the surface is
  visible as an effect with no row. Fabrication remains the operator's
  to answer for; the log is what the answer is checked against.
- **It is what the other branches read.** The Compact-jurisdiction
  courts (disbarment; a contested emergency act); a no-confidence bill;
  the ratifying convention inheriting the fiat phase.

**What counts as an act.** Anything gated on the operator axis — a
verb-level `requiresWizard` / `requiresArchwizard` / office validator,
a `canAtPath` write over `/compact/**`, a CMS publish, a pack install,
sync or export, a settings write, a `git` push from inside the game, an
`eval`. The list is derived from the gates, never enumerated by hand —
the lint-family pattern: a gated verb that does not log is a lint
failure.

---

# Part 2 — The Schedule of Parameters as the control surface

> *"…the polity shapes it only by tuning the levers — the values in the
> Schedule of Parameters…"* — Art. V §9

This month invented a dozen Schedule rows — dormancy and escheat
thresholds, the ladder's gates *N* and *M*, the window rate and haircut,
the issuance coefficient, charter terms, panel size, the filing fee. The
draft constitution's Schedule lists a dozen more. **AppSettings is
nearly this already** — a keyed vocabulary with yaml-seeded defaults, a
singleton, one read Api, and the `config` verb. What it lacks is the one
thing that makes a lever a lever rather than a variable:

⭐ **Every row carries a tier, and the tier says who may turn it.**

| tier | who may write | examples |
|---|---|---|
| **eternity** | nobody — founding anew | `exec.confidence`; the firewall |
| **amendment** | the legislature by Art. X | the tier of a tier; the Note's non-recourse |
| **organic** | the affected chamber's supermajority | the window rate; the ladder's gates; charter terms |
| **executive** | the seat the row names, within published bounds | the haircut within its band; a dormancy threshold within its band |
| **operator** | the fiat phase only; sunsets at ratification | anything not yet assigned a tier |

`config` is **re-gated from `requiresWizard` to the row's tier** — the
wizard-duty slate's axis hygiene (*none of this should be using
`requiresWizard`; that is for exactly one thing — writing TypeScript*).
A write within your tier is a logged executive act with `authorization =
the row`. A write outside your tier is refused — or, forced, is an
emergency act (Part 3). The Schedule is one visible panel with a
hand-print on every row, which is what *tuning the levers* has to mean.

The tiers are measurement.md's layer-3 entrenchment tiers (A amendable
by nobody · B by whoever ships the code · C by the polity) with the
executive's band added underneath; the two vocabularies should be one.

---

# Part 3 — Emergency acts

> *"Every emergency act is logged to the archive, auto-sunsets after a
> short fixed period unless re-authorized by the legislature, and is
> judicially reviewable after the fact… Prefer auto-sunset + post-hoc
> review over pre-authorization — speed in the crisis, accountability
> after it."* — Art. XII

An emergency act is **any operator-axis act outside the actor's mandate
that the actor forces anyway**: a Schedule write above tier, a reserve
override, a production `eval`, a pack sync that overrides a title
conflict. The mechanism is one flag on the log row plus a sunset:

- it is **flagged** at the moment it is forced — the verb takes an
  explicit `--emergency` and refuses the out-of-tier act without it, so
  nobody stumbles into one;
- it carries a **sunset** (a Schedule row: short); ⚠ this is a clock, and
  it is the legitimate kind — a statute about an *act*, like dormancy is
  a statute about a person, not a sim clock on a thing;
- what it changed **reverts at sunset** unless the legislature
  re-authorizes it (a bill naming the log row) — for a Schedule write,
  the prior value; for an override, the prior state where one exists;
  for the irreversible (an `eval`), the sunset is the review deadline
  rather than a revert;
- it is **reviewable** — the Compact-jurisdiction court's docket lists
  open emergency acts, and any member with standing may file against
  one.

⭐ During the fiat phase every operator-tier act is, formally, an
emergency act with the founder's charter as its standing
re-authorization. Naming it so costs nothing and means ratification
finds a log already in the right shape.

---

# Part 4 — The civil service as public charters

> *"The administration is a civil service of chartered institutions, each
> with a bounded mandate, its own staffing, judicial oversight, and
> durability beyond any officeholder — institutions, not hierarchies."*
> — Art. V §4

The institutions slate gave corpos the charter — **grant · duty · term** —
as a document the ledger can check. §4 says the administration is the
same shape, held publicly. The executive's institutions, each an
organization with a charter:

| institution | grants | obliges | the seat |
|---|---|---|---|
| **the reserve** | issuance by the two rules; the window | the three numbers, published; the dashboard never totals | the officer |
| **the treasury** | appropriation from its account | the faucet/sink statement; the Note's recovery | the treasurer |
| **the registry** | filings; the cap tables | the docket of filings | a clerk (NPC) |
| **the courts' clerk** | files, serves, draws, enters | the docket | a clerk (NPC) |
| **the press office** | the Compact's releases | the anonymous press room stays open | the comms position (staff, not an office) |
| **the works** (TPA) | the network; fares to the city budget | the board for everyone | the Authority |
| **ops** | deploy; the DB; the infra | the executive log's own integrity; the deployment manifest | the operator |

Two things this buys. **The mandate boundary** — Part 1's *authority
invoked* column resolves to a charter, and an act is either inside its
grant or it is not. And **durability beyond the officeholder** — a
charter is a document, a seat is a row, and the institution is what
survives both; which is the property the founder most needs to have
built before stepping back.

⭐ The corpos' charters and the civil service's are **one primitive**. The
difference is who holds them — a `<key>-committee` group or the
executive — and whether renewal is the polity's act (private) or an
amendment's (public).

---

# Part 5 — The agent-session principal

The coding agents are civil service under §6, and it is fine — an agent
under a plan is *programming the machine*. What the log needs is for an
agent's acts to be attributable. Today an agent acts as the founder
(the founder's wizard, the founder's session). The honest record is
**principal = the founder, acting through = the session**, with the
session identified — which the record layer's per-player frame store
already nearly does for a human session. A `Claude-Session:` trailer is
already on every commit; the in-game log wants the same handle.

What makes it *constitutional* rather than merely how things are is the
verification leg — the attestation slate's go-live predicate turning
"the MR was reviewed" into "the judiciary attested." Until then the
SDLC is the executive checking its own work, which Art. XI permits in
the fiat phase and Art. VI will not after. ⚠ Named, not solved: an agent
that opens an MR and an agent that reviews it are the same principal
today. The pool primitive (courts) is the eventual answer to *who
verifies*; the interim answer is that the founder attests, in the log,
by name.

---

# Part 6 — The reports

Reporting is the mechanical half of accountability, and none of it is
the branch's own yet. *The mirror shows you.*

| report | cadence | reads | who prints it |
|---|---|---|---|
| **the reserve's three numbers** — money per active member · the default rate on window paper · the basket index | continuous; per currency; never totalled | the ledger, the roster, the NPC shops' asks | the reserve's dashboard; the Gazette prints the index |
| ⭐ **the faucet/sink statement** — EVE's Monthly Economic Report: money created by source (the perpetual, the Note, opening capital) against money destroyed (fees, fines, drains, defaults), per currency | monthly (a game-year) | the ledger | the treasury; the Gazette |
| **the census** | continuous | the residency census, the roster, the three player states | the executive; the Gazette prints the headline |
| **the docket** | continuous | the courts | the clerk |
| **the executive log digest** — acts by authority, emergency acts open, sunsets pending | monthly | the log | the executive; the legislature reads it in full |
| **pack status and the diagnostics store** | continuous | `pack_installs`, `diagnostics` | ops; already exist, not yet *owed* |

The no-gauge rules apply to every one: a report shows what the engine
honestly measures, per referent, never a score; the Gazette is
journalism over it, contestable by a rival paper; nothing in a report is
the only rater of anyone.

---

# Part 7 — The fiat phase, made legible

Art. XI: the founder governs by fiat until the population threshold, and
what binds them meanwhile is **code, publication and exit**. Code and
exit exist. **This slate is publication.** The goal is not "build the
executive branch" — it is running — but to make the fiat phase legible,
so that ratification inherits a record rather than a story: every act
logged with its authority; every lever on one panel with a tier; every
institution a charter; every report owed and printed. At ratification
the founder's operator tier sunsets, the log is the archive, and nothing
about how the branch works has to change — only who holds the seats.

---

# Part 8 — How a player reaches the branch: dockets **[DECIDED 2026-11-10 — the owner, except where marked]**

The owner: *"bug reporting and other kinds of instruments we need to give the player to communicate
directly with management. management for us is the executive most of the time so that might also
mean talking more about the structure of the branch and its offices."* And: *"we're actually gonna
need to wire up quite a bit new shit to make all this work so everything is on the record and
codified."*

## ⭐⭐⭐ "Management" is narrower here than in a company

A request goes to **whoever has authority over what it asks for**, not to management by default:

| the player wants… | it is… | goes to |
|---|---|---|
| "this is broken" | an administrative fault | the executive: **engineering** (Art. V §6, *programming the machine*) |
| "how do I…?" | a service request | the executive: **public service** (help) |
| "this person is misbehaving" | an enforcement matter | the executive: **order**, the mod committee ([moderation § 13](./moderation-slate.md)) |
| "the game should do X" | a **policy** request | ⭐ **the legislature**: Art. V §3, the executive *executes only what the legislature has authorized*, so a feature request is a **petition**, a bill in waiting on the deliberation surface (Art. V §8) |
| "an official treated me wrongly" | a complaint about administration | ⭐ **the courts' spirit face** (Art. VI §2, *that an act was fair*); for a bad administration as a whole, **confidence** (Art. V §2) |
| "a typo in this room" | a content fault | ⭐ **the content's author or committee**, through the authorship ledger ([provenance.md](../../subsystems/provenance.md)), not management at all |

The LPMud triad (`bug`, `typo`, `idea`) maps onto it and each routes somewhere different: a bug to
engineering, a typo to whoever wrote the room, an idea to the legislature. Players author the world,
so the room's author gets the typo.

⛔ **No ombudsman.** Considered and dropped. The owner: *"the legislature for us is just every single
player counted three ways, the model isn't the same as the nordics."* A Nordic ombudsman is a
representative parliament's officer; a legislature of every player has no officer class to host one.
Complaints about administration go to the courts.

## ⭐⭐⭐ One substrate: the docket

Art. VI runs *"one process at every scale"*: a filing with its argument, a response by a deadline,
an outcome on the record. **Every office keeps a docket of that shape**, and every filing carries:

- the filer, the office addressed, the kind;
- **what the filer attaches, from their own frame store only** (the report's consent rule,
  moderation § 13);
- a **service standard**: how long the office has to respond, so a neglected docket is visible;
- **public or private** (security bugs and harassment reports are private);
- the outcome, written to the executive log (Part 1).

Bug reports, moderation reports, petitions, complaints, appeals and court cases all ride one record.
This is Part 6's *"the docket"* report given its intake.

## Bugs **[DECIDED]**

- **Engineering's docket is GitLab issues, for now.** The owner: *"we'll use gitlab issues for now
  even though I hate it. most bug tracking doesnt matter anymore because the only ones that interact
  with any of it are agents."* A player's filing is mirrored to an issue; security issues stay
  private. The soak lane already files there.
- ⭐ **Filed for an agent to read.** Since agents triage, a filing arrives **structured, with its
  context attached automatically**: where the player was, what they typed, the diagnostics around it
  ([diagnostics.md](../../subsystems/diagnostics.md)). An agent can triage with no back-and-forth.
- **A confirmed bug earns labor standing** (the owner: *"sure sounds workable"*). Only bugs
  engineering confirms, and **disclosing an exploit is rewarded over using it**; using one is
  conduct.

## The offices at launch **[LEAN]**

Art. V §4: *"a civil service of chartered institutions, each with a bounded mandate."* Each is a
charter (Part 4) with its own docket, all held by the founder default at launch:
**engineering** (bugs, the build cycle, deploys — the Ministry of Engineering, Part 9) · **order** (the mod committee, holds and
enforcement; [moderation § 14a](./moderation-slate.md)) · **public service** (help, onboarding,
later player volunteers like the MUD "newbie helpers") · the **central bank** and the **press
office** (already exist) · the **treasury** (the Compact budget, where all real money goes;
[sponsorship § 11.4](../platform/sponsorship-slate.md)).

## The verbs **[LATER]**

The owner: *"we'll have to deal with later after everything is figured out but probably one or two
verbs with a buncha subcommands."*

# Part 9 — The Ministry of Engineering **[DECIDED 2026-12-17 — the owner, except where marked]**

> ✅ **Built** by the paths build (W6, W6b, MR !905, 2026-12-18): the Minister of Engineering's office row (S.9) and the
> Ministry at `/compact/executive/organization/engineering` (not `/compact/executive/engineering` — the six moved under
> `/compact/executive/organization/` with it, the legislature's pattern), the platform manifest's claims over `/lib` and
> `/api` held by it, its title read loading the organization on use, and the maintainer roll at `/ops/maintainers`.
> **Left:** ruling 4's archwizard derivation for the Minister's seat (held back by the owner); ruling 8's subdivision;
> the delegation ladder past alpha.

> **Owner, 2026-12-17:** *"right now I've been building every line of code and content under my
> authority as PM, but really we want a committee of people responsible for maintaining /lib/ and
> /api/ and /backend/ etc. how we carve up all this platform code is a problem to solve later, but at
> the very least lets treat it all as one big block that's then owned by some executive committee."*

## What path addressing showed

- **Title is the pen**, and an organization's title follows its appointing seat (the Ministry of
  Trade, the Capital House, the Receivership, the Archive). A code file asks for **wizard AND title**
  over its path ([access.md § The code-trust lockdown](../../subsystems/access.md)).
- ⚠ **`/lib` and `/api` have no claim.** The platform pack claims `/platform`, `/world`,
  `/compact`, `/home`, `/studio`, `/blueprints` and `/ops` for the executive, and nothing covers
  the two kernel roots — so in the game nobody may write kernel substrate or an Api, the PM
  included. `packages/server/src/backend`, the client, `types` and `tools` have **no path at all**.
- ⚠⚠ **So the real pen over the platform is outside the game: merge rights on the repository's
  master.** Under *always running, always debugged* a merge is a deploy. A committee holding title
  over `/lib` while the merge button sits elsewhere would be theater — the out-of-game pen follows
  the same holder, recorded the way `/ops` already records every pen outside the game.

## The rulings

1. **One block, one holder: the Ministry of Engineering** (`/compact/executive/organization/engineering`, as built; first written `/compact/executive/engineering`), an
   organization on the Ministry of Trade's pattern, **nested under its branch** the way the
   legislature's are (`/compact/legislature/…`) — the owner, 2026-12-17. ⚠ The six executive
   organizations that shipped flat (`/compact/trade`, `treasury`, `capital`, `archive`, `press`,
   `constabulary`) are the inconsistency now; **moving them was decided 2026-12-17** (the owner: *"yes
   move them"*) — all six go under `/compact/executive/` in build-3's paths build, one wave beside
   the Ministry's (~138 files, ~199 refs, 3 law cites; the keys move, so it is a content reset at
   deploy — normal before alpha, a migration after the public push). It holds the platform's code as one extent set: `/lib`,
   `/api`, the kernel's code under `/platform`, and — as an `/ops` document — the repository's
   maintainer roll and branch protection, which is the pen over everything with no path
   (`backend`, client, `types`, `tools`, CI). **Packs keep their own maintainers**, as now.
   *(invariant: one holder for the code; grain: the extent list)*
2. **The name follows the office theme.** *Minister of Engineering* beside the Ministers of Trade
   and Finance — not *Chief Engineer*, which is colloquial and military. ⭐ *Engineering* is the
   operative word: the community's three channels are **#politics · #games · #engineering**, the
   triad the design rests on, and the Ministry is the third leg made an office. *(title)*
3. **The Prime Minister seats the Minister and may dismiss them** — `appointedBy: prime-minister`,
   serving at the PM's pleasure like every minister. The PM leads the executive (IV.3) and answers
   for how the law is carried out (III.6); a minister the PM cannot remove would split that.
   *(invariant)* — *seating by the PM alone, with no confirmation, follows from the other
   ministers' pattern; recorded as the default, not separately ruled.*
4. **Archwizards are always plural, and the Minister of Engineering is meant to be one — but not
   yet.** The owner, 2026-12-17: *"I may want to withhold archwizard status from the engineering
   minister for a little while so all promotions go through me but eventually they'd probably be
   the one making most of those calls."* So at launch the Minister holds the code's title and
   **no** archwizard role: every wizard conferral goes through the PM. The end state is the seat
   deriving it on every check, never stored, exactly as the PM's does — one Schedule line (S.9
   gains *"and is an archwizard while seated"*) and one derivation, when the owner says. Not
   built now. *(invariant: plural archwizards; grain: when the Minister's seat joins)*
5. **The Ministry's members are appointed by the Minister**; membership is title, and code work
   still asks the wizard credential. The credential and the seat stay separate: the wizard bar
   ([wizard-bar-slate](./wizard-bar-slate.md)) says *may author code anywhere you hold title*,
   the Ministry says *where*. *(invariant)*
6. **The PM directs *what*, the Ministry owns *how*.** Priorities (the build list) are the PM's;
   the pen is the Ministry's. When the PM must act inside the Ministry's extent without its head,
   that is an [executive warrant](./executive-warrant-slate.md), never a standing pen.
   *(invariant)*
7. **Vacant at alpha, and nothing changes on day one.** With no Minister seated, the office's
   duties rest with whoever appoints to it (Offices Act 2.3) — the PM. The difference is that the
   pen is now **on the record as the Ministry's**, so the day a Minister is seated, it moves.
8. **Carving the kernel is the Ministry's own business, later.** It subdivides its extent
   (`/api/banking` to a money team, …) and organizes however it likes; the Compact asks it only the
   committee slate's three questions (who speaks · who binds · is internal appeal exhausted —
   [committee-slate § 2](./committee-slate.md)). Not designed now, deliberately.

## ⭐⭐ Every office heads a committee (2026-12-17) **[DECIDED — the owner]**

> *"I want all these offices to be committees, as the game grows its not a one man job. but it's also about
> accountability which is what the office is for. and then they can assemble their own deputies. the soul should work
> that way too."*

- **The office is accountability; the committee is the work.** One holder answers for the office's acts. The
  committee does the work, and its members are deputies the holder appoints and dismisses.
- **This is the shipped organization shape.** An organization whose appointing authority is the office, and whose
  positions are its deputies. The Ministry of Trade already has it (a clerk position, unfilled), and so will
  Engineering and Culture.
- **The soul committee folds into the Ministry of Culture** (the owner: *"fold the soul in"*). Today it is a group
  owned by the PM's office, declared in the platform pack and holding `/expression`. It becomes one of the Minister of
  Culture's deputy committees ([culture-slate](../world/culture-slate.md) § The pen).
- **Law:** Offices Act **2.7** (2026-12-17). **Owed (a build):** the soul group's conversion.

## The delegation ladder

| phase | who holds the code's pen |
|---|---|
| **alpha** | the Ministry exists, unseated; the PM carries its duties, on the record |
| **beta** (outside authors) | seat a Minister of Engineering; appoint the first wizard members; the repository's maintainer roll moves under the Ministry |
| **later** | the Ministry subdivides the kernel into subsystem teams with their own maintainers |
| **1.0** | the law charters the Ministry (IV.2); IV.6 keeps its members out of a second branch; the AGPL fork remains the final check ([measurement.md](../../measurement.md) tier B) |

## What it owes, and where

- **Law:** Offices Act **S.9** — *"The Minister of Engineering holds the platform's code, both in
  the world and in the repository where it is kept."* (owner, 2026-12-17; the archwizard clause
  held back per ruling 4).
- **The rows and the code (build-3's paths build, sent 2026-12-17):** the office row and the
  Ministry's organization row (`compact/offices/minister-of-engineering`,
  `compact/executive/engineering`, on the Trade pair's pattern), the platform manifest's claims
  over `/lib` and `/api` for the Ministry plus the boot entry an organization-held title needs. The
  archwizard derivation for the Minister's seat is — ⚠ **not now** (ruling 4). ⚠ Claiming `/lib` and `/api` changes who may write kernel code in the game
  (today: nobody) — it rides a build's verification, never a docs MR.
- **The roll outside the game:** the repository's maintainers as an `/ops` document under the
  Ministry — what the out-of-game pen is, who holds it, and how it moves when the seat does.

# Part 10 — Who holds each tree: editors and doorkeepers **[DECIDED 2026-12-26 — the owner, "that split feels right, write it down"; the proposals are marked]**

The owner, on how a guild, a corpo or a religion comes to exist: *"someone has to do it. I don't know what the right
power structure or division of labor is here. we have other trees, cultures, materials, biomes/anthromes, spells … do
they get their own registrar too?"* They do not. **There are two kinds of tree:**

- **Shared things** (one iron, one desert, used by everybody) need an **editor**, who keeps them consistent and may
  refuse.
- **Institutions** (a guild, a corpo, a religion) belong to their own people. They need a **doorkeeper**, who opens the
  folder and then stays out: the court.

## Who holds them today

| tree | holder | kind |
|---|---|---|
| `/stuff` (materials, biomes, species, common objects) | Minister of Trade | shared |
| `/culture` · `/expression` | Minister of Culture · the soul committee under that office | shared |
| `/address` | Surveyor General | shared |
| `/lib` · `/api` | Minister of Engineering | shared |
| `/system/<system>` (magic, water, energy, …) | a team for each | shared |
| `/corpo/<firm>` | its committee, seated by the Registrar of Corporations | institution |
| `/guild/<name>` | the guild itself (one exists); ⚠ `/guild` has no holder | the craft is shared, a chapter is an institution |
| `/religion/<name>` | its own committee (`/religion/jeruelism` is the one there is) | institution |
| `/morality` | the keeper of the kit of tropes, `/compact/executive/organization/tropes`, seated by the Prime Minister; ⚠ handing on ONE act alone is still owed (`ParcelApi.subdivide` by path; the owner, 2026-12-30: *"yes to all"* to leaving it for later) | shared |

## The door is the court's: a charter is reviewed as code is **[DECIDED 2026-12-26 — the owner; no act says it yet]**

The owner: *"the doorkeeper job kinda feels more judicial than executive to me … the executive is for running things."*
And, correcting a first draft that had the Clerk decide: *"the clerk isn't supposed to be a judge at all they're supposed
to be an agent of the court. but we still need a court to make a decision … what if the charters of different guilds come
in conflict when a new req comes in. like a jury needs to do review on that just like they'd do any code review coming out
of the executive. the clerk just files it."*

- **Ministers run what is shared**, and **the Registrar of Corporations seats the corpos' committees** (Offices Act S.6).
  Neither is widened, and there is no new office.
- ⭐⭐ **The court reviews what is private**: a guild's charter or its amendment, a chapter's, a religion's. It is the
  procedure of [separation-of-powers-slate](./separation-of-powers-slate.md) §§ 5 and 7j with a charter in the merge
  request's place:

| step | who | what |
|---|---|---|
| **file** | the founders | the charter: name, founders, who holds the pen, and the craft it claims, if any |
| **check** | the engine | complete; the name free; which filed charters claim the same ground. An incomplete filing goes straight back |
| **docket** | **the Clerk** | files it, draws the jury by lot, records the ruling. **Decides nothing** |
| **review** | **a jury** | the questions below |
| **open** | the ruling | the extent opens to its founders |

**What the jury asks:**
1. Does the charter obey the law (free exit, *not both* below)?
2. Does it conflict with a charter already filed? If so, which reading of the two stands? The other institution is heard.
3. Is it what it claims to be: a chapter of this craft, or the same job under another name?

⛔ **For a religion, only 1 and a clash of names. Never what it teaches.** A jury that weighs doctrine is a state church by
another door.

**Outcomes** are § 7j's: approved · remanded with findings · **gap found** (the law does not settle it, so the legislature
is told; the jury never fills it) · struck later, on challenge. The opinion attaches to the charter, so conflicts settle
into precedent. **A silent court approves**, so an ordinary chapter on the model charter is not held up. **Who sits:** the
jury pool. ⚠ § 7j's code panels need a credential to read code; a charter is prose, so a lay jury is the lean. Members of
the filing institution, and of one it conflicts with, are excluded.

- **An unlisted institution files under a front.** A Thieves' Guild cannot put its name in a public register, so the
  record is true and does not tell everything.
- ⚠ At launch the pool is one juror and the Prime Minister does a vacant Clerk's work, so the founder is on both sides of
  the door, labelled honestly, until the pool widens.
- **Shipped today:** cases, the jury pool and the automatic clerk, for the moderation matter only. A charter is a new
  matter for the same `court`.

**Proposed law:** *"A guild's, a chapter's or a religion's charter is filed with the Clerk and reviewed by a jury for its
conformity to law and to the charters already filed. No court reviews what a religion teaches."*

## A guild is the craft; a chapter is the organization **[DECIDED 2026-12-26 — the owner; ours where marked]**

The owner: *"I've always imagined there'd be like a single 'Hunter's Guild' or 'Fighter's Guild' … it lays down the basic
scope of what the guild supports. I guess its mostly an economic thing … then you could have different chapters with
different guild halls and maybe local bylaws."* And: *"I want people to launch a competing moderators guild. What I dont
want them doing is launching a rival 'editors guild' or something that's doing the same job as a moderator but is
disconnected from it organizationally."*

| | the guild | the chapter |
|---|---|---|
| what it is | an economic demand (moderation, hunting) | people meeting it |
| has | a name, a scope, the jobs it covers | a hall, a head, members, dues, bylaws |
| how many | one per demand | as many as people will support |
| competes | no | yes, for members and for employers |
| who | shared, so an editor: the Minister of Trade **[PROPOSED]** | an institution, so a jury reviews its charter |

People may form any club they like; a job that asks for the craft counts only the guild's chapters, and each employer
accepts any chapter or names the ones it trusts.

**The shape is the charter's, never ours.** The owner, on whether a guild has one leader: *"it depends on the guild …
why decide one or another when we can have all of it?"* **Loose** (chapters share only a name) · **council** · **Grand
Master** · **single hall** (no chapters) · or a mix (one strict exam, everything else local). Members may amend it, so a
takeover or a revolution is playable. Religion likewise: a pope, a council or no center is each faith's choice.

⭐⭐ **The one rule every guild obeys [PROPOSED — lenses 6 and 7]: a guild may be the only one for its craft, or it may
turn chapters away, but not both.** An open guild has its craft to itself. A closed one may be as strict as it likes, and
rivals may claim the same craft. A refusal of a chapter states its reason from the charter, and leaving is always free.

**The default [ours — lens 3b]:** open, with chapters running themselves. A leader the members create is a better story
than one they are handed.

**The Moderators' Guild becomes the craft plus chapter #1.** Today one organization is both. The engine names no guild, so
it is a modest reframing, cheapest before alpha. ⛔ Do not seed a chapter per mod staff: the fault lines are there, and the
split means more if the members make it.

## How an institution starts **[PROPOSED]**

A religion, as the example: someone preaches (no permission, no folder) → people follow → **if it wants to**, it files, a
jury reviews the charter, and its founders decide who holds the pen → it gets a building as anyone does. ⭐ **The content developer is whoever the
founders give the pen to**: the institution's character, its hall, its stories. Running it is a separate role, though one
person may hold both. A religion that is only part of a town's lore skips this: the town's author writes it with the town.
At alpha only the PM writes content, so none of this is needed before the beta.

### Lens pass

1. **Pedagogy** — the same craft organized differently, side by side: reading an institution by comparing two.
2. **Expression** — the shape is charter content; nothing above needs code per guild.
3a. **Immersion** — found: the public register would betray an unlisted guild; hence the front.
3b. **Participation** — members amend the shape; schism, merger and takeover are theirs.
4. **Values** — who should lead has no right answer, so it is not the platform's to decide.
5. **Continuity** — a medieval guild, a modern union and a licensing board are one form.
6. **Economy** — the guild is the demand, chapters the supply; a head who refuses chapters can choke it.
7. **Governance** — hence *not both*; a stated reason; a court for disputes; free exit.

**Altitude:** *not both*, free exit and the court are **invariants**; open and self-running is the **grain**; the shape is
the **title's**.

## Rules for new trees

1. **An office is added only when a tree needs someone separate to answer for it**, never because the tree exists. Until
   then a minister appoints a deputy (every office heads a committee, Part 9).
2. ⚠ **Biomes and species sit oddly under Trade**, being no goods. Fine at alpha; the first thing to split off.
3. **Morality gets no minister.** An official in charge of right and wrong is what the design avoids. ⭐ **Amended
   2026-12-28:** there is **one kit of tropes, tightly held and shared by everybody**, and authors write tellings, never
   tropes. The Prime Minister's office holds its pen and can delegate it ([trope-book-slate](./trope-book-slate.md)).

---

# Open questions

1. **The log's retention and the reset policy.** Append-only forever, or
   the record layer's nightly reset for some kinds? *Leans forever* — it
   is the archive Art. XII names.
2. **Does a `git` push from outside the game log?** The commit trailer
   is the record there; the in-game log records the *deploy*, which is
   ops' act. *Leans: deploy logs; the commit is its authorization.*
3. **The emergency sunset length.** Short. A Schedule row; *leans a
   game-week* (a real half-day) for a Schedule override, longer for a
   pack override.
4. **Tier assignment for existing AppSettings rows.** A census: every
   current key gets a tier or lands in `operator` by default, and the
   burn-down of `operator` rows is the ratification readiness meter.

# Build cut

**Stage A — the log and the tiers.** `executive_events` + the
gate-derived act list + the lint; the tier column on AppSettings +
`config` re-gated + the `operator` default + `--emergency` and its
sunset. Small, and everything else writes to it.

**Stage B — charters and reports.** Rides the institutions build (the
charter primitive) and the bootstrap (the reserve's numbers, the
faucet/sink statement).

⭐ The DRIVE for Stage A: **the founder mints, assigns an office, sets a
Schedule row within tier, forces one above tier with `--emergency`, and
reads all four back from the log with their authorities; the forced one
reverts at sunset; a session-run act shows the session's handle.**
