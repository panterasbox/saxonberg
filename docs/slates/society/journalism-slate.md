# Journalism slate — the vocation that makes transparency actual

> **Status: PARTIAL** — the publishing substrate shipped: `PublisherMixin`
> over `OrganizationMixin`, appointing-authority-appoints/position-
> publishes, `/feed/<publisher>/` in the document tree, Release
> documents (edit + soft retract), the news ticker, the anonymous press
> room, the `press` verb →
> [press.md](../../subsystems/press.md)
> **Left:** the newsroom roster (publisher → editor-in-chief → editor →
> reporter, layered on the shipped organization substrate) · bylines ·
> subscription / push distribution (the aether as delivery) · the
> credibility track record and whether a correction repairs standing ·
> the paywall · classification/sealing + the FOIA loop (needs the
> docket) · source protection + leak traceability · the recording
> instrument · the journalism Discipline · the pedagogy pass · ⭐ (2026-11-18, at the end) the vocabulary —
> journalism, printing, broadcasting, publishing, the fourth estate · the Saxonberg Post — its pen, its
> charter, its roster, its paper edition
> **Size:** a build

> ⭐ **Renamed 2026-11-18 from the press slate** (the owner: *"we should stop calling it 'the press' and start
> calling it 'journalism', at least as a trade, so as not to confuse with printing"*). The shipped
> [press.md](../../subsystems/press.md) keeps its name until a deliberate rename sweep; its subject is
> *publishing* (§ *Vocabulary*, at the end).

**Captured 2026-07-31**, out of the amendment-roster walk
([amendment-library-slate](./amendment-library-slate.md), the 1A
gap). The press is the institution the verification architecture has
been assuming without ever naming.

Related: [forums.md](../../subsystems/forums.md) (⚠ **NOT the substrate** — see § *What a publication is*; the layer a linked discussion
publication rides), [press.md](../../subsystems/press.md) (the
staff-side sibling), [belief.md](../../subsystems/belief.md) (the
witness path), [enforcement-slate](./enforcement-slate.md) (the
evidence firewall and the testimony model),
[chronicle.md](../../subsystems/chronicle.md) /
[chattel.md](../../subsystems/chattel.md) /
[banking.md](../../subsystems/banking.md) (the readable record),
[streaming.md](../../subsystems/streaming.md) (the out-of-fiction
press that already ships).

## The argument, in one sentence

**The entire verification architecture assumes somebody verifies.**
Chapter 6 of the manifesto says *don't trust, verify — check it
yourself*, and the record genuinely is checkable. But **"anyone can
check" degrades to "nobody does"** unless checking is *someone's
job*. The press is the institution that makes transparency **actual
rather than theoretical** — and it is a vocation, not a feature.

## Why journalism is a real activity here (the evidence firewall)

Because the kernel's omniscience is off-limits to everyone inside the
fiction, a reporter cannot query the truth. They must **work**, along
exactly three paths:

1. **Witness** — be there. The belief substrate means what you saw is
   per-viewer, honestly foggy, and defeasible by disguise and
   concealment. Being present is a cost and a skill.
2. **Interview** — talk to someone who was. Testimony is a *claim*,
   never a query: it can be true, honestly mistaken, or a lie, and
   sorting those is the reporter's craft (and the source's
   credibility is itself a derived, readable track record).
3. **Read the public record** — the ledgers, the chattel
   chain-of-title, the chronicle, the parcel registry, the bank's
   published leg. This is the **killer path**, because the data is
   real: correlate a chattel transfer against a vote's timing and
   you have a story **you actually found**. Investigative journalism
   is genuinely playable here — not as a minigame, but as reading
   what the world already keeps.

## The organization/publisher substrate — shipped

> **SHIPPED · DOCUMENTED**, out of the organizations build. See
> [press.md](../../subsystems/press.md) § *The three decisions worth
> knowing before reading the code* (publisher = organization,
> appointing-authority-appoints/position-publishes, ownership vs
> newsroom as two different questions, `/feed/<publisher>/` in the
> document tree) and § *A press office is not a newsroom* (the struck
> herald seat; the `publisher → editor-in-chief → editor → reporter`
> shape still to come). Still unbuilt and still this slate's job:
> subscription (PULL → PUSH), the stance action, the paywall, the three
> source paths, the recording instrument, and the docket.

