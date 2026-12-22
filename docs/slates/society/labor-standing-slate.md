# Labor standing slate — standing is individual, labor is collaborative

> **Maturity:** built in part · 2026-12-17 — § 9c shipped in build/standing (!890) → [standing-ledger.md](../../subsystems/standing-ledger.md), [provenance.md](../../subsystems/provenance.md)

> **Status: PARTIAL** — § 9c's alpha model shipped in build/standing (!890): Make as a rate per unit of play (the
> content and code draws over the play bucket, a provisional meter), path-grained shares from git (`ProvenanceApi.sharesOf`
> over the `AuthorshipProjection`, `git:<email>` held credit), code bound to law with clause tests (the probe), pledged
> standing, the statutory awards (moderation pay, merit, milestones, membership) and receipts → [standing-ledger.md](../../subsystems/standing-ledger.md).
> **Left:** the contributor set as a declared fact · the role × magnitude vocabularies · the renewing obligation and
> non-redistributive lapse · the six-ledger audit join · binding code to law in full · the recusal threshold from
> ratification and the backtest · pay for juries and clerks, codification and fix bounties
> **Size:** a build (the contributor set and the join); the 9c remainders are each a tail.

**Captured 2026-10-04.**

> **User: "standing is individual but labor is collaborative."**

⚠ **Values frame lives elsewhere.**
[standing-mint-slate](./standing-mint-slate.md) owns *whether* standing
is a morality score, legibility as the only lever, and the pathologies as
required reachable states. **This slate is the mechanics of labor
credit for collaborative work**, and it takes that slate's framing as
given — including the founder's line that **how standing is minted is the
ballgame.**

---

## 1. ⭐⭐⭐ The unpublished rule exists — and `/studio/` slips through it

> **User: "we never wanna mint standing for unpublished code… even
> unpublished may be ambiguous because we have `/home/` but we also have
> `/studio/` and the latter is multiparty."**

`lib/standing/CreditRouting.ts`:

```ts
const UNRELEASED_PREFIXES = ['/home/'] as const;
static isReleased(path) { return !UNRELEASED_PREFIXES.some(p => path.startsWith(p)); }
```

> ⛔ **A one-element list. `/studio/<group>` — the multiparty WIP space —
> PASSES `isReleased` and would earn.**

⚠ It is probably protected today only because `/studio/` paths have no
covering zone, so `resolve` returns `[]` for want of a zone rather than
by the release test. **That is accidentally correct, which is the worst
kind** — it holds until studio content gets a zone, or until routing moves
to path-grain (§ 3), and then the accident stops protecting us.

⭐ **One-line fix**, and the area is already flagged: *"the richer
team-sandbox + explicit `release` action is deferred."*

## 2. ⭐⭐⭐ "A constant rate" is the right diagnosis; the remedy is already better

> **User: "unpublished code earns at some constant rate because we can't
> really measure quality, so any measure of quantity doesn't know how to
> multiply."**

Exactly right: **standing is `quantity × quality`, engagement supplies
the quality term**, and unpublished work has no engagement — so there is
no multiplier, only quantity, and **quantity alone pays for volume.**

But the problem a constant rate solves is already solved:

> ⭐⭐⭐ **Publishing is retroactive in effect.** `authorOf` returns the
> **earliest** author — *"a later save by a different player never changes
> it"* — so six months of unpublished work earns from **every subsequent
> engagement**, forever, with you as author of record.
>
> **Deferred, not denied.** No constant rate needed, and the incentive to
> publish is the mechanism rather than a nudge.

⚠ **The honest residue:** work that never publishes earns nothing, ever.
Correct — the polity got nothing — but harsh on ambitious failures. ⭐ And
that is the labor market's job: if somebody wants speculative work to
exist, they **commission** it on
[contract.md](../../subsystems/contract.md)'s board.
**Wages for speculative work; standing for delivered work.**

## 3. ⭐⭐⭐ Path-grained routing dissolves most of the collaborative problem

Before choosing between an algorithm and a human, notice what a one-line
narrowing already does. `CreditRouting` resolves *the covering zone's*
author; `authoring_events` is **already path-indexed**
([attribution-slate](../platform/attribution-slate.md) says the same).

> **If I wrote the tavern and you wrote the smithy, engagement at the
> tavern credits me and at the smithy credits you — no committee
> decision, no declared split, no algorithm beyond `authorOf`.**
>
> ⭐⭐ **Most collaboration is partitioned by ARTIFACT even when it is not
> partitioned by parcel**, and path-grain reads that partition for free.

What genuinely remains is two things, wanting different answers:
**(a) the co-authored artifact** · **(b) non-authoring labor.**

## 4. ⭐⭐⭐ Don't pool it — the committee declares FACTS, not ALLOCATIONS

> **User: "part of me wants to say you award a pool of standing for the
> parcel and let the committee sort it out, but this is too important and
> we at least need controls."**

The instinct is natural and the hazard is specific:

> ⚠⚠ **Standing is the franchise.** A committee that allocates standing
> to its members **manufactures voters** — control a parcel, generate
> standing, control the chamber.

| | what it is | checkable? |
|---|---|---|
| ⭐ a **contributor set** | *these three co-wrote this room* | ✅ against `authoring_events` |
| ⛔ a **pool split** | *40/30/30 of the parcel's standing* | ⛔ pure distribution — nothing to check against |

> ⭐⭐⭐ **That is the control: committee discretion becomes FACTUAL rather
> than DISTRIBUTIVE**, which makes it reviewable, and declared-vs-derived
> is the audit.

⭐ And declaring it **per-artifact rather than per-parcel** collapses the
stakes: nobody manufactures standing wholesale, only asserts who wrote
one room.

## 5. ⭐⭐⭐ The contributor declares, not the committee

> **User: "contributors just declare their contribution and its up to the
> committee to audit it through whatever records are available to them."**

⭐ This fixes a hole an earlier draft had: *a contributor set the speaker
alone can write is a speaker who can write themselves into every
artifact.* **If each contributor declares their own, nobody declares on
anyone else's behalf.**

### ⭐⭐⭐ And the property that makes it self-policing: the shares must SUM

> **A declaration that must reconcile with other people's declarations is
> self-policing in a way a solo claim never is.** Four people each
> claiming half is immediately visible **to the four of them.**
>
> So it is not *audit my claim* — it is **a reconciliation among
> contributors**, which is how co-authorship actually gets settled.

⭐⭐⭐ **And until it reconciles, nothing mints.** A deadlock costs **the
claimants**, not the commons — the people with most to gain from
resolution are the ones who must resolve it.

### What gets declared: role × magnitude, never a percentage

⚠ **Equal weight fails**, and the user's case is why: *"a 2 line bugfix
and building out an entire experience both put you on a git log."*
⚠ **And percentages fail too** — they invite haggling over decimals, and
**granularity invites aspiration** (the Netflix lesson, third occurrence).
⚠ **Role alone also fails**: *author* on a 2-line fix and *author* on the
whole room are the same role.

| declared by | what |
|---|---|
| ⭐ **the contributor**, per artifact | **role** (*wrote · reviewed · tested · coordinated · designed*) **× magnitude** (*substantial · material · incidental*) |
| ⭐⭐ **the committee**, once | **what each (role × rung) is worth** |

> ⭐⭐ **The role × rung table IS the committee's organizing principle** —
> which is how *"unless the committees organize around it"* happens. A
> guild weights *wrote*; a municipality weights *coordinated*; a trust
> weights *reviewed*, because stewardship is the work.

