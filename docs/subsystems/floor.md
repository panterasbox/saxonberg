# The floor

The floor is **a body's legislature**: how a member's bill becomes law,
how each of the body's houses counts it, how its executive signs or vetoes
it, and how a house elects its own seat. **A body is a `body` document at a
path** (bodies plan, D118–D119), kept by whoever holds the path, that
declares its shape as data — its houses (each a key, its names, whose roll
it counts and its seat), how many houses pass a bill, its executive and
its attester, where its laws live, its rule — and everything it does lives
under its path. Nothing in code names a house: `FloorLogic` reads the
declaration (`lib/governance/Body.ts`, served per path by
`BodyCatalogue`), and the lines take the names as facts.

**The Compact's legislature is the body at `/compact/legislature`**
(`elsewhere/compact/documents/legislature.body.yaml`, the platform pack's) and today the only
one: every act is in it. It is out of the fiction — the Compact is the meta
layer and says so — and its declaration names only the offices the law
prescribes: the Prime Minister (its executive), the three Speakers (its
houses' seats), the Clerk of the Courts (its attester).

**Every member sits in all three houses** — the Capital House, the Labor
House and the Consumer House — and a position on a bill weighs that
member's standing in each house's stock (`capital`, `labor`, `consumer`;
see [standing-ledger.md](./standing-ledger.md)). ⭐ **Each house counts by
the method its declaration cites from law** (`counts:` — the Labor House
by the double majority, Votes Act 4.1; the other two by standing, 4.4;
§ How a house counts). Zero standing weighs nothing: that is arithmetic,
not a gate. Nothing about the floor is held in memory: a bill
is a document, a position is a ballot, a seat is an office row, and every
stage is derived from them and the **game** clock.

Shipped by the floor build (2026-12); the requirements were
`floor-requirements` and the plan `floor-plan` (both retired at the sweep;
their decisions are cited here as D-numbers). Its slate is
[separation-of-powers-slate](../slates/society/separation-of-powers-slate.md).
The votes underneath are the one vote substrate ([votes.md](./votes.md)); a
bill's discussion and the house's room are subjects
([forums.md](./forums.md), [chat.md](./chat.md)).

## The pieces

| Piece | Where | Role |
|---|---|---|
| the body | `elsewhere/compact/documents/legislature.body.yaml` → the `body` document at `/compact/legislature` (kind `body`: shipped `{ dir: bodies, at: path }` — each file also states its `path:`, which must be where it is filed) | The Compact's declaration: three houses (`capital` · `labor` · `consumer`, each with its stock's roll, its cited counting method `counts: votes-act/<id>`, and its seat the house's Speaker office with the title *Speaker*), `passes: 2`, `executive: { office: prime-minister, veto: true }`, `attests: { office: clerk-of-the-courts }`, `laws: /compact/law`, `crawl: true`, no `rule:` (its rule is the `legislature.*` settings — D123). |
| `Body` · `BodyCatalogue` | `lib/governance/Body.ts`; `platform/idea/catalogue/BodyCatalogue.ts` (`/platform/idea/catalogue/BodyCatalogue`) | A body's declaration read into a value — its houses (`houseNamed`, `houseOf`), `shape()` for the ledger, the paths of its things (`billPath`, `electionPath`, `floorSubject`, `roomPath`) derived from its own path, and `ruleOver(defaults)`; the catalogue's `parse` refuses a malformed declaration at install and at save. |
| `FloorApi` ↔ `FloorLogic` | `api/floor.ts`, `platform/idea/api/FloorLogic.ts` (`/platform/idea/api/floor`) | The one facade for a body's floor (D1, D118): `docket`, `bill`, `draft`, `file`, `second`, `hold`, `drop`, `recuse`, `delegate`, `undelegate`, `delegations`, `amend`, `sign`, `veto`; `chambers`, `chamber`, `certify`, `holdCount`, `releaseCount`; `elections`, `election`, `stand`, `withdraw`, `closing`, `ballot`, `attest`; `settleBillsOf`, `calendarOf` (a body's elections as a public calendar), `seatHolder` (who holds a body's seat, for a `body-seat` authority — no turn, no walk, no reader: D151), `vacateSeatsOf` (a closed account's seats), `catchUp` (once per boot). Every static takes a trailing `inBody` — `--in`'s word: a body's path, or a trailing part of it (§ Bodies); absent: the Compact's. The election acts take their positionals as typed (`words`, D138). Every act reads its actor from the execution context and answers `{ ok, reason, facts }` (`FloorAnswer`), worded by the reason's row; an act in a body whose roll is its holder's asks that roll first (`floor-not-on-roll`, D128). Every read asks once whether the person may read the body's path (`document-read-denied`), then reads the books as the world (D152). One state per body (its turn, its wake `floor-wake:<path>`, its settled walk — D134). |
| `BillLedger` | `lib/governance/BillLedger.ts` | A bill's record read at one moment, against its body's shape (its houses' keys and `passes`): its stage, the version on the floor, each house's certification, and every event the clock has made due. Pure (D69). |
| `ElectionLedger` | `lib/governance/ElectionLedger.ts` | An election's record read at one moment: its phase, what is due, and every act's refusal. Pure (D82). |
| `Delegations` | `lib/governance/Delegations.ts` | One body's delegation record read at a moment: `rows(house?)`, `of(member, house)`, and `resolve(…)` — the ballots that count, who carries whom, the cap's even scaling, and what counted for no position (§ Delegation). Pure. |
| `HouseCount` · `RankedCount` | `lib/vote/` | The two counting rules of the vote substrate ([votes.md](./votes.md)): one house's count of a standing-counted vote, its next crossing and its certification walk; the rounds of a weighted ranked count. |
| the books | `DocumentApi.fileKept` (`filed: kept`) | A body's books (bodies D132; paths W2): the `bill` and `election` documents kept at paths derived from the body's own path — `<body>/bills/<n>`, `<body>/elections/<house>/<n>` — numbered by the kept transport's one sequencer inside the folder's turn (after a wipe, 1 again), owned by the title holder of the body's path (*a member files; the body keeps the book* — [document-store.md § The kept transport](./document-store.md)). `FloorRegister`, `fileInBody` and `highestNumber` are retired. |
| `FloorSource` | `platform/idea/source/FloorSource.ts` | The Govern screen's subscription source (§ The Govern screen). |
| views | `documents/cmd/governance/{bill,chamber,election}.command-view.yaml` | One word each, `category: governance`; controllers in `platform/idea/cmd/governance/{bill,chamber,election}/`. Afforded on `CitizenMixin` (every played body). |
| reason rows | `documents/reasons/floor/{bill,docket,chamber,pm,election,election/lines,told}/` + six at the folder's root | Every line the floor says (§ The words). |
| settings | `documents/settings/social/legislature.settings.yaml` | `legislature.*` (§ The settings). |
| the Capital House | `elsewhere/compact/content/legislature/organization/capital-house.yaml` + the claim in `pack.yaml` | The organization through which the Speaker holds the pen over `/compact/legislature/capital` (§ The room and the pen). |

## Bodies — `--in` (bodies W11, D122, D137, D138)

**Every `bill`, `chamber` and `election` command names its body with
`--in <body>`** — its path (`/guild/moderators`) or a trailing part of it
when that names one body (`moderators`, `guild/moderators`;
`GrammarApi.pathAmong`, the one naming rule) — and defaults to the
Compact's legislature. The option is declared **once, at each verb**: a
subcommand's scope includes the verb's options, so `bill --in moderators`
and `bill draft "…" --in moderators` both bind it (a field may not be
declared at both levels — D137's question, answered by the scope rule).
`bill file` needs no `--in`: the draft names its body (D139). A `--in`
that names that body is fine; one naming another is refused — `‹draft› is
a draft for the ‹body›.` (`floor-draft-other-body`; owner, 2026-12-12,
D196).

| typed | answer |
|---|---|
| nothing | the default body, `/compact/legislature` (D120) |
| a path | that body, or `There is no body called ‹word›.` (`floor-no-such-body`) |
| a trailing part one body's path ends with | that body |
| a part no body's path ends with | `There is no body called ‹word›.` |
| a part two or more end with | `‹word› names more than one body: ‹path›, ‹path›. Give the path.` (`floor-body-ambiguous`, the paths sorted) |

Bodies are found by their leaf (the `body` kind's card `word`) and are
nameable by anyone — the declaration is catalogued (D152); reading a
private body's books is what the readers gate.

**The house word, in a body of one house (D138).** `election`'s six acts
no longer require `house` at the parser: the controllers pass their
positionals as typed (`FloorApi.stand(words, inBody)` …) and the logic
takes the first as the house only in a body of several. So `election
stand --in moderators "…"` binds the statement where the house would be,
and is the statement. In a body of several houses, no house word — or a
word too many for the act — is **the line not fitting the view**: the
logic answers `shape-fall-through`, and `CommandContext.refuse` notes it
exactly as the binder does (`command-rejected`, the view's usage), so the
Compact's `election close` with no house says what it said when the
parser required one (the census's bare-subcommand bytes).

**A body with no executive, no attester (owner, 2026-12-12).** `bill sign`
/ `bill veto` answer `The ‹body› has no executive. Its bills pass by its
own majority.` (`floor-no-executive`); `election attest` answers `The
‹body›'s elections are not attested.` (`floor-election-not-attested`).

**`chamber --in` for somebody off a body's readers (R2, owner
2026-12-12).** Each house's seat's holder and its count, nothing else —
`The Moderators' Guild — Guild Master: Wren · members 9` (`Guild Master:
vacant` when vacant; `floor-chamber-count`): no quorum, no counts waiting,
no member's name (charter 0.4). A reader sees the full line. `chamber
<house> --in` and every other read stay refused with the store's line.

## The second body — the Moderators' Guild's government (bodies W12, D146–D150)

**The guild has its own root, `/guild/<name>`** (G-B1 — *"guild does not
live under compact. they're independent"*), the guild's own root as a firm has `/corpo/<firm>`: the
`saxonberg` pack ships the guild's `Organization` row at `/guild/moderators`
(`elsewhere/guild/content/moderators.yaml`) and its `body` document at the same path
(`elsewhere/guild/documents/moderators.body.yaml`) — a template row and a document at one
path are two trees, and neither shadows the other (`cms-same-path.test`).
The pack claims `{ extent: /guild/moderators, holder: { organization:
/guild/moderators }, readers: private }`; `/guild` itself is unclaimed, so
nobody holds it.
⭐ **Rescued to Saxonberg** (alpha-places, 2026-12-13): the launch-world fold
(!861, floor-bodies D212) had put the guild in `test-fixtures`; the alpha-places
merge moved its row, body document, ad and test and the claim into the live
`saxonberg` pack **at the same path** — a guild is nowhere, so its hall on
B Street and the members' room name it by title, and the path survived the move.

| the body | the guild's |
|---|---|
| houses | one — `members`, `roll: { group: /guild/moderators/members }` (paths D7: the roll IS the group, kept by the guild's pen; admission through the ad adds to it), by heads; its name the body's (*The Moderators' Guild*). ⭐ A body counts only a group kept under its own path (P29) |
| seat | `{ title: Guild Master, name: Guild Master of the Moderators' Guild }` — kept by the body: its holder is the latest `seated` event of its elections, vacant once that is `vacated` |
| offices | `<body>/offices/<key>` — the Guild Clerk (`/guild/moderators/offices/clerk`, charter 1.8 DRAFT), appointed by the Guild Master's seat (`office assign <who> clerk --in moderators`), held by any of a player's characters (no polity over `/guild`); while the Guild Master's seat is vacant the Clerk waits — the Prime Minister's fallback is `/compact`'s alone (paths D10, D22) |
| passes | 1 — no executive, no veto: the count's certification enacts (`1 passed — enacted.`, `Passed by the Moderators' Guild, ‹date›; enacted.`) |
| attests | the Clerk of the Courts |
| laws | `/guild/moderators/rules` |
| rule | every number its own (the placeholders' values), so the Prime Minister's `config` does not reach them; whoever holds the path changes them by writing the document |
| crawl, room, floor subject | none — a bill's discussion is `/guild/moderators/bill-<n>` (`forum moderators/bill-<n>`) |

**Who holds what.** The guild's appointing authority is a `body-seat`
(D150): the Guild Master; while the seat is vacant, its caretaker, the
Clerk of the Courts' office (and with that seat vacant too, the Prime
Minister, as every vacant executive seat's duties are). That one
authority decides admissions (G-B3) **and** holds the pen over
`/guild/moderators` — the body's declaration, the guild's row, its rules
— because organization-held title admits the organization's staff and its
authority, and a membership seat is not staff (D149, R1). Members read
the books (the claim's private readers admit the organization's people);
nobody off the roll does, but the bare `chamber --in moderators` count is
public (R2). Nobody at all edits a filed bill (`filed: kept`, its
ledger).

**Line for line**, the guild's surface is the Compact's with its names
filled in; the drive (`packages/wire/tests/floor-bodies.dirty.wire.test.ts`)
walks it — a caretaker's rule change, reads by member and stranger, the
election by heads, the seating, the Clerk's attestation, the Guild Master
taking over admissions and the pen, a guild rule filed, seconded, certified
and enacted under its own path beside a Compact bill of the same number,
and the restart.

⚠ **The deploy** (R4): the row moved from `/stuff/idea/Organization/the-moderators-guild`,
and the guild's hires (kept across resets, at `<org>/hires/<n>` since paths
W2) sit under the organization's path — a `content` reset, no migration.

## Bills

### A draft, filing, a second

- **A draft is a `law` document in its author's home**,
  `/home/<key>/bills/<name>` (D4), written by the plain `save` — the
  author edits it as any document. `bill draft "<title>"` makes a new
  law's skeleton (`instrument: directive`, `status: draft`, `version: v0`,
  no articles); `--amends <law>` copies the law found by its leaf under
  `/compact/law`, its own title and text kept, with `amends: <law path>`
  and `billTitle` beside them (D63). The name is the title's words,
  hyphenated. ⚠ The kernel names the law pack's kind in one constant
  (`LAW_KIND`); with `compact-law` absent the store refuses the kind.
- **Filing freezes the text** (D5): `bill file <draft>` (the author only;
  a path outside your home is *not yours to file*) strips the floor's
  markers (`bill`, `amends`, `billTitle`) and files a `bill` document at
  `/compact/legislature/bills/<n>` with `versions: [{ version: 1, body,
  author, filedAtS }]`. The draft stays where it is. `target` is the law it
  amends, or `/compact/law/<name>` for a new law. ⭐ **Nothing on the draft
  is trusted** (audit #2, #3, D215): the law it amends is found again at
  filing — a `law` under the body's own laws that the author may read, else
  *There is no law called …* — and a new law whose place already holds one
  is refused (`floor-law-exists`, *There is already a law at ‹path›.*), never
  overwritten. `draft --amends` asks the same read. The number is the
  highest filed plus one, read inside the write turn (after the nightly
  wipe it starts again at 1).
- **A second puts a version on the floor** and opens its vote (D6):
  public, counted by standing, its electorate the Compact characters,
  kept as a `vote` document at `<bill>/votes/<version>` (paths G4; the
  `about` string is gone — [votes.md](./votes.md)). Refused for any character of the
  author's own account, and for a member with no standing of any kind
  (D17 — the requirements' guard against alts). A second is not support.
- **Filing, seconding and holding a position are Compact acts** (D66):
  only an account's Compact character does them (*Only your Compact
  character takes part in the Compact.*); drafting and `amend` are not —
  a draft is a private paper.

### Positions

`bill support|oppose <n>` is `VoteApi.cast` on the version on the floor;
`bill drop <n>` is `VoteApi.drop`, which keeps the row answerless (it
counts nothing, and `everCast` still remembers it — § The Prime Minister).
One ballot holds its holder in all three houses: the count is asked per
stock.

### Recusal — `bill recuse` (the standing build, D38; Votes Act 4.3)

`bill recuse <n> [<house>…]` (all the body's houses when none is named;
`agents: refused`) files a `recused { by, houses, atS }` event on the
bill's ledger — **not a ballot**. In those houses the member's ballot
counts in neither test and toward no quorum, and the count lists them as
recused **with their measured stake**: their share of the last *closed*
standing week's units under the provisions this version changes against
the law it amends (`StandingApi.stakes`, gated to `FloorLogic`; a version
that changes no paying provision shows no stake). The latest recusal per
member wins and a second one unions its houses; `bill hold` (the same
answer included) files one with no houses, ending it — a position is held
in every house at once. `bill drop` holds no position, so it ends nothing
(Votes Act 4.3: only holding a position again does). A
recusal applies to an unstamped bill too. Voluntary today — the 20 %
threshold (`votes.recusal.threshold`) binds from ratification and projects
nothing. A recused Prime Minister wrote no ballot, so keeps the veto.

### Delegation — `bill delegate` (the standing build, D40; Votes Act art. 5)

`bill delegate <who> [<house>…]` (`agents: refused`) names a member of the
named houses' rolls (`GrammarApi.nameAmong`, never yourself): from then on,
on any bill where you hold no position and have not recused, your ballot
**follows theirs, house by house, and through their own delegation**; your
own position always overrides it. `bill delegate --clear [<house>…]` ends
it (every house you follow someone in, when none is named); `bill
delegates` lists whom you follow and who follows you. Who delegates to
whom is public (5.4); **an election never follows a delegation.**

- **The record** is a `delegation` document filed through
  `DocumentApi.fileKept` (`filed: kept`, paths D3) at `<body>/delegations/1` — a growth-only ledger
  of `delegated` / `cleared` events keyed by account (`account:<id>`),
  `wipedWithAccounts: true`.
- **The resolver** (`Delegations.resolve`, called by `FloorLogic.countOf`)
  maps rows through each house's roll: a cycle, a delegate off the roll or
  a recused delegate gives no position. A followed ballot weighs the
  delegator's own standing, counts as a head where they meet the head
  floor, and ramps from the latest of the position and every delegation on
  its chain (5.2).
- **The cap** (`votes.delegation.cap`, 10 % of a house's standing, Votes
  Act S.1): past it, **every** delegation a delegate carries is scaled down
  evenly (5.3), and the count line says so (*… carries more than 10% of the
  house's standing, so each delegation … counts at 19%.*).

### Versions — `bill amend` (D7, D64)

`bill amend <n>` copies the version on the floor into a new draft,
`bill-<n>-amendment`, marked with the bill's number. Filed, it is appended
to the **same** bill as its next version, seeking a second; the old version
stays on the floor until the new one is **seconded** (N3) — then the old
vote is closed, and no position and no certification carries. A bill still
seeking its first second has nothing to stand beside and is refused; a
lapsed or enacted bill cannot be amended.

### The stages (D3, D65, D70)

A bill's stage is a pure function of its versions, its events and the
clock — never a stored field: **seeking a second · on the floor · passed ·
vetoed · enacted (signed · by silence · overridden) · lapsed**. The events
a bill grows (`ledger: { grows: [versions, events] }`) are `seconded`,
`crossed`, `voided`, `certified { by: itself | the Speaker, support%,
oppose% }`, `held { reason }`, `released`, `vetoed { reason }`, `enacted {
how }`, `written` (its law is done with), `lapsed { how: unseconded | floor }`. *Passed* is
derived (a version's second certification), never appended. An event kind
the ledger does not know throws.

- A version seeking a second lapses `legislature.secondLapseSeconds` after
  it was filed.
- A bill on the floor that has not passed lapses
  `legislature.floorLapseSeconds` after its **first** second — an
  amendment does not reset it, and a vetoed bill has passed, so it stays on
  the floor until overridden (D71).

### Enactment (D8, D77)

`signed`, `enacted by silence` and `overridden` each call
`DocumentApi.enactLaw(billPath, 'law')` — gated to `FloorLogic`, the path
pinned to a `bill` whose `enacted` event is already filed (the pin). It
writes the enacted version's body to the bill's `target` through the one
write funnel (`by: 'enactment'`), with `status: in-force`, the next
`version` (`v1` for a new law) and `enactment: { process: 'enacted', body:
'the legislature', when, deliberation: [the bill's path] }`. It refuses a
target that holds another kind. ⭐ Since the pin needs the event filed
first, `append` asks what the write would refuse (the target under the
body's laws, nothing there but a law) **before** it files `enacted` — an
enactment is never recorded that cannot land (D215). The law carries no wipe marker: an enacted
law outlives the night its bill does not (its `deliberation` then points at
a wiped path — accepted, G18).

### How a bill prints (D67, D68, D75, D78)

`bill <n>` prints the version's text through the law kind's `paper`
template, then — for an amendment — *Diff against ‹law›:* and the changed
lines marked `+`/`-` (`DocumentApi.diffOf(path | null, kind, data)`, a
longest-common-subsequence over the two papers' lines). Then each house's
count, the Prime Minister's part, the positions by name with each
member's weight per house, and the discussion (`forum bill-<n>`). The
docket lists *Seeking a second*, *On the floor*, *Awaiting the Prime
Minister* (each *none.* when empty) and *Recently* (omitted when empty;
every closed bill of the day, newest first, and a veto while the vetoed
bill is still on the floor).

### ⭐ Provision lines carry links and mentions (forums build, W9b)

At `bill file` (a new bill or a later version) each provision's `text` is
**stamped as its author** under the `none` policy: the line escaped whole,
`[[…]]` stamped as a reference (`[[law:votes-act]]` → the law's board), an
`@name` the author knows as a mention, a bare web address as a web
reference — and **no other markup**, no headings, no emphasis (owner,
after W8/W9: so the line diff stays honest). ⭐ **The law text stays as
typed**: the stamped lines are kept beside it on the version
(`BillVersion.marked`, provision id → MML), so `diffOf` compares exactly
what was written and enactment copies a plain law. `BillView` gains
`textMml` / `diffMml` (one-for-one with `text`/`diff`; a removed `-` line
is the law's own, shown as written), and the Govern bill page renders
those through `MmlRenderer` — a link opens `forum read`, a mention
`score`. The CLI `bill <n>` still prints the source lines (`[[law:…]]`,
`@Bo`). An ambiguous name refuses the filing with the stamp's own row. A
mention in a bill **notifies nobody** (not ruled — as a release's).
`WikiApi.stamp` admits `FloorLogic`.

## The houses

### How a house counts — cited from law (the standing build, D35–D37)

A house's `counts:` names a `<law leaf>/<provision id>` carrying a
`counting:` block; `BodyCatalogue.parse` requires one on every house and
refuses the retired `weighs`, and `FloorLogic.bindMethods` resolves it
when it reads the body — **the body's own laws root first, then the
Compact's** `LawCatalogue` — refusing aloud a citation that names no
method, or a by-standing method over a seat's or group's roll. The method
decides the weighing: `heads` (4.5) weighs one each, anything else by
standing; a holder roll is always heads. Its numbers (the head floor, the
delegation cap) are **the defining law's** settings; a key no law sets is
a defect (no code default).

| method | carries when | shipped on |
|---|---|---|
| `double-majority` (Votes Act 4.1) | yea outweighs nay by standing **and** yea outnumbers nay by head — a head being a ballot whose account holds at least `votes.labor.headFloor` (100, 4.2) | the Labor House |
| `standing` (4.4) | yea outweighs nay by standing | the Capital and Consumer Houses |
| `heads` (4.5) | yea outnumbers nay, one ballot to an account | the Moderators' Guild |

⭐ **A bill counts by the methods it was seconded under**: the `seconded`
event stamps each house's method as numbers, not keys (`{citation,
version, kind, headFloor, delegationCap}`), so a law amended mid-bill does
not move a count. `HouseCount` carries `headsFor`/`headsAgainst`,
`carriesByStanding()`, `carriesByHead()` and `failedBy()`; the double
majority is computed in `FloorLogic.doubleMajority` (bound to Votes Act 4.1
for the probe — [standing-ledger.md](./standing-ledger.md)). **The count
lines** print after each stamped house's own line — the method, the two
tests (*fails by head*), the recused with their stakes, the delegates —
from `reasons/floor/count/`.

### The count (`HouseCount`, D10, D45, D62)

One house, one vote, one moment — the full rule is in
[votes.md § The count by standing](./votes.md): a position weighs `scalar
× clamp01((atS − sinceS) / buildPeriodS)`; `present` is the unramped
scalars of everyone holding a side (there is no abstention, G6); `total`
is the house's roll; `quorumMet = total > 0 ∧ present ≥ quorumShare ×
total` (an empty house — the Labor House at go-live — has no quorum);
`carries = quorumMet ∧ support > oppose ∧ support ≥ carryShare × total`.
Quorum prints in weight (*quorum met (2,500 of 2,500 has taken a position;
833 needed)*).

**The roll** (D13, D41) is `StandingApi.rollOf(stock)`: every account's
Compact character with standing in the stock, read as the world. Who has
standing is tracked (`standing.roll`, sweep-2 K15), and their accounts are found
by character. Gated to `VoteLogic`.

### Certification and the window (D15, N1, D72, D82, D83)

A count that **carries** is a crossing (`crossed`). At the crossing plus
`legislature.certifyWindowSeconds` the house counts again: if it **still
carries**, it certifies itself (`certified { by: itself }`); if not, the
crossing is void, and the next time it carries a new window starts (N1).
What the count does in between does not matter. **A certification is
final** for its version. A bill is never certified *not carried*; a version
that does not pass lapses.

The chain — crossing, window, certify-or-void — is one walk,
`HouseCount.walk`, shared by a bill's houses and an election's closing
count. ⭐ **No crossing is stamped before the last reading** (D83): the
walk floors a new crossing at the floor's last reconcile in this process —
or, after a restart, the record's newest event — so a standing changed
between readings never reaches back past the reading before it.

**The Speaker's acts** (D73, D76): `chamber certify <n>` certifies early
(inside a window, while the count carries); `chamber hold <n> "<reason>"`
stops self-certification with a public reason; `chamber release <n>` lifts
it — and a release past the window's end decides the count **at the
release** (certified if it still carries then, else void). Each asks
`CompactApi.holdsOffice(actor, speaker-<house>-house)` first, and acts in
the house whose seat the actor holds. With the seat vacant `holdsOffice` is
false for everyone: no one certifies early or holds, and **no code path
lets the Prime Minister stand in** — the PM holds no Speaker seat.

### Passage and the Prime Minister (D16, N2, G8)

Two houses certified → **passed**, and the Prime Minister's window opens
(`legislature.vetoWindowSeconds`). A third house certifying while the bill
is with the PM is recorded and changes nothing.

- `bill sign <n>` and `bill veto <n> "<reason>"` ask
  `holdsOffice(actor, 'prime-minister')` and the window.
- ⭐ **The PM cannot veto a bill they took a position on** — **ever**, on
  any version, including before they were PM: `VoteApi.everCast(<every
  version's vote>, <the PM's account>)`. That is why `drop` keeps the row.
  ⭐ **A delegation counts as a position**: a delegation of the PM's that
  yields a position in any house on the version on the floor refuses the
  veto too (D40). A recusal does not (it writes no ballot).
- **Silence** at the window's end enacts (`enacted { how: silence }`).
- After a **veto** the bill stays on the floor, and **all three houses**
  certified override it — at once if three already were (N2).

## Elections of the Speakers (D30, E1–E7)

**Nobody runs a house's election — the house does.** One `election`
document per vacancy, filed at `/compact/legislature/elections/<stock>/<n>`
(D87 — the folder is the house's stock: `capital`, `labor`,
`consumer`), made by the first act that needs one (`stand`, `close`,
`keep`). Its votes lie under it (paths D26): the closing count at
`<election>/closing` (then `closing-<k>` when reopened), the ranked vote at
`<election>/vote` (then `vote-<k>` for a runoff). Its events: `stood { subject, statement }`, `withdrew`,
`closing-opened { vote }`, `crossed`, `voided`, `closed`, `vote-opened` /
`runoff-opened { vote, closesAtS, candidates }`, `counted { winner | tied
}`, `reopened { why }`, `seated`, `attested { by }`, `vacated { subject, why }`.

1. **Nominations are open while the seat is vacant.** Any member of the
   house stands with a statement (`election stand <house> "<statement>"`)
   or withdraws, while they are open.
2. **The house closes nominations by a bill's count** (E1): `election
   close|keep|drop <house>` hold a position on a closing vote — public, by
   standing, in the house's one stock — counted by `HouseCount` and
   certified by D15's walk with the seat vacant (so it certifies itself).
3. **The vote** (E2) opens at that moment for `legislature.speakerVoteSeconds`:
   secret, changeable, **ranked**, weighed by the house's stock, the Compact
   characters' (`election vote <house> <name> [<name> …]` — names resolved
   among those standing; a stranger or a repeat refused before anything is
   cast, D44). It closes on the first read at or after its time.
4. **The count** (G5): at the close, inside the vote's turn, `VoteLogic`
   pairs each slip with its member's scalar **as it stands then**, in
   memory, runs `RankedCount` (D46: more than half of the weight still
   standing wins; the least-weighted drop together; answers left all level
   tie; an exhausted ballot counts for no one), writes each round's totals,
   and seals the ballots shuffled. **No weight and no name is ever stored
   or published**: `election <house>` prints each round as shares of the
   weight behind the candidates in it, and the rankings as `1. Wren, 2.
   Ash`, ballots joined by `; `.
5. **Seated** (D27, D86; paths D9): the winner is seated by
   `CompactApi.seatElected(bodyPath, houseKey, playerId, electedBy,
   seatTitle, seatName)` (gated to `FloorLogic`), which asks the polity
   check over the body's path (the Compact character, under `/compact`),
   then the floor writes the `seated` event — ⭐ **the seat is KEPT by the
   body**: the Speaker's holder is the latest seating in the house's
   election record, never an `office_holders` row (the Speaker office row
   stays, the law creates it, and the registry reads its holder from this
   seat; it is tracked from the election records, `floor.seatHolder`, and any
   record filed, struck or wiped has it read again) — and announces it through the one emitter of `Events.OfficeChanged` — the
   crawl's elected line, *The Capital House elected Wren as its Speaker.*
   A tie opens a **runoff** among the tied for another window.
   ⭐⭐ **An office seat only in the body its office names** (audit #1,
   D213): the `office` row's `electedIn` names the body whose vote seats it
   (the Speakers: `/compact/legislature`; the Prime Minister: none). The
   floor refuses a body whose office seat names another body when it reads
   it, and `seatElected` asks again — so nobody holding a path declares a
   body that seats itself in a Compact office.
6. **Reopened.** Nominations open again — those who stood still stand
   (D89), and the closing count starts afresh with a new vote — when the
   closing count certifies with nobody standing, when nobody votes, when
   the winner is no longer their account's Compact character, or when
   nobody votes in a runoff. `election <house>` heads the reopened
   nominations with why (W8; the owner's words, 2026-12-11):

   | why | line |
   |---|---|
   | `nobody-standing` | *Nominations closed with nobody standing. They are open again.* |
   | `empty-vote` | *Nobody voted. Nominations are open again.* |
   | `winner-ineligible` | *‹name› can no longer take the seat. Nominations are open again.* |
   | `empty-runoff` | *Nobody voted in the runoff. Nominations are open again.* |

   A ranked vote may have **one** answer (D88): a sole candidate still needs
   a ballot to win.
   ⭐⭐ **The seat falls vacant when its holder closes their account**
   (sweep-2 review). `FloorApi.vacateSeatsOf` (the account closing's alone,
   beside `CompactApi.vacateSeatsOf` for the appointed offices) files
   `vacated { subject, why: account-closed }` on the record of the election
   that filled the seat, so a cold replay answers vacant and never the old
   holder. What was decided stays on that record. Nominations are open, as for
   any vacant seat: *each chamber alone chooses its Speaker* (constitution
   III.5). Until it does, nobody has the Speaker's duties and the house's
   counts certify themselves, so a count the departed Speaker held is
   `released` as they go. One who
   only stood for a seat withdraws; if the vote was already open they can still
   be ranked first, and the count then answers `winner-ineligible`.
7. **Attested** (E3): `election attest <house>` — refused unless the actor
   is the **seated** Clerk of the Courts (`officeHolderOf`, never
   `holdsOffice`, whose vacancy walk would pass the duty to the PM). With
   the Clerk's seat empty the election stays unattested; **the seating
   never waits on it**.

## The room and the pen (D25, D84, D85)

The Capital House's room is the subject `/compact/legislature/capital`
(the platform pack's `elsewhere/compact/documents/legislature/capital.subject.yaml`; forum and chat lit,
public). Its pen is held through an `Organization`,
`/compact/legislature/organization/capital-house`, whose appointing
authority is the Speaker's elected seat, and the pack's claim `{ extent:
/compact/legislature/capital, holder: { organization: … } }` — so the pen
follows whoever the house elects, with no write, and nobody holds it while
the seat is vacant. ⭐ **The executive's override does not reach it** (D85):
the proprietor test gives the Prime Minister every organization **except**
one an elected seat heads, so the PM can neither write nor set readers at
the house's path ([access.md](./access.md)). The other two houses have no
room or pen yet (a deferred seam).

## Where the talk is — subjects at paths

The floor's discussion rides the subject layer ([forums.md](./forums.md)
§ The Subject layer, [chat.md](./chat.md)): the floor is
`/compact/legislature/floor` — ⭐ the legislature's title, held through the
Sergeant at Arms' organization (standing W4, D42; it was the executive's
`/compact` claim), so the pen follows the Sergeant's seat (the Speakers',
the Prime Minister's while there are none) and the floor deputies reach its
channels ([moderation.md](./moderation.md) § The seat); each law's subject sits under it
(`…/floor/standing-act`); **a bill's subject** (D24) is
`…/floor/<law leaf>/bill-<n>` for an amendment or `…/floor/bill-<n>` for a
new law, made by `FloorLogic` at filing through `SubjectApi.makeFor`, the
ordered forum lit, one across its versions, marked `wipedWithAccounts`.
`forum read bill-12` finds it by its leaf.

⭐ **A subject is named by the shortest trailing part of its path that is
unambiguous among those you may read** (bodies D154–D155, the owner's
G-B8): `forum read moderators/bill-3` beside `forum read
standing-act/bill-12` — `GrammarApi.pathAmong` names one path by a
trailing part (whole segments; a word starting `/` is the path itself),
and `SubjectApi.resolve` uses it for any word with a `/` in it; a single
word resolves exactly as before (its leaf, `GrammarApi.nameAmong`).
**Every printed hint is the shortest suffix for its reader**:
`BillView.discussion` carries the subject's *path*, and `bill <n>`'s
`Discussion: forum ‹name›` is worded in the reader's own frame by
`SubjectApi.nameFor` (`GrammarApi.shortestSuffix` among the subjects they
may read sharing its leaf) — never a name worded once and kept for another
reader (risk F). The Govern card names it the same way from the subjects
the screen already holds.

## Reconcile on read (D11, D12, W8)

Every `FloorApi` call first **reconciles**: for each open bill and each open
election it appends what the real clock has made due — crossings,
certifications, voids, enactment by silence, the override, lapses, the
election's steps — **each stamped with its true time**, once (append if
absent), in one write turn for the whole floor (re-reading the record
inside it). Then it arms one `ScheduleApi` wake at the next deadline
(replaced on each arm), which reconciles again. ⭐ **The wake is a hint; the
read is the truth**: a wake that is late, lost or never armed changes
nothing but how soon the notices go out. Nothing is persisted but the
events.

⭐ **An enactment is on the open list until its law is written** (sweep-2 D214). The
bill's `enacted` is filed first, then the law, the vote's close and the notices; a
server that stopped between the two left a bill that said enacted and no law, and
nothing asked again. Now the next reconcile finds it (the boot's catch-up first of all)
and finishes it once. A write that keeps failing is a diagnostic and is tried again
every five minutes. ⭐ The law itself is written ONCE, and the bill says so (`written`,
D229): a step after it that keeps failing keeps the bill on the list, and no later try
puts its text back over a law a later bill enacted. One whose write never landed is not
written over a later one either. ⚠ A law changed by hand between a bill's enactment and
that first write IS written over: nothing dates such a change against an enactment. In an election, somebody whose account closed during the vote is out
of a tie too: one left standing has won.

⭐⭐ **The floor catches up before the doors open** (#319, sweep-2).
`FloorApi.catchUp` reconciles every `body` document once per boot, on
`AppBootstrap`'s line after the money's audit, while no person can act: what
ended while the server was down is counted there, stamped with its true time,
and each body's wake is armed again. It is exact for a guild's vote too. A
group keeps no date for when a member came, but nobody can join or leave while
the server is down, so the roll read there is the roll at the close. A body
that fails is said in the log and to whoever keeps it, and the rest go on. It
is a line of the boot's sequence and not a `boot:` entry: nothing stays
resident for it. The log line says what each body cost.

⭐⭐ **The floor keeps REAL time** (front-page D1–D7, 2026-12-23). Every
time — filed, crossed, a window's end, a vote's close, a ballot's `sinceS`
— is epoch seconds off `WorldClockApi.wallNowMs()`: a seven-day vote is
seven days of a voter's life, not forty hours. A view carries each as
`FloorWhen { at, words }` and a line as a `<when>` tag
([messaging.md](./messaging.md)), so a reader sees their own zone. A drive
stages it with `testharness wall-advance <dur>` (the wire harness's
`advanceWallClock`); `advanceWorldClock` moves none of it. Reads queued
behind one another join a reconcile that is queued and not yet started
(W7, D95).

⭐ **The floor skips the walk when nothing is due** (W8, D101). A walk is
skipped while the floor is *settled*: the last walk left the earliest
moment anything falls due (or none), no write has happened since — every
filing and every position cast or dropped unsettles it, the same calls that
poke the Govern screen — the real clock has not reached that moment, and the
floor's settings (the windows and the rule) read the same, and no standing
has changed (`StandingApi.revision()`, D108). A skipped read still counts as
a reading for D83.

⭐ **One roll per stock per walk** (W8, D102). The walk reads each house's
roll once (`StandingApi.rollOf`, the three in parallel) and keeps it until
the next walk; every count in that walk and in the reads that follow uses
it. A vote's positions (`VoteApi.positionsOf`) are read once per vote until
the next walk or write, and the names a read prints once per walk; the
floor builds each house's `HouseCount` from the two itself (the count
`VoteApi.houseCount` makes, which reads the vote, its ballots and the roll
on every call). A walk that something wrote during does not settle the
floor — the next read walks again and finds it so. Measured: a floor read on a world
with ten bills and fourteen accounts took 5–17 s before; after, a read of a
settled floor takes 0.3–0.7 s, and the first read after a write — which
walks it — about 3 s.

⭐ **A standing change unsettles the floor** (D108). `StandingApi` counts
every standing write in the process — an append, the grant and its regrant,
a scoring pass, every ledger line (a gift, an award, a reversal, a refold,
an account's holders re-answered) and a staged figure — and the floor keeps
that `revision()` with what its last walk left: when it has moved, the next
read walks and re-reads the rolls; a walk a standing changed during does not
settle. No event, no listener, no world read — a counter, read only by
`FloorLogic`. ⚠ Decay moves no counter: a fading figure reaches the floor
at its next walk (a write, a deadline or a restart).

## Notices, the crawl, the front page

- **The author's notices** (D33, G12): a bill's author is told when it is
  seconded, carried (a house certified), enacted, vetoed or lapsed — worded
  by `documents/reasons/floor/told/floor-notice-*` and filed as news of the
  kind `/platform/news/bills` (`SocialApi.notice`), away or not; the bill
  keeps no mark. ⭐ A body only some may read says **the bill's number and what
  happened to it, and nothing else** (owner, 2026-12-28): the author is told
  though they are away or have left, and what is filed names no body, member,
  house or reason. As an author signs in, the bodies holding their bills are
  brought up to now (`settleBillsOf`), so a window that ended while nobody
  read the floor is news on that screen.
- ⭐ **The results feed**: a body that names a `resultsFeed` (a read-only channel
  under its own path) posts the same lines there for anyone who joins it, and the
  office's own sentence when an election seats somebody (`ChatApi.announce`;
  [chat.md § Feeds](./chat.md)). Any body may; only the Compact's reach the crawl.
- ⭐ **An enactment finished again tells nobody twice** (`finishEnactment`, after a
  crash or a step that failed). The author's entry and each follower's forwarded one
  are filed at keys of their own, and the feed's ring holds its line by its key. The
  houses that carried it are told again with it, so "carried", recorded in the same
  pass and not yet told, is not lost. The ring is memory: after a crash the feed's
  line is said once more, as the floors catch up, before anybody is let in.
- **The crawl** (D26, D79): a certified carriage (by itself, or by its
  Speaker), an enactment and a veto are offered to every host on air by
  `StreamApi.offerRealmLine({ key, source: 'floor', text })` — a call, not
  an event (P17). ⭐ Only a body of the Compact's crawls: `crawl: true` is
  refused at parse off `/compact` (audit #1, D214). ⚠ Wired, **not driven**: the blocking drive casts no
  streamer.
- **The front page**: the Speakers' elections are rows of *Coming up*
  (`FloorApi.calendarOf` — [calendar.md](./calendar.md)).

## The settings

Declared in `AppSettingKeys`, valued in
`documents/settings/social/legislature.settings.yaml` (merge-missing: a `config`
change is never overwritten), read on use. Each is the requirements'
placeholder and the Prime Minister's `config` until the Rules of the Floor
are law.

| key | value | says |
|---|---|---|
| `legislature.carryShare` | `0.3333` | support must reach this share of the house's total weight, and exceed oppose |
| `legislature.quorumShare` | `0.3333` | this share of the total weight holds support or oppose |
| `legislature.secondLapseSeconds` | `1209600` (14 days) | a filed version with no second lapses |
| `legislature.floorLapseSeconds` | `5184000` (60 days) | a bill on the floor that has not passed lapses |
| `legislature.vetoWindowSeconds` | `604800` (7 days) | the PM's window; silence enacts |
| `legislature.certifyWindowSeconds` | `259200` (3 days) | a crossing certifies itself at its end if it still carries |
| `legislature.speakerVoteSeconds` | `604800` (7 days) | a Speaker election's vote |
| `conviction.buildPeriodSeconds` | `604800` (Standing Act S.4) | a position's ramp to full weight — **set by law** (`config` refuses it, `set-by-law`) |
| `votes.labor.headFloor` | `100` (Votes Act 4.2) | standing an account needs for its ballot to count as a head — set by law |
| `votes.delegation.cap` | `0.1` (Votes Act S.1) | the share of a house's standing one delegate carries before scaling — set by law |
| `votes.recusal.threshold` | `0.2` (Votes Act 4.3) | binds from ratification; uncodified, so projects nothing |

*The second's requirement* (some standing of any kind) and *the threshold's
basis* (the house's total weight) have one value each and are code.

## Persistence — dying with the accounts (D32, G18)

| piece | collection | the nightly reset |
|---|---|---|
| a bill, an election, a bill's subject | `documents` | **wiped** — each carries `wipedWithAccounts: true`, and `documents` is `wipe-except { data.wipedWithAccounts: null }` |
| a floor vote | `documents` (a `vote` document under the bill or election, paths W7) | **wiped** — the same marker |
| each of its ballots | `ballots` (keyed by the vote's path) | **wiped** — `wipe-except { wipedWithAccounts: null }` |
| a seat | the election's own record (a kept seat, paths D9) | wiped with the election (a fresh vacancy opens fresh nominations) |
| a body's delegation record | `documents` | **wiped** — `wipedWithAccounts: true`; a row whose account is off the roll counts nothing |
| an enacted law; a draft in a home | `documents` | kept (no marker) |
| staged standing (a test world) | memory | lost at a restart |

No code in the reset job: the schema docs' filters
([persistence.md](./persistence.md)). Every other document, poll and jury is
kept exactly as before.

## The words

Every line is a reason row whose text is the requirements' transcript or
its *The words* section, verbatim — the build wrote no line of its own.
The folders are families (`lint:folders`, 25 a folder): `bill/` (the acts'
replies and refusals), `docket/` (the docket's and a bill's lines), `pm/`
(the Prime Minister's acts and lines), `chamber/` (the houses), `election/`
and `election/lines/` (the elections' acts and the lines `election`
prints), `told/` (the author's notices and the crawl's lines), and the two
substrate refusals at the root (`floor-not-compact`, `floor-vote-not-open`).
A date prints through one formatter in `FloorLogic` (G14). A missing
reason on `veto` or `hold` is the logic's refusal (*A veto needs a
reason.*), not the usage line — the parser does not require it (D76).

## The Govern screen (S16, S19)

`FloorSource` keeps one **scope** current per subscription — `docket`,
`bill` (by number), `chamber` (one house or all three), `election` (one
house or every seat) — each answer `FloorApi`'s own public read, pushed
whole under the scope's word when it changed (D93). It is told by a method
call: `FloorLogic` pokes it after every filing and every position cast or
dropped (D94). The client's `GovernStage` (rail · page · bill panel) and
`GovernPhone` never decide who may act: a button shows by the stage a
record is at, and the law's refusal answers in the terminal (D96) — but
for a SEAT's buttons (D115). See [client-shell.md § Govern](./client-shell.md).

⭐⭐ **A scope naming a body is read per viewer** (bodies D141, D178).
Every scope takes `in` (the body, as `--in` names it). The default body's
scopes (no `in`) are read once for everyone, with no viewer; a scope with
`in` is read like `mine` — by the subscription's own body as itself
(`Citizen.ownFloor(read)`, the source's read run with that body's own
right to read) — so a reader and a non-reader of a private body subscribed
to the same scope in one flush each get their own answer, the books or the
store's refusal (which ends their subscription), and no private body's
read is ever shared. A floor poke carries the body written (`FloorPoke`:
its path, and whether it is the default): the default body's scopes
re-read for it, a named scope for a body its word names. ⚠ The screen
serves a body's readers (D152): a non-reader's `chamber` read (R2's
counts) is a refusal here — the counts are the terminal's line.

⭐⭐ **`mine` — the one scope that is not everyone's** (W8b, D114–D115; the
owner, 2026-12-11). The viewer's own position on each bill on the floor,
the ranking they cast in each open Speaker vote, and the seats they hold
(`FloorMine`). `FloorSource` reads it per subscription, never shared, by
asking the subscription's OWN body (`Citizen.ownFloor`, gated to the
source) to read itself (`runAsSelf` → `FloorApi.mine`, gated to the citizen
reading itself); the ballot comes from `VoteApi.ownRanking`, keyed by the
actor's own slip (`slipOf(n, account)`) — no argument can name anybody, it
writes nothing, and a closed vote's slips are gone (G5 holds: the secrecy
property test reads every voter's own back). A floor poke re-reads every
`mine`; a ballot pokes its voter's body alone, which re-reads only theirs
and no public scope. ⚠ A seat changed outside the floor (`office`) reaches
an open screen at the next floor write or a re-opened page.

## Pitfalls

- ⚠ **Decay does not wake the floor** (§ Reconcile on read, D108): a
  standing write does, a figure fading with time does not.
- ⚠ **Staged standing is memory only** (D31): a restart drops it, and a
  read before restaging reconciles with zero standing — a waiting crossing
  could be voided. Restage before the first floor read.
- ⚠ **A wall jump over several deadlines is one read** (front-page D39):
  production wakes at each, a jump settles them all at once, so a drive
  jumps in short steps and reads between.
- ⚠ **A blocking drive's clock moves a game day at most** — a drive
  shortens the windows with `config` and `conviction.buildPeriodSeconds`
  (now set by law) with `testharness setting` (D81; standing W5-12); the real windows are the soak drive's
  (`floor.soak.dirty.wire.test.ts`, which also states that decay is not
  exercisable at go-live — no stock decays).
- ⚠ **`HouseCount.nextCrossingS` assumes the ballots as they stand.** A
  position cast, changed or dropped unsettles the floor and the next read
  re-walks; nothing else moves a predicted crossing.
- ⚠ **A greedy arg keeps its quotes.** `bill draft`'s title, `veto`'s and
  `hold`'s reason and a statement are one word or a quoted phrase, whose
  quotes are its edges (D100).
- ⚠ **Every account that has arrived holds Play's membership line**
  (Standing Act B.4, never fades), so "a member with no standing" in the
  Consumer House needs a staged zero.
- ⚠ **A record filed before the floor kept real time holds game seconds.**
  There is no conversion (pre-alpha): the deploy that lands it resets.

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| a suit against a hold | the `held` event's `by` and `reason` | separation-of-powers-slate § 7j |
| seals' encryption and the disclosure | readers on the Speaker's extent | § 7q rule D |
| verifiable voting | `Ballot`'s sealed rows | voting-slate § 2 |
| the secret-ballot list for bills | `askOwned`'s `secrecy` (a bill always asks `public`) | § 7b |
| committees, bylaws | `HouseCount`'s rule argument | § 7d, § 7l |
| bill types narrowing a delegation; the recusal threshold from ratification | a delegation row's `house`; `votes.recusal.threshold` | delegation-slate; labor-standing-slate § 9c |
| typed clauses, derived reports, watches | a version's `body` | § 7a, § 7b |
| the Labor and Consumer Speakers' rooms and pens | one organization row and one claim each | § 7q |
| decay and the rolls; each stock answering its own roll | `StandingApi.rollOf` | § 7q item 3; api-normalization-slate Part 8 |
| a true merge of subjects | `closed.continuesAt` | later |
| a reset rule by kind (not a marker) | `wipedWithAccounts` | data-and-backups-slate |

## History

- **The front-page build (2026-12, MR !927)** — every floor time moved from
  game seconds to real ones; the public calendar.
- **The forums build (2026-12, `ebdfc0fd76`)** — provision lines stamp
  links and mentions (`BillVersion.marked`, `textMml`/`diffMml`).
- **The floor build (2026-12)** — W0 the Labor House, the faucets off, the
  consumer grant, staged standing; W1 the vote substrate's standing and
  ranked counts, the conviction store folded in; W2–W3 subjects at paths;
  W4 the bill; W5 the houses, certification, the PM, the notices, the
  front page; W6 the election, the room, the pen; W7 the Govern screen; W8
  the restart drive, the reconcile skip and one roll per walk, the
  election's reopen lines.
- **The standing build (2026-12, `86db7d5e61..5aa4de33a3`, MR !890)** —
  W10: a house's `weighs` replaced by a counting method cited from law
  (`counts:`), stamped on the bill at its second; the double majority;
  `bill recuse` and liquid delegation (`bill delegate`, `--clear`, `bill
  delegates`); the veto's second rule; the count lines. The consumer
  grant's `consumer_events` is gone (Play is ledger lines).
- **The paths build (2026-12, `caf50648df..cf9ad4621c`, MR !905)** — the
  books moved onto the kept transport (`fileKept`; `fileInBody` retired,
  W2); a body's roll may be a group kept under its own path (the guild's
  `members`, W3); every house seat is kept by the body's election record
  and `seatElected` takes the body and house (D9); a body has offices at
  `<body>/offices/<key>` (D10); a bill's vote is a document at
  `<bill>/votes/<version>`, an election's at `vote`/`closing` under it
  (G4, D26 — the `votes` collection retired, W7).