## What a publication is

> **The unit-is-a-post-not-an-issue decision and the "not the forums"
> decision are SHIPPED · DOCUMENTED** — see
> [press.md](../../subsystems/press.md)'s opening definition ("a release
> is one item… published by an organization") and its "deliberately not
> the forums" paragraph. Cut here.

### ⭐⭐⭐⭐⭐ The real evolution is PULL → PUSH

The blog **died as a destination** — not because the writing changed, but
because **nobody visits.** The unit was always the post; what changed was
**delivery.**

> **You don't visit a publication. It arrives.**

Which reframes this slate's own three layers as **two pull surfaces and
one push surface** — and **the push is what makes it a publication**:

| Layer | Direction |
|---|---|
| the record | queryable — **pull** |
| the docket | queryable, complete, boring — **pull** |
| **a publication** | ⭐ **it arrives** — **PUSH** |

### The form, decomposed

- **A post is a Document at a path** — `/feed/<publisher>/<post>`.
  ⭐ **Comments LINK, they do not merge**: a post may point at a forum
  thread for discussion, exactly as a real article links to a comment
  section **without being one.** The publication keeps its shape; the
  argument happens where arguments belong.
- ⭐⭐ **Subscription is the primitive**, and it is an **attention rule** —
  `NotifyPolicy` already decides what reaches you. Probably not a new
  system.
- ⭐⭐ **Delivery is the AETHER.** Substack's channel is email, which is
  out-of-world; ours is the implant — a device that receives, *including
  while you sleep* (physiology § Part 7d). **An issue arriving is a
  message**, and it gives the aether a job beyond chat.
- **The masthead is a person.** Credibility runs **both ways**: your
  standing lends the publication authority, and its failures cost you
  standing.
- **Free and paid tiers** ride banking + recurring contracts. The
  interesting part is the tension, not the mechanism — see § *the paywall*
  below.
- **No algorithm.** You get what you subscribed to, in the order it was
  published. Worth committing to explicitly.
- ⭐ **Cadence is a promise you can break VISIBLY.** A publisher who says
  weekly and goes quiet is legibly unreliable, with no reputation mechanic
  needed. ⚠ At 12× a "daily" is every two real hours and a "weekly" is
  fourteen — **the clock-tuning problem again; pick the number from play,
  not from realism.**

### ⭐⭐⭐ Three overlapping systems, three different shapes

All three are being built, they cover similar ground, and **conflating any
two of them loses the thing that makes it useful**:

| | Voices | Output | Shape |
|---|---|---|---|
| **forums** | many, **arguing** | positions that stay apart | ranked, threaded, **pull** |
| **wiki** | many, **converging** | **one text they agree on** | edited toward agreement, **pull** |
| **the press** | **one** | **an assertion somebody signs** | unranked, serial, **PUSH** |

> **Forums argue. The wiki converges. The press asserts.**

⚠ **All three are ATTRIBUTED** — [wiki-slate](../platform/wiki-slate.md) is explicit
that *"every page is authored"* and keeps `{ author, at, snapshot }` per
revision. The wiki differs by **what attribution is FOR**: on a wiki it is
an **edit trail**, on a publication it is a **byline you answer for**.

They **cite** each other constantly and share **no substrate** — though
wiki and press are both plain `Document` collections on the same document
track (`wiki` and `/feed/<publisher>/`), which is the right kind of
sharing: same machinery, separate stores.

### ⭐⭐⭐ The paywall is the press's own contradiction

This project's thesis is that transparency is **actual** — and a paywall
gates it behind money. The honest resolution is the real-world one:

> **The record is always free. You are paying for the editing, not the
> facts.**

Which is the genuine defence of paid journalism, and **having the argument
available in-world is better content than settling it by fiat.**

### ⭐⭐ The piece most worth stealing

Substack's actual innovation is not the editor or the paywall:

> **The writer owns the subscriber list.** The anti-platform promise.

Which is **the same promise the hosting model makes** — *you can leave and
take it with you* — one layer down. **The publication form and the
business model tell one story rather than two.**

⚠ **Discovery is where we are BETTER off than Substack**, whose known
weakness is that nobody finds you. In a world with a real social graph,
**discovery is people telling each other.**