⭐ It separates two decisions that were tangled: **what roles are worth is
POLICY** (declared once, reviewable, stable) and **who played which is
FACT** (declared per artifact, checkable).

## 6. ⭐⭐⭐ Non-authoring labor: two instruments, and the collaborators choose

> **The contributor set earns STANDING. The contract board pays WAGES.**
>
> If a reviewer should share the standing, **put them in the set.** If
> not, **pay them.**

⭐⭐ Because conflating them makes **every helpful act a political
claim** — the fastest way to inflate the labor chamber — and
review-count is as gameable as commit-count.

## 7. ⭐⭐⭐ The renewing obligation

> **User: "probably publish with a renewing obligation to confirm."**

⭐⭐ What it buys: **credit tracks who is still carrying the thing**, not
just who started it. A parcel earning for years on a 2019 split — one
contributor long gone, three others maintaining since — is wrong, and
only renewal catches it.

### ⭐⭐⭐ Lapse must NOT be redistributive

| when a contributor does not confirm | consequence |
|---|---|
| ⛔ their share goes to the others | ⚠⚠ **co-contributors are now incentivised not to remind each other** |
| ⭐⭐⭐ their share **stops minting** | **nobody profits from another's silence** |

> The artifact earns less in total and no one gains — the same
> share-never-a-transfer property as the endorsement pool
> ([feedback-slate § 4a](../platform/feedback-slate.md)).

### ⭐⭐⭐ Authorship is permanent; the share is renewable

| | |
|---|---|
| **authorship** | ⭐ **permanent** — the deed. `chronicle`, `provenance`, the record. You are always author of record |
| **the credit share** | ⭐ **current** — a live thing you keep confirming |

⭐⭐ It is `land-compute`'s doctrine a third time: ***title is permanent,
entitlement is derived-on-read.*** **Authorship is title; the earning
share is entitlement.**

⭐⭐⭐ And it **removes an anomaly rather than adding decay**: standing is
already a rate, not a pool (`renown` and `consumer` are both
decayed; *standing = a RATE* is a standing correction). **A permanent
earning share would have been the odd one out.**

### The cadence: renew on next publish, with a long backstop

> **The obligation renews when you next publish to that parcel**, plus a
> long timer behind it. ⭐⭐ So **active maintainers confirm as a side
> effect of working**, and only dormant parcels hit the timer —
> **the burden falls on the inactive, which is where a lapse belongs.**

⚠ Renew at the **bundle** grain, not per artifact. A prolific author with
two hundred artifacts should face one act, and *nothing changed* should be
one click — otherwise obligation fatigue makes it a formality people click
through, which is worse than not having it.

⭐ And **revising downward is a declarable act**: *"I don't maintain this
any more"* beats lapsing quietly.

### The backstop

⭐ `authorOf` — **earliest author takes all** when nobody declares. So
**the whole contributor-set mechanism is OPT-IN**; sole proprietors (most
of the corpus) never touch it.

⚠ **But the backstop must be the DEFAULT, not the failure mode.** If a
*lapsed* set fell back to earliest-author-takes-all, letting it lapse
would become a way to consolidate credit on the first author — the
redistributive hazard by another door.

> ⭐ **No declaration → `authorOf`. A declaration that lapses → nothing
> mints for the lapsed share**, and the rest of the set is unaffected.

## 8. ⭐⭐⭐ What is actually reconcilable

> **User: "we need to talk about whats actually reconcilable."**

> **A claim is reconcilable iff it contradicts a DERIVED fact.**

| the claim | reconcilable? |
|---|---|
| *I wrote the rooms* | ✅ `authoring_events` has your rows or it doesn't — **refutable** |
| *I reviewed this* | ✅ against forum activity on its subject |
| ⭐ *I'm still maintaining it* | ✅ no authoring rows in 18 months — **the renewal's own audit** |
| ⛔ *my two lines were substantial* | ⛔ **nothing derives intent** |

> ⭐⭐⭐ **The audit can refute PRESENCE claims and cannot refute MAGNITUDE
> claims.** Magnitude disputes are **irreducibly social** — settled by the
> people who were there, or by the committee, never by a record.

⭐⭐ **Design consequence: keep the rungs few and coarse.** Three is
arguable in good faith; ten invites litigating decimals nobody can
settle.

### Commit metadata — and the line that follows from renewability

> **User: "do we want metadata in commit messages that tell us about the
> contribution being made?"**

> ⭐⭐⭐ **A commit is immutable. A declaration renews.** And
> `git-workflow` makes history rewrites *"out of scope — rollback is
> additive `revert` only."* **So the live split cannot live in a commit.**
>
> **Commits carry FACTS about the act. The ledger carries CLAIMS about
> the contribution.**

| | source |
|---|---|
| **who** | ⭐ already in the synthetic committer — `<Name> <playerId@saxonberg.local>` |
| **what paths** | the diff; and `authoring_events.path` is indexed |
| **when** | ⭐ the ledger is *richer*: `at`/`realAt` — **game-time and wall-time**, where a commit has only wall |
| **role** | ⭐⭐ **partly derivable from diff shape** — a change touching only `__tests__/` is testing |
| ⛔ **magnitude · intent** | **claim only** |

⭐⭐⭐ **One convention worth adopting, and git already has it:
`Co-Authored-By` trailers** — parseable, standard, and exactly right
because **immutability makes them good evidence of what was asserted
THEN**, while the ledger holds what is true *now*. ⭐ Plus a trailer
naming the **work item**, because a diff across twelve files says what
changed and not what it was part of — which is what a magnitude claim is
about.

### ⭐⭐⭐ The audit surface is a JOIN — six ledgers, five shipped

| ledger | shows | state |
|---|---|---|
| `authoring_events` | who authored which path, when, earliest-first | ✅ |
| git — committer + diff + trailers | the act, its shape, who was claimed then | ✅ |
| ⭐ `forum_events` + **template-as-Subject** | **review and discussion per artifact** | ⭐ needs the third `grain` |
| `contract_events` | commissioned work, who was paid for what | ✅ |
| `consumer_events` | that somebody was present and active in the period | ✅ |
| `chronicle` | prior claims and adjudications — **deed vs claim** | ✅ |

> ⭐⭐⭐ **So "what else do we need to record" is: nothing. We need a
> JOIN.** The only genuinely new record is **the claim itself.**

⭐⭐ And note row three: **review may already be a ledger** if a template
is a Subject — `feedback-slate`'s template-as-Subject paying off a second
time, which makes that one small vocabulary addition load-bearing for two
separate features.

## 9. The controls, since standing is the franchise

| | control |
|---|---|
| ⭐⭐⭐ | **declared facts, never allocations** — discretion is checkable |
| ⭐⭐ | **declared-vs-derived is published** — a set naming someone with no authoring rows is *visible* |
| ⭐⭐⭐ | **standing mints on ENGAGEMENT, not on declaration** — a false set earns nothing until somebody shows up |
| ⭐ | **a re-split is prospective only** — same shape as the cost-basis pin |
| ⭐⭐ | **appeal has shipped vocabulary** — `chronicle` distinguishes **deed from claim** |
| ⭐ | **the audit is the COMMITTEE's** — the commons sees the attestation, never the deliberation |

## 9a. ⚠ The work item stays NON-DIEGETIC — and the practitioner does not

