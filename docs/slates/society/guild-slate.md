# Guild slate (the vocation institutions)

> **Status: UNBUILT** — the substrate it maps onto (advancement, contract, employment, credential,
> parcel) ships. ⭐ A first, minimal guild shipped in MR !766 (2026-12-02): the Moderators' Guild is an
> ordinary organization whose `member` seat says `membership: true` — an ad to apply through, a roster
> employers hire from (`requires.member`), no dues, charter or grants ([employment.md](../../subsystems/employment.md)).
> **Left:** the `Guild` Idea + charter schema (+ the charter validation
> pass) · the `guild:` GroupProvider + ranks · the three membership tiers
> + the witnessed rank exam · focus-tagged `TranscriptEntry` +
> charter-weighted `Competence` · the advancement gym · contract claim
> gates · the hall (group-titled parcel + keyway tiers) and the job board
> · lifecycle (founding paths · schism · dormancy · merger · standing
> charters) · the Marshalcy credential + writ-contract stream + the calls
> mechanism · the Worldwrights on-ramp · the day-one roster — ⚠ **the
> 2026-09-24 pass argues 10 → ~3 (a median + two edges), the rest into
> the dormant set** · ⭐⭐ the **claim rule** (a charter may only claim a
> discipline it has a MASTER of; graph-weighted, exclusive — breadth
> costs people, not money) · the **guild wizard** as a roster position +
> the no-custom-code acceptance test · guild governance riding the
> shipped Office substrate · the noun/verb amendment (verbs → ⭐ **five verb
> GUILDS**, 2026-11-07, overturning "University faculties")
> ⭐ **2026-11-16, designed from Dave's Bar** (§ *The Bartenders' Guild*, at the end): NPC
> membership without weight, masters-vs-workers as charter content, the living mark against the
> permanent degree, the guild keeping the canon, and **authors' conflict of interest**: a lever
> is governance, never worldcrafting.
> ⭐ **2026-11-18** (§ *The guild as an institution*, at the end): a guild is a committee with grants
> and the guild-specific ones make it a guild; jurisdiction by membership; fair procedure for power
> over a livelihood; the university feeds the guild — degrees, journeyman entry, masters as the
> authoring road, the guild as the frontier.
> **Size:** a build

> This slate is the institution-level guild design. It **supersedes and
> extends** [advancement-slate § Guilds + § Declared focus](./advancement-slate.md)
> — the focus-tagged-Transcript *mechanic* designed there stands as the
> substrate, but one framing there is corrected here: a guild's domain is
> **chartered and authored**, never derived from member behavior. The
> old [affiliation-slate § Guild](./affiliation-slate.md)
> sketch is two supersessions deep; both now point here.

## What a guild is

Guilds are the class system — there are no hardcoded classes; the
[Discipline Catalog](../../subsystems/advancement.md) is the impersonal
map and a guild is a **chartered, authored institution** that claims a
region of it. The charter declares the domain; membership never defines
it. (This was the load-bearing correction of the design pass: earlier
drafts kept trying to *derive* the guild's shape from what members do —
spend, practice, teach — and every derivation turned into churn and a
gameable surface. Institutions are declared; people are measured.)

The design center is **wish fulfillment, not skill acceleration**.
Nobody fantasizes about a training multiplier. Unpack the vocational
daydreams people actually have (rangers, mage colleges, thieves' guilds,
knightly orders, master smiths) and they share three parts:

1. **A door into a hidden world** — members see rooms, texts,
   techniques, and *problems* outsiders don't know exist. The interior
   is the product.
2. **Being called** — when a certain kind of trouble appears, *your
   kind* is summoned.
3. **Mutual recognition** — the cloak, the countersign. Two members who
   have never met owe each other something.

So a guild's spine is its **mysteries, calls, and marks** — the
mechanical layer (below) exists to make membership *feel real in
advancement*, never to be the point.

## The formation rule — vocation = discipline × livelihood

The Catalog is unbounded; guilds are scarce. A guild does not exist
because a discipline exists — it forms where **a discipline meets
demand**: someone will pay for the practice, certify it, or summon it.

- Skill with demand → **vocation** → can support a guild.
- Skill without demand → hobby → a **club**, which is just a chat group
  with a name (settled in the affiliation slate). Clubs are infinite,
  free, claim nothing, owe nothing, and dilute nothing.

The grain of a guild is **a career, not a leaf**. A world full of
game-genre communities doesn't get one guild per genre; it gets clubs,
and at most *one* institution at the vocation grain if the world
actually pays for the practice. This kills the paradox of choice at the
root: guilds only exist at the grain where a life fits inside one.

Two corollaries:

- **Open canon** (retained from the advancement slate): a guild never
  gates *learning*. Anything is trainable guildless; the guild gates
  recognition, acceleration, and the interior. The self-taught prodigy
  exists; she just can't walk into the archive or sign with the mark.
- ⚠ *(2026-11-16, the owner: the mint-time rule is about **when a charter goes live**, never a
  reason to leave a guild out of the design. A design session designs all of it and names what is
  missing.)*
- **The mint-time rule**: *don't charter a guild until the world already
  pays for its vocation.* The biggest real inequality between guilds is
  demand-side — a guild over a rich economic loop vs. one over a system
  that isn't built yet — and no dial fixes that; only content does.
  ("Never half-grown," applied to charters. Build the livelihood loop
  first, then the institution over it.)

## The four layers — where to be liberal, where to be scarce

| Layer | Cardinality | Cost |
|---|---|---|
| **Vocations** | liberal, unbounded | a map region — costs nothing, dilutes nothing |
| **Institutions** | scarce, population-priced | halls, oaths, interiors — the layer where three-person guilds happen |
| **Wings** | per-institution | corpo flavor *inside* an institution |
| **Clubs** | infinite | a chat group |

The membership-thinness failure ("five corpo-flavored versions of the
same guild, each with three members") is prevented structurally:

- **Corpo flavor attaches as wings, chairs, and endowed halls inside
  the one institution — never as forks of it.** Five corpos who want a
  piece of the smiths get the Veshko Foundry Wing and an Acme-endowed
  mastership — one room, five logos, sponsorships competing on prestige
  *within* a shared institution (exactly the market-and-prestige
  competition the [corpos-slate](./corpos-slate.md) wants).
- **Rivalry is an earned event, not an authored default.** A second
  institution in a region only comes into existence by **schism**: a
  master (or bloc) with real standing and fresh capital leads a
  breakaway. Below critical mass a schism is visibly doomed; above it,
  it's a world-historical event (bulletin + forums material). Rivalry
  becomes endgame drama instead of launch-day fragmentation.
- Thin institutions **die of ordinary economics** — see Lifecycle.

## No magic guild

Magic is a top-level branch of the taxonomy parallel to everything
else — a capability layer, like literacy. A "mage's college" would be
the genre-guild mistake wearing robes: an institution formed around a
*branch of the map* instead of a vocation.

Instead, **every natural vocation carries supernatural elements, and a
guild's synergized magic disciplines are precisely its mystery tier.**
The outer hall teaches the mundane craft; the interior holds the
supernatural tradition of it — the smiths' forge that burns without
coal (fire/create), the healers' hands that read a body from within
(body/perceive), the wardens' speech with beasts (beast/plant/sense),
the delvers' stone that confesses where it's weak (earth). Medieval
guilds literally called their craft secrets *the mysteries* (from
*mestier*, craft) — this makes that literal. The claim should follow
real authored `synergizes` edges in the Catalog, not taste.

Consequences:

- **"Where do pure mages go?" — nowhere, correctly.** Magic *as a
  subject of study* belongs to the scholars' vocation (a researcher of
  magic is a real vocation; "mage" is not). The University teaches
  magic fundamentals to everyone as feeder material, like letters.
- **Magic makes vocations need each other**: lightning lives with the
  soldiers and earth with the delvers, so the expedition needing both
  is a *party* drawing on two guilds — the interlock, delivered free.
- Some magic may stay **institutionally homeless** (mind, arcana
  residue) — learnable but guildless: the hedge-witch corner of the
  map, where the tapped-and-secret institutions recruit.

### ⭐⭐⭐ Amended 2026-09-24 — the NOUN/VERB asymmetry, and where the verbs go

The placement rule above says the mystery tier should follow *"real
authored `synergizes` edges in the Catalog, not taste."* ⚠ **Read
against the shipped rows, that rule cannot place the nouns at all:**

| | shipped edges |
|---|---|
| `magic-create` (and every other **verb**) | `synergizes` with **all thirteen nouns** |
| `magic-fire` (and every other **noun**) | `synergizes` with **nothing** |

**Verbs are universal operators; nouns are bare domains.** The roster
above already assigns the nouns sensibly — fire→Ironwrights,
body→Physic, beast/plant/sense→Wardens, earth→Delvers, water→Watermen,
light/mind→Chorus — and the **verb half of each pair is doing no work**,
because every guild that got a verb got one any of them could have had.

⭐ **The amendment: the noun is the vocation's subject matter magically
expressed, and it distributes to guilds as the mystery tier — exactly as
designed. The verb does NOT, and the formation rule says why: a verb is
not a livelihood.** Nobody pays you to *create* in general; they pay you
to forge a blade or close a wound.

> ⭐⭐ **The five verbs are FACULTIES OF THE UNIVERSITY, not guilds.**