### The rest of the mechanics
- **Credibility derives from the track record**, exactly like
  testimony: claims that survive scrutiny accumulate, claims that
  fail do too, and readers see the record. A paper is not trusted
  because it is licensed; it is trusted because it has been right.
- Superseded by the rename: "the bulletin system is the staff-side
  sibling" is stale terminology — `bulletins` retired, `PressBoard`/
  `Release` is now shared substrate for both surfaces, and the staff-vs-
  player split is the anonymous-vs-authenticated surface split in
  [press.md](../../subsystems/press.md) § *Reading it*.
- **A streamer is already a press.** The broadcast track ships the
  out-of-fiction version; this gives the in-fiction one the same
  standing, and the two should share vocabulary where they can.

### ⚠ The structural threat: an auto-generated ticker

**(Added 2026-07-31, out of the delegation/ticker pass — worked in
[cooperative-slate § Surfacing](./cooperative-slate.md).)** The
governance build wants a news ticker for bills approaching a crossing.
**If that ticker auto-reports every event, it is an omniscient feed —
and it makes this entire vocation pointless before it ships.** The
slate's own thesis is the diagnosis: *"anyone can check" becomes
"nobody does" without a press.* An automated feed is the machine doing
the checking, forever, for everyone.

The resolution is a **three-layer split**, and it is what finally makes
a publication a *thing you subscribe to* rather than a board you read:

| Layer | Character |
|---|---|
| **the record** | queryable, complete, **never pushed** — transparency is total and machine-provided |
| **the docket** | *unedited* chronological events; public, boring, complete. **Nobody reads the Federal Register — that is the point, and precisely why journalism exists** |
| **the ticker** | a **publication**, therefore it has a **publisher** — you subscribe to one |

> **SHIPPED · DOCUMENTED.** The `/feed/<publisher>/` tree and "the
> Compact runs the default publisher; players run others" shape landed
> — see [press.md](../../subsystems/press.md) § *A release lives in the
> document tree* and § *The seeded publishers*. What remains open below
> (the events-not-significance rule, the docket, the stance action) is
> unaffected by that landing.

> **The rule that protects the vocation: the default feed reports
> *events*, never *significance*.** "Bill X crossed threshold in the
> Play chamber" — never *"Landmark arms bill advances."* **The machine
> can report facts; only a person can say why it matters** — and that
> sentence is the job description.

A publisher's ticker **may** carry an inline stance action. That is
what real media does, it is visible, and pretending otherwise would be
the dishonest option.

### Absorbed from gazette-slate — And the docket being PULL is by design, not a concession

**(Revised 2026-08-02, after decomposing the Substack form — see the
*real evolution is PULL → PUSH* section above.)**

An earlier pass framed the state's output as a **wire service** feeding
the press, on a newspaper analogy. **The analogy was wrong** — Substack has
no issues and the unit is a post. The distinction that survives is
simpler, and it is about **direction**:

> **The state publishes to a PLACE. A publisher pushes to PEOPLE.**

A state that pushes to everyone is either propaganda or noise. So the
gazette being a surface you **go to** is **correct**, not a limitation —
and the press is **what comes to you about it.**

⭐ **This is also why system news is genuinely the smallest part**: it is
the only one of the three layers that needs no delivery machinery at
all.

## Press freedom — and the emergent that teaches it

A committee owns its parcel, so it genuinely **can** bar a
publication from operating there. And **exit** means the press
relocates one jurisdiction over and keeps reporting — now with a
story about being thrown out.

> **Suppression is self-defeating, and the world demonstrates it
> without anyone arguing the point.** Tiebout sorting, applied to
> journalism.

That is the 1A press module's payload: not a shield the kernel
grants, but a *constraint a community adopts* — and the cost of not
adopting it is legible in play.


## Discipline or reputation? Both — two orthogonal axes

