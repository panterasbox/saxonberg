# Agreement slate — an exchange is two statements that match

> **Status: DESIGNING** — captured 2026-12-16, in the *Standing — Make and Play* requirements conversation. ⭐ Rule 3
> (a missed deadline lapses — no breach, no debt; the claimant told at next sign-in) shipped in build/standing (!890)
> → [contract.md](../../subsystems/contract.md); everything else is open.
> **Maturity:** sketched · 2026-12-16
> **Left:** seats and gigs on one substrate · the verbs · the invoice · counters and withdrawal · what `give` and `pay` become · NPCs as a side · how it
> carries auctions and barter ([auction-slate](./auction-slate.md), [markets-slate](./markets-slate.md))
> **Size:** a build of its own, or joined to whichever build sequences it first — decided after the requirements list is
> worked through (the owner, 2026-12-16)

## The rule **[DECIDED — the owner]**

The owner, working out how *the Gift* tells a gift from a sale: *"the big missing piece is both sides need to state, from
their perspective, what the transaction is. and then if both players match, the transaction is executed … that seems to
be at the root of all of this is just making sure two people are in agreement about an exchange of zorkmids. this should
even cover the gift case."* And on the alternative — inferring after the fact: *"trying to derive this sounds ugly and
imprecise … what about just building really good systems so that we don't have to derive things except in the most
exceptional cases so as to make the value proposition change."*

**An exchange between two people is two statements that match.** Each side says what the transaction is from where they
stand; it executes only when they agree, as one act. The record then **knows** what it was — a gift, a sale, a barter, a
payment — because both people said so. Derivation is for the exceptional case: a challenge in court.

| it is | one side states | the other states | on a match |
|---|---|---|---|
| a gift | *I give Mara 2z* | *I accept Wren's gift of 2z* | money moves, recorded as a gift |
| a sale | *I sell Mara the sword for 10z* | *I buy Wren's sword for 10z* | both halves move at once, recorded as a sale |
| barter | *my sword for your shield* | *my shield for your sword* | both move at once |
| a payment | *you owe me 5z for the haul* (an invoice) | *I pay Wren's invoice* | money moves, recorded against what it settled |

## ⭐ One side may be stated in advance — most of the game already works this way

| the standing statement | the matching act |
|---|---|
| a shop's posted price | `buy` · `order` |
| a house's bid | `sell` |
| a job posting | `job claim` |
| a seat's tip policy (*I accept tips*) | `tip` |
| an auction listing (to come) | a bid |

What is missing is the case where **neither side is posted** — two people agreeing face to face, which today `give` and
`pay` each do alone. Hence the owner's *"I don't really understand why we have both trade and pay"*: they are the same
thing once each side states its half.

## The value proposition — why people use it

A matched exchange is **safe** (nothing moves until both agree, and then everything moves at once — nobody hands over a
sword and is stiffed), **recorded** (a chain of title marked as a sale or a gift, which matters on resale and in a
dispute), and **the only way a gift is a gift** for *the Gift* (standing-mint-slate Part 14). Going around it means
trusting a stranger with no record.

## Exploits when both sides coordinate

1. **A trade dressed as two gifts** — gives up the safety (two one-way acts, no hold, no recourse), so only people who
   already trust each other would; *the Gift* falls off per receiver, so a pair yields ~4 units a month — reaching the
   weekly cap takes many partners, which is a ring.
2. **Rings, and one person as many accounts** — the same limit as the Labor House's head count; one person, one account,
   challenged in court. Nothing between one account's characters pays.
3. **Only the giver earns** — the receiver's half of a collusion is a favor, not a farm.
4. **A mismatch protects** — nobody becomes the receiver of a gift they did not accept; unsolicited money cannot buy
   regard or drag you into someone's farming.
5. **Under-declaring is harmless** — a sword "sold" for 0.01z is a gift that earns nothing.
6. **Payment outside the game** — invisible; the caps bound it.

## What it means for *Standing — Make and Play*

*The Gift* reads **matched gifts only**. Today a lone `pay` writes a `give` beat and so pays *the Gift* — a defect; it
stops. *Standing a Round* is a gift to three or more people in a sitting, so it reads matched gifts too. The rest of the
Play schedule does not depend on it.

## ⭐⭐ Seats, gigs and loans are one agreement with terms (2026-12-16) **[DECIDED — the owner]**