Which is where this section already put magic-as-subject (*"a researcher
of magic is a real vocation; 'mage' is not… the University teaches magic
fundamentals to everyone as feeder material"*) — so **"no magic guild"
stands, and the named mage colleges arrive anyway**, as scholarly
faculties rather than vocational institutions.

⭐ It also generates interlock for free: a smith's mystery is fire
(guild) × create (faculty), so **magical craft requires a standing
relationship with the University** — a cross-institution dependency the
design currently has nowhere.

### ⭐⭐⭐ Amended 2026-11-07 — FIVE VERB GUILDS, overturning the faculties **[DECIDED — the owner]**

The 09-24 amendment put the verbs in *"faculties of the University."* The owner: *"I dunno what a
university faculty is, so I'm gonna go with guilds. The university doesn't even have a real curriculum
yet; it's nothing."* And earlier: *"I want the five verb disciplines to be very exclusive in how
they're trained, because their impact is so broad … the noun disciplines can go in whatever guilds they
make sense going in. So a miners' guild gets digging spells … but the verbs should be limited to the
mages' guild itself, and there should probably be five different mages' guilds for the five verbs."*

- **Five verb guilds**, one per verb. **The nouns stay where 09-24 put them**, as each vocation's
  mystery tier.
- ⭐ **The 09-24 objection, *"a verb is not a livelihood,"* no longer holds.** The mana and spellbook
  designs ([mana-economy-design-pack](../engine/mana-economy-design-pack.md) Part 11,
  [spellbook-slate](../engine/spellbook-slate.md)) give every verb a utility someone is paid to run:

  | verb | livelihood |
  |---|---|
  | perceive | the assay office and the **hallmark**; scrying; diagnosis |
  | create | conjuring; **reembodiment** providers |
  | control | teleport and the TPA; the custody summons; held bindings (wards, the bag of holding) |
  | destroy | dispelling; demolition; breaking curses and bindings |
  | transform | the great workings: heat treatment at scale, refining, transmutation |

  Whether each guild also **runs** its verb's utility is open.
- **A smith's fire magic is fire (her guild) × create (the Create guild).** *"I actually don't mind"*
  **dual membership** for now. Scoped instruction (a course in *create for fire*) and licensing between
  guilds stay available, and they're one mechanism at two sizes.
- **Membership limits itself**: dues, an oath and a focus. *"Two or three is a full life,"* with no
  slot cap. The balance ledger stands: one global dial, markets for the rest.
- ⭐⭐ **Exclusivity lives in KNOWLEDGE, never in a cap** **[agreed "for now"]**. Competence is never
  capped (*we measure real competence*). The verb guilds hold their **advanced spell texts as
  mysteries**. Casting gates on *spell known*, and spellbooks are documents governed by possession (the
  paper build). That produces stolen spellbooks, defectors, black-market copies, hedge-witches, and
  schisms over who gets taught.
- ⚠ **A cartel risk, and the polity's to govern:** five guilds jointly hold all magic. Chartering,
  licensing law, antitrust, and whether a guild may keep its texts secret or the Compact charters a
  public library of workings are all governance content. The *claim rule* (a charter claims only what it
  has a master of) still makes breadth cost people, not money.
- **Exercising the Disciplines under the new design:**
  - **conductance** is trained by progressive overload, casting near your limit;
  - **specification** is trained by precision and examined by tests (the
    [assessment slate](./assessment-slate.md); the guild as the standards-body issuer);
  - **nouns** can be trained in the trade itself (knowing stone is knowing stone);
  - **items don't train the verb** (`MagicProvenance` separates who specified from who fired);
  - **buffs act on state, never on competence.**

## Invariants and divergence axes

**True of every guild:** claims a vocation-sized region; has an
interior invisible to outsiders; marks members legibly; asks something
of them (dues, conduct, answering calls); can examine and expel; never
grants competence, only recognizes it; never gates learning.

**Divergence axes** — one substrate, per-charter settings:

| Axis | Range |
|---|---|
| **Charter** | public (delegated by an [Office](../../subsystems/governance.md)) · private (self-chartered) · sponsored · religious |
| **Loyalty** | plural-tolerant · exclusive-primacy |
| **Steepness** | flat brotherhood · electoral stewards · appointed hierarchy |
| **Breadth** | one craft deep · a union of disciplines under one command |
| **Ends** | livelihood · service · knowledge · transcendence |
| **Selectivity** | open door · examined · sponsored · **tapped** (you don't apply; you get noticed) |
| **Listing** | public roster · unlisted (the guild's existence is itself a mystery) |

The **military** is not a counterexample — it's a guild at extreme
settings: publicly chartered, exclusive-loyalty, steep, broad,
service-ended. Public institutions are guilds whose authority is
*delegated* by the sovereign; the governance wall survives (powerful ≠
sovereign, and a public charter is revocable by the chartering Office).

**Specifically not a guild:** the club (interest without duty), the
party (venture without durability — form/join/earn wall unchanged), the
house (belonging without vocation), the corpo (standing without
membership), the office (sovereignty), faith itself (meaning without
vocation — though a religious *order* is a chartered guild), and the
**University** — the map-keeper and feeder of all guilds, belonging to
none.

## Membership — three tiers, friction inverts as you climb

Borrowing the Twitch shape (basic | affiliate | partner):

- **Associate** — the guild's door is open *to you*: outer hall, public
  lectures, the outer job board, the recruiter knows your name. Free,
  unbounded, reversible; claims no identity, confers no focus. The
  guild is courting you. "Join everything" lives here safely.
- **Member** — you belong. Earned admission (a demonstrated band or a
  sponsor), an **oath** — meaningful because breach is *derivable* from
  the [accountability ledger](../../subsystems/accountability.md), not
  vibes — dues, a key, the channel, and the focus declaration. Costs
  money, conduct, and the shape of your growth. Two or three is a full
  life (priced by the focus ramp's time-cost, no artificial slot count).
- **Master** — the inversion completes: the guild has a stake in *you*.
  You carry its authority (examine, sponsor, sign, answer calls in its
  name); your conduct is its reputation; and you got here partly
  through **teaching deeds that only mint when done for others** (the
  `command`-Discipline pattern) — so masters structurally seek juniors,
  and the endgame is the learn → master → teach lifecycle by
  construction. Typically one, ever.

Associate wide, member few, master one. Rank rule throughout:
**eligibility is derived, conferral is witnessed** — the engine can say
you're ready (band thresholds + counted deed kinds, legible and
ungameable), but rank lands only through an exam: a witnessed in-world
act minting a [chronicle](../../subsystems/chronicle.md) deed (the
trusted-recording shape; a rank exam is a *legitimate* θ read per the
advancement slate's spoiler doctrine). Leaving or expulsion: frozen
focus tags stay frozen, the chronicle keeps what you earned, the living
recognition (key, board, vote, countersign) lapses.

## The conferred advantage — a chartered training budget

The mechanical heart, and the design pass's hardest-won piece. The
guild's training effect is a **skill-points-shaped table on the
charter**, legible at the recruitment poster: *"The Ironwrights —
primary: forging, fire-work; secondary: appraisal, delving."*

- **Every guild gets the same fixed training budget**, denominated
  coarsely (primary/secondary emphasis tiers, not decimals), allocated
  at charter across its claimed region. The spread is the guild's
  defining mechanical statement: stacked deep or spread wide.
- The budget **weights the focus modulation** riding the settled
  advancement-slate substrate: focus-context frozen per
  `TranscriptEntry` at append, modulation applied inside
  `Competence.derive`, immutable/prospective, per-discipline **clamp**,
  bonus-never-penalty. Nothing here is stored competence.
- The declared-focus **floor** (works anywhere) is deliberately
  trivial — an identity signal. The weighted table is where the felt
  effect lives.

Why this doesn't violate the honesty firewall (the question that burned
three design rounds): the firewall's hard line is **no fabricated
evidence and no stored competence** — a multiplier on real practice was
*always* allowed (that's what declared focus is). A per-discipline
weight table is authored institutional configuration, the same shape as
a Discipline's `conferrals` table. The doctrine governs *measurement*,
not institution authoring. What remains genuinely non-negotiable:

1. **Points weight training, never mint it.** The budget modulates
   learning-from-real-acts; it can never purchase band progress. (The
   one thing that would break the game's spine.)
2. **The budget is uniform across guilds, forever.** One global number;
   a "bigger budget" promotional guild inflates the whole layer.
3. **Coarse tiers on the surface** — primary/secondary, never "1.7×"
   (the never-a-number presentation rule).

**Broad vs. narrow answered:** same budget, so the 10-discipline guild
and the 1-discipline guild are wide-and-shallow vs. narrow-and-deep — a
real character choice, not a ranking. **Inflation impossible:** realized
advantage is minted only by practice — total acceleration in the world
is bounded by (player practice-hours × clamp), invariant to guild
count, claims, or wealth; charters redistribute *where* the fixed
supply lands. **Concentration self-limits:** a mega-guild is never
mechanically richer, just more crowded — congestion on masters and
halls (the attendant/queue substrate makes it felt), credential
dilution, and schism pressure peaking exactly at oversubscription.

## Proportionality — the guild points at the world

Membership must affect real advancement while the player has a life
outside the guild hall. The shipped estimator already enforces this:
**easy, safe, repeatable checks are nearly worthless evidence**
(difficulty-modulated observation + ZPD gating in
[advancement.md](../../subsystems/advancement.md)) — so **the practice
hall cannot be ground, by construction**. A novice's ZPD is low enough
that hall drills are genuinely at their edge; past novice, informative
evidence exists only out in the world. The apprentice belongs in the
hall; the *journeyman* — etymologically the one who journeys — is sent
out. The rank fiction falls out of the difficulty curve.

So the guild's instructional product is **direction, not a room**: the
mentor's ZPD-holding job is *matching you to the right world problem* —
which is honestly self-balancing, because well-matched difficulty is
already faster learning under the existing math, no multiplier needed.
The hall keeps three ungrindable jobs: **onboarding** (the one phase
where drills are real evidence), **the safely-impossible** (a sparring
floor under consented non-lethal terms), and **punctuation** — report,
rite, naming, next direction. Teaching deeds mint for the mentor when
the assignment *lands* (the `command` pattern again). The guild is a
place you're **from**, not a place you're **at** — and the min-maxer
and the roleplayer end up doing the same thing: their vocation, in the
world.

## The guild job board — why you frequent, not just join

Identity is why you join; **the board is why you walk in on a random
Tuesday**. It is the tier ladder made concrete, on the shipped
[contract substrate](../../subsystems/contract.md):

- **Outer board** (associate/public): small overflow work — the
  recruiting funnel made of actual paid vocation-work instead of a
  sales pitch (frequent → associate → member).
- **Member board**: the real commissions, behind **claim gates**
  (credential/band/membership requirements on who may claim — the
  contract build's named-deferred seam; this is the consumer that
  justifies building it). *This is what dues buy.*
- **Directed**: the mentor handing you the right commission is the
  board with judgment attached — board and mentor are one function at
  two touch levels.

Work faucets, in order of importance: (1) **outside posters choosing
the guild board over the public noticeboard** — the guild as
*clearinghouse*: qualified readership, credential-gated claimants, and
the guild **vouches and arbitrates for a cut** (quality assurance +
dispute-backing as an economic service; a revenue line that scales with
being useful); (2) polity/authored demand (public works, the deferred
contract generator); (3) the guild's own subsidized **training
commissions** (the WPA floor at guild scale).

**Anti-enclosure discipline** (a discipline, not a rule): posters
always choose where to post, the public noticeboard stays alive, and
authored NPC demand is never piped exclusively through guild boards.
Guild boards win share by service quality — vouching, matching,
arbitration — never by capture. A guild's stickiness is then exactly
proportional to real vocational demand through its board, which is the
mint-time rule enforcing itself: a guild over a vocation nobody pays
for has an empty board, and an empty board is a visibly dead hall.

## The balance ledger — what is balanced, and how

After the firewalls, **exactly one thing is numerically balanced, and
it's global, not per-guild**:

1. **The proportionality dials** — budget size, primary:secondary
   ratio, clamp magnitude, floor weight. Uniform across guilds, so
   there is no inter-guild tuning — one question: *how much should
   membership matter?* Balanced by (a) a written target sentence
   ("a focused member reaches the next band noticeably sooner — a
   season's difference, never a class barrier; unaffiliated is behind,
   not excluded") and (b) an **advancement gym** — the combat-gym
   precedent: the estimator is deterministic and headless-benchable;
   simulate Transcript accrual under focused/unfocused play, print
   band-arrival deltas, tune to the sentence, pin in CI.
2. **Charter-time structural review** — region coherence (career
   grain, connected via real Catalog edges) + budget-spread
   arithmetic. A validation pass + human judgment at mint (the
   skill-signature review-gate precedent); no ongoing accounting.
3. **Self-balancing markets** — rank strictness / credential value
   (floats on the guild's [renown](../../subsystems/renown.md); a
   diploma mill deflates itself), fees/dues (market competition; the
   guild pays rent), concentration (congestion + dilution + schism),
   mentor quality (auto-honest via the estimator). Our job is
   **rendering the signals** (credential renown readable, queues felt,
   dormancy visible) — monitoring, never knobs.
4. **Firewalls (balance by prohibition):** sponsorship never touches
   the budget · points weight, never mint · no mechanical compensation
   for exclusivity clauses (the military demands primacy and gets
   *nothing* mechanical for it; the interior is the compensation) ·
   credential never confers clearance or office · open canon.

**Everything else is flavor**: names, marks, oaths, calls, selectivity,
loyalty, interior governance, mysteries-as-content, secrecy, hall
placement, NPC casting, succession, chapter policy. Shapes identity and
story; touches no conserved quantity; author freely.

## Wizards and the Worldwrights

**Wizardhood is a security clearance, not an expertise** — the
`isWizard` code-trust axis is a fact about a *principal*, orthogonal to
any character competence ([access.md](../../subsystems/access.md)). So:

- A wizard's **character** joins guilds like anyone.
- **Authoring is a real disciplined vocation**: worldwrighting is
  diegetic labor (scripting, Studio, the provenance ledger, labor
  credit) — discipline × demand, so a **Worldwrights' guild** is its
  natural institution, the player → contributor on-ramp given a hall
  and a ladder (associates script; members are protowizard content
  authors; masters are those the realm's work runs on).
- **Hard wall, same shape as the governance wall:** a Worldwrights'
  mastership is *evidence an archwizard consults* when deciding to
  flip the bit — the bar exam, not the judgeship. Guild rank never
  confers `isWizard`; an in-world social process must not mint
  out-of-fiction root access.
- **"House developer" is employment, not membership.** Guilds
  self-serve most software needs through their own members (content
  tier is protowizard-capable; a guild without worldwrights among its
  members has a recruiting problem, which is fun). Genuinely code-tier
  needs are commissioned (work contract) or rostered (a waged position
  on the guild-as-business). Being the Ironwrights' house wizard is a
  *job at* the Ironwrights held by a *member of* the Worldwrights —
  who you serve ≠ what you are (the employment-vs-membership split the
  corpo design already established).

## Corpos — labor and capital

**Guilds are labor; corpos are capital.** Three edges, all
prosocial-competitive: corpos **sponsor** wings/endowments inside
institutions (never memberships, never forks — settled); corpos **hire
preferentially** on guild credentials (the credential's market value
*is* corpo demand); and the live tension seam — **corpo in-house
training vs. guild certification**, competing for the same young
practitioner. A union that bargains *with* Veshko is a better fantasy
than a guild that is secretly Veshko's HR department.

## The charter schema — the decision surface at mint

Minting a guild is a **content act, not a code act** — nearly every row
below is authored data on a charter document.

- **Identity**: name, marks, livery, title forms; listed vs. unlisted.
- **The claim**: vocation + discipline region (validated once for
  career-grain coherence); the budget spread (primary/secondary); the
  mysteries (which magic synergies + interior content at which access
  tier — the keyway tiers are its lock).
- **Constitution**: charter type (and thus who can revoke); loyalty
  clause; interior governance (who admits/examines/expels;
  succession); the rank ladder (count, names, eligibility recipes —
  bands + deed kinds + teaching duty; eligibility derived, conferral
  witnessed).
- **Membership policy**: selectivity; entry floor (raw novices vs.
  demonstrated bands); the oath (conduct code written against the
  accountability ledger; expulsion process); obligations (dues cadence,
  calls, teaching duty at senior rank).
- **Economy & presence**: the hall (which parcel, which locality);
  fee schedule (admission, dues, exams, the board's cut); waged
  positions and which one or two roles are NPC carves (NPCs are
  expensive — each charter names the mentor, maybe the greeter, and
  stops); sponsorship policy (which corpo money, if any — refusing all
  of it is as strong an identity as being gilded by three).
- **External relations**: what the credential certifies and gates;
  the calls (what summons the guild; what a member drops); the campus
  recruiting touchpoint; declared relations (rivals, treaties —
  optional, but a rivalry written into two charters is content gold).
- **Lifecycle provisions**: founding path; dormancy terms; who
  inherits hall and treasury (escheat to the chartering authority? a
  designated merge partner?) — decided at mint so dormancy is a story,
  not a support ticket.

**The non-choices** — physics every charter inherits, load-bearing by
their absence from the schema: budget size and clamp (global, uniform);
open canon; no competence grants; credential-never-clearance; the
governance wall (no charter makes a guild sovereign).

## Lifecycle

- **Founding paths**: authored at world-build · player-founded (the
  three capitals: masters with real bands — unpurchasable human
  capital; a hall parcel + opening float; a charter filing) · schism.
  Same schema regardless; only the origin differs.
- **Dormancy through ordinary economics** — no vitality index: the
  hall is a parcel with rent, staff draw wages, dues lapse. A guild
  that can't cover rent goes visibly dark via the existing property
  and lease mechanics — dusty hall, mothballed charter, joinable in
  name, the world showing the truth.
- **Merger**: dormant guilds amalgamate (the "Amalgamated Society of
  Smiths and Delvers" is a deeply real institution shape).
- **Chapters** (lean, unconfirmed): none at v1 — a chapter shares the
  charter where a schism forks it, and chapters reopen the
  membership-thinness question; make chapters the pressure valve a
  congested guild earns *before* schism.
- **Revocation** (lean, unconfirmed): revoking a public charter is an
  Office power — that's most of what "public charter" means.

## Substrate mapping — what exists, what's new

Almost everything is already built; the Party and Business shapes
solved the hard parts.

| Piece | Rides |
|---|---|
| `Guild` | an Idea backed by a Document — the [Party](../../subsystems/party.md) pattern verbatim (durable mirror, boot re-materialization, membership owned by the guild, participant-gated transitions); durable-only, no ad-hoc tier |
| roster + ranks | a `guild:<path>` GroupProvider — [grouping.md](../../subsystems/grouping.md) literally anticipates "a future guild provider with richer hierarchies" around `roleOf`; chat = a bound channel (party precedent) |
| guild-as-business | composes the [Business](../../subsystems/employment.md) shape: account, dues as banking legs, waged positions, sponsorship as treasury transfer |
| hall | a parcel **titled to the guild's group principal** ([parcel.md](../../subsystems/parcel.md) supports group owners); interior tiers via [lock/key keyways](../../subsystems/credential.md) (the dorm build proved member-keyed doors end to end) |
| board | a [JobBoard](../../subsystems/contract.md) instance + **claim gates** (the contract build's named-deferred seam — this build is its consumer) |
| rank exam | a witnessed [chronicle](../../subsystems/chronicle.md) deed (the trusted-recording shape); credential *derived* from guild records (validity derived, presentation separate — the credential slate's doctrine), never a mutable stamp |
| oath / expulsion | conduct derivable from the [accountability ledger](../../subsystems/accountability.md) |
| **new** | the focus-context tag on `TranscriptEntry` + the charter-weighted modulation inside `Competence.derive` (frozen facts, tunable formula — a field and read-time dials, not a subsystem); the charter document + its validation pass; claim gates on contracts; the advancement gym |

## The launch roster

> Drafted 2026-07-28 against the **whole slate corpus treated as
> shipped** (mining / fishing / farming / ranching / property-tenancy /
> courts / inquiry / streaming / alignment all live by go-live). Names
> are sketches. Players must not start from zero — the roster is the
> exemplar set that *teaches what a guild is*, so its charters
> deliberately spread across the divergence axes; player chartering
> opens after the exemplars have taught the form.

**One new mechanism: the standing charter.** Not every institution
opens on day one — some launch as **authored-but-dormant**: the hall
exists in the world (mothballed, storied, visitable), the charter is
filed, and the guild *opens* when its vocation's economy activates.
This runs the dormancy mechanic in reverse: a guild reopening — the
Delvers' hall unshuttering when the mines open — is a live world event
(bulletin + forums material), and the world ships feeling old instead
of new. Day-one thinness is absorbed by the associate tier (associate
wide, member few) plus the dormant set.

### The audit test

Every charter must answer three questions, or it's a genre import:

1. **Who pays?** Name the paymaster — market demand real at launch
   scale, polity paper (public contracts, DAU-independent where
   possible), or faith/patronage — and check the payer actually exists
   in the shipped/slated world.
2. **Under which law?** Realm (in-world legislation, the offices) vs
   meta-state (coop governance, moderation). Flag any straddle.
3. **World-native fantasy?** Does the wish attach to machinery this
   world generates, or to a memory of other games?

The roster below is the post-audit version (the first draft's Muster
fell to question 3, the Factors and Carriers to question 1 — see
*What fell out of the audit*).

### Force in an administered realm (the Muster, deconstructed)

One realm → no interstate frontier → no war → **no standing military**,
and the realm is an *administration* (The Ordinance), not a
nation-state — administrations issue paper, not armies. Legitimate
force decomposes into four world-native pieces:

- **Writ execution** — courts and polity generate paper (summons,
  seizure, escheat, judgment). Per *consequence recorded, not
  mechanized*, there is no police force: a writ becomes a sealed
  contract claimable only by holders of a **marshal's credential**.
  The **Marshalcy is a credential + a public contract stream, not an
  institution** — the credentialed labor comes from existing guilds
  (Free Company, Wardens).
- **The frontier against the hollow** — the only organized violence
  *with a cause* this world generates, and it's alignment content by
  construction: the army-fantasy (banner, hardship, cause) homes in
  the **Warding Order** (standing charter, below).
- **Protection & escort** — private, already chartered.
- **The civic call** — *posse comitatus in the original sense already
  exists as the calls mechanism*: the polity or a court raises the
  commons; answering is voluntary, paid, credential-weighted. The
  modern military/police wall holds **by construction** — there are no
  standing armed bodies to separate; every use of force is per-writ,
  credentialed, and accountability-stamped (consent + terms recorded
  on every harm).

Citizenship stays deliberately thin: you are *of* the realm by
**residence** (a lease or title in administered lands — the dorm gives
every player this on day one) plus consumer standing. Anything
thicker is polity legislation later. Use-of-force rules are **realm
law**; harm to *people* is **meta-state** (moderation) — the membrane.

### Day-one institutions (post-audit: 10)

| Charter (sketch name) | Axes | Region + mystery tier | Demand anchor (audited paymaster) |
|---|---|---|---|
| **The Free Company** | private, plural, examined | contract arms + the fighting school (melee, blades, command; sparring floor under consented terms); *lightning/destroy* | tuition; culls (a landholder pays for wolf control); wilds escort; **marshal's writs** |
| **The Ironwrights** *(rename open — region is broader than iron)* | private, examined; corpo wings natural | **making across materials** — forge / loom / kiln wings; construction forms, repair; *fire/create* | the **wear economy** (`DurableMixin` condition → repair demand on every used good); arms, tools, clothing (`clo`/warmth is real physics); metal **imported until the Delve opens** — its own story |
| **The Grange** | private, electoral, broad | cultivation, soil, husbandry + breeding (herd wing lags the ranching stub), genetics | **metabolism is the paymaster** — everyone eats; per-capita demand never zero; supply to Victuallers + the store; the Reserve's welfare **floor-buy** (polity paper) |
| **The Victuallers** | private, open-door | cooking, **brewing/distilling** (fermentation crafts land here, not the Grange), mixology, hospitality | the deepest *shipped* loop (bar wages/tips live); metabolism again; ~~Dave's Bar = a chapter~~ (⛔ 2026-12-26: it is not a guild). ⚠ *2026-11-16 lean: split into trade guilds (a **Bartenders' Guild** beside brewers, distillers, cooks), the Victuallers kept at most as their federation — § The Bartenders' Guild* |
| **The College of Physic** | private, examined, service | medicine, anatomy, toxicology, triage; *body/perceive* | combat + hazards generate injury natively; treatment fees, retainers (Company, mines), polity public-health paper. **2026-07-31: the vertical is designed → [health-vertical-slate](../trades/health-vertical-slate.md)** — it staffs the public-health office and its paper stream is the outbreak work |
| **The Wardens** | private, plural, field | survival, tracking, awareness/stealth, hazard-craft, weather-reading, taming; *beast/plant/sense* | hazard **abatement for landholders** (parcel owners pay to clear traps/beasts); the **pet supply chain** (taming feeds the shops — pets W1); guiding/rescue off the TPA grid |
| **The Landwrights** | private charter **holding public contracts** | survey, valuation, conveyancing/title-law, development, tenancy-stewardship; *earth/perceive* | the polity **assessment contract** (DAU-independent); see the deep-dive |
| **The Chorus** | private, open-door | performance, oratory, music, spectacle-craft; *light/mind* | **tips + venue engagements** (realm money); the broadcast stage pays in *renown and platform patronage* — a **sanctioned membrane-straddle**, not a realm paymaster |
| **The Society of Inquiry** | private, examined, knowledge | inquiry method, **identification**, materials analysis, arcana-as-subject | identification services (the unidentified-consumables economy), analysis for crafters, instruction employment at the University; *commissioned research waits on the teachable-goods market having teeth* |
| **The Worldwrights** | private, examined | scripting, template-craft, dialogue-craft, lore | business/guild **commissions in realm money** + labor-stock influence — the second sanctioned straddle (the make chamber, by design) |

### Standing charters (authored-but-dormant: 8)

| Charter | Opens when | Region / audit note |
|---|---|---|
| **The Factors** | retail S3–S4 (producer pricing, player shops, multi-market trade) | appraisal, brokerage, audit. **Demoted by the audit**: the engine is the notary (engine-verified contracts) and the ledger the auditor; brokerage is thin at one-city scale. Reopens when trade outgrows the engine's automation |
| **The Carriers** | retail S3 closes the mine→ore→shop loop | carting, draft-beasts, routes. The reset-sweep **self-restock currently erases their paymaster**; real logistics opens the hall |
| **The Delvers' Union** | the mines open (Ferrow Delving) | mining, prospecting, shoring/hazard; *earth*; the safety code is the oath. Opening **ends the metal-import era** — an economic event |
| **The Watermen** | the waterways/fishing loop (design captured at mining/farming grade — [fishing-slate](../trades/fishing-slate.md)) | fishing (protein to the Victuallers — metabolism again), pilotage, diving; *water*; the `angling` Discipline is pre-specified; the net wave's overfishing→quota lever = more polity paper; the **salt-cod interlock** ties their reopening to the Delvers' (two dormant halls opening into one trade route) |
| **The Advocates** | the courts convene | what survives the honest engine: **interpretation and persuasion** — blame/terms disputes, sortition-jury advocacy, the argument-map organizer as their instrument. Engine-verifiable contract work is precisely what they *don't* do |
| **The Warding Order** | the evil-realm content | the service-army fantasy homed in alignment: frontier warding against the hollow; exclusive-loyalty, faith + polity frontier contracts |
| **A contemplative Order** | the alignment layer | composure, serenity — the faculty axes magic reads live, trained for their own sake. *Possibly one Order with warding + contemplative faces — decide when alignment lands* |
| *(unlisted)* | — | filed under seal. Stealth, locks, appraisal; recruits from the hedge-witch corner. You don't apply. |

### The Landwrights — the real-estate vocation, in depth

Property is not thin — the slate corpus gives it more machinery than
almost any vocation: parcels + title + an append-only chain-of-title
([parcel.md](../../subsystems/parcel.md)), bilateral-consent
`transfer` / `subdivide`, leases (`UseGrant`), the residence ladder
(dorm → **apartments**, the elastic-Warren build-out), parcel tax,
escheat, and tenancy (property-slate phases). That's a full career:

- **Survey** — extents, subdivision geometry, boundary walking. The
  measurement pedagogy angle is real (geometry/earth-science ISCED
  anchors); `analyze address` and the coverage index are its
  instruments.
- **Valuation** — appraisal specialized to land: income approach over
  a venue's actual P&L, comparables over the title record, and the
  honest twist that a parcel's worth includes what can *run* on it.
- **Conveyancing** — title search (reading `parcel_events`),
  transfer brokerage (the bilateral-consent verb makes a broker
  natural), escrow via banking; disputes hand off to the Advocates.
- **Development** — the apartment ladder: assembling title + capital
  + commissioned Worldwright labor + a tenancy plan into a building
  that grows on demand (the DormWarren precedent, grown up).
  Developer ≠ author (the property slate's un-fusing) — the
  Landwright *orchestrates*; the Worldwrights build.
- **Tenancy stewardship** — lease administration, rent collection,
  the eviction/lapse mechanics, upkeep against reset sweeps. The
  dorm→apartment pipeline every player rides is Landwright
  journeyman work.

Its **demand anchor is DAU-independent** (the Terminus-city economic
rule): the polity's **assessment contract** — somebody must keep the
tax rolls, value escheated parcels, and survey new subdivisions, and
the polity pays for it whether or not the market is hot. A private
charter *holding recurring public contracts* — deliberately distinct
from the Muster's public charter, teaching the difference between
*being* the state and *working for* it. Interlocks everywhere:
commissions Worldwrights, escrows through banking, litigates through
Advocates, assesses every other guild's hall.

(One discipline note: the compute-allowance layer of property stays
**meta, never diegetic** — the Landwrights' fiction is title, ground,
and tenancy; allowance administration is paperwork the platform
surfaces plainly, not a mystery.)

### What fell out of the audit

Four findings bigger than any single charter:

1. **The engine automates the middlemen.** In a world with honest
   physics, *trust-work is engine-work; labor-work is player-work*.
   Engine-verified contracts kill the notary, the conserved ledger
   kills the auditor, derive-on-read blame kills the investigator's
   paperwork — so guilds whose historical product was **trust
   intermediation** (Factors) get automated out of a launch paymaster,
   and only the human residue (interpretation, persuasion — the
   Advocates) survives. The vocations that thrive are the ones
   producing **goods, care, knowledge, content, or force**.
2. **Metabolism is the bedrock paymaster** (everyone eats; per-capita
   demand never zero) — the Grange → Victuallers → Watermen chain
   stands on it. **The wear economy is second** (`DurableMixin`
   condition makes repair demand universal) — the Ironwrights stand on
   that. **Polity paper provides the DAU-independent anchors**
   (assessment, marshal writs, floor-buys, frontier contracts).
3. **Two membrane-straddles are sanctioned, not bugs**: the
   Worldwrights (realm-money commissions ⊕ labor influence) and the
   Chorus (realm-money tips ⊕ renown/platform patronage) each span the
   realm/meta line exactly the way the three-chambers design intends —
   they *demonstrate* the membrane.
4. **Placeholder mechanics can silently erase vocations.** The retail
   reset-sweep's self-restock is a placeholder occupying the Carriers'
   entire niche; engine conveniences that stand in for future labor
   markets should be flagged as such, so replacing them with real
   logistics is understood as *opening a hall*, not breaking a
   feature.

### What the roster is for

Three practical payoffs beyond the fiction:

1. **It is the employment-content worklist.** Each demand-anchor cell
   is exactly the venue + job-contract authoring the economy build
   needs next — enumerate guilds, derive the backlog. The derived
   backlog is maintained as **[launch-worklist.md](../../launch-worklist.md)**
   (economy-essential first; guilds themselves deferrable past
   launch).
2. **It teaches the axes by contrast** — public/exclusive (Muster) vs
   private/plural (Wardens) vs union (Delvers) vs public-contract
   (Landwrights) vs open-door (Victuallers, Chorus) vs examined
   (Physic, Inquiry) vs sealed (the unlisted one) — so when player
   chartering opens, the form is understood.
3. **It fixes the vanilla discipline pack's spine**: the taxonomy
   fill-out should be authored so these ~18 regions come out as
   coherent career-grain subgraphs with the right `synergizes` edges
   (each mystery tier above is a synergy claim to honor in data).

# ⭐⭐⭐ The player-institution pass (2026-09-24)

A design conversation stepping back from the roster to ask what
*gameplay* guilds are for. It does not supersede anything above; it adds
the layer the roster was standing on without naming.

**The founder's premises, taken as given:**

> - Guilds only work at scale — a two-person guild is not a guild.
> - They are **player institutions**: minted, managed, staffed and
>   constituted by players. A hall may hold an NPC guard or a basic
>   service, but NPC membership is **decor on a character sheet**, never
>   function.
> - They are the most **dynamic** part of gameplay, so the connection
>   between the membership and the people authoring the content is much
>   deeper than it is for a locality.

## ⚠ The scale truism, and what it costs

Every other system in this game works at N=1 — you can farm, fish,
forge, run a bar, hold an office, be treated for an injury, alone.
**Guilds are the first feature whose viability depends on something that
cannot be built.**

> ⭐⭐ **Guilds are LAUNCH-blocked, not BUILD-blocked.** The paymaster
> list, the mutual and the substrate questions are real but secondary;
> the binding constraint is population, and no amount of building moves
> it.

That does not argue for deferral. It changes the design question from
*"what should a guild do"* to **"what is a guild for at N=5, such that
the same thing is great at N=50?"** — and the slate's existing answer to
thinness (associate tier wide, dormant set) is *stagecraft*: it makes a
thin guild look right rather than play right.

### The axis that answers it — outward vs inward value

| | small N | why |
|---|---|---|
| **outward-facing** — the mark, the credential, the hall | ✅ works | value comes from the **world** respecting it. A mark means something with one maker, because the mark outlives the maker. A credential means something if contracts require it. |
| **inward-facing** — the mutual, standards enforcement, labour power, training depth | ❌ fails | value comes from **pooling members**. Insurance at N=3 is not insurance; it is three people who will be ruined together. |

⭐ **Build the outward functions first.** They are honest at launch scale
and they do not degrade — a mark only gets more valuable as more people
carry it. The pooling functions arrive with the population, and until
then they are correctly *absent* rather than embarrassingly thin.

## ⭐⭐⭐ What players-only buys — and it is bigger than skipping the brains

> ⚠ **Amended 2026-11-16 (the owner).** NPCs **are** guild members, staff and officers' hands:
> *"what about someone who works at the guild hall, are they just some rando?"* What survives
> from this section is narrower and stronger: **NPCs never vote, never pay dues, and never do
> anything that turns content into a guild-grinding machine.** Judgment stays with people; see
> § *The Bartenders' Guild*.

**You do not have to mechanize judgment.**

Every NPC-staffed institution must be legible to the engine: the engine
has to know what *"the guild decides X"* means, which forces every
decision into a rule, and computable versions of social judgments are
always worse than the judgment. Admission standards, the rank exam,
expulsion, what counts as a masterpiece — with NPCs all of those must
become computable.

With players the engine can **record outcomes and adjudicate nothing.** A
master says you passed; the chronicle records that a master said so.

⭐ This is not a new doctrine — it is the one the repo already runs on:
*consequence recorded, not mechanized*; the courts slate's **no judge, a
clerk**; the accountability ledger deriving blame on read.
**Guilds are where that doctrine pays off most**, because for the first
time every participant is a person who can be argued with.

Two more:

- **Absence becomes meaningful.** With NPCs, continuity has to be
  simulated. With players, a guild nobody logs into is *visibly* dying —
  honest content rather than a bug. The schism / dormancy / death
  lifecycle stops being a simulation.
- **Guilds are allowed to be unfair.** An engine-authored institution has
  to be balanced because we authored it; a player institution's
  unfairness is authored by players — the same argument the Compact
  makes about standing. **Nothing obliges us to guarantee every guild is
  worth joining.**

## ⚠⚠ …and what it costs: guilds have no floor

Every other institution has an NPC floor. The bank works, the store
works, government functions through founder-default holders. **A guild
with no members does nothing at all**, which makes the guild layer the
first part of the world that can be genuinely *absent*.

> ⚠⚠ **Nothing load-bearing may depend on a guild existing. Guilds are
> purely additive — a guild may never be the only path to anything.**

The slate already applies this instinct once, deliberately: *"the
Marshalcy is a credential + a public contract stream, **not an
institution**"* — precisely so writ execution survives a guild folding.
Generalize it. Every guild-mediated thing needs a slower, worse,
guildless route, and that is also what keeps a guild from becoming the
entry-gating cartel the historical ones died as.

## ⭐⭐⭐ The superguild problem — claims are MUSTERED, not bought

Chartering as a pure economic cost fails, and for a precise reason:

> ⚠ **Money is the one resource that pools frictionlessly.** Ten players
> merge capital instantly and at no cost. They cannot merge skill, time
> or reputation. **Any constraint denominated in money is a coordination
> puzzle, and a motivated bloc is good at coordination.**

### The target is not equality — it is anti-autarky

Inequality is fine; a power law is realistic and makes the big guilds
interesting. Five-member specialists beside a two-hundred-member
generalist is a good world. What kills the gameplay is a guild that is
**complete**:

> **Autarky — one guild covering enough of the map that its members never
> need to leave it.** Then every other institution is optional and the
> interlock dies.

So the property to engineer is that **guilds are structurally
incomplete**. That survives a power law, which "balanced" does not.

### The lever

> ⭐⭐⭐ **A charter may only claim a discipline it has a MASTER of.
> Breadth costs PEOPLE, not money.**

- **Historically exact** — a guild *is* the masters of a craft.
- **Unbuyable** — competence is Transcript-derived, per-person,
  non-transferable. It cannot be pooled, bought or faked.
- **Scale-responsive in the right direction** — a three-person guild
  claims about three disciplines; a forty-person guild claims widely. The
  feature **genuinely improves with population**, which is what a
  scale-built feature should do.
- **Honest** — the charter cannot claim what nobody in it can do.

Two modifiers shape the distribution rather than flattening it:

1. ⭐ **Weight claims by the GRAPH, not by count.** The Discipline rows
   already carry `requires` / `specializes` / `synergizes`; a hub
   (`recipe-knowledge`) is upstream of many leaves and should cost more
   than a leaf. **Derived from the taxonomy's own topology rather than
   tuned in a balance table**, so it stays calibrated as the map grows —
   and it produces the wanted shape automatically: cheap specialists at
   the leaves, expensive contested generalists at the hubs.
2. **Claims are exclusive** — one guild per discipline per region. That
   makes the map the scarce resource and guarantees incompleteness: with
   68 disciplines and any sane budget nobody covers it, so **the
   interlock stops being designed and becomes enforced by the graph.**

### ⭐ The failure mode is good content

A guild's domain becomes **alive — it can shrink.** Lose the only master
of a discipline (quit, died, defected) and the claim lapses for someone
else to take. That makes mentorship *urgent* rather than flavourful, it
gives succession a reason to exist (which is what apprenticeship was
for), and it gives schism real stakes: **a breakaway bloc takes part of
the map with it**, and the parent's charter shrinks to what it can still
muster. Enormous incentive to walk; enormous incentive to keep them.

⚠ **Open:** whether the claim budget is this one derived constraint or a
points-spend across several axes (domain breadth · rank depth · hall
size · privileges). The multi-axis version is more expressive and more
tunable; it is also a balance table owned forever. **Lean: the single
derived constraint, because it cannot drift out of calibration.**

## The launch problem — ship RUINS, not institutions

It is two problems, and conflating them is what makes it hard:

| | solved by |
|---|---|
| players will not know what a guild **is** | the mechanism + **one** worked example. Cheap. |
| players will not know what a guild **could be** | not more examples — the **edges** of the space |

⚠ **Ten authored guilds implicitly claims the space is mapped.** Three
says *these are samples*. So the day-one roster wants to be a small
intentional sample — **a median and two edges** — with the rest moved
into the dormant set. (*Which three: deferred until the economy is
built; the choice is not urgent and depends on which loops are live.*)

### ⭐⭐ The Saxonberg principle, applied

The decision is already made one level up: **Saxonberg is the most
symbolically loaded place in the world and ships deliberately
unauthored**, so each deployment's community fills it. The consistent
answer here:

> **The most symbolically important institutions ship empty too.**

Which flips the content instinct: **author the unattractive niches and
leave the prime ground empty.** An authored guild sitting on a
lucrative, well-served vocation is exactly what *prevents* players
chartering there — a fixture occupying the best opportunity. A live
paymaster with no guild is an invitation.

### The cheapest tutorial is archaeology

A **shuttered hall you can walk into and read the charter of a guild
that died** teaches everything: what a guild is, what it did, how it was
structured, that the interior is worth seeing, and **that guilds can
end.** It needs no members, no NPCs, no economy, no paymaster, and it
works perfectly at N=1.

The standing-charter mechanic already builds this. ⭐ **Invert the
ratio: mostly ruins, one living guild.** The world reads *old* on day
one (the hardest thing to fake), the form is taught by archaeology
rather than instruction, **every dormant hall is a slot a player can
claim**, and a reopening is the world event the slate already wants.

⚠ Which requires one thing to be true: **the living exemplar must also
be able to die.** If it is protected, players read all of them as
scenery.

## Packaging — three trees, three homes

Player-authored is **orthogonal** to how a thing ships: packaging is a
distribution choice, not a permissions structure. Halls are content and
shipping them with the platform would be wrong.

| tree | what is guild | changes |
|---|---|---|
| **code** — `/system/guild/src/` | the `Guild` Idea, the charter schema + its validator, the claim ledger, ranks, the `guild:` GroupProvider | once |
| **data** — template rows | **the guild itself**: a row carrying its charter, claims and ranks | per guild |
| **content** — localities, documents | the hall, the interior, the oath text, the archive | per guild |

⭐ **Minting a guild is writing a row**, so a player-minted guild is the
*same kind of object* as a shipped one rather than a lesser species —
which is the property that makes "transferred to players, or replaced
entirely by a player-minted competitor" real rather than aspirational.

**Per-guild (or per-cluster) packs**, not one `guilds` pack and not
inside the trade packs:

- A guild spans trades (the Ironwrights are forge/loom/kiln), so binding
  one to a trade pack is wrong on the first example.
- One large pack is hard to review and its contents open at different
  times.
- ⭐⭐ **The standing charter IS a pack install.** A guild that "opens
  when the mines open" is literally an install event — the dormant hall
  unshuttering is a *deployment act*, not a code change. That is what
  packs are for, and it is the strongest argument for the per-guild cut.

⭐ **The hall is real estate, not guild content.** The substrate mapping
already has it (a parcel titled to the guild's group principal); the
consequences are worth stating: **transferring a guild to players is
transferring title**, a player guild buys land and builds with the verbs
everyone else uses, and **the hall is a natural size cap** — a building
with finite room, so growth needs land, and land is scarce and
contested. No artificial member cap required.

## ⭐⭐⭐ The guild wizard

> **Founder:** *"guilds probably want a 'guild wizard' who can write
> typescript if needed… that's actual labor. real labor, not just
> bartending or one of our 'labor experiences'. it's game upkeep and
> wants someone who's gonna be here tomorrow. some guilds might not get
> any interested parties and some guilds may have competition for that
> role. we need to be able to fit all models."*

⚠ **Code-trust cannot be scoped.** There is no lesser wizard; inventing
one is wrong by shape ([access.md](../../subsystems/access.md)). So a
guild wizard is **a full platform wizard who has taken a position at a
guild** — the platform grants the capability, the guild offers a *role*,
the wizard supplies *labor*. It is a relationship, not a permission, and
it needs no new machinery:

- **The position is the employment substrate** — a seat on a roster. A
  guild that posts the opening and gets nobody, and a guild with two
  candidates who must choose, are the same mechanism. The second is
  instant politics.
- **Compensation already exists on the right axis.** Authored work routes
  through [provenance](../../subsystems/provenance.md) →
  `authoring_events` → **labor standing**. ⭐ That is the honest
  answer to *real labor, not a labor experience*: it is compensated on
  the **real** axis, not the diegetic one, whether or not the guild also
  pays a wage.

### ⭐⭐⭐ "Not every guild gets one" is the constraint that shapes the feature

It makes guilds **structurally unequal in a way that cannot be balanced
away, and should not be** — a guild that attracts technical labor can do
what one that does not cannot. That is what every open-source project,
union local and volunteer body actually looks like.

It needs exactly one bound — the no-floor invariant, one level in:

> ⚠⚠ **Nothing load-bearing WITHIN a guild may depend on custom code. A
> wizard is an AMPLIFIER, never a prerequisite.**

⭐ Which is a sharp, testable requirement on the charter schema:
**everything a guild needs to function must be expressible in data and
content alone.** If a guild needs TypeScript for ranks, an exam, a job
board, a treasury or a mark, the schema is underbuilt — and it will be
discovered when the second guild forms without a wizard and is visibly a
lesser thing. **Treat it as the acceptance test for the feature.**

### ⚠ The hazard nobody had named: code beats data

A locality's author and its audience are different people; **a guild's
members are its constituency and potentially its authors.** So:

> **The guild wizard holds power over the guild that is not in the
> charter and cannot be** — they can change what the guild *is* at a
> level below what the charter can constrain.

That is the open-source BDFL problem arriving inside a game about
institutions. The answer is the repo's standing one for code-trust —
**friction and daylight, not prohibition**
([resilience posture](../../subsystems/access.md); the `git` subsystem
and provenance both ship). A guild that can **see** what its wizard
changed can argue about it, and the argument is the mechanism. What must
not happen is pretending the charter constrains them: **write the
asymmetry down as a known political problem the members manage.**

⭐ And *"our wizard went rogue"* is a story only this game can tell.

## Growth has three forms, and they are a ladder

| form | where | politics |
|---|---|---|
| **wing** | inside one hall | corpo flavour, sponsorship, prestige competition *(already designed above)* |
| **chapter** | another hall, same charter | geographic autonomy — union locals, masonic lodges. ~~Dave's Bar is already called a chapter of the Victuallers~~ (⛔ 2026-12-26) |
| **schism** | its own charter | rivalry — ⭐ and under the claim rule **it takes part of the map with it** |

⭐ **Chapters are growth-without-swelling**: a guild expands by founding
halls rather than cramming one, each chapter can hold its own wizard and
character, and a chapter that grows apart is the natural precursor to a
schism. That makes splitting a **runway** rather than a single traumatic
event — *member → chapter → schism → rival institution*. (Open question
1 leans *no chapters at v1*; this pass is the argument for revisiting
that, because chapters are also the answer to the hall's size cap.)

## ⭐⭐ Ground zero — why guilds are the political on-ramp

> **Founder:** *"you can play the game and ignore the compact or how
> terminus is run or any of that, but if you want to get good at your job
> and just be a regular old consumer, you probably want to interact with
> the guild system. it's really ground zero for the human-as-player
> experience."*

This holds, and the reason is the **engagement profile** — genuinely
different from every other institution in the design:

| | profile |
|---|---|
| the Compact, the courts, the offices | engaged when something goes **wrong**, or when you are ambitious — **episodic, high-stakes, optional** |
| a guild | engaged to do the ordinary thing **well** — **high-frequency, low-stakes, tied to what you were already doing** |

Nobody joins a guild as a political act. They join to get better at what
they already do — and then find themselves arguing about whether to
admit someone.

> ⭐⭐⭐ **Guild politics is politics at a scale where the stakes are
> real and the blast radius is small. The guild layer is where the
> platform MANUFACTURES THE CITIZENS the rest of the polity needs.**

### The consequence — reuse the Office substrate, do not parallel it

> **Guild governance rides the shipped
> [Office substrate](../../subsystems/governance.md), not a bespoke
> one.**

Not because it is cheaper (though it is) but because it is
**pedagogically load-bearing**: a player who has been a guild secretary
has already used the exact machinery the Compact runs on, so *"I run my
guild's job board"* → *"I hold a seat in Terminus"* is a change of
**scale**, not of system. ⚠ A bespoke guild-governance mechanism would
be a tutorial for a game nobody plays afterwards.

### And it answers the purse question

**Yes — guilds hold money.** An institution with officers, a hall, a
wizard's stipend and a mutual is a political entity with budgets and
factions. That the [courts slate](./courts-slate.md) picked
**embezzlement as case #1** stops being a coincidence and starts being
the design.

## Open questions

1. **Chapters at v1?** (lean: no — earned pressure valve before schism.)
2. **Public-charter revocation as an Office power?** (lean: yes.)
3. **Force** (resolved by deconstruction, residual detail): no
   standing military — the Marshalcy credential + writ-contracts +
   the calls mechanism (posse comitatus in the original sense), with
   the Warding Order homing the service fantasy in alignment.
   *Residual*: is the marshal's credential issued by an Office
   directly, or by the courts?
4. **Unlisted guilds**: genuinely hidden from the roster? (lean: yes —
   the roster itself is a mystery tier; the launch roster files one
   under seal.)
5. **Does rank render on the presence line** ("Journeyman of the
   Ironwrights")? Potent, but crowds the line — presentation call.
6. **The first-hour fantasy**: which single guild a new player should
   *smell* first. Candidates: the Wardens (the newbie-wilds curriculum
   already is their syllabus) or the Victuallers (the bar is the
   integration vertical). Lean: Wardens by scent, Victuallers by
   employment.
7. **One Order or two** — do the warding and contemplative faces share
   a single religious institution? Decide when the alignment layer
   lands.
8. **The Ironwrights' name** — the audited region is making across
   materials (forge/loom/kiln); keep the iron-flavored name as the
   institution's historical identity, or rename material-neutral?

## Cross-references

[advancement-slate](./advancement-slate.md) (the focus mechanic + the
superseded § Guilds) · [advancement.md](../../subsystems/advancement.md)
(Catalog / Transcript / Competence, the estimator's difficulty math) ·
[affiliation-slate](./affiliation-slate.md) (axes; house /
religion siblings) · [corpos-slate](./corpos-slate.md) (sponsorship,
labor/capital) · [party.md](../../subsystems/party.md) (the
Idea-backed-by-Document shape; form/join/earn) ·
[contract.md](../../subsystems/contract.md) (boards, claim gates) ·
[employment.md](../../subsystems/employment.md) (Business; house-wizard
employment) · [governance.md](../../subsystems/governance.md) (charter
authority; the wall) · [access.md](../../subsystems/access.md)
(wizard-as-clearance) · [chronicle.md](../../subsystems/chronicle.md) /
[accountability.md](../../subsystems/accountability.md) (exams, oaths) ·
[parcel.md](../../subsystems/parcel.md) /
[credential.md](../../subsystems/credential.md) (halls, keys,
credentials) · [renown.md](../../subsystems/renown.md) (credential
value) · [attendant.md](../../subsystems/attendant.md) (congestion made
felt).

## ⭐ Recorded 2026-10-19 — the galley cook, a vocation at an intersection

From the ships session (not yet drilled). *"The galley cook is the perfect case
for guilds, which is how we encapsulate these kinds of combinatorial effects
between trades and vocations."* By the formation rule (*vocation = discipline ×
livelihood*), the ship's cook is **cooking's disciplines (plus preserving —
curing, drying, salting) × the sea's livelihood** (a crew berth under articles):
not a new discipline, a **combination a guild can recognise**. Two institutions
have a claim — the **mariners'** (who rate *ship's cook* on the articles) and the
**cooks'** (who know the cookery) — and this slate's answer to overlap is
**wings inside one institution, never forks**: a sea wing of the cooks' guild,
or a cookery rating within the mariners', the claim rule deciding who may
certify. ⭐ Content fact: in the Royal Navy the cook's warrant often went to a
seaman **disabled in service**, as a pension. See
[ships-and-harbors-slate](../trades/ships-and-harbors-slate.md) § 15 and
[wellbeing-slate](../engine/wellbeing-slate.md) § 8.

## ⭐⭐⭐ Designed 2026-10-19 — the MAP ROOM, the first concrete guild feature

*"Maybe the first real feature we've added to guilds, and I think it's a good
one."* Out of the mariners' guild (ships-and-harbors § 16). It makes the
slate's first fantasy — **a door into a hidden world** — literal, and it is a
feature of the **guild model**, not of one guild (*"a foresters' guild or
something wants to map the woods"*).

What ships ([location-graph.md](../../subsystems/location-graph.md)): a
player's map is append-only **claims** in six channels (`walked` · `seen` ·
`searched` · `published` · `charted` · `told`); `ChartedMixin` is *a source
whose knowledge is claims* — reading a `Chart` writes `charted` claims, a paid
`Pilot` writes `told` claims signed `toldBy`; the evidence firewall keeps the
true index from every map. A shipped chart is authored once and never
changes. **The map room is a chart its readers keep feeding.**

- **Contributing** — at the guild's map room a member contributes what their
  own map holds **within the guild's domain**; it is copied into the guild's
  map document **dated and signed by the contributor**, appended, never merged.
- ⭐ **Honest by construction** — a contribution can only copy claims the
  contributor's map already holds, and only the engine writes those (walked,
  seen, searched, measured). **Nobody can forge a channel or invent a coast**;
  a guild map can be stale or incomplete, never fabricated. Lies stay in
  `told`, signed.
- **Reading** — a member reads the room and the shipped `ChartedMixin` writes
  **`charted`** claims into their map, attributed to the guild's chart — the
  existing mechanism with a growing source; whose survey a line came from, and
  how old, stays visible.
- ⭐ **Why the guild's map beats the library's** (a public map room at the
  university or records office, the same mechanism open to all):
  **practitioners feed it** (mariners at sea, foresters in the deep wood,
  miners down the workings — where outsiders never go); **it is curated** (a
  **cartographer's seat**, a master, drops the stale and flags contradictions —
  a trusted judgement); **it is restricted** (members read it — *the map is the
  mystery*).
- ⭐ **The domain is the charter's region** — the mariners' channels, bars,
  soundings, currents and wrecks (band claims, depth readings); the foresters'
  woods; the delvers' workings and damps; the wardens' wilds and dens.
- **Contribution is a teaching deed** — a contribution another member reads and
  uses mints for its contributor (*teaching deeds only mint when done for
  others*), a road to mastery.
- ⭐ **Printing the chart** — a guild may sell a `Chart` Thing whose claims are a
  dated snapshot of its map: revenue, and a lens 4 choice — **Portugal kept its
  sea charts a state secret** (the *padrão real*); later admiralties published
  for safety.

## Recorded 2026-10-19 — two charters by default, and an organizing principle (OPEN)

- **Two is the default stance** (*"with guilds I feel like two is better than
  one most of the time"*) — the mariners' guild and the watermen
  ([ships-and-harbors-slate](../trades/ships-and-harbors-slate.md) § 17): one living,
  one shipped as a ruin.
- ⚠ **OPEN — an organizing principle**: *"it may become necessary to apply an
  organization principle around them instead of just a big bag of different
  guilds with no relationship to each other."* Candidates:

| principle | what organizes them | precedent |
|---|---|---|
| ⭐ **the supply chain** (the lean) | each guild sits at a position — **extract** (delvers, foresters), **transform** (smiths, ceramics, victuallers), **move** (watermen, carriers, mariners), **serve** (physic, the Chorus, landwrights) | `vocations.md` already organizes the vocations register by chain position |
| the discipline map | each guild a region of the catalogue; neighbours by shared disciplines | the claim rule |
| the paymaster | market · polity paper · patronage | the audit test (*who pays?*) |
| precedence and federation | ranked or grouped by the polity — London's **Great Twelve** livery companies; a **trades council** | a governance choice — the polity's, never the engine's |

  The lean: **the supply chain as the primary order**, **precedence and
  federation left to each polity**. To decide when the slate fills out.

## ⭐⭐⭐ Designed 2026-11-16 — the Bartenders' Guild, from Dave's Bar

Talked through with the owner while designing the bar's trust ladder
([bar-audition-slate § 14](../world/bar-audition-slate.md)) and the university's credential
([classroom-and-credential-slate](./classroom-and-credential-slate.md)). The owner: *"I actually
wanna use this conversation to drive some of the decisions behind guilds … let's just focus on the
bartending guild. First of all, is that even the right framing?"*

### Framing — a Bartenders' Guild that keeps the canon **[LEAN — lens 1 chose it]**

- **Real history keeps food and drink trades apart.** London's livery companies (Livery company,
  Q1139056) chartered the Vintners (Q8037091), Brewers (Q8037005), Distillers (Q8037022), Innholders
  (Q8037052) and Cooks (Q8037018) as separate companies.
- **Modern bartenders organize as bartenders.** The International Bartenders Association
  (Q1430305, founded 1951) represents bartenders, and **it keeps the official cocktail list** the
  bar's recipes anchor to. So a real bartenders' association already **keeps the canon**. Ours
  does too: the bartender's guide behind Dave's bar is the guild's book
  ([bar-audition § 7](../world/bar-audition-slate.md)). Who decides what a Negroni *is* is an
  institution, and that is a true thing to teach.
- **The Victuallers** become at most a **federation** of the food and drink guilds, the way the IBA
  federates national associations. That fits § *two charters by default* and the supply-chain
  organizing principle's *transform* tier.

### NPCs in a guild — identity and service, never weight **[DECIDED — the owner]**

*"NPCs don't vote, pay dues, or do anything that would turn content into guild grinding
machines."* And on strikes: *"NPCs can go on strike if there's appetite for that kind of content."*

| role | what it is | substrate | at the bar |
|---|---|---|---|
| **member** | sworn, a rank, wears the mark | the roll (unbuilt) | Mara as a master; Remy and Sloane as journeymen |
| **officer** | runs the guild: warden, clerk, examiner | the **Office substrate** ([governance.md](../../subsystems/governance.md)) | players hold the seats that decide |
| **employee** | works at the hall, paid by the guild | **employment**, with the guild as the business | the **steward** at the hall desk (keeps the roll, takes dues, **verifies a mark** when an employer asks, as the registrar verifies a degree); the board clerk; the archivist who keeps the canon book |

- **No vote, no dues, no lever.** An authored roll of NPC masters can never outvote players, and
  NPC wages never flow into a guild purse.
- **NPCs keep identity and service:** they wear the mark, staff the hall, keep the canon, and
  recognize fellow members (the slate's *two members who've never met owe each other something*,
  plausibly riding the regard baseline). ⚠ **Unbuilt:** no NPC brain consults guild membership
  today. Without that, NPC members are scenery wearing a badge.
- **Strikes are content.** An authored strike is fine as a story. A strike only *bites* through
  players, and a strike whose terms move money is a lever (§ *Authors' conflict of interest*).
- ⚠ **Open (for the owner): can an NPC confer rank?** An NPC examiner applying authored criteria
  to real evidence (drinks at a grade, judged against the canon) is not grindable, because the
  estimator discounts easy checks. But conferring standing sits close to the line. The
  alternative is that an NPC *administers* the exam and a player master signs the rank.

### Masters and workers — governance policy manifest as content **[DECIDED — the owner]**

*"There's room for both to exist, and this is actually governance policy manifest as content. Any
individual guild balances representation and the needs of the masters vs workers, and some guilds
can be either in balance or very out of balance, either represented as authored content or the
internal politics of the guild itself."*

- **Real history:** medieval craft guilds were largely associations of **master-proprietors**
  (the masters owned the shops) controlling entry to the trade; journeymen's brotherhoods
  (Wandering journeyman, Q1895245) and later unions were the labor side. Economic historians still
  argue whether guilds served members (rent-seeking cartels) or the public (quality, training).
  Occupational licensing today is the same argument.
- **The balance is charter content:** who may vote, who may hold office, how ranks weigh. An
  authored imbalance is a **written rule**, never an NPC voting bloc, so a players' workers'
  faction can campaign to amend it. Internal politics is real from day one.
- **Dave** is a proprietor. Whether he belongs depends on the guild's charter: a masters' guild
  seats him, a workers' guild bargains with him.

### The mark against the degree

- **The university's credential is a permanent fact about the past:** completed the course, on
  this date ([classroom-and-credential § 4](./classroom-and-credential-slate.md)).
- **The guild's mark is a living, peer-maintained standing that can be revoked:** membership lapses
  on a breached oath, and the steward verifies it against the roll, live.
- The university attests that you **learned**; the guild attests that practitioners **still vouch
  for you**. An employer reading either learns something different. In assessment-slate terms the
  university is the *institution* issuer and the guild the *standards body*, which can sit the
  practical at its hall.

### Two axes: the house ladder and guild rank

- **The house ladder** is one employer's trust in you: Dave's barback, bartender, cover, keeper.
- **Guild rank** is the trade's portable, peer-held standing.
- They can disagree: a guild master who never got Dave's keys, a barback holding rank earned at
  another bar. That disagreement is content.
- **What only the guild provides:**
  - portable recognition (it means something at a bar that has never seen you pour);
  - a clearinghouse for work outside a house (private events as gigs on its board, vouched and
    arbitrated for a cut);
  - norms among workers (who writes the tip-out rule: the house, the guild, or a negotiation);
  - mysteries kept in knowledge (the canon's house specs).

### What is missing to get there

| piece | state |
|---|---|
| guild as an organization with a purse, staff and positions | ✅ business/organization + employment + banking |
| officers | ✅ the Office substrate |
| the roll and ranks | unbuilt (the `guild:` group provider) |
| NPC membership, with no vote, dues or lever | unbuilt |
| NPCs acting on membership (recognition, deference, an authored strike) | unbuilt; no brain reads guild state |
| the mark: a living, revocable credential verified against the roll | unbuilt (a credential kind whose validity is read live) |
| the hall: a guild-titled parcel with steward, board and archive | parcels ✅; the hall is content |
| the board with claim gates | contracts ✅; claim gates unbuilt |
| the canon book, consulted while building | paper ✅; recipes-slate O3 unbuilt |
| calls (your kind summoned) | unbuilt; for bartenders perhaps events, or a bar fight (the bar-fight build exists) |
| exams and rank conferral | the assessment slate's examiner model, unbuilt |
| a founding purse | undecided (like the university's endowment) |

### Lens pass — the guild design

1. **Pedagogy:** members exercise the bartending subtree; officers exercise the Office machinery
   the Compact runs on. A masters-to-workers spectrum lets players *live* the guild economics
   argument. ⚠ Restriction must be able to bite for that lesson to be derivable: Dave's open
   barback door and the NPC staff floor cap a cartel, so the cartel lesson lives where a polity's
   licensure law (tier C) makes a mark required. Lens 1 chose the Bartenders' Guild and the
   canon-keeping.
2. **Expression:** the charter is content (representation, ranks, dues, oath, canon, calls,
   secret or published canon). NPC members let an author ship a *living* guild. Lens 2 chose NPC
   membership. Constant: the mark verified live against the roll. Variable: the charter.
3. **3a Immersion:** NPC members must act like members, or they are scenery (unbuilt). **3b
   Participation:** factions taking over a masters' guild, players displacing NPC-held seats,
   breakaway guilds, licensure law. A strike bites only through players.
4. **Values:** join or not; which guild; secret or published canon; vouch; expel; where a guild
   sits between masters and workers, which is lens 4 manifest as content. Standing is conferred
   by peers; **no public guild score**.
5. **Continuity:** guilds outlive their trades. Many London livery companies survive as social
   and charitable bodies long after their crafts stopped mattering commercially, so the obsolete
   half is held by the institution itself.
6. **Economy:** produces trust, standards, matched labor and arbitration; consumes dues, the hall,
   the steward's wage and examiners' time; paid by player dues, the board's cut and corpo-endowed
   wings. ⚠ It needs a founding purse, or an authored guild starts out dying.
7. **Governance:**

   | decision | criterion | appeal | tier |
   |---|---|---|---|
   | admission | the charter's (band, sponsor, exam) | another guild; the guildless route | the guild's |
   | rank exam | examined by a master | another examiner, a retake | the guild's |
   | mark revoked | oath breach, derivable from the accountability ledger | ⚠ unnamed: an internal hearing or the courts | the guild's, with recovery required |
   | representation | the charter's balance | internal politics, amendment, a breakaway guild | the guild's |
   | licensure (a mark required to work) | polity law | the polity | C |

   **Invariant, tested and holding:** the **engine** never makes a guild the only path; a
   **polity** may, by licensure.

## ⭐⭐⭐ Authors' conflict of interest — a lever is governance, never worldcrafting **[DECIDED principle — the owner; codification LEAN]**

*"What I don't want is people authoring content just to juice up their favorite guild. Players
doing this in their ordinary consumption of content is fine, but content authors doing this to put
their thumb on the scales economically is not really what labor is supposed to be doing. … If
things need some kind of economic rebalancing, that market-external imposition should be done as
governance, not just by worldcrafting."*

Reaches well past guilds; recorded here because guilds raised it.

**Why:** worldcrafting is a **market-external imposition**. An author decides what NPCs demand,
what things cost on NPC businesses, what work pays and how big a faucet is, and the market treats
all of it as given. A player buying a round at a guildmate's bar is participating in the market.
An author writing an NPC who drinks forty negronis a night at their guild's bar is legislating
without a vote. With a stake in who benefits, it is self-dealing. In measurement.md's terms (*the
engine measures · the subject values · the polity imposes*), tilting the economy is imposing, and
imposing is the polity's.

### The test

> **Expression** changes what the world is *like*. **A lever** changes *who gets paid, how much,
> or who holds power.* A lever is fine when its author has no stake in who it benefits; when they
> do, it goes through governance.

- ⭐ **A value set by a participant inside the market is not a lever (lens 2 refined this).** A
  player who owns a bar and sets its menu competes, and patrons can walk. A lever is a value
  **written into the world** that the market must take as given: NPC demand, a faucet's size, an
  authored wage floor or price on an NPC business, a standing grant, an institution's charter
  weights. Dave's prices are a lever because no participant sets them; content does.
- **Expression is free and costs nothing.** Most changes touch no levers and meet no friction.
- **An authored strike** is expression; if its terms move money, that outcome is a lever.

### Codification, on machinery that mostly exists

1. **The engine measures.** Who authored every row is already recorded (provenance's authoring
   ledger). Missing: the author's **stakes at the time** (memberships, offices, businesses owned),
   and a **census of lever fields**, using the lint family's census-then-ratchet pattern.
   ⭐ **The census starts at the conservation chokepoint: every faucet is a lever by
   construction** (lens 6). An authored NPC that buys drinks is a money faucet, which is monetary
   policy by worldcrafting. Then rates (wages, prices on NPC businesses), standing grants and
   charter weights. Lens 1 chose a **field census** over outcome detection, so an author knows
   **before writing** whether a change is a lever; flows are measured afterward as a check.
2. **It is shown.** Content merges through GitLab review. A merge that changes a lever, by an
   author with a stake in its beneficiary, is flagged in the MR. **The transparency floor:
   invariant.** Nothing is forbidden at this layer.
3. **The polity imposes.** A conflicted lever change needs approval from someone **without a
   stake** (the cooperative slate's (identity, matter) recusal; the draft constitution's
   *recusal-gated*), or it goes through governance as a visible, amendable instrument: a subsidy,
   bounty or appropriation (the cooperative slate's reserve toolkit). **The recusal policy: tier
   C.** The expression/lever principle itself: grain.

### It binds the founder first

The owner authored Dave's wage rate and the bar's prices. Today those are Tier B levers, honestly
bound by code, publication and exit (Art. XI). By this rule, once a polity exists, **those levers
move to governance**. ⭐ **The lever census is the 1.0 handover inventory** (lens 5): the concrete
list of knobs that pass from the founder to the polity.

### Lens pass — the conflict-of-interest rule

1. **Pedagogy:** conflict of interest, self-dealing, recusal, regulatory capture, and **incidence**
   (who actually benefits: an authored NPC thirst at one bar is a subsidy to whoever works there,
   derivable from supply and demand). Lens 1 chose the field census.
2. **Expression:** in-market acts are not levers; expression stays free. Lens 2 drew that line.
3. **3a Immersion:** interventions become visible institutions in the fiction (a bounty, a city
   contract) instead of an unexplained thirst. **3b Participation:** the polity gains a real power.
   ⚠ **Majorities can self-deal:** the conflict moves to where it is visible and contestable; it
   does not vanish. (Identity, matter) recusal has to reach voters as well as authors.
4. **Values:** whether an intervention is justified, and what counts as a stake. ⛔ **No conflict
   score on a person:** a flag on a change, never a running number.
5. **Continuity:** levers exist in every epoch (the lamp-oil street lighting's civic bill is one).
   The census doubles as the 1.0 handover inventory.
6. **Economy:** every faucet is a lever. It consumes reviewers' time, so the common case must cost
   nothing; reviewing could earn labor standing. It makes hidden costs explicit: a subsidy is paid
   from a visible treasury, and an authored thirst was paid from nowhere anyone could see.
7. **Governance:** the flag judges an author. Criterion: a written definition of *stake* plus the
   census (⚠ an unwritten definition would be this lens's failure case). Appeal: a non-conflicted
   approver, or governance. Tier C for the recusal policy. A false positive costs a flag, not a
   ban.

### Open

1. **The lever census** — which fields, and the edge cases (is an NPC's *taste* for negronis a
   lever, if it generates demand?).
2. **What a stake is** — membership only, or also offices, businesses owned, places worked.
3. **Who approves a conflicted change before a polity exists** — today the founder (Art. XI).
4. **Majority self-dealing** — recusal for voters.
5. **NPC examiners conferring rank** (§ *NPCs in a guild*).
6. **The mark's revocation appeal**, and **a guild's founding purse**.

## ⭐⭐⭐ Designed 2026-11-18 — the guild as an institution, and the university that feeds it

Talked through with the owner after the governance design
([separation-of-powers-slate](./separation-of-powers-slate.md)), out of his framing: *"guilds are
the interesting one because they're basically just there for the players to make whatever they want
out of them, however they think they should be organizing. Most of our notes predict guilds organize
around certain economic indicators, but who's to really say. Because what makes the guild is the
institutional controls we offer the players, and that's what this whole conversation has been about,
just at a different level."*

### A guild is a committee with grants

The *ground zero* section already says guild governance rides the Office substrate so a guild
secretary has used the Compact's machinery. The governance design makes it literal: **a guild is a
committee with grants** (separation-of-powers § 7l), and its holdings are paths.

| primitive | at guild scale |
|---|---|
| committee and grants | the guild — its hall (a parcel), its board, its channel, its treasury, **its charter as a law subtree** at its own path |
| sovereignty of an extent | all three branches over what it holds; its own constitution — masters and workers is charter content (§ *The Bartenders' Guild*) |
| `bill` and the continuous floor | members amend their charter with the same machinery, scoped to the guild's path; ⭐ **the counting rule is a typed clause in the charter** (one member one vote, masters only, by rank) — the conviction engine reads another weight; the three chambers are the *Compact's* rule |
| the closed toolkit | the charter grants its officers their tools — admit, examine, confer rank, expel, post to the board, spend, issue hall keys |
| the court | a guild tribunal — *private courts are their own fiction* — with appeal to the Compact |
| local jurisdiction | its hall and channel are its jurisdiction; it staffs its own moderators ([moderation-slate](./moderation-slate.md) §§ 23–24) |
| the record | every act chained, privately visible ([record-integrity-slate](../platform/record-integrity-slate.md)) |
| the bounty board | the guild board is the same `job` board |

### ⭐⭐⭐ The generic institution, and what makes it a guild **[DECIDED — lenses 1, 2]**

Players may found **any institution** with the generic toolkit — a club, a church, a mutual aid
society, a union, a newspaper, a company. **What makes one a guild is holding the guild-specific
grants**: a claim on a region of the Discipline map (the master rule), the chartered training budget,
issuing credentials as an examiner, and the interior (the keyway tiers). So **the vocation theory —
discipline × livelihood — becomes the definition of one kind of grant, never a prediction of how
players will organize**; players who organize around something else found another kind of institution
with the same toolkit. **A club is an institution that claims nothing.** One system learned at every
scale is what makes a guild teach the Compact (lens 1).

⚠ **For the plan:** this slate's `Guild` Idea and `guild:` GroupProvider may largely collapse into the
committee machinery — an engineering reconciliation for the build.

### Two things genuinely new

**Jurisdiction by membership, not territory** **[DECIDED in shape]**. Everything else is territorial;
a guild also holds jurisdiction **over its members, by consent** — joining is accepting the oath. A
smith in Terminus is under Terminus's law where she stands and under her charter for what she does in
the guild's name. ⭐ **A guild's sanctions reach only membership and its own holdings** **[DECIDED —
lens 7]** — expel, demote, revoke its credential, bar from its hall; never a member's body or property
outside its holdings. That settles the conflict of laws: **for acts in Terminus, Terminus's law governs
the act; the guild answers only by membership.** **Exit is always available** — Tier A, a manifesto
floor; leaving ends the jurisdiction except for what was done while a member.

**Fair procedure — a middle tier** **[DECIDED — lenses 1, 7]**. A guild is private, so it gets
deference; but one that controls access to a livelihood holds power over people's work. Real law has
the doctrine: *Pinsker v. Pacific Coast Society of Orthodontists* (California, 1969) — a private
association controlling access to a profession owes **fair procedure** before excluding someone.

| holder | owes |
|---|---|
| ordinary private (a club, your parcel) | nothing — the right to exclude |
| ⭐ **power over a livelihood** | **fair procedure**: notice, a hearing, and an appeal to the Compact on whether the *procedure* was fair, never the merits |
| public | full due process |

⭐ **Who owes it is computed, not judged** (lens 1): an institution owes fair procedure when **a seat
somewhere requires its credential or membership, or it holds an exclusive discipline claim** — facts the
engine already knows. Corpos, which employ people, meet this tier too.

### The rest of the lens pass

- **Expression** — players found anything with no code; the charter chooses the counting rule, the
  officers' tools and the court.
- **Immersion** — halls, oaths, marks and tribunals stay in the fiction; the wish fulfillment
  (mysteries, calls, recognition) survives, because the interior is among the guild-specific grants.
- **Participation** — churches, mutual aid, and **unions** organizing labor inside corpos (strikes are
  content). The known failure is the cartel, how historical guilds ended; the guards are open canon,
  *nothing load-bearing depends on a guild*, the master rule, and fair procedure.
- **Values** — oligarchy of masters or one member one vote is the players' question, answered in the
  charter.
- **Continuity** — a dissolved guild's open cases and records pass to its parent (moderation § 23);
  ⭐ **credentials survive the guild that issued them** **[DECIDED — lens 5]**: a dated attestation is a
  fact about the past, and the chained record still verifies it.
- **Economy** — ⭐ **founding costs follow the grants claimed, never the label** **[DECIDED — lens 6]**:
  a club claims nothing and is free; a hall costs rent, a claim costs masters. Guild rank is never
  Compact standing; no NPC pays dues.

### ⭐⭐⭐ The university feeds the guild **[DECIDED in shape — the owner]**

*"The university is sort of a feed into the guild system. Graduating and joining a guild is the natural
next step."*

| | university | guild |
|---|---|---|
| teaches | **laws** — why things work (the [tech tree](./tech-tree-slate.md)'s nodes) | **practice** — how to do the work (Disciplines) |
| proves it by | examination | witnessed deeds and rank exams |
| gives | credentials: dated attestations of understanding | rank, recognition, the interior, a livelihood |
| answers | *do you understand cooling?* | *can you keep a cellar?* |

History agrees: *universitas* meant a guild — medieval universities were guilds of masters and
scholars — and the professions keep the two stages (medicine's residency, law's bar, engineering's
supervised years before the license).

**The pipeline:**

1. **Enroll and study** a field's laws; earn credentials.
2. ⭐ **Graduate.** A **degree is a named bundle of credentials** — a program (*natural philosophy,
   metallurgy concentration*) — a presentation like any credential.
3. ⭐ **Enter a guild higher up.** The charter's entry floor may read a degree as the floor for
   **journeyman**: the graduate skips apprenticeship's theory years and still practices. Without one, you
   start as an apprentice and learn the theory in the guild, slower. Both roads stay open (*the course is
   never the only path*).
4. **Practice and rise** — witnessed deeds, rank exams, mastery.
5. **Masters close the loop:** they **teach back** (applied courses, labs — the teaching duty at senior
   rank), and ⭐ **they author**: masters are the tech tree's **peer sign-off road** for authoring in
   their region (tech-tree § 8). A master who also holds the university's credential understands *and*
   does — the full author.

**Recruiting** happens on campus as a career fair — the guilds come to the students. Not a venue, so the
campus still hosts no trade venue.

### Where the frontier moves

Research belongs to a lab, a guild or a firm, and the university teaches what they found (tech-tree
§ 9). Guilds make it concrete:

- **New content in a region is made by its masters**, who hold authoring rights there — new recipes,
  designs and processes in metallurgy come out of the smiths. The authors' conflict-of-interest rule
  (§ *Authors' conflict of interest*) still binds: changing what the guild *gets* is governance, never
  worldcrafting.
- **New to taught:** a master authors it → it enters the world → if it carries a new rule, the
  legislature codifies it → the university teaches it. **The guild is the frontier; the university is
  the canon.**
- ⚠ **Mysteries are spoilers, not secrets.** The code and the content are public; a guild's mystery is
  hidden by default, one click away, never prevented (*paths are spoilers*). So a guild's real assets
  are what no page copies — the teaching, practice under a master's eye, recognition, the livelihood.
  Real guilds lasted on apprenticeship far more than on secrets.

### Open

1. **Schism under the committee model** — a breakaway bloc forms its own committee and takes the claims
   its masters hold; does the parent's charter get any say?
2. **The `Guild` Idea against the committee machinery** — the plan's reconciliation.
3. **A degree's meaning** — set by each guild's entry floor, or the same to every guild?
4. **Masters and authoring** — does a master need the university's credential too, or does mastery alone
   grant authoring rights in the region?
5. **Mysteries as spoilers** — acceptable, or does a guild need something genuinely private?

## ⭐⭐⭐ Ruled 2026-11-30 — private guilds, checked by competition, not procedure **[DECIDED — the owner]**

Raised designing hiring (hiring, MR !766 — [employment.md](../../subsystems/employment.md); the Moderators' Guild as a
hiring hall). The owner: *"I want guilds to be totally private and able to make their own rules about how they're run.
but I also want it to be very easy to start a competing guild if you can convince people to actually support it … someday
there could be two mod guilds and each of the different top-level moderators have to decide which they hire from if
any."*

- **Supersedes § *Fair procedure — a middle tier*** above: a guild owes outsiders **no procedure** (no notice, hearing or
  appeal is imposed on its admissions or expulsions), even when seats require its membership. Its own charter may adopt
  any procedure it likes.
- **The check is competition:** founding a rival guild must be easy (founding costs follow the grants claimed, never the
  label — unchanged), and **each employer chooses which guild it hires from, or none** — a seat's `requires` names a
  guild, the employer's own row, changeable at will. A guild's power over a livelihood is only as strong as employers'
  continued choice of it.
- ⭐⭐ **Amended 2026-12-26 → [executive-slate](./executive-slate.md) Part 10:** the **guild is the craft** (one per
  demand) and the **chapter is the organization** (many, competing). *Two rival guilds* reads *two rival chapters*;
  *no chapters at v1* and § *two charters by default* yield to it; a guild that turns chapters away may have rivals. A
  jury reviews a charter as it reviews code; the Clerk only files it. Private self-rule and the employer's choice stand.
- **Nothing in the engine names "the" guild for anything** — no setting, no special case; two moderators' guilds are two
  rows.
- Hiring's first guild (the Moderators' Guild) is an institution with a `member` seat, a roster and an ad, and no
  guild-specific grants yet — by § *The generic institution*, a club until those grants ship.

## ⭐⭐⭐ In conversation 2026-12-26 — what a guild is for, union shops, and the university **[IN PROGRESS — the owner, topic by topic]**

Follows [executive-slate](./executive-slate.md) Part 10 (the guild is the craft, a chapter the organization, the charter
picks the shape). The worked example is a second guild, a bartenders' guild, wanted with a different structure from the
Moderators'.

### Dave's Bar is not a guild **[DECIDED]**

The owner: *"let's start with Dave's Bar as the guild? Certainly not. That said, the idea of a business fronting a guild
hall or guild hall fronting a business I dont think is bad. Its just not at all what I want the bar to be."* To a guild,
Dave's Bar is an employer and nothing more. **Supersedes** *"Dave's Bar = a chapter"* wherever this slate says it (the
Victuallers' row, § *Growth has three forms*). A business fronting a hall, or a hall fronting a business, stays open to
any charter elsewhere.

### What a guild is made of **[LEAN — ours, from the owner's question]**

The owner: *"why don't university labs have bartenders labs for bartenders class? I guess because it's expensive to host
all that but I mean we don't have that problem. Our university can be the Wikipedia of universities because it's 100%
digital. So where does that put guilds?"* So the split is **not** science at the university and craft at the guild.

- **The university can teach everything, crafts included**: a lab for every trade, open to anyone, as many tries as you
  want. Its materials might not even be real, on the sandbox's pattern (nothing leaves the room). ⚠ Not surveyed: whether
  practice there could earn credit.
- **What stays scarce is other people**: their attention, their opinion, their name beside yours. **A guild is made of
  that.** An employer gives a job, a wage and its own trust; a guild gives a reputation that is good anywhere else.
- **The university is where you practice; the hall is where it counts**: real goods, in front of people who do it for a
  living.

### The hall can be narrow **[the owner]**

*"I do think like a bartenders guild hall would have a basic wet bar on premises, if for socialization if nothing else.
but it's a venue to show off your skills or train or whatever. the guild can be very narrow in its application and the
facilities it provides for."* A hall needs a room, the tools of one trade and the people who practice it, not a
curriculum. ⚠ An empty lab still works; an empty hall offers nothing.

### Union and non-union shops **[DIRECTION — the owner: "I like most of this"]**

The owner, from film: *"There's definitely an important aspect of the industry for non-union shoots. Its how a lot of new
talent gets in."*

- **Being union belongs to the shop.** A house signs with a chapter or does not. A union house hires members, pays the
  guild's scale and follows its rules, and the guild vouches for whoever shows up. A non-union house hires anyone and
  pays what it likes.
- **Three doors into a guild, none the only one:** a degree, entering partway up · hours worked at non-union houses · a
  union house taking a chance on you (film's Taft-Hartley).
- **University → guild → labor market is the smoothest road, never the only one.** The owner: *"I'd prefer if the
  university feeds the guilds feeds the labor market but I also dont want to lock anyone in to anything."* A guild may
  withhold its name, never the learning (the standing invariant: it never gates learning).
- **Whether members may work non-union jobs** is each charter's.
- **Each of the bar's staff may or may not be union**, decided as each is drafted, not carried by Tolla alone. The
  owner: *"this tension is all good content for the bar."* **[LEAN]** Dave's is a non-union shop.

### Open

1. **What brings people to the hall on an ordinary night?**
2. With one bar in the game, a reputation good elsewhere has nowhere to go. Does a bartenders' guild at alpha exist only
   through the people who belong to it?
3. The bartenders' guild's own structure, and whether its craft is the rail alone (bartending and mixology).
4. ⭐⭐ **Three parties may train you: the university, the guild and the worksite** (Dave trains his own staff:
   [daves-bar-slate](../world/daves-bar-slate.md) § 14). The owner: *"I think that's fine but it does present a choice to
   the player that I'm not sure they can reason through right now … I think we need to work out who's doing what and how
   they do it … if we're going to design one we need to design them all."* The university and the guild have no staff
   designed yet. **Parked 2026-12-27.**

**Parked from the same conversation:** a small stub for Eternal University, wanted at alpha or soon after, as its own
place (⛔ not on Market Street) · Stew's kitchen as a possible sublet · the runner's job against freight and transit ·
one or two invented religions, then religion's relation to culture · where the zorkmids go.