**(User's test, 2026-07-31: "does study.com have a journalism course
with assessments? If yes, it's a Discipline.")** They near-certainly
carry journalism / mass communications with assessments — **verify
against their actual catalog before this locks**, per the standing
accuracy rail. So: **yes, a Discipline.**

But it is not either/or, and the user's correction is the better
frame — **craft and credibility are orthogonal**:

| Axis | Answers | Where it lives |
|---|---|---|
| **Discipline** (craft) | *can you do the work* — sourcing, records literacy, structuring a claim | Transcript / competence bands, the external-issuer seam |
| **Reputation** (credibility) | *have you been right* | derived track record, exactly like testimony |

A degree does not make you trusted; a track record does not teach
you to read a ledger. Both exist in the real profession, neither
substitutes, so the model carries both. **Competence sharpens,
never multiplies** (the standing rule): journalism competence buys
*reading the record faster* and *sensing a shaky source* — never
"your articles are more persuasive." Persuasion stays a property of
the evidence, not the byline; that is also the anti-propaganda rail.

## Secrecy — seal, don't hide

**The stake is not realism.** It is that **if the game cannot keep a
secret, the politics moves to Discord** — the venue doctrine again:
conversation pools where friction is lowest, and if privacy exists
only outside the world, the strategy talk leaves and the world
becomes theater. **In-game secrecy is required to keep the game's
politics in the game.**

**The resolution is integrity vs. accessibility.** The record must
be complete and tamper-evident — non-negotiable. It need not be
universally *readable*. So a **sealed entry is a first-class entry**
carrying **who sealed it, when, under what authority, and when it
opens** — content withheld, **existence public**. Integrity
survives; secrecy is real; accountability survives too (one office
sealing forty-seven things last month **is a story**).

And the manifesto's promise holds in its exact form: **nothing can
be *secretly changed*.** Secret content was never the same claim as
secret existence.

**Two things that must never be conflated:**

- **Private association** — any group's private comms. A **right**,
  symmetric, available to everyone (the parties case; the 1A
  assembly clause wearing a channel). If one party can keep
  secrets, all can — that is the design requirement.
- **State classification** — an office sealing official records. A
  **power**, asymmetric, requiring governance: who may seal, for
  how long, under what review.

**No encryption — and say so out loud.** Access control, not crypto,
because **moderation requires readability**: real end-to-end
encryption would mean we could not act on harassment in the one
place people would then take it. The honest posture matches the
attunement equilibrium — state the trust model plainly (the
operator can see everything and uses it for integrity and
moderation only; *diegetic* institutions genuinely cannot read what
they were not given). Never sell a guarantee we would have to
break.

## FOIA — a complete loop, and only possible because sealing is public

**Request → refusal → appeal → publish**, built entirely from
shipped machinery: you can see something is there, so you can
request it; **the executive both holds the seal and answers the
request** (the real-world tension, intact); refusal is appealable to
the courts; declassification timers give automatic sunset.

### What "you can see something is there" actually requires: the docket

The loop's first step has been assuming an **existence register**
without naming one. It is the **docket** —
[legal-code-slate § The docket](./legal-code-slate.md) — the
cross-jurisdictional, append-only index of governance events, sibling
to the Roll (*the Roll records what became law; the docket records
what happened*).

> **A sealed proceeding appears on the docket with its content
> withheld.** Existence public, content withheld — seal-don't-hide,
> mechanically. **Without a docket, "seal, don't hide" has nowhere to
> show the seal**, and FOIA has nothing to point at.

The same object is this slate's **reporting surface**: filter the
docket by target and a bill's whole life falls out — *tabled →
crossed → uncrossed → crossed → vetoed → overridden → enacted.* **It
hands you the timeline; it never writes the story.** Exactly what a
real docket does for a court reporter, and the reason the default
ticker (a saved docket query) cannot editorialize while a player
outlet can.

## Secrecy creates journalism (the reframe)

**Without secrets a reporter is a search function.** With them you
get the actual profession:

- **the FOIA fight** (above);
- **the leak** — a source with access choosing to disclose: a
  genuine ethical situation, simultaneously a betrayal of an
  obligation and sometimes the right thing, and attributable if
  traced (the accountability ledger);
- **source protection** — now load-bearing rather than decorative:
  may a court compel the reporter to name them? This is a **named
  conflict** between the press module and the confrontation clause,
  and the catalog's dependency/conflict metadata should carry it.

**Amendment-roster additions from this pass:** a
**classification/transparency module** (sealing limits, durations,
review) and **source protection** as a catalog-level conflict entry.


## The recording instrument — `analyze`'s sibling

**(User correction, 2026-07-31: not illustration — the *instrument*.
Illustrations are just content; what matters is durable, trustable
capture a journalist can cite as evidence.)**

**The framing:** `analyze` gives *you* ephemeral knowledge — you read
a thing's honest state and it lives in your head. A recording
instrument **captures that same honest read into a durable,
attributable artifact** others can inspect later. Same epistemics,
different persistence: one is knowing, the other is *being able to
show*. The artifact carries which instrument, which operator, when,
where, and the world's actual field values at that moment, on the
record's tamper-evident spine. (The trusted-recording seed was
framed with **courts** as its consumer; the press is its **second**,
which is good evidence the primitive is general rather than
bespoke.)