**Added 2026-10-04.** A pass after § 5 put the work declaration on
[contract.md](../../subsystems/contract.md)'s **gig board** — posted,
taken, completed, verifiable, which solves the self-review problem (you
are not rating your contribution, you are completing defined work).

> **User: "it's clever but its nondiegetic work riding on a diegetic
> frame."**

⚠ **Correct, and it is the `compute-is-a-metaresource` error one level
up.** The board is contracts and escrow; editing the game is not an
in-world act. ⭐ So the work item **borrows the board's SHAPE** — posted,
taken, dated, completed, referenceable — **without its fiction**: no
escrow, no clauses, no custodian, because *"write a good room"* is not a
verifiable condition anyway.

⭐⭐⭐ **But the PRACTITIONER is diegetic**, and that is
[wizardry-slate](./wizardry-slate.md): *wizardry admits the author stands
outside the fiction and gives that outsideness a name inside it.*

> **The fiction names the wizard, not the paperwork.**

⭐⭐ And two things from that slate bear directly here:

1. ⭐ **Declare BEFORE, not after.** *"A session where you set out to fix
   a specific bug"* — **you set out.** An intent stated at the start is
   **orientation**; an assessment at the end is **a self-review**, and
   self-reviews tied to compensation are the single most resented
   artifact of working life. ⭐⭐ It also kills outcome-tuning for free:
   you cannot tune a prospective declaration to a result you do not have.
2. ⭐⭐ **Data, not prose.** The declaration is structured and
   aggregable; prose rides **inside** it as a human-readable field.
   *Data for the machine, prose for the reader* — **nobody's logline
   becomes the credit input.**

⚠ **And the two regimes differ**, per the user: *"work in a sandbox or
studio is on unpublished content so who knows if it'll ever see the light
of day… but published is a different story."*

| | earns? | recorded? |
|---|---|---|
| **unpublished** | ⛔ nothing — *wages for speculative work, standing for delivered work* | ⭐⭐ **yes**, so publishing is retroactive for **collaborators**, not just the `authorOf` singleton |
| **published, under revision** | ⭐ **it is earning now** | ⭐⭐⭐ and this is where § 7's renewal question legitimately lives — **recent completed work is what shifts the share** |

## 9b. ⭐⭐ Standing is for ORIGINAL work **[DECIDED 2026-11-10 — the owner]**

Labor standing accrues for what a contributor **made**: never for uploading or
attaching someone else's copyrighted work (a movie still on a meme emote, a ripped
texture, a pasted chapter). Rewarding it would make the platform an inducer of
infringement, which the user-upload safe harbor does not cover (*MGM v. Grokster*,
2005; [emotes-slate](../engine/emotes-slate.md) Layer 2b § 8). Public-domain material and work
used under a license the contributor holds are fine; the contribution is the
curation, credited as such, not authorship of the work itself. The owner: *"I'm
really not trying to get around copyright just trying to figure out where the rails
are."*

## 9c. ⭐⭐⭐ The alpha model — one unit, split between content and law (2026-12-12) **[DECIDED in shape — the owner]**

> ✅ **Shipped in build/standing (!890), 2026-12-17** → [standing-ledger.md](../../subsystems/standing-ledger.md). The
> subsections below are the design record; what stayed open is in the status block and the plan's deferred seams
> (the meter in full → [metering-slate](./metering-slate.md); executive bounties → [agreement-slate](./agreement-slate.md)).
> `CreditRouting` and the labor tap described under *What shipped* are retired — Make is the week's draw over the play bucket.

The owner, before the alpha ships the lounge, Dave's Bar, Market Street and Saxonberg — all his: *"With that content, what
labor standing should I be entitled to? … what standing is awarded by 'the machine' and what is awarded by discretion …
how do we know I did any of this? Are there records we need to keep and backfill?"*

> ⚠ **Corrected 2026-12-16:** *"The draw ships"* below is stale — the floor build turned the labor tap off (floor D28:
> no faucet writes the labor log). The pipe's pieces remain; nothing runs it.
>
> ⭐ **Draw stays morally blind — by design (2026-12-16, the owner).** Make pays **use**, Play pays **conduct**: content earns
> by being played, whatever it is (frontier earns by use, 12-12). The legislature's levers are the law share's weights,
> the conduct code and the court striking content — never a moral reading inside draw.

### What shipped, and why the owner has earned nothing

The draw ships ([influence.md](../../subsystems/influence.md) § The labor stock): every **recognized command** a real
player types fires `CommandDispatchedEvent`; the labor tap reads the player's location, walks to the **covering zone**,
asks the authorship ledger for **that zone row's author**, and appends `{author, actor, bucket}` — at most once per player,
per author, per **10-minute bucket** (`labor.bucketSeconds` 600), never for your own content; standing is the sum, each row
fading with a **14-day half-life** (`labor.decayHalfLife`). ⚠ But the authorship ledger is written only when content is
saved **through the game** (an in-world edit, the CMS — [provenance.md](../../subsystems/provenance.md)); **content-pack
installs record no author**. So every alpha place has no author on record, the draw finds nobody, and the credit goes
nowhere — the pipe works; nobody's name is on the work.

### The unit, and what it reaches

