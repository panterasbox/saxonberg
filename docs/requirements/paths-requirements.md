# Paths — requirements

**Kind:** refactor/sweep (with feature surface)
**Leads from:** kernel. First consumers, in this build, by wave: every player's home (W0); the arcana pack's wand
descriptors and the Studio's catalogue (W1); the Moderators' Guild's ad (W2); the guild's roll, a player's own group,
and every pack that requires a group today (W3); the app store, the formations and the trade packs' Disciplines (W4);
the five corpo packs' marks (W5); a guild office and the Compact's three Speakers (W6); the Compact's court, the
floor's bills and the show's polls (W7); a members-only job board in the guild's members' room (W8); one local legal
parameter on Market Street (W9); the guild's handbook in the wiki (W10); the locality tree (W11), kept by the Surveyor General.

**Scope estimate:** twelve waves (W0–W11) in three stages; a blocking drive of 40 steps; packs touched — platform,
compact-law, saxonberg, eternal-city, arcana, the five corpo packs, test-fixtures, and every pack that requires a group
or ships an app listing, a formation or an archetype; ⚠ shared mechanisms change (group references, vote numbering,
office holding, the settings read, page naming), so the plan owes a consumer census of each.

**Stages.** W0–W5 can start now. W6–W9 wait for **the standing build** (build-4, `build/standing`) to merge, because it
rewrites offices, contracts and settings. W10–W11 wait for **the species build** (build-1, `build/species`), because it
touches the wiki.

Over the last months most new systems were built path-addressed: bodies, bills, laws, subjects, maps, scripts. A
thing at a path gets the toolkit the trees already carry, without new work. **The pen**: whoever holds title over a
path decides who may write there. **Finding it**: through a place, or by its path. **The CMS**: anyone can browse it
and an author can edit it. **Packs**: it ships as a row or a document. **Subscriptions**: a live view by path.
**Moderation by reach**, read from the owner's extent. **Inheritance down the tree**. **The law**: a clause that says
who may do what at a path can be enforced, because the path says who that is. The older systems were each built with a
key of their own: a global number, a global name, a stored owner field. The path audit (2026-12-12) looked at every
stored thing and sorted it into *should be a path* or *correctly keyed*. This build carries out every candidate the
audit marked *should be a path* that is not built yet, in one cycle. It does this now because a path is a key that
long-lived records point at, and the owner has ruled that **every key-moving change lands before the public push**.
After the push, every such change is a migration of players' data.

Seeding slates: [api-normalization-slate](../slates/tech-debt/api-normalization-slate.md) § *The path audit* (with
*Office holders by path* and *The small ones*) · [groups-by-path-slate](../slates/platform/groups-by-path-slate.md) ·
[courts-slate](../slates/society/courts-slate.md) § *Courts by path* ·
[forums-full-slate](../slates/platform/forums-full-slate.md) § 6–7 ·
[wiki-slate](../slates/platform/wiki-slate.md) § *The wiki by path* ·
[legal-code-slate](../slates/society/legal-code-slate.md) § *Settings by path* ·
[prison-slate](../slates/society/prison-slate.md) § 3 ·
[go-live-slate](../slates/platform/go-live-slate.md) § *Keys before the public push*. All of them are **designed**,
with the owner's rulings recorded. The surface below is what is left to decide.

## What the thing is

**A path is a name that says who owns the thing.** `/guild/moderators/members` is the guild's roll because it sits
under the guild. `/home/<you>/groups/stargazers` is yours because it sits under your home. Title over the path gives
the pen, and the pen decides who may change the thing. There is one rule for ownership everywhere: *who holds this
path*. Readers work the same way: a path is public or private, and a private path names who may read it.