**The design call that decides everything:**

> **You cannot forge a recording. You can absolutely crop one.**

The artifact is honest about what it captured — but **what you point
it at, when you start and stop, and what you publish of it are
editorial choices**, invisible unless someone else was also
recording. That is *the* real-world failure mode of photographic
evidence (the clip that begins after the provocation), and modeling
it honestly teaches far more than deepfake panic. **Corroboration
returns as the counter** — two instruments, two operators, two
framings — which makes the *density* of instruments in a place a
political fact: many recorders means framing gets caught; few means
whoever holds one writes history.

**Doctoring is detectable, not impossible** — "you can fake it, but
not in secret," the same footing as the record itself, which makes a
doctored artifact a real crime rather than an unmodelable exploit.

**Two governance hooks, both real-world functions:**

- **Certification.** An instrument is trustable partly because it is
  *certified* — making calibration a legitimate state function
  (weights-and-measures inspection is among the oldest government
  roles). Clean split: **technical honesty** (kernel — the
  instrument reads true regardless) vs. **legal admissibility**
  (certified instruments only). And a properly spicy question: who
  certifies, and may they refuse?
- **Recording consent.** One-party vs. all-party consent is real law
  that varies by jurisdiction — perfect Tiebout material and a
  natural locality-law module.

**The rail that keeps it out of panopticon territory: recording is a
visible act.** Others see you operating the instrument, exactly as
they see a held aim. The technology exists; using it is legible and
socially costly — the same equilibrium chosen for attunement.

**Aesthetic:** not a camera (that says imagery when the point is
attestation) and not a tricorder (borrowed world). It belongs to the
instrument family already shipped — the multimeter framing on
`analyze electrical`, the sextant, the sundial, the gas analyzer —
and the name should signal *attested capture*. Working candidate:
**a witness**, which parallels the human witness exactly with
legibly different failure modes (a human can lie but understands
context; an instrument cannot lie but has no idea what it missed).
**Naming is the user's call.**


## Open questions (for requirements)

1. **Distribution and reach** — does a publication circulate by
   subscription, by posting in venues, by the aether? Is reach a
   cost (paper, presses, couriers) or free?
2. **The economics of a paper** — subscriptions, patronage, ad-like
   notices, or state funding (and what state funding does to the
   check). Everything is a business; a press must be one too.
3. **Retraction and correction** — the honest counterpart to
   credibility: can a publication amend a claim, and does a
   correction repair standing? (It should, partially — that is how
   real credibility works.)
4. **Source protection mechanics** — the shape of the privilege
   (absolute? qualified? per-jurisdiction?), given the named
   conflict with the confrontation clause.
5. **Seal authority and review** — which offices may seal, default
   durations, whether the legislature can cap them, and what a
   court's in-camera review looks like when it cannot itself read
   the kernel.
6. **Leak traceability** — how much a determined investigator can
   trace a disclosure (the concealment substrate governs), and
   whether that balance leaves whistleblowing viable.
7. **The pedagogy pass** — how the vocation teaches; see below.
8. **Is the docket a new surface or a projection of existing ledgers?**
   (Moved from gazette-slate.) *Leans projection* — the record already
   exists; the docket is a chronological read of it with no editorial
   layer. Still open — the docket itself is unbuilt.

## The pedagogy pass — deliberately deferred

**[USER, 2026-07-31: the whole vocation should be pedagogical like
everything else — its own conversation.]** The obvious hooks, listed
only as seeds, not as design: sourcing and corroboration as literal
mechanics; the honest-error category as a lesson in why corrections
exist; statistics and records literacy as the investigative path's
real skill; and the Discipline/Transcript question — what *is* the
journalism competence, and what does it sharpen (reading the record
faster? sensing a shaky source?) rather than multiply. **Do not
design these here** — the session that does it deserves the same
depth the gun pedagogy got.

---

## ⭐⭐⭐ 2026-11-18 — the vocabulary, and the Saxonberg Post