The owner, on `job quit` beside `job abandon`: *"we should be using different nouns if they mean different things … is a
gig and a job really different things? or should they only differ by contract terms? and then if that's true, it's the
contract that dictates the trope that fires here not the verb."* And on timing: *"we need to do all of this now because
once the players learn one system it becomes very hard to change."*

1. **One thing — an agreement — whose terms differ.** The docs already say it (contract.md: *"gig and employment are two
   shapes of one work system"*; employment.md: a wage is *"pay for holding a maintain clause"*, every business model
   *"terms on the arrangement"*); the code still keeps two substrates (positions, shifts and the roster; contract records
   for gigs, loans and escrow), which is why two verb families share one noun.

   | agreement | its term | ending it early |
   |---|---|---|
   | a seat (bartender, constable) | hold it while you want; paid for time | **ends** — never a breach; quitting stays free |
   | a gig (the market run) | deliver this by then | walking away **breaches** |
   | a loan | repay this by then | defaulting **breaches** |

2. **The trope reads the agreement, never the verb.** *The Broken Promise* already fires on the contract record's
   `breached` event (from an abandon, an expiry, a defaulted loan — *since build/standing, an abandon only: an expiry
   lapses*). What creates debt is **what the terms call a
   breach**.
3. ⭐ **A missed deadline lapses by default** — no breach, no debt. ✅ *Shipped in build/standing (!890) — the `lapsed`
   contract event and the owed sign-in notice; a term that makes a deadline bind is still open.* It blocks the impossible-job trap (an issuer posting
   work nobody can finish to grind claimers' standing down). An issuer who wants a deadline to bind writes it into the
   terms, and the claimer sees it before accepting.
4. **Nouns and verbs are designed once, for agreements** — not separately for jobs and gigs; different things get
   different nouns.

## ⭐⭐ The `job` commands — one noun, verbs by what you do (2026-12-16) **[DECIDED — the owner: *"alright this is better"*]**

`job` stays the noun — a person calls a seat and a gig both *a job*; the terms say which. Twelve subcommands in two
families collapse to verbs by what the person does:

| command | does | replaces |
|---|---|---|
| `job` | everything offered here — one-off tasks and open seats, each with its terms | `job`, `job ads` |
| `job <#>` | one job's full terms: what it pays, what finishes it, **what ending it early costs** | `job ad` |
| `job post <terms…>` | state your side — one-off (*deliver this by then, for this*) or ongoing (*hold this seat, for this an hour*) | `job post`, authored openings |
| `job take <#>` | state the matching side; where the poster reviews, an application the poster accepts or declines | `job claim`, `job apply` |
| `job fulfill` · `job complete` | deliver; turn in | unchanged |
| `clock on` / `clock off` | a seat's shifts | unchanged |
| `job leave [<#>]` | end your side — **the terms decide the cost**, told before it happens (*"Leaving breaks your word to Dave: the escrow goes back, and you carry a debt of 3."*) | `job quit`, `job abandon` |
| `job withdraw <#>` | take back your own posting or pending application | `job withdraw` |
| `job mine` | your jobs — held seats, claimed tasks, pending applications | `job application` |

Unchanged: `house appoint` / `house dismiss` (the employer acting directly), `tip` / `collect` (open item 5). Every job
shows its breach terms before it is taken. ⚠ A **rename of shipped verbs** — players learn commands once (the owner: *"once
the players learn one system it becomes very hard to change"*), so it lands before the public push.

## ⭐⭐⭐ The opening, the board, the surface (2026-12-16) **[DECIDED — the owner: *"yes the model holds"*]**

The owner, on bounties needing a physical board: *"what if I wanted a job that exists only on my phone? I can't put it up
because there's no physical board? no that's dumb. also it marries two things which is someone creating an opening and
then someone else publishing a list of openings. they aren't necessarily the same person."*

1. **The opening** — what someone offers: a job (one-off or ongoing, with its terms) is a **document at the poster's own
   path**, `<poster>/jobs/<n>` — yours under you, the bar's under the bar, the executive's under the executive. It exists
   when posted, listed anywhere or nowhere. It is an agreement's statement in advance; taking it is the matching half.
2. **The board** — a list of openings **somebody runs**, at the runner's path, by the runner's rules: what it shows (a
   rule — *every public opening in Saxonberg*, *everything Dave's Bar posts* — or what is submitted and accepted, as
   classifieds are), who may read it (everyone, or a group by path), what a listing costs. Anyone may run one — a guild,
   the Post's classifieds, the Compact, a player. An opening may be on many boards, or none.
3. **The surface** — where a board is read, never the board itself: a thing on a wall (one board, where you stand — the
   display model: *a screen shows X*), an app on your phone (the boards you follow, anywhere), a client card, the Post's
   classifieds page.

Seats and one-off tasks are one kind of opening (seats' ads already were documents read from anywhere; only gigs were
tied to a board). ⚠ **Supersedes the path audit's `<board>/gigs/<n>`** (api-normalization-slate § *The small ones*,
2026-12-12): the opening is the poster's, the board only lists it; *"the board's pen sets its rules"* survives as the
board's listing rules.

## ⭐⭐ The commands for openings and boards (2026-12-16) **[DECIDED — the owner: *"yes to all three"*]**

**Openings, under `job`** (with § *The `job` commands*):

| command | does |
|---|---|
| `job` | the openings you can see from here — the board on the wall where you stand, then the boards you follow |
| `job <#>` | one opening's full terms, what leaving costs included |
| `job post <what> for <pay> [--on <board>…] [--to <who>] [--for <org>]` | creates the opening at your path (or the organization's, `--for`); `--on` submits it to boards (a board whose rule matches lists it anyway); **`--to` offers it to one named person** — visible only to them and the poster, on no board |
| `job take <#>` · `job fulfill` · `job complete` · `job leave [<#>]` · `job withdraw <#>` · `job mine` | as settled |

**Boards, under `job board`** — never a `board` verb (that word is for boarding a coach or a ship):

| command | does |
|---|---|
| `job boards` | the boards here and the ones you follow |
| `job board <name>` | read one board |
| `job board follow <name>` · `job board unfollow <name>` | read it on your phone, anywhere |
| `job board new <name> [--shows <rule>] [--members <group>] [--fee <n>]` | run a board — with `--shows`, every opening matching the rule; without, only what is submitted and accepted |
| `job board submit <#> to <board>` | list an opening you posted (the later form of `post --on`) |
| `job board queue [<board>]` · `job board accept <#>` · `job board decline <#>` | a curated board's runner |

1. **A board on a wall** is a thing that shows one board, named on its row by the place's author — Dave's Bar's works
   board shows *Dave's Bar's openings*.
2. **Following needs an app** — reading from afar is the aether's, through a tuner; a free **Jobs** app ships on the
   starter phone, so `follow` works for everyone from day one.
3. **Bare `job`** shows the wall board where you stand, then what you follow — a newcomer at Dave's board sees Dave's
   openings with no setup.

## ⭐⭐ Who may act for an organization (2026-12-16) **[DECIDED — the owner: *"yes to all"*]**

No new grant — the two shipped authorities:

| act | who may | why |
|---|---|---|
| post a one-off opening for it (`job post … --for <org>`) | a seat with **`purchases`** | posting escrows its money — the same authority as buying with it |
| post an ongoing opening (a seat) | its **appointing authority** | who would appoint to the seat; taking it is the application they accept |
| run a board for it (`job board new … --for <org>`) | its **appointing authority** | a board speaks for the organization |
| post an opening that pays **Make** | a seat in a body **the Standing Act names** (the executive, at alpha) | Make is minted by law; the law says who may offer it, within its caps |

**Executive bounties are openings the executive posts** (`/compact/executive/jobs/<n>`): Make under the Standing Act's
caps; **zorkmids from the treasury's funds, funded as needed** (the owner); listed on any board that wants them.
⭐ **A free-form task settles on `confirmed`** — a fifth condition beside the four the engine checks: the poster marks it
done. It is the one condition where a person judges — bounded by the caps, logged with who confirmed, reversible in
court; under the agreement model it is honest (the poster stated what *done* means, the taker agreed, the confirmation is
the poster's half).

## Open — to design, one at a time

1. **The verbs for agreements that are not work** (a gift, a sale, barter, an invoice) — one word for an offer and one for accepting (*one view, one word*); how a counter-offer reads; how an
   offer is withdrawn or lapses.
2. **The invoice** — what a payment settles, stated by the payee first.
3. **What `give` and `pay` become** — `give` is also physical handing (a good to an NPC, a lend); which handings need a
   statement from the receiver.
4. **NPCs as a side** — a shop already states in advance; a person-NPC asked face to face (*will you buy this?*).
5. **Tips** — a customary tip: a gift (generosity) or a payment for service? (tropes-slate § 6a left it open.)
6. **Auctions and barter on top** — the auction slate's lots and the markets slate's bids as standing statements.