What this build does **not** move: a record of what happened (ledgers, event logs, ballots), a cache rebuilt from one,
private identity, and runtime things with an id (a movable, a party). Those **point at** paths. They are not paths
themselves (the audit's *Should stay keyed — correctly*).

**It is the same in every epoch.** A deed, a charter, a docket number and a filing cabinet are paths in paper form.
The guild's roll in a ledger book and the guild's roll at `/guild/moderators/members` answer the same questions. Who
keeps it? Who may add a name? Who may read it?

## What already exists

- **Already path-addressed and working**: the template tree, the document store (bills, laws, releases, command views,
  bodies, subjects, maps, scripts, drafts), places, parcels (an extent *is* a path), and media.
- **The pen**: title over a path decides writing, and `title readers <path>` decides reading. Homes are private and
  everything else is public until its holder says otherwise.
- **Naming by path** in two shipped places. `--in <body>` takes a body's path or a trailing part of it, defaulting to
  the Compact's legislature (`bill`, `chamber`, `election`). A subject is named by its path or its last word, and the
  game prints the **shortest unambiguous suffix** for each reader.
- **Bodies at paths** keep their own books. Bills are at `<body>/bills/<n>`, numbered per body. Elections are at
  `/compact/legislature/elections/<house>/<n>`. The Moderators' Guild has its own root at `/guild/moderators`, its
  Guild Master is an elected seat the guild's body keeps, and its rules are at `/guild/moderators/rules`.
- **Offices as rows citing law** at `/compact/offices/<key>`, and `office list | assign | vacate`. The Speakers'
  elections already run on the Compact's legislature body, but the seats are still held in the separate office
  record.
- **The court**: one realm-wide court. Cases are numbered across the realm, and `court`, `court case | plead |
  contest | decide` run them. The advisory jury is a poll.
- **Polls**: `poll`, `poll ask | vote | end`, numbered across the realm. Ballots are secret.
- **Groups**: `group make | add | remove | role | show | list | delete | rename`. Group names are global and unique.
  Roles are owner, admin and member. The owner is a stored field (system, player or office).
- **Hiring**: ads, `job ads | ad | apply | application | withdraw`, and `house applications | application | decline |
  appoint`. Applications are numbered per filing. The guild's roll is derived from appointed hires.
- **The job board**: a thing in a place. It has `job post | claim | complete | abandon | fulfill`, gigs with
  hex-style ids, and escrow. No board is in the launch world.
- **Settings**: one flat board. `config` is the Prime Minister's, `treasury set` the Minister of Finance's and
  `reserve set` the Governor's. The law pack's clauses cite their keys (the sales tax is the Treasury and Credit
  Act's S.1). The local share of the sales tax already goes to the locality that covers the sale.
- **The wiki**: namespaces at `/wiki/<ns>`. A page is named `ns:slug` and its id is its identity. A rename adds an
  alias. The namespace protection is `anyone | editors | moderators`.
- **Marks**: brand rows in one commons folder, owned by a corpo key, or by no one (an independent).
- **Words that must be unique across every pack**: app listings, formations, emotes, topics. A clash among app
  listings is refused at install. Two archetypes with one name silently overwrite.
- **`$HOME` and `~`** default to `/` (#58).
- **In flight**: the standing build (build-4) changes offices, contracts (a missed deadline lapses) and `config` (it
  refuses a key the law sets). It also hands the `job` rework and the boards to **the agreements build**. The species
  build (build-1) gives each species a wiki page.

**Therefore what is genuinely new here is:** the home as the default `~`. Groups, hires, gigs, court cases, polls and
office holders are kept under their owners and **numbered per owner**. Several realm-global namespaces give way to
naming by the shortest suffix. Marks are kept under their owner. A legal parameter can be read at a place. A wiki page
can be named by its path, and a guild can hold a namespace. Two stores retire (descriptor banks, the Studio's cached
blueprints). Every other part of the toolkit (the pen, readers, CMS browsing, subscriptions, packs) is **reused,
unchanged**. The reuse ledger for the plan is the path audit's own table; the plan writes it out row by row.

## Goals

### W0 — One home per person
- `cd ~`, `cd` with no path, `~/…` and `$HOME` take a person to **their own home**, in both trees. Today they go to
  `/` (#58).
- Everything filed under a home is reached the same way: scripts, maps, drafts, papers, subjects, the broadcast log,
  and (from W3) groups.
- The CMS lists a folder without reading every file in it, and refuses an option it does not support instead of
  silently ignoring it (#342).
- A store the schema no longer declares an index for loses that index at the next boot, and the drop is logged.
  Collections retired by this build must not leave a stale index that can take the live world down (#281).
- **Authorship credit reaches the person who wrote a thing.** Today every player's work is credited to the one path
  all players share (#247).

### W1 — Authored data that was kept apart
- Wand and item **descriptor banks** are documents at their pack's path, browsable and editable like name banks. Their
  separate store retires. What a player sees on a wand does not change.
- The Studio's **cached blueprints** store is deleted. The Studio's catalogue lists the same blueprints after a
  restart. The curated ones were documents already.

### W2 — Hires under their organization
- An application, and each seat it fills, is kept at `<org>/hires/<n>`, **numbered per organization**.
- Only two people may read it: the organization's appointing authority and the applicant.
- Two applications to one ad at the same moment cannot both pass (#195).

### W3 — Groups by path
- A managed group is a document at a path under whoever it belongs to. **The pen at that path replaces the stored
  owner.** Admin is a delegated grant, and member is membership.
- The Moderators' Guild's roll is the group at `/guild/moderators/members`. Only the guild's pen changes who is on it.
- A player's own groups are at `~/groups/<name>`. Packs require their groups by path.
- A group is named by its path, or by the shortest suffix that names it for you. Group names stop being realm-unique.
- A subject's audience, a path's readers, a vote's electorate and a namespace's editors can each name a group by path.
- The crash in the group change listener is fixed (#265).

### W4 — Words a pack ships
- App listings, tropes and formations are **named by the shortest unique suffix of their path**, the way subjects and
  bodies already are. Two packs may each ship a `clock` app, and you name the one you mean by giving more of its path.
- Two packs shipping an archetype with the same name are **refused at install**. Today the second silently overwrites
  the first.
- A trade pack's Disciplines are in the dictionary in a booted world, so `fit felling-axe` works (#207).

### W5 — Marks under their owner *(owner ruled: "Under the owner")*
- A firm's marks live under the firm, at `/corpo/<firm>/brands/<mark>`. An independent business's mark lives under its
  own path.
- Whoever holds the owner's pen registers or edits a mark.
- A branded thing reads exactly as it does today.

### W6 — Office holders by path *(after the standing build)*
- Who holds an office is kept with the office's path. History stays on the record.
- **Offices work under any body**, at `<body>/offices/<key>`. Each is filled by what its row's `appointedBy` names
  within that body. The guild gets one appointed office as the first consumer.
- **The Compact's three Speakers are elected seats on the Compact's legislature body**, as the Guild Master already
  is on the guild's.
- **One Compact character per account** is a rule declared on `/compact`. It applies to every seat and office under
  `/compact` and to nothing else. A guild office may be held by any of your characters.
- An office changing hands anywhere is still one global announcement.

- ⭐ **The Ministry of Engineering — one holder for the platform's code** *(owner, 2026-12-17, executive-slate Part 9;
  Offices Act S.9: "The Minister of Engineering holds the platform's code, both in the world and in the repository
  where it is kept.")* Sent to this build by the master session:
  - a new office, the **Minister of Engineering**, in the executive branch, seated and dismissed by the Prime Minister,
    established by Offices Act S.9;
  - its organization, **the Ministry of Engineering** at `/compact/executive/organization/engineering` — nested under its branch,
    as the legislature's are (the owner's call) — appointed by the Minister, no seats filled at launch;
  - the Ministry **holds title over `/lib` and `/api`**, which today nobody holds, so nobody in the game may write
    kernel code. Code work still asks the wizard credential as well: the Ministry says *where*, the wizard bar *who
    may author code at all*;
  - **vacant at alpha**: with no Minister seated, the office's duties rest with the PM (Offices Act 2.3), so on day one
    the PM may write there — now **on the record as the Ministry's** pen;
  - the repository's **maintainer roll** as an `/ops` document held by the Ministry — the pen over everything with no
    in-game path (the backend, the client, types, tools, CI). Rows only; nothing touches GitLab;
  - ⛔ **not** an archwizard while seated (the owner holds that back: every wizard promotion goes through the PM for
    now).

### W6b — The executive's organizations nested under their branch *(owner, 2026-12-17: "yes move them" — executive-slate Part 9, ruling 1)*
- The six executive organizations that shipped flat move under `/compact/executive/organization/`, the way the
  legislature's sit under `/compact/legislature/organization/…` (owner ruled, plan G2: the legislature pattern — the
  Office of the PM itself moves to `/compact/executive/organization/prime-minister`, the Ministry is
  `/compact/executive/organization/engineering`): `/compact/trade` → `/compact/executive/organization/trade`, and likewise `treasury`, `capital`, `archive`, `press`,
  `constabulary`.
- Nothing a person types changes; every path a person or author reads does (`title`, the CMS, a release's publisher,
  a law's citation). Their accounts, employment records and title grants are keyed on the path, so **a content reset
  at deploy** (accepted by the owner; before alpha this is the normal path, after the public push it would be a
  migration).
- Rides W6's stage (after the standing build), beside the Ministry.

### W7 — Courts by path, votes under what asked them *(after the standing build)*
- The Compact's court is a document at `/compact/court`. Its cases are at `/compact/court/cases/<n>`, **numbered per
  court**.
- The jury is a vote under its case. A bill's vote is under the bill, and an election is under its body. Votes are
  **numbered per parent**. Ballots stay secret and can never be reached by path.
- **The show has a subject** *(owner ruled: "Make a show subject")*. The PM's show polls live under it.
- ⭐ **The show is a program of the Office of the Prime Minister** *(owner, 2026-12-17: "we need to talk about an
  actual org for the show if it's gonna be an arm of the executive. it's something like a communications office that
  broadcasts weekly content hosted by the acting PM"; then ruled "Office of the PM" · "Landlord only" · "Office
  appropriation")*:
  - the executive's communications office (`/compact/executive`, the Office of the Prime Minister — already its
    Communications Director and Press Secretary) **runs the show**; its subject is `/compact/executive/show`, held by
    the office, so the show follows the seat as the homepage slot does — **the host is whoever holds the PM seat**;
  - the **show moderator seats move to the office** (still hired from the Moderators' Guild, members only — the guild's
    `member` seat names the office back), paid **out of the office's own appropriation by law** from the treasury: a
    public show paid by public money, so the conflict the founding appropriation had to declare is gone. The crew jar's
    tips settle to the office;
  - **Pantera's Box Studios stays the owner's private company and the landlord**: it keeps title over the set and the
    green room on B Street and **leases them to the office** (the shipped `lease`, a parcel grant), so the office
    operates them; ⚠ rent-free at launch, so no public money reaches the owner's company (a disclosed default the
    legislature may change). The studio's founding appropriation (500z) is **repealed**, its unspent remainder
    recovered to the treasury;
  - **a press office is not a newsroom** still holds (press.md): the office speaks for the PM; the show never
    adjudicates and promotes nothing personal.
- `court`, `poll` and their acts take `--in <court | parent>` where more than one could be meant.

### W8 — Gigs under their board *(after the standing build)*
- A gig is at `<board>/gigs/<n>`, numbered per board.
- **The board's pen sets its rules**: members-only (its audience a group by path) and a posting fee. Escrow is
  unchanged.
- `job post watch … for <n> hours for <reward>` binds (#221).
- The guild's members' room gets a members-only board as the first consumer.

### W9 — Legal parameters read at a place *(after the standing build; owner ruled: "Build + one consumer")*
- A legal parameter is read **at a place**: the nearest value set on the way up the tree wins, and the root is
  today's board.
- Each key declares how a parent bounds its children: **tighten-only**, **within a range**, or **free**.
- A local value is set by that place's enactment. `config` refuses a local legal key.
- **One real local value ships**: Market Street sets its own sales tax.

### W10 — The wiki by path, guild namespaces *(after the species build)*
- A page answers at `/wiki/<ns>/<slug>`. Its id stays its identity, and old names redirect.
- A guild may hold `/wiki/<guild>` by title as its handbook. Edit rights there follow the guild's group.

### W11 — The locality tree, kept by the Surveyor General *(owner: "yes to both, call it the Surveyor General")*
- The locality (address) tree gets **its own root, `/address/…`**, each locality a node in it at its address
  (`/address/market-street`, `/address/lounge`). A place still names its address.
- ⚠ **Localities stay rows, not documents** — a locality acts (it settles the street lighting each night, resolves the
  treasury that pays, carries the weather pin and the government key), and a thing that acts is a row
  (records-as-documents). The owner's *"its own branch"* is met by the root and its title, not by the store.
- ⭐ **A new Compact office, the Surveyor General**, holds title over `/address`. Only that seat may add, move or
  re-bound a locality. The owner: *"one person determining the locality tree is probably a good thing to keep it
  balanced and representative of the game's topology. something like a postmaster general but for more than just
  the post."*
- **Redrawing the tree is a governance act**, because a locality decides which government's law covers a place, who
  funds its lighting and which treasury pays. So (lens 7): the **criterion** is the game's actual topology; the
  **appeal** is to the court, like any official's act; the **entrenchment** is statute — the office is established by a
  line in the Compact's law and appointed by the Prime Minister, as the ministers are.
- **What it buys:** the pen over the map in one accountable seat, separate from the pen over `/world` (who builds a
  place is not who decides which town it belongs to); the CMS shows the tree as a tree; a pack ships its localities
  under `/address`. Today the launch world has two localities (the Lounge, Market Street) and the test fixtures 23.

## Non-goals

- **A CLI-friendly handle for a person's home** (the second half of #58; homes are keyed by an opaque player id) →
  identity, in a design conversation ([identity.md](../subsystems/identity.md)). `~` is this build's answer for your
  own home.
- **A late ranked vote weighed by the late roll** (#319) → the roll model, with the votes act's roll clauses.
- **Dave's Bar's appointing authority** (#254) → the employment cover rule ([employment.md](../subsystems/employment.md)).
- **Disciplines referenced by path** → advancement, when a custom Discipline first needs it.
- **Currency as a document** → when a second currency is designed.
- **Contacts, apps and the calendar** stay on the character. The owner ruled this earlier
  ([exchange.md](../subsystems/exchange.md)).
- **Ledgers, event logs, caches and identity** stay keyed, deliberately: they point at paths (the path audit).
- **Forum entries and post up/down votes** stay keyed, deliberately: a toggle on a post is not a question put to an
  electorate.
- **Parties** → nowhere for now. A party is durable enough to deserve a path one day, but it is low priority.
- **A guild court** (`/guild/moderators/court`) → the next courts build ([courts-slate](../slates/society/courts-slate.md)).
  This build makes the court addressable and `--in` ready, and ships only the Compact's court.
- **Board verbs** (`job board …`, the Jobs app, `take`/`leave`/`mine`) → the agreements build. Here a board's rules
  are data its pen writes.
- **The general rule for filling the Schedule's offices** (offices act, *uncodified*) → the standing build and its
  successors. This build moves where a holder is kept, not who may seat one.
- **Opening operational dials or constants of nature to places** → nowhere until a place has a reason. *Legal
  parameters only* (owner).
- **Migration shims** → nowhere, deliberately. Pre-alpha, stale rows reset at deploy.

## Placement

**Kernel**, because this is the path toolkit's own substrate: groups, votes, the court, the settings read, hires,
gigs, office holding, page naming and the home default. A private copy of the game wants every piece of it, since none
of it is about our world. A second instance of anything here needs **zero code**. A second guild's roll, a second
court, a second board, a second town's tax and a second handbook are each a document at a path plus a claim.

**Packs** carry the first consumers, each under its own root:

| pack | ships |
|---|---|
| platform | the show subject (`/compact/executive/show`) and the Compact's court document (`/compact/court`); its own groups at paths |
| compact-law | the sales-tax clause's bound (a range); the `/compact` declaration of the one-Compact-character rule |
| saxonberg | the guild's roll (`/guild/moderators/members`), the guild's appointed office, the members-only board in the members' room, the guild's wiki namespace and its first handbook page |
| eternal-city | Market Street's local sales tax |
| arcana | its descriptor banks as documents |
| corpo-aevex · -goodkin · -hollis · -veshko · -vionne | their marks under `/corpo/<firm>/brands/` |
| test-fixtures | the independent marks (Crowsfoot, Greywater Line) under their own businesses' paths |
| every pack that requires a group | the group at `<its root>/groups/<name>` |

⚠ **W5 is an exception to a CLAUDE.md rule, recorded here so the sweep writes it down.** The rule says *a system's
classes are the pack's; its instances are the realm's*, so a river belongs in the commons. A mark is the other way
round. It belongs to its owner, because a mark is an **owned** thing whose pen must be its owner's, and the commons
pen would let anyone edit a firm's mark. The owner ruled *"Under the owner."*

## Collisions

- **The standing build (build-4)** changes offices, contracts and `config`'s refusal of law keys. W6–W9 start after it
  merges and build on its refusal; they do not race it.
- **The agreements build (next)** reworks `job` and adds board verbs. W8 keeps its board rules as data, adds no board
  verb, and changes only gig numbering and the `watch` grammar. So the agreements build inherits paths, not a second
  surface.
- **The species build (build-1)** gives every species a wiki page. W10 starts after it merges. Its pages must answer
  at `/wiki/main/<species>` too.
- **The Moderators' Guild's roll** is derived today from appointed hires on its membership seat, and the guild's body
  counts that. W3 makes `/guild/moderators/members` the roll. These must be **one roll**, not two that drift apart.
  The owner ruled: the group is the roll.
- **Every pack that requires a group by name**: platform, saxonberg, saxonberg-lounge, arcana, energy, exchange,
  residence, water, transport, tpa, ground, trade-fishing, test-fixtures, and the five corpo committees owned by the
  Registrar's office. Each moves to a path. `wiki-editors`, which holds the `/wiki` parcel, moves too.
- **`title readers … --allow <group>` and `title transfer … --group <name>`** name groups. They take a group by path
  or by its shortest suffix.
- **The Constabulary charter's S.2** names `/guild/moderators` as a guild the High Constable may look to. It is
  already a path and is unaffected.
- **The floor's elections** already sit under the body. W7 changes only their votes' numbering.
- **The lounge's neon Volk sign** names the mark `volk`, and the Aevex sign names `aevex-zero`. Both must read the same
  after W5.
- **The saxonberg pack's `moderators-guild` wiki page** is in `main`. It stays there as the guild's encyclopedia
  article. The handbook is a separate shelf.
- **The deploy**: hires (kept across resets today), groups, court cases, votes, contracts, office holders and
  settings all reset. Two stores are dropped, and their indexes are dropped with them (#281). There are no shims.

## The surface

### The command sheet

Syntax that changes is shown old → new. Everything not listed is unchanged.

| verb | old | new | wave |
|---|---|---|---|
| `cd` | `cd` / `cd ~` → `/` | `cd` / `cd ~` → your home; `cd ~/groups` | W0 |
| `group make` | `group make <name>` (realm-unique) | `group make <name>` → `~/groups/<name>`; `group make <path>` where you hold the pen | W3 |
| `group add · remove · show · delete` | `group add wardens alice` | `group add <group> <person>` — `<group>` a path or its shortest suffix (`group add stargazers alice`, `group add /guild/moderators/members alice`) | W3 |
| `group role` | `group role <g> <p> owner\|admin\|member` | `group role <g> <p> admin\|member` — **owner is retired**: the owner is whoever holds the path | W3 |
| `group rename` | `group rename <old> <new>` | unchanged words; the group moves to a sibling path | W3 |
| `group list` | your groups by name | your groups by path, each with your role | W3 |
| `title readers` | `--allow <person\|group name>` | `--allow <person\|group path or suffix>` | W3 |
| `title transfer` | `… --group <name>` | `… --group <path or suffix>` | W3 |
| `apps install` | `apps install <word>` (realm-unique) | `apps install <word>` — the shortest suffix; `apps install /<pack root>/apps/<word>` when ambiguous | W4 |
| `party adopt` | `party adopt <word>` | same, a word or a suffix | W4 |
| `house applications · application · decline` | `house application <#>` (per filing) | `house application <#> [at <org>]` — the organization's own number | W2 |
| `job application · withdraw` | `job withdraw 3` | the same words; the number is the organization's | W2 |
| `office list` | the Compact's twelve | `office list [--in <body>]` — default the Compact | W6 |
| `office assign · vacate` | `office assign alice archivist` (the PM) | `office assign <person> <office> [--in <body>]` — whoever the row's `appointedBy` names in that body | W6 |
| `court` and its acts | `court case 7` (realm-wide number) | `court case <#> [--in <court>]` — the court's own number; default the Compact's court | W7 |
| `poll` and its acts | `poll vote 4 2` (realm-wide number) | `poll vote <#> <answer> [--in <parent>]` — the parent's own number; default the show subject | W7 |
| `job claim · complete · abandon` | `job claim 3fa on the depot board` | `job claim <#> [on <board>]` — the board's own number | W8 |
| `job post` | `job post watch the hall for 2 hours for 10` fails to bind | binds: the reward is the last `for` | W8 |
| `treasury set` | `treasury set <row> <value>` (realm) | `treasury set <row> <value> [--at <place>]` — a local value, within the clause's bound | W9 |
| `government` | the government chain where you stand | adds **Local law here**: each legal parameter set at or above this place that differs from the realm's | W9 |
| `config` | refuses a law-set key (standing build) | also refuses `--at`, naming who sets the key locally | W9 |
| `wiki <page>` and its acts | `wiki oak`, `wiki edit snippet:infobox` | also `wiki /wiki/main/oak`, `wiki moderators-guild:handbook`; an old name redirects | W10 |

**Checked against the doctrine.** *One view, one word*: no new verb is added. *Verb, subcommand, target*: every change
is an option or the meaning of a number. *An option, never an imposed choice*: `--in`, `--at` and `at <org>` all
default. *The noun is what the person recognizes*: a person sees a guild's roll, a court's case and a board's gig, and
never "a group provider" or "a vote parent". The `--in` rule is the one bodies already use, so a person who knows
`bill --in moderators` can predict `court --in` and `office --in`.

### How a person gets the verb

Nothing new is conferred. Every verb above is one a person already has, in the same place, from the same source:
innate (`cd`, `group`, `poll`, `court`, `wiki`), from a seat (`office assign`, `treasury set`, `house …`), or from a
board in reach (`job`). What changes is **who may**. The pen at a group's path, a board's rules and an office row's
`appointedBy` within its body decide that now, where a stored field used to.

### The transcript

Sample output. Lines for behavior this build does not change are as the game says them today.

**W0 — home**
```
> cd
You are in /home/oTz4c1/ (your home).
> ls
/home/oTz4c1/broadcast-log  /home/oTz4c1/map/  /home/oTz4c1/scripts/  /home/oTz4c1/groups/  /home/oTz4c1/stargazers
> cd ~/scripts
You are in /home/oTz4c1/scripts/.
> var HOME
HOME = /home/oTz4c1
```

**W3 — a group of your own, used as an audience**
```
> group make stargazers
You made the group ~/groups/stargazers. You hold it.
> group add stargazers bob
Bob is now a member of stargazers.
> subject make stargazers
You made the subject ~/stargazers. It is private, like your home.
> title readers ~/stargazers --allow stargazers
~/stargazers can now be read by: you, the group ~/groups/stargazers.
```
Bob, as a member, can now read the subject. Carol, who is not on the list, gets:
```
> forum stargazers
There is no subject called stargazers.
```

**W3 — the guild's roll changes only by its pen**
```
(Wren, Guild Master)
> group add /guild/moderators/members alice
Alice is now a member of the Moderators' Guild.

(Alice, a member)
> group add moderators/members bob
You do not hold the pen at /guild/moderators/members.

> group role /guild/moderators/members alice owner
A group has no owner role: it is held by whoever holds /guild/moderators/members.
```

**W2 — applying, and who reads it**
```
(Bob)
> job ads
 1. The Moderators' Guild — members (reviewed by the Guild Master)
> job apply 1
… (the ad's questions) …
Your application 4 to the Moderators' Guild is filed. The Guild Master will read it.

(Wren, Guild Master)
> house applications at moderators
 4. Bob — members — waiting

(Carol, in the CMS at /guild/moderators/hires/4)
You may not read /guild/moderators/hires/4.
```
In this sample the application is 4 because it is the guild's fourth, whatever any other organization has numbered.

**W6 — a guild office and a Speaker**
```
(Wren)
> office list --in moderators
The Moderators' Guild
  Guild Master (elected) — Wren
  Guild Clerk (appointed by the Guild Master) — vacant
> office assign alice clerk --in moderators
Alice is now the Guild Clerk of the Moderators' Guild.

(Pat, Prime Minister)
> office assign wren-alt archivist
Wren-alt is not their account's Compact character. Only a Compact character may hold an office of the Compact.
```
The crawl carries both changes, the guild's and the Compact's, as office lines.

**W7 — a case, its jury, a show poll**
```
> court
 1. a player — mute — Harassment (Moderation Act 3.2) — 7d proposed — filed — hold ends in 3d
> court case 1
Case 1 at the Compact's court (/compact/court/cases/1) …
The advisory jury: poll 1 under this case — `poll vote 1 <answer> --in cases/1`.

> poll
The show — poll 1: "What should we build next week?" harbor 3 · mill 5 · bridge 1
Case 1 at the court — poll 1 (advisory jury): tallies hidden until close
> poll vote 1 2
You voted for "mill" in the show's poll 1.
```

**W8 — a members-only board**
```
(Alice, a member, in the members' room)
> job post watch the members room for 2 hours for 10
Posted gig 1 on the members' board: watch the members room for 2 hours, for 10 zorkmids (held in escrow).

(Bob, not a member, in the same room)
> job
The members' board is for members of the Moderators' Guild.
> job claim 1
The members' board is for members of the Moderators' Guild.
```

**W9 — a local parameter**
```
(the Minister of Finance — Pat while the seat is vacant)
> treasury set banking.salesTaxRate 0.05 --at market-street
Market Street's sales tax is now 5% (the realm's is 8%; the Compact allows 0–15%). On the record.
> treasury set banking.salesTaxRate 0.20 --at market-street
The Compact allows a sales tax between 0% and 15%.
> config banking.salesTaxRate 0.05 --at market-street
The sales tax is set by the Minister of Finance (Treasury and Credit Act, S.1): `treasury set`.

(anyone, on Market Street)
> government
… 
Local law here: sales tax 5% (Market Street) — the realm's is 8%.
(anyone, in Saxonberg Square)
> government
… (no local law line: the realm's 8% applies)
```

**W10 — the guild's handbook**
```
(Alice, a member)
> wiki edit moderators-guild:handbook --summary "the watch rota"
Saved revision 2 of moderators-guild:handbook.
(Bob)
> wiki edit moderators-guild:handbook
Only members of the Moderators' Guild may edit moderators-guild:handbook.
> wiki /wiki/moderators-guild/handbook
(the page — anyone may read it)
```

**W4 — a word by its suffix, an archetype clash**
```
> apps install clock
(installs the one clock app; with a second `clock` shipped:)
clock names more than one app: /platform/apps/clock, /trade/ice/apps/clock. Give the path.
> fit felling-axe
You fit the head to the haft. (… as the game says it today)
```
An install log, seen by an author: `trade-x: archetype "taproom" is already shipped by trade-hospitality — refused.`

### What others see

- **The crawl** carries every office change, as one global line: a guild office, a Compact office, and a Speaker
  seated by election (owner: *office appointments of any kind are global events*).
- **A room** sees nothing new. Posting a gig on the board is as visible as it is today.
- **A board you may not use** reads as the guild's board to a stranger. They see what it is for, and not its gigs.
- **A group's roster** shows to the path's readers. The guild's roll is private to its members, as the guild's path
  already is. A home group is private to its holder and whoever they allow.
- **A docket or a poll list** shows each item with its owner ("Case 1 at the court", "The show — poll 1"), so the
  per-owner numbers are never ambiguous on screen.

### Names

| thing | path |
|---|---|
| your home | `/home/<you>` = `~` |
| your groups | `~/groups/<name>` |
| the guild's roll | `/guild/moderators/members` |
| a pack's groups | `<pack root>/groups/<name>` (the lounge's at `/world/lounge/groups/lounge`) |
| a corpo's committee | `/corpo/<firm>/groups/committee` |
| the Compact's committees | `/compact/committees/<name>` |
| a hire | `<org>/hires/<n>` |
| a mark | `/corpo/<firm>/brands/<mark>`; an independent's under its business |
| an office | `<body>/offices/<key>` (the Compact's stay `/compact/offices/<key>`) |
| the guild's office | `/guild/moderators/offices/clerk`, titled **Guild Clerk** |
| the court | `/compact/court`; a case `/compact/court/cases/<n>`; its jury `…/cases/<n>/jury` |
| a bill's vote | `<body>/bills/<n>/vote` |
| the show | `/compact/executive/show`, titled **The Show**; its polls `/compact/executive/show/polls/<n>` |
| a gig | `<board>/gigs/<n>` |
| the members' board | in `/world/saxonberg/guild-hall/place/members-room`, titled **the members' board** |
| a local legal value | at the place's path, named by its key |
| a wiki page | `/wiki/<ns>/<slug>`; the guild's namespace `/wiki/moderators-guild` |
| a descriptor bank | `<pack root>/descriptor-banks/<name>` |
| the locality tree | `/address/<prefix>…`, title held by the **Surveyor General** (`/compact/offices/surveyor-general`) |

### Defaults and settings

- `~` defaults to your home, and `workspace.home` still overrides it.
- `--in` defaults to: the Compact's legislature (bodies, as today), the Compact's court (`court`), the Compact
  (`office`), and the show (`poll`).
- A new group's readers: under a home, private. Under anything else, its path's readers.
- A board with no rules is open to anyone in reach and charges no fee, as today.
- A legal parameter nobody sets locally reads exactly as it does today.
- The guild's namespace protection is `editors` (members of its roll). `/wiki` stays `anyone`.

### Costs and who may

| act | who may |
|---|---|
| make or delete a group, add an admin | whoever holds the pen at its path |
| add or remove a member | the pen holder, or an admin they granted |
| read a roster | the path's readers |
| read a hire | the organization's appointing authority, and the applicant |
| fill an office under a body | what the office row's `appointedBy` names within that body |
| hold a Compact office or seat | only an account's Compact character (the `/compact` declaration) |
| end a jury vote | the court; end a show poll: whoever asked it; ask a show poll: the show's holder |
| set a board's rules | the pen over the place the board stands in (owner ruled) |
| post on a members-only board | members of its group; the posting fee goes to the board's holder |
| set a local legal value | that place's enactment, within the key's bound; Market Street's is the Minister of Finance's order, because the Compact holds the ground |
| register or edit a mark | the owner's pen |
| edit in a guild namespace | members of the guild's roll |
| add, move or re-bound a locality | the Surveyor General (title over `/address`); appealable to the court |
| appoint the Surveyor General | the Prime Minister |

There are no new prices. The members' board ships with no fee.

### What happens on its own

- **Numbering** per owner: the next number in that owner's sequence, at the act.
- **An office change** announces itself once, globally.
- **The boot** drops indexes nothing declares, and logs each drop.
- **Nothing retargets.** When a group is renamed, references to its old path do not follow. A subject audience or
  readers list that named the old path is refused with a line naming the path, never silently dropped. (A wiki page
  is the exception: its old names redirect, because citations depend on them.)

### The law's notes

| law | clause | here |
|---|---|---|
| Offices Act | one Compact character per account | becomes the `/compact` declaration (W6) |
| Offices Act | *contradicted in code* — the Capital Speaker holds the pen, the others none | unchanged; the Speakers' **holding** moves to the body, their pens are the floor's deferred seam |
| Offices Act | *uncodified* — seats by the founder's credential | not here → the standing build |
| Court Act | the jury pool is tenure (*uncodified*) | not here; W7 declares the jury's electorate on the vote, so a later build sets it to the pool's group |
| Votes Act | *uncodified in part* — any account casts on a jury | built here in part: the electorate is declared on each vote; the jury keeps `account` until the pool is coded |
| Treasury and Credit Act S.1 | sales tax, set by the Minister of Finance | gains its bound (**within a range, 0–15%**) and a local value (W9) |
| Moderators' Guild charter | the guild's membership and Guild Master | the roll as a group at the guild's path (W3); a Guild Clerk the charter must establish — Open |
| Title / Access Acts | the pen decides writing at a path | every move here relies on them; nothing changes in them |

### The author's surface

- **A pack requires a group by path**, giving its holder and purpose (`requires.groups`).
- **A pack ships** a court, a show subject, an office row under a body, a board's rules, a local legal value, a
  descriptor bank, a mark under its owner, and wiki pages in a namespace it holds. Each is a document or row at a path
  under its root.
- **A row names a group, a mark or an app** by path, or by its word when the word is unique.
- **A law clause declares a key's bound**: tighten-only, a range, or free.
- **Install refuses** an archetype name another pack already ships, naming both packs.

### Who carries it

Groups, hires, office holding and votes are **players' and their characters'**. NPCs are never members who vote, never
pay dues, and never hold a Compact seat (owner: *guilds: NPCs never vote*). An NPC may hold a **guild office** only if
the office row says so. The guild's clerk row says players only. Animals and constructs carry none of this. Homes are
players' only, and NPCs do not type commands.

### The examples it ships

Each one is content that later agents will copy, so each has a story and a deciding lens:

| example | the story | lens |
|---|---|---|
| the guild's roll at `/guild/moderators/members` | a guild keeps its own membership by its own rules | 7 — the pen is the criterion |
| `~/groups/stargazers` (drive-only, not shipped) | a player's circle is a thing they own | 2 |
| the Guild Clerk | a body appoints its own officers, not only the Compact | 3b — a role the guild can fill without us |
| `/compact/court` and its cases | the court is addressable, and a second court is a document | 7 |
| the show subject and its polls | the PM's show asks the audience in the open | 3b |
| the members' board | a guild's work stays inside the guild | 6 — demand from members, paid by members |
| Market Street's 5% sales tax | a place can have law in numbers; the ceiling is the Compact's | 1 — a range is derivable from the clause |
| the guild's handbook | a guild writes down how it works, in the one encyclopedia | 1 and 2 |
| the corpo marks under their firms | a mark belongs to whoever owns it | 7 |

### The screen

There is no new client screen. **The CMS tree** shows the new branches under their owners. It shows `~/groups`,
`/guild/moderators/{members, hires, offices}`, `/compact/court/cases/…/jury`, `/compact/executive/show/polls`,
`/corpo/<firm>/brands`, `<board>/gigs`, the descriptor banks and `/wiki/<ns>/<slug>`. Each is readable or refused
by the path's readers, and **no ballot ever appears**.

## Surface decisions

### Is the guild's roll the group, or the hires? *(owner ruled — 3)*
The question: today the roll is derived from appointed hires, and the slate makes the roll a group. The answer: **the
group is the roll.** Admission through the ad is the act that adds you to the group. The authority that admits is the
pen holder at the guild's path, the Guild Master, so the two cannot disagree. The hire stays the record of how you
came in. The reasoning, from lens 7: one roll, one criterion, one pen. Two rolls that can drift break the body's
count.

### Who sets a board's rules? *(owner ruled — 1)*
The answer: **the pen over the place the board stands in.** The guild's board in the guild's room is the guild's. A
board in a public square is its square's holder's. The reasoning: a board is a thing in a place, and a thing in a
place is governed by that place's title, as a door is. Lens 7 says to name the criterion, and this one already ships.

### Which local value ships? *(owner ruled — 4)*
The answer: **Market Street's sales tax, 5%**, against the realm's 8%, inside a 0–15% range the Treasury and Credit
Act declares. The reasoning: sales tax is a shipped legal parameter that the clause already cites and the shops
already collect, at the venue. Market Street's self-service shops sell every day. A range is the bound kind the slate
names for it. Saxonberg has no shop that sells yet, which is why it was not chosen.

### `--in` everywhere a second owner could exist
The answer: **one rule**, the bodies' rule. A path, or a trailing part that names one. A default when absent. A
refusal listing the candidates when ambiguous. The deciding limb is lens 1: predictable from the view and `help`.

### Numbers per owner, not per realm
The slates decided this. Product consequence: **every list prints the owner beside the number**, and every
cross-reference ("poll 1 under this case") says where the number belongs.

### `group role … owner` retires
Ownership is the path's title, so a group cannot carry a second owner field. The command refuses and says why.
Handing a guild's roll to someone else is handing them the guild's pen.

## Lens pass

1. **Pedagogy.** This teaches **institutions as filing**: that ownership, membership and jurisdiction are *where a
   thing is kept and who holds the key to that drawer*. Dominant discipline: civics (who may do what, and why).
   Derivable: from a path alone, a person can tell who owns a thing and who may change it, and from a clause alone, how
   far a town may move a rate. *Grain*: the default `--in` and the per-owner numbering are recommendations an author
   may restructure.
2. **Expression.** A player can now *have* things they can feel: a circle, a subject read by that circle, a guild's
   handbook, a board for their crew, a mark for their shop. Every one of these is a path under something they hold.
   Supply-chain depth: a mark under the firm that makes the goods. *Invariant*: anything you own sits under your
   path. *Launch reality*: groups, subjects and boards. *Long-term*: a town's own law in numbers, and a guild's own
   court.
3. **3a Immersion.** A guild's roll kept by the guild, a case number from *this* court, and a tax that differs across
   a street are all how institutions actually feel. Nothing here betrays the fiction. Paths are out-of-fiction
   addresses, shown only in the CMS and where a name is ambiguous. **3b Participation.** The polity can now do
   things we did not want. A guild can run its own roll, appoint its own officers, close its board to strangers and
   write its own handbook. A town can set its own tax, and we cannot overrule it inside the range. That is the
   intended result.
4. **Values.** The undecidable choice: *who is in*. Who may join a guild, read a subject, or post on a board. The
   gauge is a group at a path, and the decision is the holder's, never ours. *Grain*: private by default under a home,
   and public elsewhere until the holder says otherwise.
5. **Continuity.** A roll, a docket, a deed, a bulletin board and a local ordinance exist in every epoch. **They
   answer the same commands** whether the roll is in a ledger book or an implant. There is no epoch gate here.
6. **Economy.** It produces nothing and consumes nothing except the posting fee a board's pen may set, which goes to
   the board's holder. The demand was there first: the guild already needed a members-only roll and board, and Market
   Street already collects a tax. Who pays: nobody, at launch.
7. **Governance.** Whenever this judges a person (a refused member, a refused board post, a refused office), **the
   criterion is the pen at a named path**, and the refusal names it. The appeal is to whoever holds the parent path.
   For the Compact's own paths, that is the court. The tier: the bounds on local law are **Tier A/B** (the Compact's
   clause). Local values are **Tier C** (the place's enactment). Per-owner numbering and the defaults are **Tier B**.

## The drive

Characters: **Pat** (the Prime Minister, Pat's account's Compact character), **Wren** (a player, Guild Master, staged),
**Wren-alt** (Wren's second character, not Compact), **Alice** and **Bob** (new players), **Carol** (a stranger).
Run on a freshly booted world.

### Blocking drive

**W0 — home**
1. Alice signs in and types `cd`, then `pwd`. She is in her own home, not `/`. — instant · player
2. `var HOME` and `cd ~/scripts` resolve to her home and its scripts folder. (`cd -s ~` is out: source-tree homes wait on the repo shape —
   git-workflow-slate, owner 2026-12-17.) — instant · player
3. Alice makes a subject (`subject make diary`) and a bill draft (`bill draft "A test"`). `ls ~` lists both under her
   home. — instant · player
4. In the CMS, browse a large source folder. It lists promptly without reading every file. A `form=yaml` request on
   the document tree is refused with a message. — instant · player
5. Alice edits a document in her home. Its authorship record names **Alice**, not a path every player shares (#247),
   wherever the author is shown (the CMS author line). — instant · player

**W1 — kept-apart data**
6. Look at a wand in the arcana shop. It reads with its descriptor as before. In the CMS, the descriptor bank is a
   document at the arcana pack's path. — instant · player
7. Open the Studio's catalogue. It lists the same blueprints as before the build. — instant · player

**W3 — groups**
8. Alice: `group make stargazers`, then `group add stargazers bob`, then `subject make stargazers` and
   `title readers ~/stargazers --allow stargazers`. — instant · player
9. Bob reads `forum stargazers`. Carol gets *There is no subject called stargazers.* — instant · player
10. Bob makes his own `group make stargazers`. It succeeds, because it lives at Bob's home, not Alice's.
    `group list` shows each player their own group by path. — instant · player
11. Stage Wren as the Guild Master (wizard tool). Wren: `group add /guild/moderators/members alice`. Alice is on the
    roll, and `chamber --in moderators` counts her. — staged · staged
12. Alice: `group add moderators/members bob` — refused, naming the pen. `group role … alice owner` — refused,
    naming the path's holder. — instant · player
13. Carol: `group show /guild/moderators/members` — refused (private roll). Alice reads it. — instant · player

**W2 — hires**
14. Bob: `job ads`, then `job apply 1` (the guild's ad), answering its questions. He is told his application number,
    the guild's own. — instant · player
15. Bob submits the same application twice at the same instant from two connections. Only one is filed (#195).
    — staged · staged
16. Wren: `house applications at moderators` lists Bob. Carol opens the hire's path in the CMS and is refused. Bob
    reads his own. — instant · player
17. Wren admits Bob through the ad. Bob is now on `/guild/moderators/members`, which is the same roll, not a second
    one. — instant · player

**W4 — words packs ship**
18. Alice: `apps install clock` installs it. With a test pack shipping a second `clock`, the same command lists both
    paths, and `apps install /…/apps/clock` installs the named one. — staged · staged
19. Install a test pack shipping an archetype named like trade-hospitality's. It is refused, naming both packs.
    — staged · staged
20. With a felling axe's parts in hand: `fit felling-axe` succeeds (#207). — instant · player

**W5 — marks**
21. In the lounge, `look at sign` reads the Volk neon as before. In the CMS, `/corpo/veshko/brands/volk` holds the
    mark. A player who does not hold Veshko's pen is refused an edit. — instant · player

**W6 — offices**
22. Wren: `office list --in moderators` shows the Guild Master and a vacant Guild Clerk. `office assign alice clerk
    --in moderators` succeeds, and the crawl carries it. — instant · player
23. Wren: `office assign wren-alt clerk --in moderators` succeeds (a guild office does not care which character).
    Pat: `office assign wren-alt archivist` is refused (not a Compact character). — instant · player
24. Bob, a member but not the Guild Master: `office assign bob clerk --in moderators` is refused. — instant · player
25. Run a Speaker election on the Capital House to its seating (staged clock). `office list` and `chamber` both show
    the Speaker, and the crawl carries one elected line. — staged · staged
25a. `office list` shows the **Minister of Engineering**, vacant, appointed by the Prime Minister. `title` on `/lib`
     and on `/api` names **the Ministry of Engineering** as holder. Dana (a wizard, no seat) saves an edit to a `/lib`
     file in the CMS and is **refused**, naming the Ministry; Pat (the PM, carrying the vacant seat's duties) saves the
     same edit. The `/ops` maintainer roll reads in the CMS, held by the Ministry. Pat seats Dana Minister: `office
     assign dana minister-of-engineering`; Dana's edit now saves, and `wizard` lists Dana as **no** archwizard.
     — instant · player
25b. `title` on the Ministry of Trade, the treasury, the reserve's capital office, the archive, the press office and the
     Constabulary each name a path under `/compact/executive/`; nothing answers at the old flat paths. A treasury
     appropriation, a press release and a Constabulary mute all still work. — instant · player

**W7 — courts and votes**
26. A Constabulary seat mutes Carol with `--propose 7d`. Carol: `court contest 1 …`. `court` lists case 1 at the
    Compact's court. In the CMS it is at `/compact/court/cases/1`. — instant · player
27. `court case 1` names the jury as poll 1 under the case. `poll vote 1 1 --in cases/1` casts. The jury is at
    `…/cases/1/jury` in the CMS, and **no ballot is anywhere in the tree**. — instant · player
28. File and second a bill (`bill draft`, `bill file`, `bill second`). Its vote is under
    `/compact/legislature/bills/<n>/vote` in the CMS. — instant · player
29. Pat: `poll ask "What should we build next week?" harbor mill bridge`. It is the show's poll 1 at
    `/compact/executive/show/polls/1`. Alice: `poll vote 1 2`. `poll` lists the show's poll and the jury, each with its owner.
    — instant · player
30. `court case 1 --in nowhere` — *There is no court called nowhere.* — instant · player
30a. The show's org: `house roster` at the Office of the Prime Minister lists the Communications Director, the Press
     Secretary and three **show moderator** seats (members of the guild only); Pat (the PM) appoints Alice show moderator.
     `title` on the studio's set names **Pantera's Box Studios** as holder and the office as **lessee**; Alice clocks on
     and `clock off` pays her wage **from the office's account**. Bob tips the crew jar in the green room and the tip
     settles to the office's pool. The law shows the studio's appropriation repealed and the office's appropriation in
     force. — instant · player (the seats) · staged (the appropriation's balance)

**W8 — gigs**
31. Light: Alice walks to the guild hall's members' room by day and at night, and `look`s. The members' board is seen
    in the room's light. — instant · player
32. Alice: `job post watch the members room for 2 hours for 10`. It binds (#221) as gig 1 on the members' board, with
    escrow held. — instant · player
33. Carol, standing in the room: `job` and `job claim 1` — both refused (*for members of the Moderators' Guild*).
    Bob: `job claim 1` succeeds. — instant · player
34. On a test board whose rules set a posting fee, posting charges the fee to the board's holder. — staged · staged

**W9 — local law**
35. Pat (the Minister of Finance's seat vacant): `treasury set banking.salesTaxRate 0.05 --at market-street`
    succeeds. `0.20` is refused, citing the range. `config banking.salesTaxRate 0.05 --at market-street` is refused,
    naming who sets it. — instant · player
36. Alice buys at a Market Street shop. The shop's P&L shows a 5% tax line. She buys at the lounge, and that tax line
    is 8%. `government` on Market Street prints the local-law line, and in Saxonberg Square it does not.
    — instant · player

**W10 — the wiki**
37. `wiki /wiki/main/oak` and `wiki oak` read one page. After `wiki move oak oak-tree`, `wiki oak` still reads it,
    marked as a redirect. — instant · player
38. Alice: `wiki edit moderators-guild:handbook …` saves. Carol is refused, naming the guild. Anyone reads the page.
    — instant · player

**W11 — the locality tree**
38a. `office list` shows the **Surveyor General**, appointed by the Prime Minister. The PM: `office assign dana
     surveyor-general`. — instant · player
38b. Dana opens `/address` in the CMS and adds a locality, `/address/saxonberg/b-street`, covering B Street
     (the guild hall's street). `government` in the guild hall now names it. Alice (no seat) tries the same edit and is refused,
     naming the Surveyor General. — instant · player
38c. At night on Market Street, `look` reads the street lit as before (the locality still settles its lighting from its
     new root). — short · player

**Everything, back**
39. In the CMS, browse `~/groups`, `/guild/moderators`, `/compact/court`, `/compact/executive/show`, `/corpo/veshko/brands`,
    the members' board's gigs, Market Street's local value and `/wiki/moderators-guild`. Each item is shown or refused
    by its readers. — instant · player
40. **Restart the world.** Read every one back: `cd` lands home, the two `stargazers` groups and the subject's readers,
    the guild's roll with Alice and Bob, Bob's hire, Alice as Guild Clerk, the Speaker, case 1 and its jury, the show
    poll's totals, gig 1 claimed by Bob, Market Street's 5%, the handbook's revision, Dana as Surveyor General and the new locality, and the boot log showing any
    dropped stale indexes. — short · player

### Soak drive

1. An exclusive gig on the members' board sits claimed past the claim period (48 game-hours). It goes back to open
   under **the same number** on the same board. — span
2. Case 1's hold ends before a verdict. The case lapses at `/compact/court/cases/1`, and its jury closes under it.
   — span
3. Across three nightly resets, nothing created at a player's home or a guild's path is renumbered or moved.
   — span

## Acceptance criteria

- `cd`, `cd ~` and `$HOME` land every player in their own home, in both trees.
- A player's group, subject, draft, script and map are all under their home and reachable through `~`.
- Authorship of a document a player writes names that player.
- A guild's roll changes only by the hand of whoever holds the guild's path, or an admin they granted. Every other
  attempt is refused, naming the path.
- Two players may each have a group with the same name. Two packs may each ship an app with the same word, and naming
  a shared word lists the paths.
- A second archetype of one name is refused at install, naming both packs.
- `fit felling-axe` works in a freshly booted world.
- An application is readable by the applicant and the organization's appointing authority, and by nobody else.
  Simultaneous duplicate applications file once.
- A wand's look and a lounge sign's mark are unchanged. The bank and the mark are documents at their owners' paths.
- A guild appoints its own officer under its own body. A Compact office still refuses a non-Compact character, and a
  guild office does not.
- Every Speaker seated by election shows in `office list` and on the crawl.
- Every case, jury, bill vote, election and show poll is found under its owner's path and numbered in its owner's
  sequence. No ballot can be reached by any path or browse.
- A non-member cannot see the gigs on, post to, or claim from a members-only board. A member can.
- `job post watch … for <n> hours for <reward>` posts with the reward bound.
- Market Street's sales tax differs from the realm's, within the clause's range. A value outside the range is refused,
  and `config` refuses to set it.
- A wiki page is reached by its path and its old names. A guild's handbook is edited only by the guild's members and
  read by anyone.
- After a restart, all of the above reads back unchanged.
- The CMS shows each new branch under its owner, gated by the path's readers.

## Owner rulings on the open items (2026-12-17)

The owner took every recommendation (*"yes to both"*):

1. **A job board's rules are set by the pen over the place it stands in** — as for a door.
2. **The invented syntax stands:** `office list|assign|vacate … --in <body>` · `court … --in <court>` · `poll … --in
   <parent>` (default the show) · `house application <#> at <org>` · `treasury set <row> <value> --at <place>` ·
   `government`'s *Local law here* line · `group make <path>` · `wiki /wiki/<ns>/<slug>` as a page name.
3. **One roll:** the group at `/guild/moderators/members` *is* the guild's roll; the hire is the record of how you came in.
4. **The first local legal parameter:** Market Street's sales tax at 5%, set by the Minister of Finance's order; the
   Treasury and Credit Act bounds it at 0–15%.
5. **The guild's first office:** the Guild Clerk at `/guild/moderators/offices/clerk`, appointed by the Guild Master,
   players only; the charter gains a line establishing it.
6. **The show subject:** `/compact/executive/show`, held by the Office of the Prime Minister, which runs the show (W7):
   its moderators are the office's, paid by its appropriation; Pantera's Box Studios is the landlord only (a rent-free
   lease of the set and green room); the studio's 500z appropriation is repealed.
7. **W11 is in:** the locality tree under `/address`, its rows still rows, kept by a new Compact office, the
   **Surveyor General** (appointed by the PM; the statute gains a line establishing it). The owner on the gain: *"only
   if it's getting us something"* — what it gets is the pen over the map in one accountable seat (W11 above).

## Owner rulings at plan time (2026-12-17 — *"yes take all of them"*)

The plan's product gaps, ruled; the full list is in the plan's *Owner rulings* section:
- **The legislature pattern for paths under an owner:** the executive's organizations at
  `/compact/executive/organization/<name>` (the Office of the PM at `…/prime-minister`, the Ministry at
  `…/engineering`); a firm's own row at `/corpo/<firm>/organization`, its marks at `/corpo/<firm>/brands/<mark>`; an
  independent's mark beside its business.
- A bill's vote at `<body>/bills/<n>/votes/<version>`; an election's at `<body>/elections/<n>/vote`.
- The show: the studio's 500z re-appropriated to the Office (no new money); 1z an hour; a rent-free lease with no end.
- The three new law lines are drafted in the build and shown to the owner word by word before they land.
- `/ops/maintainers` holds only the owner, by public handle. Wiki pages are read-only in the CMS.
- Drive step 38b adds a B Street locality under `/address/saxonberg/…`.
- Unworded refusals: the build words them as reason rows and lists them all in the MR for review.
- No CMS author line; #247 proved at the record.

## Cross-references

- Seeding slates: [api-normalization-slate](../slates/tech-debt/api-normalization-slate.md) § *The path audit* ·
  [groups-by-path-slate](../slates/platform/groups-by-path-slate.md) ·
  [courts-slate](../slates/society/courts-slate.md) § *Courts by path* ·
  [forums-full-slate](../slates/platform/forums-full-slate.md) § 6, § 7 ·
  [wiki-slate](../slates/platform/wiki-slate.md) § *The wiki by path* ·
  [legal-code-slate](../slates/society/legal-code-slate.md) § *Settings by path* ·
  [prison-slate](../slates/society/prison-slate.md) § 3 ·
  [go-live-slate](../slates/platform/go-live-slate.md) § *Keys before the public push*
- Subsystems: [address](../subsystems/address.md) · [document-store](../subsystems/document-store.md) ·
  [forums](../subsystems/forums.md) · [shell-workspace](../subsystems/shell-workspace.md) ·
  [contract](../subsystems/contract.md) · [employment](../subsystems/employment.md) ·
  [governance](../subsystems/governance.md) · [floor](../subsystems/floor.md) · [court](../subsystems/court.md) ·
  [votes](../subsystems/votes.md) · [grouping](../subsystems/grouping.md) · [wiki](../subsystems/wiki.md) ·
  [magic-items](../subsystems/magic-items.md) · [studio](../subsystems/studio.md) · [corpo](../subsystems/corpo.md) ·
  [app-settings](../subsystems/app-settings.md) · [banking](../subsystems/banking.md) · [access](../subsystems/access.md)
  · [parcel](../subsystems/parcel.md)
- In flight: standing-make-play-requirements (build-4) · species-requirements (build-1)
- Issues: #58 · #195 · #207 · #221 · #247 · #265 · #281 · #342 (in); #254 · #319 (non-goals)