Talked through with the owner after the public-channels design
([moderation-slate](./moderation-slate.md) § 24) and the Saxonberg slate's § 8a.

### Vocabulary **[DECIDED — the owner]**

| word | names | kind |
|---|---|---|
| **journalism** | the craft — finding out, verifying, writing up, standing behind it | a **trade** (a vocation, a Discipline); medium-agnostic |
| **printing** | copying thing-texts onto paper | a **trade** — `trade-printing` ([printing-slate](../trades/printing-slate.md)) |
| **broadcasting** | transmitting one-to-many by radio: running a station, programming, going on air | a **trade**, new with radio ([broadcasting-slate](../trades/broadcasting-slate.md)) |
| **publishing** | pushing to subscribers through the aether — posts, feeds, the ticker | **platform substrate**, not a trade: anyone may publish, as anyone may post — what shipped [press.md](../../subsystems/press.md) does |
| **the fourth estate** | the institutions journalists build — the Saxonberg Post | an **institution**, not a trade |

**Journalism is the craft; printing, broadcasting and publishing are its media.**

### Not a monopoly **[DECIDED — the owner]**

*"They're not the only ones that could do it. Private broadcasters that are more editorialized or
opinionated … they may decide the Saxonberg Post gossip channel is totally lame and maybe some random
player's public chatline becomes the de facto gossip channel instead. I'm totally fine with that."* The
Post's sections are **its** Subjects; rival publishers, opinionated broadcasters and players' own channels
compete on equal footing. *One audience, one channel* (moderation § 24) forbids us duplicating our own
channels, never a rival.

### ⭐⭐⭐ The Saxonberg Post — the business staffed by real players first **[DECIDED in shape — the owner]**

*"If there's any business I want to staff with real players, this is the one I want first. I can run the
other three estates myself, but this one I need a community to do right."*

**Its pens** (*power is the pen* — [separation-of-powers-slate](./separation-of-powers-slate.md) § 7p;
press.md: *ownership and the newsroom are two different questions*, *the appointing authority appoints,
the position publishes*):

| pen | what it is | who holds it |
|---|---|---|
| **the appointing authority** | who fills every seat | ⭐ **the real power** — whoever holds it owns the Post, whatever the masthead says |
| **publishing** | write access to its feed | positions that publish — the editors, and reporters through them |
| **moderation** | the grant over its Subjects | section editors and moderators |
| **the purse** | its account — subscriptions, advertising, patrons | the publisher's seat, the business side |

**No code pen** — content all the way down.

### ⭐⭐⭐ Who holds the appointing authority **[LEAN]**

If the operator held it, the person running the other three branches would appoint the press — state media
with extra steps. **The operator founds the Post and gives the appointing authority away:**

| model | how it works | the guarantee |
|---|---|---|
| **a trust** | *The Guardian*'s Scott Trust — a trust owns the paper, its only purpose editorial independence, and appoints the editor | nobody can buy it or lean on it |
| **a staff cooperative** | journalists elect their editor; *Le Monde*'s journalists' society long held a veto over its owners | the newsroom governs itself |
| **a reader-owned mutual** | subscribers are members and elect the board | the audience owns it |