1. **One unit per player per 10 minutes** of real activity — caused by their command **or deferred from it**: a cask set to
   age, dough rising, a crop planted (the scheduler already carries the causing command's attribution — `ScheduleApi`).
   Work no player caused (the weather turning over) earns nothing directly; its value shows when a player's act reads it.
   (The owner: *"if everything is command based then things that happen outside of commands like on timers don't earn."*)
2. ⭐ **The unit goes to the authors of everything the act touched** — **the place** (the zone), **the things involved**
   (the sword's template row, wherever the sword is now — the owner: *"the most used sword in the game earns nothing for its
   creator after being carried away from its origin"*), and **the code that ran**. Templates and modules alike are paths
   with authors. Measured by **presence, never counts** — which paths took part, not how many calls (a busy loop would hum
   loudest; Goodhart at the foundation).
3. ⭐ **The unit splits between content and law** — **content** (the place and the things touched) and **law** (the code's
   share, routed by the **clauses invoked** — the instrumentation's decorators name them — to the authors of the code that
   satisfies each clause; the module path only identifies who wrote it). Module boundaries churn with refactors; **clauses
   are stable meaning.** The split ratio is a **legal parameter**. Labor becomes *satisfying law that gets used* — the owner:
   *"framing merit-based labor as the ability to recognize law and satisfy it with new content makes this measurement maybe
   apt"* — and the legislature decides what is valued by writing law: the pen, all the way down. Every receipt names clauses
   (*this unit: 60% the bar; 25% Teleport §2, Commerce §4; 15% the sword's maker*).

### ⭐⭐ What draw pays for — written content, never conversation (2026-12-16) **[DECIDED — the owner: *"yes … write it up"*]**

Draw pays the authors of what is played, and content is *the game itself* — so it is labor **whoever owns it**, a private
paper included. Closes journalism-slate's gap (*whether reading a release counts*).

- **Written content pays draw** — an article, a release, a published guide, a wiki page: the game's renewed content. A
  private paper's writers earn labor for it; writing and moderating are different acts, so *one act, one chamber* holds.
- **Conversation never pays draw** — chat lines, forum replies, Help answers. Those reach **consumer** through tropes (the
  thanks beat — standing-mint-slate Part 14). Otherwise every reply is a labor faucet and volume is how you earn.

### The binding — code to law, expressive

The decorator that binds code to a clause declares (the owner: *"that declaration wants to express some weight as to how much
that law carries the general request, and which maintainers should earn standing on it in which proportion … natural
decay … declaring what path matters, module or template or anything else"*):
- **the clause** it satisfies;
- **its weight** — how much of an act's unit this clause carries, normalized across the clauses an act invokes;
- **what it measures** — the module, the template, the place, or whatever else proves worth measuring;
- **its maintainers and their proportions**;
- **decay** — how fast old contributions fade against recent maintenance.

⚠ **Declared shares are self-dealing waiting to happen** — whoever edits the binding could pay themselves. Part 12's rule
holds (*measured, never declared* — [standing-mint-slate](./standing-mint-slate.md)): **by default shares derive from the
record** (git history and the authorship ledger, with decay — a core system's shares follow who worked on it, and recently);
**a declaration may override**, but the override is **an act on the record** — reviewed (the owner, until beta opens
contributions), challengeable in court, shown on every receipt. This sits with § 5's *the contributor declares*: a
declaration is a fact that must reconcile with the record and with other contributors' declarations.

### ⭐⭐⭐ The binding's schema (2026-12-12) **[DECIDED — the owner: *"yes write it up"*]**

The binding **extends the law decorator already designed** ([tech-tree-slate](./tech-tree-slate.md) § 6b): `@law(id)` on the
method or class that computes a law, typed ids, **inert** (no outcome may depend on a description), read **statically** into
a **projection document** — the canonical record — readable at runtime only behind the import gate; the call-security proxy
already notes which `@law` methods an act called, for the receipt (§ 6d). **The labor tally is one more out-of-fiction
reader of that projection**: the receipt says what ran; labor reads the same record to say who is credited.

**Each field sits with whoever can be trusted to set it:**

| field | set by | where | what it says |
|---|---|---|---|
| **`weight`** | **the legislature** | on the **clause** — a legal parameter, default 1 | how much this clause carries in an act. The owner framed it as *"how much that law carries the general request"* — a judgment of the law's **value**, so the law's; code declaring its own clause's weight would declare high |
| **`coverage`** | the code | the binding — `@law(id, { coverage })` | how much of the clause **this** code implements, when several pieces satisfy one clause; default: equal among the bindings an act exercised |
| **`credits`** | the code | the binding | what path counts for this law's share — **`code`** (the module's authors; default) or **`data`** (the authors of the rows the law consumed: a recipe satisfying the cooking law). The owner's *"declaring what path matters"* |
| **`maintainers`** | the code — **override only** | the binding | by default the record decides (below); an override is written in code, so changing it is a commit — reviewed, on the record |
| **who, and in what share** | **the record** | measured | git history over the binding's code — a core system's shares follow who worked on it |
| **decay** | **the legislature** | **one global half-life** — a legal parameter | never per binding (an owner would set *never*); whether an original creator keeps a floor is a legal parameter too |

**How one act's unit splits:**
1. the **content share** (a legal parameter) → the authors of the place and the things the act touched;
2. the **law share** (the rest) → across the **clauses the act invoked**, by each clause's **weight**;
3. each clause's part → across **its bindings the act exercised**, by **coverage**;
4. each binding's part → across its **maintainers**, by **measured share**, decayed.

**Two guards, built in:**
- **A binding counts only if its clause's tests pass** against that code (still-to-work-out item 2, verification);
- **Everything is read from the static projection**, never from code at runtime — the labor tally keeps the same gate: no
  outcome may depend on a description.

### ⭐⭐ Verification — a binding earns only when a test of its clause shows it working (2026-12-12) **[DECIDED in shape — the owner: *"I'm fine to really go along with anything, this is all quite experimental … until I see it running it's hard to have an opinion"*]**

The spirit of the codification bounty ([separation-of-powers-slate](./separation-of-powers-slate.md) § 7h — per clause, once
codified **and past a challenge window**; work struck down earns nothing), made continuous.

1. **A clause test** is a **behavioral test of the clause's acceptance criteria** — what the world does, never *this function
   exists* (legal-code-slate § *Three layers*: requirements cite clauses → acceptance criteria observable from outside → tests).
   It names its clause with the same typed id `@law` uses, so a renamed clause breaks the test at compile time.
2. ⭐ **Verification is derived, never declared** — the receipt's proxy recorder runs in tests too, so a passing clause test's
   record shows **which `@law` bindings actually ran**. **A binding is verified when a passing test of its clause exercised
   it.** Code that does not do the clause's work never runs in its test, and never verifies.
3. **Checked at the suite runs a build already does** (code-complete, finalize); the projection document records per binding
   *verified at commit X by tests Y*, and the game reads the projection of the commit it runs — verification ships with the
   deploy.
4. **A failing test stops a binding's earning from that deploy on** — what it earned stays (and decays as ever); fix it, it
   resumes.
5. ⭐ **Challenges — the defense against fake tests.** Anyone may challenge a binding in court with a failing scenario (*"this
   code claims the Commerce clause and does not do X"*); upheld, **the binding's credit since its verification is reversed** —
   reversal lines on the record, nothing erased. The bounty's challenge window, continuous.
6. **A clause with no verified binding** (most, at first) — **its share falls back to the content share**: nothing stranded.
   The law share grows as the instrumentation and its tests land. **At alpha** that is nearly everything — and all the
   owner's either way.
7. **One valuation per clause** — a clause's draw `weight` **defaults to its support at enactment**, the number the
   codification bounty already weighs it by; the floor may change it.

### ⭐⭐ Concentration — code multiplies, content is consumed (2026-12-12) **[DECIDED — the owner: *"write it up"*]**

The owner: *"if you're working on core code you can earn more, and that's how it should be. But it also could run away … such
that wizards basically control the entire chamber and ordinary content authors don't feel like they have any influence as
labor, when they're the base we really rely on more than new mixins … a steady flow of new stories to explore is what keeps
live service games successful … In past designs I had the labor chamber divided into two bodies, public vs private coders.
I'm not sure that still fits … wizards vs non-wizards is more a downstream effect than a cause."*

- **The cause is leverage** — one mixin takes part in thousands of acts across endless content; one story in the acts within
  it. Wizards are only who writes the multiplying kind of thing.
- **Collectively it is already bounded** — the law share is all code can ever earn as a class, and it is a legal parameter:
  at 75/25 content authors hold three-quarters of Make, however few the wizards.
- **Per head it is not** — that share among a handful makes each a heavyweight; a standing-weighted Labor House lets a few
  outvote a crowd.

⭐ **Not constitutional text.** Art. III.4 already says *"Each chamber counts by a method the law sets for it. No law changes
a chamber's method unless that chamber passes it."* — so the Labor House's method is a statute (the Votes Act, art. 4), and
III.4 entrenches it: changing it takes a vote that passes under the method itself.

1. **The Labor House counts by a double majority** — a measure passes Labor only when, among the ballots cast, yea outweighs
   nay **by labor standing** (the house's count today) **and** yea outnumbers nay **by head**, one ballot per account. The EU
   Council's rule (states and population). Merit still counts; a few heavyweights cannot pass what most laborers oppose, nor
   a crowd what most of the standing opposes; nobody is classified (one person may be both kinds).
2. **Who counts by head** — an account whose current labor standing is at least a floor — **a legal parameter, starting at
   100 units** (about five resolved reports, or a small slice of a week's draw): real work, not much of it.
3. **Defending the head count** — heads are accounts, so the test is only as strong as one person, one account; splitting
   real work across accounts to win heads is self-dealing and the court's, and each extra account must earn the floor through
   content people play or reports resolved.
4. **Recusal reaches both tests** — a recused ballot (§ *Conflict rules*) counts toward neither.
5. **The quorum is unchanged** — measured in standing, as the shipped tally does; the head test can only block, never pass
   alone, so low turnout only makes blocking easier.
6. **The split stays content-heavy, 75/25** within draw (§ *The pool and its split*) — it caps what code earns as a class;
   the double majority answers the per-head problem the split cannot.
7. **At alpha it already bites** — the owner at ~20,000 standing, the moderators at hundreds each but more of them: the mods
   by head can block his measures in Labor, he can block theirs by standing; a bill needs only two of three houses, so a split
   Labor House does not stall the floor.
8. **Set aside:** a **concave weight** (the capital house's shape — only softens), and **two sub-chambers** (the earlier
   public/private coders design — the strongest protection, but a line between kinds of laborer that keeps missing the cause,
   which is leverage).

**Altitude:** the double majority — **invariant** (entrenched by III.4); the 100-unit floor — a **legal parameter**. Text:
Votes Act art. 4 (4.1–4.3, uncodified until the floor's tally counts heads).

### ⭐⭐ Share derivation — who wrote it, and how often it was needed (2026-12-12) **[DECIDED in shape — the owner: *"I guess this is fine"*]**

**Where `@law` goes.** On **the methods where a law's rule actually lives** — as many as the law spans (the owner: *"not
every law is a single method call"*); each annotated method is a **binding** of its clause, and the clause's part splits
among them. **Not every method in a call stack**: controllers, persistence, security and the proxy plumbing implement no
particular law — they carry everything — so they earn through **the maintenance faucet** (per fix) and the codification
bounty, never a share of every unit (which would seat the framework's authors on every unit in the game). **Class-level
only when the class is the law's unit** (a small mixin whose whole job is one rule); a large class spans many laws, so
method level is the default.

**How often a binding was needed — a flat list per execution** (the owner: *"in my mind … ExecutionContext, and there's
basically just some flat list of laws that fired in that stack … how do you really weight 1000 vs 3 … probably just a flat
laws-per-exec"*):
- **per execution, a flat, deduplicated list** of the bindings that fired in that execution context — fired 1,000 times or 3,
  it appears once; loops cannot matter (counting calls would pay the slowest implementation most — Goodhart);
- **across a player's 10-minute bucket, the lists add up** — a binding on all 12 executions' lists outweighs one on 3. That is
  the only *how often*: how many executions needed it.

**Who wrote it — surviving lines, weighted by recency.**
- **The unit**: `git blame` over **the annotated method's body** — who last wrote each line still there. It measures who the
  code currently belongs to and cannot be farmed without the work staying (commit counts reward tiny commits; churn rewards
  rewriting back and forth).
- **Recency**: each line weighted by age at **the one global half-life** (a legal parameter — § *The binding's schema*);
  recent maintenance counts more, original work never reaches zero.
- **An original creator's floor** — a legal parameter: a system's founder keeps a minimum share after many hands.
- **Three corrections**: **mechanical commits are ignored** (a formatting pass, a rename sweep, a codemod — git's ignore list,
  entered by a marker in the commit message, reviewed like any change); **an agent's commits credit the human behind them**
  (authorship is the labor plane, never the tool); **deleting code earns nothing through blame** — simplification is paid by
  the **maintenance faucet** (per fix), not by shares.
- **Content rows, the same at field level** — the authorship ledger records each save, so **whoever last set each field
  still there**, recency-weighted, gives a row's shares (fixing a typo earns one small field's share, decaying).
- **One account, one share** — a character, an account and an alt are one for Make (Make is the account's).

**How a bucket's law part splits:** each clause by its **weight** → within a clause, each binding by **how many of the
bucket's executions it appeared on** → within a binding, its maintainers by **measured share**.

**Performance — almost nothing on the live path:**
1. the proxy already intercepts every call; **each annotated method's interception carries a flag precomputed at class
   registration** — a flagged call does **one set insert** into the current execution's list; an unflagged call does nothing
   more; no annotation is read at runtime, nothing is allocated per call;
2. **one small counter per active player**, incremented once per binding per execution, closed into **the one bucket row
   already written** — still one write per player per 10 minutes;
3. **shares are never computed at runtime** — blame, recency and the creator floor are computed **at build time from git,
   into the static projection**, a lookup table per binding; content-row shares in the standing pass that already
   re-scores only the authors whose rows changed.

### Awards anchored in law — discretion written down

⭐ The owner: *"you can write a law that's just 'this act earns 10 labor standing for x', and some of those discretionary
grants can become anchored in something written down."* **The legislature uses its discretion once, writing the clause; the
machine carries it out every time.** The alpha's:
- **the moderator bounty** (the owner: *"yes to … mod bounties"*) — ⭐ **per report resolved, not per sanction** (§ *Sizing the
  moderator bounty*, below): a resolution that stands earns its moderator a fixed unit;
- **a founding grant** (the owner: *"founding grant in law"*) — the PM cannot award the PM (self-dealing), so the founder's
  award for building the platform is a clause: received law now, ratified later;
- ⭐ **the PM's labor bonus, set by the legislature** (the owner: *"I think the PM should get some labor bonus direct from the
  legislature if he can't self deal — whatever the people think it should be"*) — never the PM's own act;
- later: per-case pay for juries and clerks, the codification bounties already designed.
The PM's **merit award** (`standing award make` — ships) stays for what no clause anticipated, logged and receipted.

### ⭐⭐ The statutory award vocabulary (2026-12-12) **[DECIDED — the owner: *"yes write it up"*]**

An award clause is **structured fields on a law clause, never code** (legal-code-slate: *function as data is mathematics,
never a template language*). It says five things:

1. **The trigger — a fact already on the record, never a claim.** A recorded act the engine itself produces: a report
   **resolved** and standing (the moderation record and court verdicts); a court case **decided** (paying its jurors and its clerk); a gig
   contract **settled**; a seat **filled by election**, a term **served**; a clause **codified and verified**; a fix
   **merged**. **The trigger kinds are a closed list, and adding one is code** (the executive's — the engine must produce the
   fact); the legislature chooses *which* recorded acts earn and how much, never invents a fact.
2. **When it pays — on the act, or once durable.** Most should wait: *upheld*, *past its challenge window*, *the term
   completed* — the codification bounty's *work struck down earns nothing*, made general.
3. **To whom — a role in the act, an office, or a named person once.** **A role**: the moderator who acted, the jurors who
   sat, the case's clerk. **An office**: *whoever holds the PM's seat* — the legislature-set PM bonus, paid to the office so
   it follows the seat. ⭐ **A named person, once, by a private act** — as real legislatures pass private bills for named
   individuals — **the founding grant's shape**: it names the owner's Compact character as a person, by identity, its reason
   written out. It never says *the founder*: the founder is never written into a rule as a role, and a private act naming a
   person for something done is a different thing from a standing role.
4. **How much — a fixed amount, an optional cap** (*20 units per resolved report, at most 400 per moderator per week*); awards
   decay at the one global half-life like all labor standing — current standing, never a permanent title.
5. **From where — the period's labor pool**: the statutory awards' share of the one pool, never minted outside it, so every
   award the floor adds competes with draw — the floor feels the cost of its generosity.

| shape | example |
|---|---|
| **per act** | *on a report resolved and standing, award 20 to its moderator, at most 400 a week* |
| **per period** | *each month, award n to the holder of the PM's seat* |
| **once, by name** | *award n to [identity], once, for building the platform before ratification* |

**Honest by construction:** every award line on a receipt cites its clause and its act; **no holder is paid by a clause they
alone enacted** (the PM's bonus comes from the floor — self-dealing is the court's).

### ⭐⭐ Sizing the moderator bounty — per report resolved (2026-12-12) **[DECIDED — the owner: *"yes, per report resolved"*]**

1. ⭐ **The unit is a report resolved, whatever the outcome** — acted on, or dismissed as nothing — **never a sanction.** Paying
   per sanction rewards sanctioning (the quota problem real policing has; *upheld* only partly guards it, since many needless
   acts would still be upheld). A moderator who reads a report and rightly finds nothing earns the same as one who mutes
   someone: **the incentive is attention, not severity.** It is still the moderator bounty the owner approved, aimed at the
   right act. **Durable** = the resolution stands — not reversed by the court, or past its window (§ *The statutory award
   vocabulary*, item 2).
2. **The anchor: a diligent moderator earns about what a modestly successful content author does.** With the fixed pool,
   draw is 7,000 a week; an author hosting 5% of all play earns ~350. **Starting value (received law): 20 units per resolved
   report, capped at 400 a week** — a mod resolving 20 a week earns 400. It says *a week of steady moderation is worth about
   as much as running a modestly popular corner of the game*; higher would say keeping order outweighs making things,
   lower the reverse — the floor's to retune.
3. **At alpha's volume** (tens of reports a week) the bounties use well under half of the statutory 2,000, leaving room for
   the PM's bonus and the amortized founding grant.

### Frontier and the outlaws

The owner: *"I want to encourage outside-the-box thinking, but that's what the sandboxes are for, and anyone can propose a bill
on the floor — that's where your creative voice should be leveraged."* With yesterday's ruling (*frontier content earns by
use* — [publication-slate](../platform/publication-slate.md)): **the content share is open to everyone** — players using your
frontier place or sword credit you, law or no law; **the law share is for law-bound code**; an outlaw with a better idea
**proposes the law** that would make it standard, then builds to it.

### ⭐⭐ The pool and its split (2026-12-12) **[SUPERSEDED 2026-12-16 — § *Make is a rate per unit of play*]**

Already ruled: **one labor pool per period, split among the faucets by law** (standing-mint Part 11), and awards as **a share
of the period's labor standing, not a fixed number** — scale-invariant ([separation-of-powers-slate](./separation-of-powers-slate.md)
§ 7h). Made concrete — **starting values, as received law; the floor retunes any of them by amendment** (*is maintenance
underpaid?* is one amendment):

1. **A fixed pool per week** — each **week** (real time, matching labor's real-time decay) mints a fixed **P** units, say
   **10,000**; only ratios matter. Each faucet takes its share of P; within a faucet each person takes their portion. **Why
   fixed**: the Labor House's total weight stays steady at 20 players or 20,000 — a growing game does not inflate standing
   and nobody's influence dilutes as the world grows; influence is relative, which is what a chamber vote is.
2. **The split:**

   | faucet | share of P | within it |
   |---|---|---|
   | **draw** | **70%** | content 75% / law 25% (§ *Concentration*) |
   | **statutory awards** | **20%** | moderator bounties, the PM's bonus, juries and clerks, codification and fix bounties |
   | **allowances** | **10%** | the PM's merit award and other discretionary grants — fixed, targeted, logged |

   Frontier use is not a faucet of its own — it earns through draw's content share like any content.
3. **When demand and share differ** — **statutory awards are fixed amounts**: a busy week's that exceed the 20% are **scaled
   down proportionally**, each receipt showing it (*10, paid at 0.8 this week*); short of it, the rest lapses. **Allowances
   lapse unspent** (Part 12) — never carried over, never hoarded. **Nothing that lapses is redistributed**: a quiet week mints
   less, honestly.
4. **One-time grants are amortized** — the founding grant is too large for one week's statutory share, so its private act
   **spreads it over a stated number of weeks**: drawn from the pool, visible on every week's receipts, never minted outside it.
5. **At alpha** — draw is all the owner's; the mods' bounties from the statutory share; the PM's bonus and the founding grant
   amortized there; allowances are the PM's merit awards.

### ⭐⭐⭐ Make is a rate per unit of play — content and code on their own terms (2026-12-16) **[DECIDED — the owner: *"yes model B, separate lines"*]**

**Supersedes § *The pool and its split*** (the fixed weekly pool P and its 70/20/10 split). The owner: *"we need to allow for
some inflation of make standing"* — and *"there's a split between what I get as a core code author … but then there's the
content that someone is creating with that code … each needs to earn on their own terms."*

Three models were weighed (requirements, *standing-make-play*): **A** a fixed pool (zero-sum among authors), **B** a rate per
unit of play, **C** a pool per active member. **B is chosen:**

1. **Each player-bucket of real activity mints at fixed rates**, set in law: so much to **the content it touched** (the place
   and the things used — the instance; by presence), and so much to **the clauses that ran** (the code that enforces them; by
   clause weight, laws-per-execution). **Neither comes out of the other** — the 75/25 split of one unit is gone.
2. **Two lines a week** for an author who is both: *draw as content author* and *draw as developer* — even when one person.
3. **Why B** — lens 7: under a fixed pool every reviewer of new content loses by approving it (at alpha the founder is the
   only author and the only reviewer); under B an incumbent loses nothing to a newcomer. Lens 6: pay follows play that was
   really there; authors cooperate rather than compete for a fixed pie. And it matches Play — both chambers are per-act
   rates, each house sized within itself.
4. **What B costs** — farming play mints Make; the guards are Play's: activity from real accounts other than the author's,
   nothing between one account's characters, buckets per player, sham play is the court's.
5. **Statutory awards are fixed amounts with per-person caps** — no share, nothing scaled down in a busy week. The **allowance
   cap** is a weekly number in law — **0 at alpha** (no discretionary standing).
6. **Decay still bounds every stock** — standing settles near recent inflow × half-life ÷ ln 2, so growth never piles up.
7. **What earns as code** — only code bound to a clause, wherever it lives (`/lib` or a pack's `src/`); plumbing that
   enforces no law earns through fixes, not draw. Rows — places, things, recipes, wiki pages — are content.

**Starting values (received law):** content 10 per player-bucket; code 3 per player-bucket that ran a verified clause, split
by clause weight. **Altitude:** per-play rates, two lines, no pool — **invariant** in shape; the rates — **legal parameters**.

### ⭐⭐⭐ Pledged standing — promised before it is minted (2026-12-16) **[DECIDED — the owner: *"yes to all four"*]**

The owner: *"I think we need a concept of standing escrow … a promise of standing recorded somewhere central so that we
can always track our current total possible standing mint/debt, maybe even set a ceiling on it. this is where
discretionary spending can also possibly show up … I don't think we wanna mint standing until a job is done but we want
to do everything-but."* The precedent is public finance's **obligations** (encumbrances): a promise against a budget is
recorded when made and paid when delivered — and the US Antideficiency Act's *no commitment beyond what you were given*.

1. **A pledge is Make promised, not minted** — recorded centrally when the promise is made, counting toward nobody's vote.
   It closes one of two ways: a **mint** line citing it (the work is done) or a **release** line (it lapsed or was
   withdrawn).
2. **Everything promised and not yet final is a pledge** — an executive bounty posted but not done; **moderation pay** for a
   resolved report awaiting its case or hold; a discretionary award, pledged first and minted when it vests.
3. **Always readable** — the outstanding total per chamber and per body that pledged it, beside what was minted this week.
4. ⭐ **The ceiling — on outstanding pledges, per body**, set in law: a body may not pledge past it (the Antideficiency rule
   for standing). **Discretion lives here** — the PM chooses what to pledge to; the law fixes how much. The ceiling
   **replaces the allowance share and its cap**. Starting value (received law, the floor's to retune): **the executive,
   2,000 Make outstanding**; moderation pay is bounded by its per-moderator weekly cap, not a body ceiling.
5. **Play is never pledged** — it is read from conduct after the fact; debt stays a balance on a person.
6. **An opening's `pays`** lists zorkmids (held in escrow) and Make (**pledged**) — never a standing field on a contract.

**Altitude:** pledge-before-mint and the ceiling's existence — **invariant**; each body's ceiling — **legal parameter**.

### ⭐⭐ Conflict rules for law-writers (2026-12-12) **[DECIDED — the owner: *"write it up"*]**

The cooperative slate's bar (*the unit of conflict is the pair (identity, matter), never the person* —
[cooperative-slate](./cooperative-slate.md)) applied to the measures that pay labor; the guild slate's lever rule covers the
rest ([guild-slate](./guild-slate.md) § *Authors' conflict of interest*).

1. **Writing a law and then building to it is the intended path, not a conflict** (§ *Frontier and the outlaws*: propose the
   law, then build to it). Drafting carries no vote; a bill names its author.
2. **The conflict is a person and a measure.** The measures that can pay a voter: setting a clause's **weight**; **enacting a
   clause** (its default weight is its support at enactment); a **statutory award**. The voter's **stake is measured from the
   record, never declared** — their share of what the measure would pay: their measured maintainer share of the clause's
   bindings (§ *Share derivation*), or being the award's recipient or holding its role.
3. **A class interest votes; a particular one is recused** — the US House's rule (no vote on a direct personal interest; a vote
   as one of a class is fine). A content author voting on the content share as one of fifty votes normally. A voter whose share
   of the measure's payout exceeds a **threshold — a legal parameter, starting at 20%** (in practice *one of five or fewer*) —
   is **recused**.
4. **Recusal is mechanical.** The ballot is on the record with the stake beside it (*recused, stake 34%*) and is not counted;
   the person may still speak in debate. ⭐ **Every ballot on such a measure shows the voter's measured stake**, recused or not
   — the transparency floor.
5. **It reaches valuation.** A clause's default weight (its support at enactment) counts only voters without a particular
   stake. Rarely binding at enactment, when there is usually no code yet; it binds when someone amends the weight of a clause
   their own code satisfies.
6. **When everyone near the matter is conflicted, the status quo holds.** The other houses decide; if no voter without a stake
   remains anywhere, the current value stands and the attempt is logged. A conflicted floor cannot raise its own pay, and
   governance does not stall on anything else — the cooperative slate's *degrade gracefully, never fail closed or wide open*.
⚠ *Refined 2026-12-16 (the owner: "I'll recuse when I want to and won't when I don't"):* **before ratification recusal is
   each member's choice**; the stake is still shown on every ballot. Rules 3–6 bind from ratification.
7. **Received law is the largest conflict, and ratification cures it.** The founder wrote the received clauses that pay him
   (the founding grant, the alpha content share). At ratification these rules apply in full: he is recused on the founding
   grant's private act, which names him, and on any weight vote where his stake is particular; pre-ratification standing is
   already provisional. Nothing here names the founder — the rule binds whoever holds the stake.
8. **What slips through goes to the court.** Anyone may challenge a measure as self-dealing (a stake the measurement missed);
   upheld, the interested party's payouts under it are **reversed with reversal lines**, nothing erased. Alts hide nothing —
   labor standing is the account's.
9. **Out of scope:** the code's own claims (coverage and maintainer overrides) are already acts on the record, reviewed and
   challengeable (§ *The binding's schema*); tilting the economy by authoring content is the guild slate's lever rule.

**Altitude:** the (identity, matter) bar, the stake shown on every ballot, and the status quo holding when all are conflicted
are **invariant**; the 20% threshold is a **legal parameter**.

### ⭐⭐ Receipts — every Make credit is a line (2026-12-12) **[DECIDED — the owner: *"let's get this stuff finished out"*]**

The physics receipt ([tech-tree-slate](./tech-tree-slate.md) § 6d) shows *which laws ran*; labor reads the same record, so a
labor receipt is that receipt turned to *who was credited*. Fund already has lines ([standing-ledger.md](../../subsystems/standing-ledger.md));
Make joins it.

1. **Every Make credit is a line on the standing ledger.** Draw is one line **per person per week**, drillable (10-minute
   buckets are far too many to list); each award (statutory, merit, private act) is its own line.
2. **A line answers four questions:**
   - **source** — the faucet and the week (*draw, week of 12-07: pool 10,000, draw 7,000, yours 6,950 (99%)*);
   - **rule** — the clause that paid it, with its version (for draw: the content-share clause, or a law clause and its weight);
   - **act** — what triggered it (*report #212 resolved, standing past its window*; the case a juror sat; the PM's award act;
     for draw, the counts of acts behind the week);
   - **reason** — written, for a merit award or a private act; derived for draw (*players spent 41 hours in the bar*).
3. **Drilling into a draw line follows the split:** the content part **by path** (the bar, the lounge, Market Street); the
   law part **by clause, then by binding** — each binding with your measured maintainer share, its decay, and its verification
   (*verified at commit X by tests Y*, or *not earning since deploy Z — test failing*).
4. **The arithmetic is on the line:** scaling (*20, paid at 0.8 this week*), lapse (*the rest of the statutory share lapsed,
   nothing redistributed*), decay (*minted 1,000 on 12-01, worth 610 now*), reversals citing the line they reverse (as
   Fund's), the era (alpha lines are provisional), and the backfill mark (*backfilled from git* with its commits).
5. ⭐ **A receipt cannot watch a player.** Draw shows units and distinct-player counts per path and clause per week — never
   who, never when a single act happened. The physics receipt's banding, applied to authors.
6. **Who sees what:** your lines are **yours**, as standing is today; **award lines are public** — an award is the government
   spending the pool, listed on a public award log with its clause, act and recipient; **stakes on ballots are public**
   (§ *Conflict rules*, rule 4); **authorship of a path and maintainer shares are public** (they are git's).
7. **The surface:** `standing --ledger` lists every chamber's lines, `--chamber make|fund|play` to narrow;
   **`standing receipt <#line>`** opens one line's receipt — its parts, then the acts behind them (a card in the client); the
   office's `standing lines <who>` is unchanged.

**Altitude:** every line names its clause and its act, and no receipt shows a player's identity — **invariant**; the weekly
period — a **legal parameter**; the wording of a line — **grain**.

### ⭐⭐ The backfill — git is the record for packs (2026-12-12) **[DECIDED — the owner: *"your recommendations are fine"*]**

Two facts shaped it: the history is ~10,700 commits under the owner's identity (plus a few from a second address of his),
nearly all co-authored by an agent — already ruled to credit the human behind it (§ *Share derivation*); and pack content
has no author anywhere but git — the authorship ledger records only saves in the running game. So the backfill is not a
one-time migration: it is the static projection reading git, extended from code to pack content.

1. ⭐ **The backfill mints nothing.** It records authorship; draw pays when players play, and nobody played before the alpha.
   The past work is the founding grant's (its private act) — no retroactive weekly lines.
2. **Git is the record for everything in a pack, code and content alike** — one build-time pass blames code bindings and pack
   rows (a YAML row's lines map closely to its fields, the field-level rule for content), rerun every build, so every merge
   credits itself from then on. Content authored in the running game keeps the authorship ledger. **At beta**, exporting
   runtime content into a pack writes each field's author into the commit, so git stays the one record.
3. **A git identity maps to a member through the linked GitLab account** — each verified email on it (one account may hold
   several), credited to the account's **Compact character** (Make is the account's). **An unlinked identity's authorship is
   recorded, and its credit lapses each week, never redistributed** (*held for an unlinked author* on the receipt); once
   linked, credit flows from that week on — not claimable backward.
4. **A year of history needs its mechanical commits found first** — a one-time census of past sweeps (renames, format passes,
   the row-folders move) into git's list of ignored commits, reviewed; blame runs with move detection, so a moved file keeps
   its authors.
5. **Placeholder content moved to test-fixtures earns nothing** — draw follows play, and nobody plays test fixtures.
6. **Decorating existing code with `@law` is build-agent work, census then ratchet** — a lint counts clauses with a verified
   binding, and the count may only rise. **The first wave is the clauses the alpha's own drives touch** (money conservation in
   the bar's sales, metabolism, cooling, sleep, the clock), each with its clause test; each clause decorated earns the
   codification bounty.
7. **One recording-only build**: the GitLab login link, the git projection over code and pack content, the census of
   mechanical commits, and the first `@law` wave with its lint. Recording is not minting, so it lands before any Make faucet
   — **in the alpha build queue** ([go-live-slate](../platform/go-live-slate.md) § *The build list*, #7 — *Standing — Make and Play*, with the consumer trope schedule), so Make runs at
   alpha with draw, not only merit awards and bounties.

**Altitude:** git as the one record for packs, the backfill minting nothing, lapsed credit never redistributed — **invariant**;
the first wave's coverage — **grain**.

### ⭐⭐ Who sets labor's terms — the law bounds, the Labor House tunes (2026-12-12) **[DECIDED — the owner: *"this works"*]**

Decided for all three chambers in [standing-mint-slate](./standing-mint-slate.md) Part 14 § *Who sets the terms*. For
labor: **the shape is law** (changed only with the Labor House's own pass plus a second house) — the faucets and their
invariants, the weekly pool **P** and its 70/20/10 split, the content/law split, the head floor, the half-life. **The
tuning is the Labor House's alone, within those bounds** — clause weights (defaulting to support at enactment) and
statutory award amounts. ⚠ This refines § *The binding's schema*: a clause's weight is **the Labor House's** to tune, not
the whole floor's; its default still comes from the floor's support at enactment.

### The alpha, concretely

- **Backfill authorship from git** (the owner: *"yes to git backfill"*) — every path in the lounge, bar, Market Street and
  Saxonberg packs, **and the code**, recorded as authored by the owner's **Compact character** (Make is the account's), **marked
  backfilled from git**, the commits its receipt; through the GitLab link
  ([account-links-slate](../platform/account-links-slate.md)). Every player who plays there then credits him automatically.
- **Numbers** (with the fixed pool — § *The pool and its split*) — as the alpha's only author the owner takes **all of
  draw**: 70% of P = 7,000 units a week, ~1,000 a day; with the 14-day half-life his draw standing settles near **~20,000**
  (inflow × half-life ÷ ln 2), however many players come — the pool is fixed, so player count sets nothing but the shares
  once there are other authors. The mods share the statutory 2,000 a week with the PM's bonus and the amortized founding
  grant. *(An earlier figure here — ~4,800 at 20 players — counted units before the pool was fixed.)*
- **All three chambers run** — Fund (live-stream gifts — the capital faucet), Play (participation and renown, now per account —
  standing-mint Part 13), Make (the owner's draw, the mods' bounties, statutory and merit awards). The owner dominates the Labor
  House at alpha — honest (he made everything) and **provisional** (pre-ratification standing may be reset at ratification).
- **Records** — authorship of every alpha path (content and code) from git; the git-to-character link; upheld moderation acts
  and merit awards (both ship).

### Still to work out

1. ✅ **The binding's schema** — designed (§ *The binding's schema*, above).
2. ✅ **Verification** — designed (§ *Verification*, above).
3. ✅ **Share derivation** — designed (§ *Share derivation*, above); the half-life and the floor's size are legal parameters.
4. ✅ **The statutory award vocabulary** — designed (§ *The statutory award vocabulary*, above).
5. ✅ **The pool and its split** — designed (§ *The pool and its split*, above).
6. ✅ **Sizing** — designed (§ *Sizing the moderator bounty*, above).
7. ✅ **Conflict rules for law-writers** — designed (§ *Conflict rules for law-writers*, above); the threshold is a legal parameter.
8. ✅ **Receipts** — designed (§ *Receipts*, above).
9. ✅ **The backfill** — designed (§ *The backfill*, above); built by the labor record build (go-live build list #7, *Standing — Make and Play*).

## 10. Open questions

1. ⚠⚠ **Can an omission be appealed after the fact?** A re-split is
   prospective, so somebody left out can win a *future* share and never
   recover the past. ⭐ I think that is right (it matches the cost-basis
   pin and keeps minting stable) — but it means **being left out and not
   noticing is unrecoverable**, which is the sharpest edge on this design.
2. ⚠ **Does the commons ever override a false attestation?** It lands with
   the courts — [courts-slate](./courts-slate.md)'s *a clerk not a judge*
   — and a standing dispute is exactly what a sortition jury is for.
3. ⭐⭐ **Who may write the contributor set at the committee level?** § 5
   moves the declaration to each contributor, which mostly answers it —
   but the *attestation* binds the committee, and that is
   [committee-slate](./committee-slate.md)'s facade question (b).
4. ⭐ **Sole proprietorship is most of the corpus**, so the contributor-set
   machinery serves the minority. ⭐⭐ **Path-grained routing plus
   `/studio/` in the prefix list may get 90% of the way with two small
   changes** — worth knowing before the tail is built.

## Cross-refs

- [standing-mint-slate.md](./standing-mint-slate.md) — the values frame
  this slate takes as given: *it is a morality score*, legibility as the
  only lever, the pathologies as reachable states.
- [provenance.md](../../subsystems/provenance.md) — `authoring_events`,
  `authorOf`, `CreditRouting`, and the `CreditShare.weight` seam this
  slate fills.
- [attribution-slate.md](../platform/attribution-slate.md) — the path-grain
  recommendation, and the declared/derived pattern reused here.
- [committee-slate.md](./committee-slate.md) — who attests, the facade,
  and why the commons never audits a contributor declaration.
- [contribution-slate.md](../platform/contribution-slate.md) — where the
  declaration is made, and why landing is the recording act.
- [feedback-slate.md](../platform/feedback-slate.md) — the share-never-a-transfer
  property § 7 reuses, and template-as-Subject.
- ⭐⭐ [wizardry-slate.md](./wizardry-slate.md) — the **diegetic**
  half: authoring as a trade with a Discipline, the rubric that is
  already written, and `isWizard` as the apex of one spectrum.
- [contract.md](../../subsystems/contract.md) — wages, for the labor § 6
  routes away from standing; and the **shape** § 9a borrows without the
  fiction.