**Lean: a charter guaranteeing independence (the trust's purpose), the editor chosen by the newsroom** —
the corpo seats' conviction tally ([corpos-slate](./corpos-slate.md) § 2026-11-18) with the staff as its
constituency. **The operator's only act is founding it**; after that the operator holds nothing there, and
its plaque in Saxonberg says so ([saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8b).

### NPCs and players

NPCs cannot choose, so **every judgment is a player's** — choosing stories, writing, editing, moderating,
correcting. That is press.md's cold start: **no NPC outlet, no synthetic floor**. The Post ships with its
building and open seats and publishes nothing until people do. **NPCs hold only mechanical seats** — the
front desk that takes tips, the newsstand, the printer's devil at the press, the newsboys.

| seat | holds |
|---|---|
| **publisher** | the purse and the business side — never editorial decisions |
| **editor-in-chief** | the editorial pen, chosen by the newsroom |
| **section editors** | publishing and moderation for their section's Subject |
| **reporters** | drafts their editor releases; bylines |
| **columnists** | bylined opinion, marked as opinion |
| ⭐ **the public editor** | corrections and the credibility record — trust is a track record, so someone owns it |
| **moderators** | the moderation grant over its Subjects — the launch team (moderation § 24) |
| **stringers** | freelance tips and pieces, paid per piece — the bounty pattern |

### The paper edition — what printing is for

Copying text is worth nothing here (the [printing-slate](../trades/printing-slate.md) premise): the Post's
main medium is **publishing over the aether**, pushed free to subscribers. A paper edition is worth printing
only for what paper adds:

- **it is a thing** — held, carried, passed hand to hand, burnt;
- ⭐ **it is frozen as of a day** — *the Post said this on the 4th* is evidence; only paper can be quoted
  against the present;
- **it bears marks of its making** — the printer's device, misprints; it can be forged;
- ⭐ **it reaches where the aether does not** — in a Wheel-covenant town whose tuners are powered down by law,
  **the paper edition is how the news arrives**, by newsboys at a carrier's pace: the press meets the epoch
  covenants ([content-declaration-slate](../platform/content-declaration-slate.md) § 3).

So **the Post contracts the printing trade** (or someday owns a press), and printing stays its own trade — a
jobbing printer prints handbills, posters and the Post's edition alike. Distribution is logistics; licensing
the press is the polity's law; the clandestine press is the anonymous press room on paper.

### ⭐⭐⭐ 2026-11-29 — founding the Post for launch **[DECIDED — the owner]**

Held in the demand and Saxonberg design ([saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8d:
the Post's newsroom opens at launch, once the Post exists — **no Post row exists today**).

1. **Founded at launch as a real publisher, every seat open** — the seats above; NPCs only in mechanical
   seats; it publishes nothing until people do.
2. ⭐ **The cold start.** The lean (*the newsroom elects its editor*) has no newsroom on day one. So the
   founder holds the appointing authority **as caretaker, for moderators only**, appointed from the one
   moderator pool — never an editorial seat (the pool is the accepted moderators: a short application the
   owner reads — [moderation-slate](./moderation-slate.md) § 25b). **When five moderators are seated, they elect the first Editor
   in Chief from among themselves**, and the caretaker hold **ends**; the trigger is in the charter, public
   and irrevocable, and the plaque in Saxonberg records the handoff. The owner: *"it's not actionable until
   there's moderators to do the selection process and they'll probably elect from among their own."*
   (Five is the default; the owner may change it.)
3. **The charter confirms the lean** (§ *Who holds the appointing authority*, open question 1): independence
   as its purpose, and the newsroom choosing every editor after the first.
4. **No money at launch** — the seats earn labor standing (below); revenue (endowment, subscriptions,
   advertising) comes later. The paper edition waits for printing content.
5. **The newsroom** — on the Square: a public front room (the live front page, the masthead, the charter, the story
   desk, the moderators' tip jar) and a staff floor; everything beyond that the Editor in Chief's to decorate, with title
   ([saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8g).
6. **The homepage** — the Post headlines its independence and teases the editor (front-page-slate § 4b):
   *The Saxonberg Post · an independent paper; its charter keeps it out of the government's hands; it runs the
   public channels, and its moderators answer to the paper, not the state* · *Editor in Chief · chosen by the
   Post's moderators from among themselves once there are five · now n* (then *voting*, then the name) ·
   *Moderators · join the pool · start here*. The owner: *"I just wanna make sure the Post is mentioned
   somewhere on the homepage to establish some kind of journalistic independence to moderation and to tease
   the editor position."*

### ⭐⭐⭐ What the Post earns, and why it is special only narrowly **[DECIDED — the owner]**

The owner: *"moderation should earn Labor standing because it's labor for the game … should the Editor in
Chief earn Labor standing for their job? its not working for the compact it's independent … it feels weird
to give labor standing to Post moderators but not the editor. but it also seems weird to give consumer
standing to moderators"* — and then *"if I start up the Terminus Times I have no such grant."*

- **Standing follows what the act is, not where it is staged** ([standing-mint-slate](./standing-mint-slate.md)):
  labor is work making and running the game for others — content, code, moderating real conduct; consumer
  standing rewards positive engagement with the game — playing it, including play paid in the fiction's money
  (⚠ corrected 2026-11-29: this line first said *the giving-blood test* and *play earns neither*; the owner struck
  the test — standing-mint-slate § *Civic service*). So moderators **and**
  the editor earn labor; neither earns consumer standing (the conflict rule). ⭐ Refined the same day: the Post's
  moderators are **state** moderators — their seats funded by the arm's-length grant — while a community's own
  volunteers are **civilian** and earn consumer standing; one act, one chamber ([moderation-slate](./moderation-slate.md) § 25a).
- ⚠⚠ **Superseded 2026-12-16** ([moderation-slate](./moderation-slate.md) § 25a′): the Post is **WaPo, not the BBC** — a
  private paper whose moderators work for it and earn **consumer** standing; no public mandate, no arm's-length grant, and
  Help is its own section. The chamber is decided by who you work for, never the job. The two bullets below are history.
- ⭐ **The Post is paid for one thing only: stewarding the public channels** (moderation § 24 — the commons) —
  through the cascade, **at arm's length**: injected by the channels' **use**, never by judging content, the
  Compact appointing nobody. The Post shares it among whoever does commons work (the moderators, the editor as
  their lead) by its own model. **Its journalism gets no subsidy.** Real precedent: the BBC's public-service
  remit; the US Public Broadcasting Act's funding by formula, insulated from political interference.
- **All journalism earns alike.** A writer's labor standing comes from **their extent's node**: the Compact
  injects at a node by its extent's use, and the node shares it by a model from the cascade's menu, by default
  **authorship share** (each author the share their content drew). So Terminus Times writers are paid from
  Terminus's node and Post writers from Saxonberg's — the owner: *"they'd have to get paid out of the terminus
  committee pool … are writers at the paper really 'working' for terminus? I suppose they are creating content
  like any other content creator making content within the city limits."* Under authorship share it is not
  dilution: readers' use **adds** to the node's injection by what the writers added; only a fixed-pot model
  would starve a paper, and that choice is the node's — a story, not a bug. A paper's releases live under its
  publisher's feed in that extent. Plus the fiction's money for each paper's business.
- **Stewardship follows the job** — the polity may charter the commons to another outlet (*not a monopoly*).
- ✅ **Closed 2026-12-16:** reading a release **pays draw** to its writers (written content); chat and forum replies never
  do (labor-standing-slate § 9c, *What draw pays for*).
- **The prison test, the same rule:** a conduct sentence from the root binds a real account — moderation,
  labor, even in a diegetic cell; a town's lockup under its own law binds only a character — play, paid in
  the fiction's money by that town.

### ⭐⭐ The law that establishes it — three layers **[DECIDED — the owner: *"it needs to be law, not just code"*]**

| layer | instrument | holds | real precedent |
|---|---|---|---|
| **the constitution** | **freedom of the press** joins Art. IX's *recommended* starter set — for the ratifying convention, not enacted by the founder ([draft-constitution](../../compact/governance/draft-constitution.md) Art. IX) | the press in general | the First Amendment |
| **a statute — received law** | ⭐ ***the Public Channels Act***, in force since the founding, not enacted by vote ([legal-code-slate](./legal-code-slate.md) § *received law*) — repealable, and a young legislature's meaningful first act: **ordinary law** *the public channels are stewarded by the Saxonberg Post*; **organic law** (Art. X — a supermajority of the affected chamber) ***the arm's-length rule*** — the steward is funded through the cascade by the channels' use, never by judging content, and the Compact appoints nobody to it | the public steward and how it is paid | the Public Broadcasting Act 1967; the BBC's Charter and Agreement |
| **a charter instrument** | ***the Post's charter*** (legal-code's *charter* — creates a legal person, self-executing), granted at founding | independence; the caretaker hold, moderators only; the five-moderator trigger; the newsroom choosing every editor after the first | the Scott Trust's deed |

**The code implements all three and never replaces them** (*law == code, visible*). There is no statute
engine yet (civics.md), so the Act and the charter are **drafted now as documents** and move into the law
tree (`/compact/law/…`) as received law when legal-code ships.

### Open

1. **The Post's appointing authority** — confirm the independence charter and the newsroom electing its
   editor.
2. **The Post's revenue at launch** — an operator endowment (as the university's), subscriptions, or
   advertising once corpos sponsor it.
3. **The paper edition** as the way into covenant towns, printed under contract.
4. **The Post's directory** — the public `who`, the profile, and every player's lists: designed
   2026-11-20 in [directory-slate](./directory-slate.md).
