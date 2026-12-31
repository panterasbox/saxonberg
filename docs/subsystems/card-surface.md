# The card surface

The right column is a **feed of cards**, and a card is one thing: *a
container for structured content, separate from the unstructured
message feed in the terminal*. It is not a lifetime system, not a
liveness system and not a layout system — everything here exists to
make it that and nothing more.

> ⭐⭐⭐ **This is the deck's best example of a Schell lens answered in a
> PROTOCOL rather than a layout** (noted 2026-09-30,
> [lens #62 · Transparency](../lenses/62-transparency.md)). Tufte's
> *“it would be better if there were less of it”* is usually a design
> preference; the rule below makes it unviolatable. **No interface appears
> that a player did not ask for**, and the strongest guarantee of it is
> *the absence of a wire field* rather than a convention anybody could
> erode. ⭐ Generalised: **chrome should vanish; vocabulary should become
> fluent** — two disciplines, and this doc is the chrome half.

## ⭐⭐ One birth path

**A card exists because a COMMAND caused the server to push it.** The
client no longer infers a card from a changed query result, and it
cannot ask for one either.

That is enforced three ways, strongest first:

1. **The protocol.** `MqlSubscribeMessage` carries no field that could
   name a card. The one subscription a client may still open for itself
   is `chrome: 'self'` — the widget shelf's figures, which is *not a
   card* (no pinned-ness, no lifetime). A source scan can be defeated by
   a clever call site; a missing protocol field cannot be used at all.
2. **The gate.** A command view declares `opens_card:` (a string, or a
   list where a verb legitimately opens more than one). `CardApi.open`
   reads the running command and **throws** when it opens a card the
   view did not declare — so the vocabulary stays declarative and
   greppable while the call site stays where the resolved operand is
   known. Validated against `CARD_IDS` at **load**, so a typo fails at
   boot rather than at first invocation.
3. **`card-birth-path.test.ts`**, which asserts every mint site and the
   one client writer *by name*, as a set.

The predecessor was the opposite of this: a card was born when the
client noticed the standing `inspect` subscription's first result had
changed — *"the `inspect` subscription is the SIGNAL, not the card."*
Three things made that untenable. A verb like `who` had no way to open a
card at all; the server could not assign a lifetime to something it did
not know existed; and the authoring surfaces have no focus change to
hang off.

## ⭐ Two axes, independent, both REQUIRED

```ts
export interface CardDefinition {
  readonly label: string;
  readonly source: CardSource;
  readonly pinnedByDefault: boolean;   // ⚠ required
  readonly live: boolean;              // ⚠ required
  readonly command: string;
  readonly noProse?: true;
  readonly singleton?: true;           // re-running touches, not stacks
  readonly opensKinds?: Record<string, string>; // document kind → the command that opens it here (cms D4b)
  readonly span?: 2;                   // card-area columns it takes while it flows (cms /finalize)
}
```

`label` is the catalogue's own word for the card (*the wiki*);
`client-card list` prints a card's id and key, never its label.

**Pinned is the whole lifetime.** An unpinned card ages out of a
relevance window since it was last touched, and **says so** when it
goes. A pinned card stays until dismissed. The catalogue declares the
default; the player overrides in both directions with `client-card
pin | dismiss | auto`.

**Live is opt-in in the catalogue and SCOPED BY ATTENTION at runtime.**
A card is **static by default** — resolved once, stamped with
`takenAt`, carrying a refresh control. A live card carries neither,
because *a static card that looked live would be a lie*, and a refresh
button on a live card is a bandage over a wake that does not fire —
**and, worse, it is how nobody finds out**. A `here` card was immortal
through eleven passing tests because every one of them called
the refresh by hand.

⭐⭐ **Liveness is per card: a card you PLACED, PINNED, or that fills a
ROLE holds a subscription; a card that just flows through the feed is a
snapshot.** `CardState.live` is a per-instance fact —
`CardRegistry.wantsLive` is `def.live && def.source.kind === 'mql' &&
(placed || role || pinned)`. A subject card opened by `look` arrives as
a snapshot with a `takenAt`; `client-card place` / `move` / `pin`
subscribes it (silently, with its `subjectId`) and sends a
`card-touched { live: true }` carrying the fresh `result`; `unplace` /
`unpin` / `auto` cancels the subscription, stamps `takenAt` and sends
`card-touched { live: false }`. The `here` room card is live because it
fills a role. One door does it — `syncLive` — after every action that
could change the answer.

> *"Liveness is expensive so we don't want it on anything more than
> where you're currently focused."*

That sentence is the design. **Attention is what the player SAID it
is** — placing, pinning, or the room they stand in — rather than a guess
from recency. It is also why liveness **cannot** be what tells two
catalogue rows apart: it is not a property of a card KIND at all, it is
a property of where the player is looking. A card that flows past is
behind you; there is nothing to track, and a subscription still running
would be a wake with no reader.

⚠ **Pinning is attention, not position** (client-surface B11). The plan
listed `pin` among the acts that subscribe; reading that as *pin makes
it placed* would have given a pin a slot it does not have. A pinned card
of a live kind is live and still flows.

⚠ **No cap on placed cards** (B1). The plan proposed twelve and a
`too-many-placed` refusal; a bare count with no author is the harshest
rule there is, and the window's unit slots are the natural limit.

⚠ The predecessor was **newest-card-is-live**: opening a card of a live
kind called `CardRegistry.demoteLive`, which tore the previous card's
subscription down. It was a crude proxy for attention and it is deleted —
see § *Build history*.

⚠⚠ **What "live" costs, and the four ways it was quietly dead.** The
one live row shipped not-updating, and each of these alone was enough —
none of them visible to a green suite:

1. **The delta was unapplicable.** A `cardinality: 'one'` answer that
   moves to a different subject emitted a lone `replace` under a key the
   consumer had never seen; every consumer looks its record up by
   `stuffId`, misses, and **appends**. The old room survived at index 0.
   `MqlSubscriptionRegistry.diff` now emits the `remove` beside it —
   *the answer moved, so it is a removal and an arrival*. ⚠ Two
   consumers had private bypasses for this already, which is why it
   outlived them; the generic path everything else uses still had it.
2. **Touch re-asserted the birth body.** A live card's `records` are its
   first resolve and are never written again, so a bare `look` pushed
   the room you LEFT back over a client that already knew better.
   **Whoever owns the body owns every update to it**: a live card's
   touch carries none.
3. **The name was frozen at open.** `card.title` is stamped once; the
   body names the card, and `title` only fills in until it arrives.
4. ⭐⭐ **The query was RELATIVE, which is the one that mattered.** The
   room card resolved `here`, and `here` re-answers against **whoever is
   asking** on every wake. Leaving the lounge changes the lounge's own
   contents (you left), that wakes the card, and the card re-answers
   `here` — which is the bar. *The lounge card silently became a bar
   card*, and dropping `locationDependent` did not help, because the
   room's own contents were enough to trigger it. **A relative query can
   never back a card about a THING.** Closed by binding the subscription
   to a subject (below).

The lesson under the first three: *asserting that a delta was SENT is
not asserting that a card updated.* The test now applies the changes by
the wire's own rule and asserts the result. The lesson under the fourth
is bigger and outlives this subsystem: **a card is about a subject, so
everything that re-derives its content must be anchored to that subject
— the query, and the refresh command too.**

All four combinations are meaningful, and neither axis implies the
other. Both fields are non-optional in a `Record<CardId,
CardDefinition>` — the `COLLECTION_POLICIES` trick from `ResetPolicy` —
so **a new card without a lifetime decision is a compile error**. That
is what makes "a new card cannot ship without choosing its lifetime"
enforceable rather than aspirational.

### What the five holds became

The predecessor had five: `here`, `present`, `inReach`, `carried`,
`unanswered`. The four spatial ones bought precision (a card closed the
moment you left the room rather than eventually) and each cost a wake to
fire. That trade is **declined**: you can scroll back, and the card ages
out.

⚠⚠ `unanswered` is not symmetric with the other four and does not
simply die. Its subject was a pending **command**, and it is the one the
design leans on — *nothing that is still actionable ever leaves*. Its
guarantee moves onto the pinned axis: a **prompt card opens PINNED and
auto-releases with reason `answered`** when the prompt settles
(`PromptLogic.cleanup` → `interactive.notifyPromptSettled`). Same guarantee,
one axis, no hold vocabulary.

## ⭐ One identity: the normalized command

A card is identified by the command that produced it —
`CardLogic.normalizeKey`, three rungs:

1. `ShellApi.expandAliases` — the player's own aliases.
2. **Canonicalise the verb to `command.verbs[0]`** — the view's one
   word. Since controllers-are-io (one view, one word) a view declares
   exactly one verb, so this rung only matters for a word that reached
   the view another way (a default player alias such as `l`). It once
   folded `examine a` into `look a`; `examine`/`exa` are deleted.
3. `CommandLineApi.format()` — the canonical round-trip.

⭐⭐ **The key is the card's IDENTITY and its REFRESH — it is not a
uniqueness constraint.** For a reading that is not about one thing, the
feed is a **log**: asking twice mints two cards, because you asked twice
and the feed records what you asked; a transcript does not dedupe and
neither does this. A {@link CardDefinition.singleton} row reuses.

⭐ **A card about a SUBJECT is keyed on the subject while it is open**
(client-surface #50, B13). A second look at the stool TOUCHES the stool's
open card — brings it forward and replaces its prose, segments and
result — rather than stacking a husk of the first answer above a second
copy. A look at the place you stand in rebinds the `here` role card
(unless you kept it) instead (§ *Placement, size, the tray and roles*). Once the card has
closed, the next look mints a fresh one.

| Sequence | Result |
|---|---|
| `who`, `who` | **two** cards, the second below the first |
| `who`, `who --wizards` | **two** cards, with different keys |
| `look a`, `look b`, `look a` | **two** — the second `look a` touches the first card |
| `examine a`, `look a` | **one** card — same subject (and one key, by the synonym rung) |
| `look lamp`, `look brass lamp` | **one** card — one subject |
| `cms`, `cms` | **one** — a singleton row |

⚠⚠ **Dedup-on-command was the model until it was driven, and it failed
in the worst available way.** Asking again changed nothing visible — and
when the touched card was already on screen its prose was suppressed as
`carded` too, so the command appeared to do *nothing at all*. `look
dave` in Dave's Bar printed its echo and stopped. The singleton
exceptions are the surfaces that ARE one thing — an editor, a git
panel, a composer — because a second Monaco with its own unsaved buffer
is not a second reading, it is a second application.

⚠ The cost the log model knowingly paid — `look lamp` and `look brass
lamp` as two cards about one thing — is gone with subject keying; the
shipped tests that pinned "three cards" and "two cards" were rewritten
to the new identity (B13).

**Ordering.** Flowing cards run oldest → newest by **touch**, like the
transcript beside them: a card RE-RUN (a `card-touched` that carries a
body) moves to the bottom; a liveness flip is not a touch (B23). Pinning
changes only whether the sweep may take a card, not where it sits.
**Placed** cards hold their slots — see § *Placement, size, the tray and
roles*.

⚠⚠ **The refresh key derives from the command, and forcing it was a
bug.** The room card used to be given `place`'s catalogue command —
bare `look` — as its key, so that a typed `look` would touch the
arrangement-pushed card rather than duplicate it. Two things killed
that: the log model removed the premise, and bare `look` is a
**relative command**, the same trap as the relative query in the axis
section above. A card about Dave's Bar keyed on `look` refreshes to
*wherever you are now*. Every inspection card now takes the key the
parser composed from what was actually asked, and
`card-identity.test.ts` checks the call sites at the source — a forced
`key:` growing back would not fail a behavioural test.

## The catalogue — three sources

MQL speaks **Stuff**. The roster is `RosterRow[]`, releases are `Release`
documents, a wiki page is a rendered payload and the authoring surfaces
are REST. An MQL-only catalogue could not express three of the ten
shipped rows at all, so `CardSource` is a discriminated union:

- **`mql`** — a server-owned query resolved to Stuff and projected. The
  client sends no MQL. A `needsSubject` row resolves by direct lookup
  **behind the perception gate**, re-checked on every re-resolve. The
  `#<stuffId>` MQL seed is perception-gated for a player too since the
  client-surface build (system mode stays ungated), so it is what a
  card's links send — `look #<id>` names exactly one thing — but a
  subscription still re-checks on each wake rather than trusting an id
  it was handed once.
- **`payload`** — a `CardPayload` **the producing controller already
  computed**. ⭐ `WhoController` builds `RosterRow[]` to render its
  prose; the card carries that same array. A producer on the card side
  re-deriving it would be two computations of one answer — the
  two-copies-of-one-sentence shape at the level of data rather than
  words.
- **`client`** — the body is the client's own transport (Monaco, the git
  panel, the Studio catalogue). The **server** still owns the card's
  existence, identity, lifetime and pinned-ness; only the body is the
  client's.
- **`prompt`** — no body at all. The client already holds one prompt
  model and the card joins it by `promptId`. ⚠ The **`prompt cancel`
  VERB** — the typed escape hatch when a question is stuck — was afforded
  by nothing until the reachability sweep; it is
  `HasInteractiveMixin.self`'s now. See [prompt.md](./prompt.md).

  ⚠ **Pushed by `PromptApi`'s own push path**, not by a command — a
  question is the one card nobody types a command to get. Its key is
  `prompt <promptId>`, so two questions waiting at once are two cards;
  keyed on the bare command the second would TOUCH the first and
  silently retarget it. Being a question rather than a reading, it
  carries **no refresh control** even though it is static.

  ⚠⚠ **This push was missing for a whole build.** The row, the settle
  path, the client body and five green tests all existed; the card push
  had **zero production callers**, and every test hand-pushed the card
  it then asserted on. `card-birth-path.test.ts` now asserts the other
  half of the question — *is every declared kind reachable* — beside the
  list of mint sites it already had.

The twelve rows shown here (`live` is the KIND's capability — whether a
given card holds a subscription is per instance, above):

| id | source | live | pinned | key | prose |
|---|---|---|---|---|---|
| `subject` | mql `$subject`, `detail` | **✓** | ✗ | `look <subject>` | `look`'s / `sense`'s body |
| `who` | payload `roster` | ✗ | ✗ | `who` | `WhoController` |
| `news` | payload `releases` | ✗ | ✗ | `press` | `PressReadController` |
| `wiki` | payload `wikiPage` (+ `helpTopic`) | ✗ | ✗ | `wiki` (singleton) | the page or topic read |
| `prompt` | prompt | ✗ | ✓ | `prompt <promptId>` | `noProse` |
| `cms` | client (+ `cmsTarget`) | ✗ | ✓ | `cms` (singleton, `span: 2`) | `noProse` |
| `git` | client | ✗ | ✓ | `git` (singleton) | `noProse` |
| `studio` | client | ✗ | ✓ | `studio` (singleton) | `noProse` |
| `stock` | mql `reachable:[mixin.BulkableMixin]`, many | **✓** | ✗ | `house stock` | the par sheet |
| `survey` | payload `survey` | ✗ | ✓ | `analyze ground` (singleton) | the survey read |
| `terminal` | payload `terminal` | ✗ | ✓ | `cockpit terminal <view\|#channel>` | `noProse` |
| `settings` | client | ✗ | ✓ | `settings` (singleton) | the verb's report |
| `book` | payload `textPage` | ✗ | ✗ | `book` (singleton, `span: 2`) | `ReadController` |

⭐ **`terminal` and `settings` are the client-surface build's.** A
terminal is a filtered view of the one frame store with its own command
bar — § *Terminal cards*. `settings` is the editor that used to be a
docked panel, opened by the shipped `settings` verb (`opens_card:
settings`); one of it.

### ⭐⭐⭐ Inspection is ONE row, not two and not four

Looking at something mints a card laid out by what the subject **is** —
`location` · `agent` · `thing` · `idea`, the four top-level Stuff
branches, carried per-card as {@link StuffKind} and dispatched on by the
body. Going narrower (a weapon vs a lamp, an NPC vs a player) waits
until something forces it.

**Those four are kinds of one card's subject.** The catalogue carried a
second row — `place`, for rooms — and the tell was a command view that
had to read:

```yaml
opens_card: [place, subject]
```

`look` takes one target; that target is by construction exactly one kind
of thing. A verb declaring that it opens *one of two kinds of card* is a
verb reporting that the model is not unified. By then the two rows had
`source` blocks identical field for field (`$subject`, `cardinality:
'one'`, `fields: 'detail'`, `needsSubject`), and every difference that
survived was either a **lifetime** decision (does it start live) or a
**layout** decision (does it show exits) — neither of which is an
identity, because lifetime is decided by attention and layout by
`StuffKind`.

⭐ **A declaration site is where an un-unified vocabulary becomes
visible.** The two rows read fine in the catalogue, where they sat
apart; forced to name themselves on one verb's spec they were a list of
two. When checking whether a vocabulary is really one concept, read the
DECLARATIONS, not the definitions.

⭐ The evidence the second id was surface area rather than structure:
after cutting it, **every production file compiled clean** and only
tests failed.

⚠ `subject` is therefore a live row (the stock sheet is the other), and
it is the one that earns it: it is the card the player is looking at,
which is the whole basis on which liveness is granted. **`who` ships static** for a reason that has
not changed — the dependency vocabulary is the holder entry, the fields a
row reads and the `durableKey` poke, and **nothing wakes
on connect or disconnect**. A live `who` would resolve once and then be
permanently wrong while looking exactly like it worked.

⚠ `CardSource` no longer offers `locationDependent` at all. The one row
that ever set it was the room card, which is exactly the card it broke
— *re-resolve when the viewer moves* is a wake for a relative query, and
an inspection card is bound to its subject. The wake still exists for
the subscriptions that want it; a catalogue field no row sets is a field
nothing can be caught getting wrong.

⚠ A catalogue where every row was static would leave `live` a field
nothing reads, and a declaration nothing reads is indistinguishable from
a broken one.

### ⭐⭐ `self` is NOT a card

The widget shelf's subscription lives beside the catalogue as
`SHELF_SUBSCRIPTION`, explicitly outside `CARDS`. It has no pinned-ness
and no lifetime, and forcing it to declare them would make the
required-fields gate meaningless — which is the gate that makes the
whole "strict taxonomy" claim real. The client names it on the wire as
`chrome: 'self'`.

### ⭐ One reading card — the wiki and `help` share it (the cms build)

The `help` row is **deleted**: `wiki` is a singleton labelled *the wiki*
whose payload source names one producer (`wikiPage`) and **also carries**
`helpTopic` (`alsoCarries` — one card, two payload kinds; the producer
stays single, so the subscription path is unchanged). `wiki <page>`, `help
<topic>` and `conduct` all open it in place. The client keeps a **back
history per card** — entries `{ command, title }` derived from the payload
(`wiki main:container`, `help <id>`) — for the card's lifetime: a link
followed inside the card, or a new `wiki`/`help` command, adds an entry and
**‹ Back** re-sends the previous one; the card's refresh re-sends what it
shows, not a bare `wiki`. A player who liked two wiki cards side by side
loses that — the requirements' decision (*one card*), not a regression.

⭐ **Which card opens a document kind is said by the CARD** (cms D4b):
`opensKinds` on the row maps a kind to its command (`wiki`: `law → help
law.<leaf>`; `illustration`: `illustration → illustrate <depicts>`), and
`CardApi.openerFor(kind, path, fields)` reads it for the CMS's **Open as
card**. A kind row names no card. ⚠ A pack's kind cannot name one — cards
are kernel code (api-normalization-slate Part 8).

⭐ **A client-source card carries a payload** (cms W2):
`CardRegistry.resolveInto` sets `state.payload` for a `client` source on
open and on touch, and **deletes it when absent** (a bare `cms` after `cms
<path>` must not resend the old target) — `cmsTarget`, no protocol change.

⭐ **`span`** (cms /finalize): a row may declare how many card-area columns
it takes while it flows; the CMS spans 2. `card-opened` carries it, and the
client's packing places a spanning card across the adjacent columns whose
tallest is shortest, never more than the area has.

### ⭐ The reading page — the `book` card

`read` of anything with pages opens one card, paper and phone alike, beside the
lines it prints. It is not the `wiki` card: a wiki page is one scrolled body, a
book has a place and pages either side, and looking something up must not shut
the book. `TextPageFrame` carries **every button's command whole** (the client
sends them and composes none; a search alone is finished by the reader's words),
and says no more than the page: a closed language is a title, a page count and a
line. The body is `TextPageBody.tsx`; its sheet has a fixed height
(`--book-page`, set by whatever holds the card), so the buttons stay put from
page to page. ⭐ Where it is shown is the window's to decide, never the card's
size: two columns of the card area; over the terminal when there is no room for a
card column (`ModeStage`); the sheet on a phone, opened each time a page is asked
for (`PhoneShell`).

### ⭐ A payload a SOURCE keeps current — the `which` card (the which build)

A `payload` row may name a `subscription:` source (`CardSource` payload
`subscription`). Such a card is live by the same rule as an MQL card — the kind
is live and the player pinned, placed or roled it — **and** its open carried
`params` (`CardOpenOptions.params`): an answer the source can re-read. Opened
without params (`which ~`), it is a snapshot even pinned. The source answers
asynchronously, so the card is live from the subscribe and its fresh answer
rides a `card-touched` with the payload when it lands; the source's changes ride
`subscription-delta`, which the client applies to `card.payload` (the `which`
source pushes the whole answer under one key, `answer`).

⭐ **One card, retargeted** (R5). `which` is a singleton under the catalogue key
`which`, so `which counter` (or a click on a source, which sends `which #<id>`)
after `which` TOUCHES the card that is up: `touchState` replaces its payload and
params and cancels-and-reopens its subscription under the same id, as `rebind`
does for the room card — and, unlike a live MQL card's touch, carries the new
body. The answer carries the command that re-asks it (`ask.command`); a
refresh re-sends that, never the key.

The `which` card's body (`WhichBody.tsx`) is one row per source, led by an
icon for how it reaches you (held · here · next door · yours); every verb is
two links — the verb, typed onto the primary bar (`primarySeed`), never sent,
and a help icon that runs `help <verb>` — each with its own tooltip (the
verb's: what gives it, how it reaches you, its view, its category, why it is
greyed — each fact led by its icon, `TooltipFact.icon`). Every link previews
its command in the status bar, and no tooltip says what a click does. Titled
by what was typed, never an id.

### ⭐ The `notifications` and `log` cards (the inbox build)

`notifications` is one card for `inbox`, `notifications` and the bell: the
inbox with what waits on you, and your phone's screen, as two tabs, each verb
opening it on its own. It is `which`'s shape (a payload a source keeps current)
but **pinned**, so it is live from the open. `NotificationsSource` re-reads the
whole answer (`SubjectSubscriber.notificationsCard`) when it is poked: an entry
filed or read, an app installed or gone, a phone switched; and with nobody named
when an application or a case moves, since whom that waits on is asked at the
read and never stored. `log` is a reading: a snapshot with its time, filtered by
level on the client.

- **`private: true` on the row** means everything on the card is its holder's
  alone, so the card is born `private` and is a husk on the air.
- **A row's click sends what it is about**, by the entry's `opens` (a command
  line, and the channel or post it is when it is one): a channel opens in Chat
  mode and a post in Post mode, anything else runs its command. A message on the
  phone's list has none: reading it by its number says the whole of it. Several commands
  from one click travel as lines of one string through the one click path
  (`noticeOpener.ts`), so the status bar and the phone's sheet name them all.
- **The bell's card is put in front of whoever rang** (`store.sheetAsked`): over
  the whole screen on a phone; brought into view where a card column stands; and
  hung over the stage (`over-stage`) where none does, because a chip is no answer
  to a bell. Its size and place on the server do not change.
- **`AppScreen` draws a plain description of a screen of apps** and names no
  thing it is shown on.

## ⭐ One sweep, and exactly one clock

Lifetime is a **relevance window since last touched**, evicted by ONE
recurring pass — the `ResidencyLogic` shape, through
`ScheduleApi.recurring`, never a bare `setInterval` and never a timer
per card. ⭐ The pass looks only at the feeds that are DUE a look
(sweep-2 K13): the registry holds, for each connection, the first instant
one of its cards could age out. Touching a card writes nothing there (it only
puts the end off, and a look that comes early works out the next); whatever
brings an end nearer says so (`lookAgain`): a card opened, unpinned or out of
its role, the holder's `cards.*` settings, another holder.

```
for interactive, card in feeds due a look:
  if card.pinned: continue                 # pinned is the whole axis
  if now - card.lastTouchedAt < windowMs: continue
  close(card, 'aged-out')                  # → card-closed, which the husk renders
```

⚠ **The client's own husk `setInterval` is deleted.** Two clocks
disagree, and the one the player cannot see is the one that wins
arguments. The server owns the window, so `client-card list` and the
client agree by construction.

⚠ The cadence is not the window. A coarse sweep (~30 s) with a fine
window is the residency shape; conflating them means changing one
silently changes the other.

⭐ **The window is the `cards.window` SETTING** (600 s by default), read
per player *inside* the sweep — one sweep, many windows, which is what
lets a player shorten theirs to watch a card age out and say so without
changing anybody else's. There is no constant beside it: a number with
two homes would have the one the player cannot see quietly in force.

⚠ It is a legitimate duration because it is **a fact about TIME, not
about the world**. A card's lifetime used to be a world condition, and a
clock on one of those ends something still actionable; a relevance
window is the husk-TTL argument (*"the one legitimate duration in the
card model"*) generalised.

⚠ **The scheduled callback re-plants the principal.** It fires long
after the frame that installed it, so the execution context has no
target and the registry's gate would deny every tick — *silently*,
because a scheduled callback has nobody to report to. `CardApi.boot`
wraps it in `ExecutionContextApi.runRoot` with the logic singleton as
principal.

## ⭐⭐ Shown vs live — a card you cannot see costs nothing (crowded-rooms D4/D5)

`live` keeps its meaning: the card **holds** a subscription. Whether it is
**shown** is a second fact, and the CLIENT is its one source — the server
never infers it from `minimized` or a size, which would be a second source
that could disagree. A live card is shown while its body is mounted (not in
the tray, not displaced by a `medium`/`full` card, not filtered out by a
view), intersects the viewport, and the document is visible
(`useCardShown` in `useCardFeed.ts`). Unseen for 500 ms the client sends
`subscription-pause`; the moment it is seen again,
`subscription-resume` — no delay is ever added to anything on screen.

Paused, the server drops the subscription's dependencies and memo and keeps
the id (`Interactive.pauseSubscription`): nothing is computed or sent.
Resumed, it resolves afresh and answers ONE `mql-subscription-result`, which
the card feed applies as a reset of the card's records (a result for a
card's id means *resumed*; until then a card's only snapshot rode
`card-opened`). A card's close cancels its subscription, which forgets the
pause; the `here` card's rebind is a cancel-and-reopen that re-applies it
(the open's snapshot rides `card-touched`, then it closes again). Card
*events* still flow while paused — the pause is of state. A client that
never reports keeps every card current; after a reconnect every card starts
shown and nothing is replayed.

⚠ This rides the current MQL transport because navigation-server's D1
(`subscription-pause` / `-resume` on its `SubscriptionRegistry`) had not
merged when it shipped; that build's W1 migration carries these two message
types and the paused set across.

## ⭐⭐ A card that changed says what changed it (navigation-server review)

The card idea began as *every card is bound to the command that produces
or refreshes it* — and the reason that mattered is that everyone knows
what it means for a command to run, and has tools for finding out more.
Birth kept it (a command pushes a card); a LIVE card's later changes lost
it, and a card that changes on its own is magic. So the binding came back
as the cause rather than the trigger: every `subscription-delta` names the
command(s) whose work produced it (`causes` — the same id that command's
lines in scrollback carry; see subscription.md), and the client shows it
(`client/src/components/cards/ChangeMark.tsx`, over the change slice):

- the card glows briefly when it changes, and a small mark stays for a
  few seconds — nothing permanent;
- hover the mark: *changed by: <the line>* — the act's own line first;
  tap it: the line and **show in scrollback**;
- a command with no line that reached you: *you didn't see what changed
  this* (a door unlocked from the other side) — honest, and the perception
  gate comes free, because the line exists only if you perceived it;
- no command at all: *time passed* (the clock).

The where-you-are panes (the navigator's crumbs, ways and outside) carry
the same mark, per section.

⭐⭐ **A live place card's "Here" is live data** (navigation-server review).
A room card's text is the look's segments — its prose, frozen at the look —
so an arrival reached a live card as a delta and never SHOWED: the card
looked live and was not. The place now projects `present` (in
`DETAIL_FIELDS`): who is here for the viewer, by the same rule as `look`'s
"Here" (a place's loose contents, organisms, never the viewer, perceived),
each person's chip from the person's own `presenceChipFor` (name, status,
seat) — `look` reads the same method, so the two cannot disagree. The card
rebuilds "Here" from it (`liveHere` in `InspectionBody`) where the look's
line sat; a STATIC card keeps the look's line, which says when it was
taken. ⚠ "You also see" is still the look's: the things in a room rarely
come and go, and a live list of them is the next step if they do.

## ⭐⭐ Subject-bound subscriptions

A live inspection card does **not** run its `query`. `'$subject'` is an
inert marker; `needsSubject: true` says *this card is about a
particular thing*, the open supplies a `stuffId`, and the subscription
resolves it by direct lookup.

```
SubscribeRequest { subjectId }          →  MqlSubscriptionRegistry
  resolveSubjectBound(subjectId, viewer):
    found = StuffApi.findById(subjectId)
    return PerceptionApi.perceives(viewer, found) ? [found] : []
```

⭐⭐ **Perception is re-checked on EVERY re-resolve, not once at
subscribe.** A `stuffId` is not a capability. A card that gated at
birth and then trusted the id would keep answering for a subject that
had since been concealed, moved behind a door, or disguised — a
peep-hole that looks exactly like the feature working. The `#<stuffId>`
seed applies the same gate to a player's query at resolve time (since
the client-surface build); it was authoring-tier and ungated before, and
the card links that address by id depend on that gate.

⚠ **Why it exists at all** is the fourth liveness failure above: a
relative query (`here`, `$focus`, `person`) re-answers against the
**asker**, so any wake re-points the card at the asker's current
situation. A card about a THING has to be anchored to that thing, and
nothing about the query text can express that — the anchor has to be
the subject id, carried on the subscription.

## ⚠⚠ The `look` card shows a room you cannot see

Found by the apiculture build's browser walk (2026-09-30), and **not fixed
there** because it is this surface's, not that trade's. In the pitch-dark
Terminus general store the transcript says *"It is pitch dark"* while the
card renders the room's **full authored description**.

⭐ The card already gates **contents** — they degrade to `something` /
`someone` through the ordinary perception path — so the bug is narrow and
exactly locatable: *the room's own prose is not gated by the same read.*
The two halves of one card disagree about whether you can see.

⚠ It is a card-surface defect rather than a `PerceiverMixin` one: the
transcript, which asks the same question through `look`, gets it right.

## ⚠ The column does not scroll to the card you just asked for

Found by the fishing build's live browser drive (2026-09-22). A player
at the river's edge types `look edge`: the transcript prints **nothing**
(a `look` at a thing renders as a card, by design), the read arrives as
a card — and with two older cards above it the new one sits below the
fold. Measured: the card's top at 794 px against a 720 px viewport, the
column at `scrollTop: 0` with `scrollHeight` 854 over `clientHeight`
583. Nothing is broken; nothing is shown either, and the player has no
cue that scrolling is what is wanted. *Newest at the bottom* is the
LOG's shape (above) — it wants the column pinned to the bottom as the
transcript is, or a cue when a card lands off-screen. ⭐ The book card is the
one that does come to its reader: a page asked for is brought into view whole
(*The reading page*).

## ⚠ No migration ships, and here is why

This build renamed the stored key (`cockpit.panes` → `cockpit.cards`),
re-keyed `SHIPPED_ARRANGEMENT_CARDS` by (mode, arrangement), retired the
five holds and cut a card id — every one of which would normally want a
migration for the players already carrying the old shape.

None is written, because **`cockpit.arrangements` and the rest of the
cockpit keyspace live on `holder_snapshots`, which `ResetPolicy` wipes
nightly.** A migration would run against rows that do not survive the
night; writing one would be ceremony that could never be observed
working or failing, which is worse than none.

⚠ **The condition, not the conclusion, is what to check when this
changes.** The moment any of this keyspace becomes durable — a
`keep`-policy collection, an export, a per-account rather than
per-character home — the argument expires and the migration becomes
real. It is the reset policy that makes it unnecessary, not the shape of
the change.

⚠ **One thing is NOT covered by that argument and needed a hand step:**
the seeded `CockpitPaneController` template row in `domain`, because
`SeederManager` (since retired) was insert-only and `domain` was a `keep` collection. It
is `db.domain.deleteOne({path:
'/platform/idea/cmd/shell/CockpitPaneController'})`, run by hand; the seeder
now prints the general case's `deleteMany` at boot but does **not** run
it, because CMS-authored templates share that collection with no
discriminator.

## ⚠ The structural call: a second registry

The card set does **not** live inside `MqlSubscriptionRegistry`. The
earlier argument — *"the card set IS the existing subscription registry,
and there is no second registry to drift"* — rested on every card being
a subscription. After this build most cards are static, `payload` and
`client` sources are not MQL at all, and a prompt card never was; the
identity is broken, and keeping them fused would put non-MQL state in
the MQL substrate.

The drift risk therefore **moves** to *card ↔ its subscription handle*,
and is closed by making the card **own** the handle:
`instanceId === subscriptionId` for a live card, every teardown through
`CardLogic.close`, and `card-subscription-orphans.test.ts` asserting
zero orphans after closing, sweeping, rearranging and disconnecting.

⭐ It is also what lets a live card's updates keep riding
`subscription-delta` — no new envelope, no join table.

## The tiers

| File | Role |
|---|---|
| `mud/lib/connection/Cards.ts` | The catalogue: `CardSource`, `CardDefinition`, `CARDS`, `CARDS_BY_NAME`, `SHELF_SUBSCRIPTION` |
| `mud/api/card.ts` | `CardApi` — the gated face; owns the sweep handle and the `runRoot` principal |
| `mud/platform/idea/api/CardLogic.ts` | The hot-reloadable logic singleton at `/platform/idea/api/card`; `normalizeKey` lives here |
| `mud/platform/idea/registry/CardRegistry.ts` | The state: per-Interactive open cards, the sweep, `resolveSubject` behind the perception gate |
| `packages/client/src/store/cardFeedSlice.ts` | The client's card set (mirroring `size`/`placed`/`minimized`/`role`/`live` off `card-arranged`) + the husk model |
| `packages/client/src/store/cardLayout.ts` | `arrangeCards` — the pure feed/workspace layout, displacement and the Recent trail |
| `packages/client/src/store/frameFilter.ts` | `framesFor` — the one frame filter every terminal card reads |
| `packages/client/src/components/cards/` | `CardArea`, `Card`, `CardBodies`, `InspectionBody`, `TerminalCardBody`, `CardViewStrip`, `useCardFeed`; `CardFeed` survives only as its test suite's host |

⭐ `dest /platform/idea/api/card` reloads the logic **without closing anybody's
cards**: the state is on the registry, the resolution is on the logic.

## The wire

Five card envelopes plus the delta a live card rides:

- **`card-opened`** — `instanceId`, `cardId`, `key`, `live`, `pinned`,
  `size`, `minimized`, `placed?`, `role?`, `takenAt?` (snapshots only),
  `title?`, `subjectId?`, `subjectKind?`, `promptId?`, `prose?`,
  `segments?`, `result?` / `payload?`. **Every** card arrives this way;
  there is no `pushed` flag, because the distinction it drew is gone —
  the client never opens a card, so every open is a push.
- **`card-touched`** — the same command re-issued, a liveness flip, a
  terminal retargeted, or the `here` card rebound. It may carry
  `subjectId`, `subjectKind`, `role`, `prose`, `segments`, `result`,
  `payload` and `live` — a rebind or a re-look replaces them.
- **`card-arranged`** — `instanceId`, `size`, `minimized`, `pinned`,
  `live`, `placed?`: a card's shape or place changed (every `cockpit
  card` arrange action, an arrangement applied, a primary handed over).
- **`card-closed`** — `instanceId` + `reason`.
- **`card-pinned`** — the override took.

⭐ **Segments ride the card, never the frame.** `segments` is what
`look` said, split by shape and source — see
[message-rendering.md § Look segments](./message-rendering.md). A frame
is a line of transcript and the record layer stores no payload, so the
terminal keeps rendering the body string exactly as before.

```ts
export type CardCloseReason =
  | 'answered'    // a prompt card settled
  | 'aged-out'    // the relevance window lapsed — it SAYS SO
  | 'dismissed'   // the player dropped it
  | 'rearranged'  // the workspace changed, not the world
  | 'gone';       // a live card's subject stopped existing
```

⚠ **A card that vanishes without a reason reads as a bug, and the
player cannot tell a rule from a defect.** Timing out is a reason and
must be said, which is why `aged-out` exists at all rather than the card
simply disappearing. The husk model carries over unchanged: fade, state
the reason, clear the body, keep the title.

⚠ **The title survives; the body does not.** Rendering yesterday's
contents as if they were current is the failure the fade exists to
avoid — but the title is *which card this is*, and a husk that cannot
say what it was about is less honest rather than more. Found by driving:
teleporting out of the lounge left a card naming nothing at all.

## ⭐⭐ Placement, size, the tray and roles

*Only a command changes which cards are up, and where* (client-surface
D5/D8). The shape and place of every card are **server state on
`CardRegistry`**; the client is a renderer of them.

`CardState` carries, beside its lifetime and liveness:

| field | what it is |
|---|---|
| `size` | a `WidthClass`: `unit` (a card-area column, the default), `medium` (the slot across the top of the terminal column), `full` (the stage); a terminal may also be `line` (a ticker) |
| `sizeBefore` | the size it had before it grew into the one-card medium/full slot |
| `placed?` | `{ col, row }` **in units, never pixels** — set only when the player placed it |
| `minimized` | in the tray |
| `role?` | `here` (the room card) or `primary` (the one terminal that cannot close) |

⭐ **Flowing cards have no server position.** A card nobody placed is
ordered by its open/touch time, which the client already has; a placed
card keeps `(col, row)`. The client's width tier decides how many unit
columns fit, and a placed card whose column does not fit folds into the
last column in `(col, row)` order — deterministic and stateless, so
narrowing the window and widening it again returns every placed card to
its slot. The layout is `arrangeCards` (`store/cardLayout.ts`), a pure
function of the cards, the unit count and the column's capacity (read
from the window's height).

⭐ **Medium and full hold ONE card each.** Growing B into the slot A holds
returns A to the size it had before (`sizeBefore`), and both get a
`card-arranged`.

### `client-card` — the actions

`pin` · `unpin` · `dismiss` · `auto` · `close` · `grow` · `shrink` ·
`minimize` · `restore` · `move <card> <col> <row>` · `place` · `unplace`,
plus `list`. The shape-and-place actions all go through one door —
`CardRegistry.arrange`, behind `Interactive.arrangeCard` — which reports
a `card-arranged` for every card it changed and re-syncs liveness.

- `unpin` is `dismiss` by its other name (stop pinning; it ages out).
  `close` closes it now, reason `dismissed`.
- `grow` / `shrink` step the ladder — `unit ↔ medium ↔ full`, with
  `line` below `unit` for a terminal.
- `move` is **insertion**: cards at or below that row in that column
  shift down one, so nothing is covered. `place` with no position goes
  to the bottom of column 0 (B12); `unplace` returns it to the flow.
- `minimize` / `restore` toggle the tray — the status bar's right end on
  a desktop, the left drawer on a phone. A tray chip restores by sending
  `client-card restore <card>`.
- **Refusals**, each by name: `unknown-card`; `primary-terminal` (the
  primary cannot be closed or minimized). The `here` room card closes
  and unplaces like any card (2026-11-01; `role-card` is retired).

Every card control on the client sends one of these, and dragging a card
sends `client-card move <card> <col> <row>` — the card moves when the
server's `card-arranged` arrives, never before.

### ⭐⭐ The `here` role — the room card follows you

`CardRegistry.open` for a subject card whose `subjectId` is the viewer's
current container stamps `role: 'here'`. When an UNKEPT `here` card is
already up it **rebinds** — a new `subjectId`, a fresh subscription, and
one `card-touched` carrying `subjectId`, `subjectKind`, `title`, `prose`,
`segments`, `result`, `role` and `live` — so walking twenty rooms at a run
leaves one room card, not twenty (#53/#92). Arrival forces `look`
(`Focused.autoLookOnArrival`), which is what drives the rebind as you walk.
A new place you cannot subscribe to (not perceived) is resolved once as a
snapshot.

⭐⭐ **The docked slot is chrome, not a command's answer** (owner,
2026-11-08). A layout's left panel (explore's navigator) is like the top
bar: what sits there appears and stays current implicitly — the
arrangement opens it, and the server refreshes its body in place after a
move (`touchCard`), with no command run, nothing echoed and nothing
printed. The rule is about the SLOT: the same card opened by typing its
command (`map`) answers in the transcript like any command. Liveness is
case by case — chosen where usability asks for it, never what makes a
card a card; a card's default is a snapshot you refresh by re-running
its command.

⭐⭐ **The transcript is never rewritten** (owner, 2026-11-08). A line a
card also shows stays in the terminal; nothing is hidden while a card
covers it and nothing reappears when it closes. The card is the same
answer, made clickable and refreshable. (`shell.result` `card` and `both`
now behave alike; `terminal` still suppresses the card.)

⭐⭐ **Kept is the player's word** (owner, 2026-11-01): a room card that is
pinned, resized off `unit`, or in the tray is KEPT. A look at a new place
does not rebind it: the kept card gives up the role (its `card-arranged`
arrives with no `role`) and stays, an ordinary card about the room it
showed, and the new place gets a new `here` card. ⚠ Nothing in the rule
knows WHY the look happened — arriving looks, and the look is what
inspects; movement decides nothing about cards.

⭐ **Chat and Post open no room card unasked** (forums W12b): their stage
is a page, and the dock beside it held the plaza card on every arrival.
`CardRegistry.open` declines a NEW `here` card when the innermost command
is FORCED (the arrival look) and the session's stage is a page
(`SaxonbergClient.stageIsPage()` — `cockpit.mode` `chat` or `post`, read
through the client mixin, never raw); the look still answers in the terminal, and a look the player types
opens it as anywhere. Chat's shipped arrangement opens no `who` card either
— its member list is the page's.

⭐ **The room card is an ordinary inspection card** in the gallery — same
controls, same sizes, closable. The desktop explore panel is the
NAVIGATOR (where you are, at zone level), not the room.

⭐ **The sweep never closes a role card.** The window and the keep-count
skip pinned cards AND role cards, so a player standing still keeps the
room card (and the primary terminal, which is pinned besides); a role
card goes when its subject does (D8).

⚠ A subject that is not where you stand is keyed on its subject instead
(§ *One identity*) — touched, not stacked — and a role card is never the
match for that search.

### Terminal cards

A **terminal is a card** (`cardId: 'terminal'`, D6): a `payload` card
whose payload is `{ kind: 'terminal', filter, barId, primary }`.

- `filter` is a `TerminalFilter` — `view?` (a `console.tabs` view name,
  or `All`), `channel?` (a chat channel: the `channel:<name>` frame tag),
  `muted?`, `facets?`, and `label?` for a terminal neither names. The
  view vocabulary is the shipped one, so the old tab strip's views are
  terminal filters with no new vocabulary.
- `barId` is minted `bar-<uuid>` when the terminal opens and never
  changes (B16), so the shipped per-bar `cockpit.inputModes` machinery is
  per terminal card, and a retarget keeps its input mode. A prompt
  carries the asking bar (`PromptEnvelope.barId`), so each terminal card
  renders its own prompt strip.
- **The primary is a role.** Every mode has one; it is minted whenever
  none is up on a MODE entry (`openArrangement`, `cockpit mode`,
  `client-layout`) and filtered by the mode's `MODE_PRIMARY_FILTER`
  (chat → the `Chat` view, everything else → all) — a bare re-arrange of
  cards touches no terminal (B15). It opens at `medium` and is never
  closed by a rearrange.
- `cockpit terminal <view|#channel>` retargets the primary;
  `--beside` opens another terminal card; `cockpit terminal primary
  <card>` hands the role over. See [cockpit.md](./cockpit.md).
- The key is the command that reproduces it (`cockpit terminal #general`,
  `cockpit terminal Chat`), and the title is the view, `#channel` or
  label.

On the client, `framesFor` (`store/frameFilter.ts`) is the one frame
filter, read by every terminal card: the view's facets and mutes, the
channel by **tag first** and the live payload's `channelName` second (so
a backfilled frame, which has no payload, still filters into its
channel's terminal — see [record-layer.md](./record-layer.md)), then the
two display rules every view shares (a frame whose card is on screen is
not printed twice; reaction lines can fold into their chips).

### Arrangements, in units

`ArrangementSpec` is `{ cards: ArrangementCard[] }`, and an
`ArrangementCard` is `{ cardId, size?, placed?, minimized?, pinned?,
terminal?: { filter, inputMode?, primary? } }`. `client-layout save`
records each open card's shape and place; `applyArrangement` keeps a card
that is already up (re-shaping it rather than reopening it), opens the
rest with their recorded placement, and opens the arrangement's terminals
— each its own card. ⚠ **An arrangement never records the subject or
`here` card** (B14): it is a statement about a workspace, and a card
about a thing is a moment. `SHIPPED_ARRANGEMENT_CARDS` entries may be an
`ArrangementCard` (watch ships its stream-chat terminal that way).

⭐ **Every terminal is saved as its own card** — its filter, its input
mode (from `cockpit.inputModes[barId]`) and whether it is the primary —
so recall rebuilds the same terminals (the listing carries each
terminal's `{ filter, barId, primary }` for this).

### The Recent trail

When the card area has no room, the **stalest** flowing card — unpinned,
unplaced, filling no role, owing no answer — is displaced to the
**Recent trail**, which says which command displaced it ("stalest" is
pure touch time, decided for predictability, B22). Closed husks land on
the same trail with their reason. A trail chip **re-runs the card's
command** (its key), which is a touch, so the card comes back at the
bottom. When everything left is protected the area overflows and
scrolls as one surface. The client keeps the last three husks.

## Named views over the feed

`CardViewStrip` + `store/cardViewActions.ts` mirror the terminal's
`TabStrip` / `consoleActions` — same gestures, same vocabulary. Views
filter on **card kind**, the one axis a player can name.

⭐ **Two STRUCTURAL views ship: `All` and `Look`.** Neither is stored,
neither can be renamed or deleted, and neither opens an editor.

- **`All` is the absence of a filter**, not a stored row. That is what
  makes it locked and undeletable *rather than merely not currently
  deleted*, and it is why deleting every view a player made is safe.
- **`Look` is `INSPECTION_CARD_IDS`** — the cards born of looking at
  something, which is the one grouping a player can name without being
  taught it. It is a shared constant rather than a hardcoded list, and
  `card-catalogue.test.ts` asserts it is exactly the catalogue's
  `needsSubject` rows, so the tab and the catalogue cannot drift.

⚠⚠ **Fixed tabs are the LAUNCH shape, not the intended one.** What this
wants is **tagging** — cards carrying tags, views composed from a tag
library — and the confusing part of what ships is the `+` that makes an
empty view. Two named tabs are enough to launch on and the substrate
underneath is the same either way; the tag library wants a fuller set of
card kinds to form around, which does not exist yet.

⚠ And a consequence worth stating plainly: with inspection collapsed to
one card kind, **`Look` and `All` show nearly the same thing in ordinary
play**. That is not a bug in either tab — it is what happens when a
filter axis has one populated value, and it is more evidence for tags
than against them.

⚠ **Rename is INLINE**, like `TabStrip`'s — not a `window.prompt`. A
native modal is a different gesture in the one place the two strips were
meant to be indistinguishable, and the phone pays for it.

⚠⚠ **Selecting a view closes any other view's editor.** Without that,
switching away left the previous view's editor open beneath the new
selection: an unlabelled panel of kind toggles plus `rename` and
`delete`, acting on a view the strip was no longer highlighting. It is
the same failure as two cards sharing one pin command — *a control that
does not act on the thing it appears to be on* — and worse, because one
of the controls is `delete`. Both found by driving.

⚠⚠ **The seeding clobber, closed one step earlier than the fix it
learns from.** `console.tabs` shipped a bug where an ABSENT key read as
*first run*, so a layout mounting before the connection payload wrote
ship defaults over saved views — fixed by keying the seeding effect on
`Array.isArray(...)`, with **no test ever written for it**. The card
views ship **no defaults at all**, so there is no write to race.
`readViews()` still distinguishes *absent* (`null`) from *empty*
(`[]`), because a caller that could not tell them apart would
reintroduce the same question. Both halves are asserted.

⚠ `activeCardKinds()` returns `null` for `All`, not "every kind": a view
listing every kind and the absence of one look identical until a card
kind is added, at which point the enumerated one silently stops showing
it.

## `shell.result` — a FILTER, not a placement

One setting: `card` (default) · `terminal` · `both`.

**Why a filter.** Placement (the server declining to send) saves the
wire, but the frame then never reaches the frame store and **`recall`
cannot find it**. Filtering keeps your `who` history searchable while
keeping it out of sight.

⚠⚠ **It keys on `meta.carded`, not on a topic — and that is a change
from the requirements' decision 10.** That decision keyed it on the
topic `shell.result`, on the premise that *every structured command
result already carries it*. The per-card prose audit falsifies the
premise: `look`'s two cards ride **`sense.survey`**, which twelve other
verbs share (`get`, `drop`, `query`, `wear`, …). A topic key would
either miss `look` entirely or silence all twelve. The marker is exact
by construction — the producer that opens the card is the producer that
stamps the frame.

⚠ Under `terminal` the **card** is suppressed instead — **except where
it declares `noProse`**. A Monaco editor has no terminal rendering, so
suppressing it would take the authoring surface away on a setting that
never claimed to. The absence of `prose` on the wire IS that
declaration arriving.

⚠ **A backfilled frame is never filtered, and that is a decision.** The
filter hides a frame because a card is showing the same content *right
now*; a backfilled frame has no card — it is your history — so hiding it
would lose exactly what the filter promised to keep. Found by driving:
the previous session's `who` prose renders in the transcript while the
live one does not, which is the correct asymmetry and reads as one until
you know why.

⭐ **`both` is safe because there is only one rendering.** The card
carries the same `Mml` the controller emitted, materialized once against
the same viewer with the same `Mml.toString(recipient)` the Scene
composer uses. So the test asserts `frame.body === card.prose` —
literal equality of one payload, never the words twice — and `terminal`
is a first-class mode for free rather than a second renderer.

### The per-form-factor override

`SettingsSchemaEntry.perFactor` + `ShellApi.resolveSetting(host, key,
factor?)`: `<key>.<factor>` → `<key>` → schema default. `setSetting`
accepts a suffix **only** on a `perFactor` entry and only for
`desktop`/`mobile` — that is what makes it *one key with an optional
override* rather than an open namespace.

⚠ Rung 1 reads `getOwnSetting`, not `getSetting`. `getSetting` falls
back to the schema default, so a suffixed read would always return
something and rung 2 could never be reached: the override would silently
become **mandatory**, which is the two-independent-keys shape this
design refused.

⚠⚠ **This does not break the no-`cockpit.formFactor` rule.** That key
was never built because the server cannot know a viewport, so it would
be a fake fact. Two stored *preferences* assert nothing about which is
in force: the server ships both resolved answers on
`ConnectionEstablishedPayload.resultDisplay` (re-pushed as
a change on the client-state subscription on every write, so the setting takes effect
without a reconnect) and the client — which genuinely knows its own
width — picks. Same split as `cockpit.shelf`.

## ⭐ `private` cards and the `stream` card (broadcast-ready)

`CardState.private` (on the wire `card-opened.private` /
`card-touched.private`) is the server's word that a card is ABOUT
something private — today a terminal on a player-made channel or a group
handle, resolved after open (async) and sent as a touch; the frames
inside carry their own stamp, so nothing private shows in between. A
streamer's client renders such a card as a husk while on air. The
`stream` row is a `client`-source pinned singleton opened by bare
`stream` (`noProse`: the card IS the controls; the status line goes to the
transcript); its body is the `stream.state` key. The streamer arrangement
of `watch` opens it. Any card can pop out ([client-shell.md](./client-shell.md)).

## The card's action row

`AffordanceEntry.source: 'subject' | 'actor'`. The row renders
`'subject'` only.

It shipped showing `cast · defend · destruct` on everything, because the
entry could not tell *the actor can always do this* from *this subject
affords it*. ⭐ The resolver **already computed** the distinction
(`fromTarget = affordance.source === target`) and used it as a filter;
it simply never carried it onto the entry.

⚠ **A subject-afforded set of size zero renders nothing**, and for an
ordinary object with no `commandContributions` that is most of the time.
That is correct per *a section that does not apply is absent, not
hatched* — but it is worth saying plainly, because "the row is usually
missing" and "the row does not work" look identical from outside. A
noticeboard's `read`, an NPC's `talk` and a door's `open` are what it is
for.

⚠ The **radial** still shows both sources, deliberately: a radial
answers *what can I do here*, which is the wider question the gesture
asks.

## `PerceptibleMixin.getPrimaryKeyword()` surface

```ts
getPrimaryKeyword(): string | undefined;
setPrimaryKeyword(value: string | undefined): void;
```

A persistent `primaryKeyword` field on `PerceptibleMixin`
(added to a `persistent` entry in `fieldMeta`). The **primary keyword** is
the *guaranteed-resolvable handle* an MML affordance can click —
`look <primaryKeyword>` is the canonical disambiguator.

⚠⚠ **It reached no agent until 2026-09-10.** `PerceptibleMixin` was not
on `Creature`, so **48 shipped agent rows authored a `primaryKeyword`
that the Hydrator discarded in silence** (and 17 authored `keywords:`
into the same void). Clicking an NPC's identity tag sent
`look a brisk clerk with a stub of chalk` — the label, because there was
no keyword — and failed. The presentation build composed `Perceptible`
on `Creature`; that click works now.

⭐ And a second read exists: **`getAuthoredPrimaryKeyword()`**, the raw
slot with no derived fallback. The handle chain needs it, because
`getPrimaryKeyword()` always answers *something* — the trailing pool
token — and for a portrait row that is `other`.

**Default behavior**: when unset, `getPrimaryKeyword()` returns
`keywords[0]` (the first entry in the derived pool — typically
the first authored keyword, falling back to the first tokenized
name word). When the authored value is set and validly in the
pool, the getter returns it. When the pool is empty (no name,
no authored keywords) and no authored override is set, returns
`undefined`.

**Fail-soft validation on the setter**: the value must appear in
the derived `keywords` pool. Invalid values are ignored with a
warning (so authors can iterate keyword sets without crashes);
state is not corrupted. The getter never calls the setter — they
are strictly independent (a stale invalid stored value is
silently shadowed by the derived-pool head).

**Set-fires-field-change**: real changes route through
`SubscriptionApi.fireFieldChange(this, 'primaryKeyword', ...)`
so subscriptions on `'primaryKeyword'` (any ref record on a
Perceptible host) wake.

## `REF_FIELDS` extension: `primaryKeyword`

```ts
export const REF_FIELDS: FieldSet = [
  'displayName',
  'quantity',
  'primaryKeyword',
];
```

Every ref record shipped by the substrate carries `primaryKeyword`
for Perceptible hosts. Non-Perceptible hosts return `undefined`
from the descriptor and the substrate omits the field on the wire
(same as `quantity` for non-Stackable hosts).

The descriptor lives on `PerceptibleMixin.subscribableFields` —
contributed by the mixin that owns the gate, per the rule
`Stuff.subscribableFields` documents. Non-Perceptible hosts
contribute no descriptor; the substrate's projection loop tolerates
the absence and the field is naturally omitted from those hosts'
wire records (same shape `quantity` uses on Stackable). `REF_FIELDS`
can list `'primaryKeyword'` unconditionally because the loop's
`if (!d || !d.read) continue;` skip handles missing descriptors.

`dependsOnFields: ['primaryKeyword', 'name', 'shortDescription']`
— the getter result changes when any of the derived-pool inputs
change. `changes: [{ on: ShadowChangedEvent, by: 'target' }]` —
keyword pool can be reshaped by shadows.

## `DETAIL_FIELDS` extension: `contents`

```ts
export const DETAIL_FIELDS: FieldSet = [
  'displayName',
  'quantity',
  'primaryKeyword',
  'shortDescription',
  'longDescription',
  'details',
  'bulkMaterial',
  'mass',
  'contents',
];
```

> ⚠ **`details` is per-viewer too, and was the widest identification
> leak in the codebase.** Its descriptor read `(stuff)` while its
> neighbour `longDescription` read `(stuff, viewer)` — so the card
> enumerated every detail key *and* description regardless of what the
> reader knew, and a detail key names the part by what it does
> (`sigil`, `scorch`). `look` at least had to be asked a question; the
> card just handed it over. Both layers (`read` and `perDetailRead`)
> now pass the viewer they were always given, through to
> `Detailed.detailRoot(viewer)`. See
> [magic-items.md](./magic-items.md) § *The parts leak harder than the
> prose*.

The `contents` descriptor lives on `ContainerMixin.subscribableFields`.
For container hosts, it ships an array of `'ref'`-shape records
(via `projectFields(child, REF_FIELDS, viewer)`) for visible
contained Stuff. Non-container hosts return `undefined` from the
descriptor and the substrate omits the field on the wire.

**Per-viewer visibility filter**: the descriptor walks
`host.getContents()` and excludes anything the viewer's `Sensor`
perception check rejects (sensory occlusion, etc.). Adornments
and the actor (self) are excluded. The viewer is the
subscription holder threaded through the substrate's
`#projectStuff` pass.

**Containment add/remove diffs** ride
`FieldChangedEvent { field: 'contents' }` fires installed
inline on `ContainerMixin.addContainable` and `removeContainable`.
No new event class, no specialized add/remove diff shape — when
the field-change fires, the substrate re-projects the host, the
new `contents` array goes through the diff machinery, and the
client receives an `op: update` change carrying the patched
list. The cycle is end-to-end via the existing primitives.

The choice to put `contents` directly into `DETAIL_FIELDS`
(rather than a new `'detail-with-contents'` alias or a secondary
subscription on `things in $focus`) trades a minor inefficiency
on non-container detail subscriptions for a uniform projection
policy. If contents grow heavy enough that this matters, that's
the moment to split.

## ⭐⭐ `worn` vs `contents` — a PARTITION, not a second list

`worn` is the **body** half against `contents`' **pack** half, and the
two are two projections **over one set** rather than two sets.

```ts
DETAIL_FIELDS = [ …, 'contents', 'worn', 'exits' ];
```

**Why it had to be a separate field.** Wearing something never takes it
out of the wearer's contents — `WearController` only claims slots, and
a worn shirt is still in `getContents()`. So a flag on a `contents` row
would have been the cheap version, and it would have been wrong twice:
the distinction the card needs is a **layout** one (two sections, not
one section with an annotation), and `contents` is *suppressed entirely*
for an `agent` because *a person's contents are their pockets* — which
would have suppressed what they are wearing along with it.

⭐ **That suppression is exactly the hole `worn` fills.** What somebody
has *on* is the most public fact about them and the one thing a look
card could not show; what they have *in their pockets* is nobody's
business. So the card renders `worn` **for every kind including
`agent`**, above `HereList`, and `contents` stays suppressed there.

**The partition is enforced on the producing side**, not by the client:

- `SlottedMixin.subscribableFields` ships `worn` — `wornStack()` filtered
  to `Wearable` occupants (a sheathed sidearm and a cranial implant are
  *slotted*, not worn), then the same per-viewer filters `contents` uses
  (no self · `Visible` only · `PerceptionApi.perceives`, so a concealed
  garment never reaches the wire).
- `ContainerMixin`'s `contents` descriptor gained a fourth clause:
  **skip a child currently occupying a slot on the host.**

Ordering is **outermost-first**. Wear order is slot insertion order —
a `Map` and a `Set` both preserve it, and the persistence spine re-wears
through `occupyAll` in the captured order — so the order is durable with
**no new field**.

Diffs ride `FieldChangedEvent { field: 'worn' }`, fired inline from
`occupy` / `vacate` / `vacateSole`, exactly as `contents` fires from
`addContainable` / `removeContainable`.

## ⭐ Rung 1: `placement` · `holds` · `placed` — the honest containment bytes

The cold-storage build stopped the wire discarding what the model knows
about *how* each item sits and *whether* it is a holder. Three fields
(full table in [spatial.md](./spatial.md) § Rung 1):

- **`placement`** (`REF_FIELDS`, on `Containable`) — the member name
  (`on`/`in`/`from`) this item sits under, omitted when loose. The card
  renders it as a muted affix (`· in`, `· hanging from`).
- **`holds`** (`REF_FIELDS`, on `Container` **and** `Placing`) — `true`
  when the item is itself a holder. `static` (a capability, it never
  fires), so a fridge's freezer compartment, a chest, the hive read as
  things that hold more — the card marks them with a `▸`.
- **`placed`** (`DETAIL_FIELDS`, on `Placing`) — the items on this host,
  grouped by member with the member's `Placement.getHeading()`. The card
  renders each group as its own `Label` + rows (`PlacedList`), the card
  twin of `look`'s drill-in prose.

⭐ **This is Rung 1 only — the flat, per-item read.** No recursive
nesting view, no expand/collapse tree, no "compartments spoken as parts"
— those are Rung 2 (the containment-presentation build).
`Container.contents` now `dependsOnFields: ['contents', 'placement']` so
a placement change inside an unchanged container still wakes the open
card, which re-projects children with their fresh placement (the fire is
in a placing `ContainmentApi.move`).

### The impression line — the card enumerates, the prose summarizes

The same subject gets a second, lower-resolution reading: a
`markupAugmenter` on `SlottedMixin` appends a one-sentence **gestalt**
of how the host is dressed. Prose that enumerated the stack would just
be a worse card, so the line **names no individual garment** — it never
calls `getPresentation()` on an occupant, and the test asserts it shares
no token with any worn item's `primaryKeyword`.

It is a **fold over whatever facts resolve** (quality · upkeep · the
mark, with fit and colour arriving later), each contributing a clause or
nothing, guarded to hosts that resolve a body plan — a weapon rack is
`Slotted` too and has no impression.

⭐ Phrasing is **seeded, not drawn**: a pure hash of
`(host, factsDigest, viewer)`. The same outfit therefore always reads
the same way to the same viewer, which is correct — an unchanged person
should not re-describe themselves differently every glance. Variety
comes from different *hosts*, and a changed outfit re-rolls honestly.
**No prop, no recent-set, no session state.** See
`lib/slot/Impression.ts`, which also records why the phrasings are a
module constant rather than a `descriptor-banks` file (that kind is a
closed two-axis shape for unidentified-item appearance; a `(facet, band)`
map installed there would have its keys silently discarded).

## Body discipline: percepts, not state dump

The card body renders **what a perception verb would reveal to
this viewer**, not the focused thing's internal state. `look` is
vision — it reveals appearance and gross features; an estimate at
best for hidden quantities ("looks warm," never "37.4°C").
Internal properties are not perceivable just because they exist.

This is the inspection-card reconciliation principle (see the
inspection-card slate's *Reconciliation note* and the
[message-rendering-slate](../slates/client/message-rendering-slate.md)):
every fact has a *revelation condition* — which modality /
instrument / skill reveals it, at what fidelity. The viewer
perceives only the facts whose condition they satisfy. The card's
v1 surface walks this back to the simplest cut:

- **Player body = percept projection.** The substrate's `'detail'`
  field-set ships only percept-shaped fields (display name, short
  / long description, visible contents — already per-viewer
  filtered server-side in `ContainerMixin.contents`); the renderer
  shows them as the look output. No slot maps, mixin lists, raw
  fields, or property bags surface here.
- **Raw internal state is server-side; the v1 card has no admin
  surface.** Template path, stuff id, raw JSON
  dump, and `clone` / `reload` / `eval` quick actions all belong
  in a future admin surface — but the substrate doesn't project
  those fields today and no client `isAdmin` flag exists. Until
  both ship, the card carries no admin block; what authors can do
  is use the typed-command interface (`clone <template>`,
  `reload <template>`) just like any verb.

> ⚠⚠ **Corrected 2026-09-29 — mixin composition is NOT in that list any
> more, and it never belonged in it.** The v1 text above filed **mixin
> composition** under a future *admin* surface and said the substrate did
> not project it. It does:
> `AffordanceResultEnvelope.composition` carries the subject's **active**
> composition (*“not declared: augments, implants, species innates and
> on-shift conferral all change it at runtime”*), and the client renders
> it as the chip row — suffix stripped by `chipLabel`, framework plumbing
> demoted by the `PLUMBING` set, **and demoted rather than removed because
> “hiding part of it would be the client editing a server fact.”**
>
> ⭐⭐⭐ **And “admin” was the wrong word, which is why this sat stale.**
> The chip row is a **teaching surface** — the source says so in as many
> words: *“the chips exist to show a player the composition palette they
> would author with.”* There is no author tier
> ([access.md](./access.md)), so the palette belongs to everybody and the
> per-viewer filtering is done by the honest-fog rule (**filtering means
> deletion**; a concealed mixin is absent, never flagged), not by a
> privilege check. Wider machine access for wizards and parcel owners is a
> question of **extent**, never an `isAdmin` flag.
>
> See [lenses/28-the-state-machine.md](../lenses/28-the-state-machine.md),
> which is where this is argued.
- **Per-fact revelation gating beyond visible is parked.**
  The sense/modality system (feel/smell/listen as separate
  channels), the magic lens, skill-deepens-perception, and per-
  fact provenance all wait for the perception subsystem; the
  spine (fact → revelation condition) is recorded here for the
  future build, the implementation cut is "visible" only.

### Accumulate vs. latest — v1 ships latest-only

When a viewer performs successive perception acts on the same
focus (look, then measure, then appraise), does the card show
the *union* of percepts each act has revealed, or just the
*latest* act's output?

**Choice: latest-only.** The card's `records` snapshot is replaced by
each resolve (a `card-touched` re-resolve on a static card, a delta on
a live one); there is no per-fact union across multiple `look` /
`measure` invocations. The latest-only path stays internally consistent
because the substrate re-projects the *currently-perceivable*
field set on every re-resolve — what the card shows is what's
true *now*, from this viewer, by the modalities currently in
play.

Accumulate-per-focus is the natural target once the revelation-
condition spine lands; that work is parked alongside the
sense/modality system. v1 does not block on it; the simpler
shape ships and stays correct for the percepts the substrate
currently projects.

## Cardinality-polymorphic body

Same field-set (`'detail'` always) for the `mql` rows. The renderer
branches on result-array length:

- **Single (length 1)**: detail view — display name + long
  description (rendered via `MmlRenderer` so embedded MML
  affordances become clickable) + contents list of clickable
  affordances when the focused host is a container.
- **Multi (length > 1)**: list view — one row per match, each
  row's display name rendered as an `<item>`-affordance.

The substrate doesn't know about this branching. Cardinality-
adaptive projection (ship `'ref'` for multi, `'detail'` for single) was
considered and deferred — `'detail'` always, in exchange for a single
uniform projection policy. The minor inefficiency is accepted.

⚠ A `payload` or `client` card does not branch at all: its body is a
`CardPayload` or the client's own surface, and the length of a records
array it does not have says nothing about it.

## `find` verb

```yaml
verbs: [find]
controller: FindController
args:
  - name: query
    type: objects
    required: true
    scope: ["$focus", "reachable"]
```

**Snapshot semantics.** `find` resolves the query through the
existing MQL pipeline, ships an MML list to the terminal scroll,
one row per match. No `updates_focus` (the absence is load-
bearing — defaults to `'none'`); the giver's focus is unchanged
after `find`. No subscription is registered; no live updates.

**Admin gating.** For admin / Author viewers (checked via
`MixinApi.isAuthor(commandGiver)`), each row appends the
template path in parens — `brass thermometer (/platform/thing/Thermometer)`.
Non-admins see display name only.

**Discovery.** Contributed to `PerceiverMixin.commandContributions.self`
alongside `look`, `scry` — `find` is the
enumeration counterpart to `focus`, both surfaced on the
perceiver's verb set.

**`mql-query` integration.** The player-typed `find` rides the
command bus exactly like any other verb (controller renders
prose, player reads it). The `mql-query` one-shot wire surface
exists in parallel for future programmatic consumers — a widget
issuing a `find`-shape read without going through the command
bus. v1 does not exercise that path; the substrate is in place
for when it does.

## `mql-query` one-shot channel

Wire shape in `@saxonberg/types`:

```ts
interface MqlQueryMessage {
  type: 'mql-query';
  queryId: string;
  query: string;
  cardinality: 'one' | 'many';
  fields?: string[] | 'ref' | 'detail';
  detailKey?: string;
}

interface MqlQueryResultEnvelope {
  type: 'mql-query-result';
  frameId: number;
  queryId: string;
  result: (StuffRefRecord | StuffDetailRecord | StuffDetailFocusRecord)[];
}

interface MqlQueryErrorEnvelope {
  type: 'mql-query-error';
  frameId: number;
  queryId: string;
  reason: MqlSubscriptionErrorReason;
  detail?: string;
}
```

`SubscriptionApi.handleQuery(req: QueryRequest)`:

- Reuses ONLY the parse + resolve + project pipeline.
- NO registration in `#registry`, NO dependency-index entries,
  NO listener installation. This is the "share the pipeline,
  skip the state" pattern.
- Holder and cardinality checks mirror `handleSubscribe` so a
  client's error-handling code can branch by `reason` uniformly
  across subscribes and queries.
- `focusDependent` / `locationDependent` are gone from every wire shape
  (navigation-server, at its merge of crowded-rooms): a query-bound
  subscription's holder entry does their job.

`Application.processUserMessage` routes inbound `'mql-query'`
messages through `handleQuery` — same shape as the existing
`'subscribe'` route. Server-side programmatic one-shot
reads call `MqlApi.resolveOne` / `resolveMany` + `projectFields`
directly; this surface is the wire-facing channel.

## `look --peek` and the phase-effects substrate

`look.yaml`'s `peek` boolean option declares a lifecycle effect
against the dispatcher:

```yaml
args:
  - name: target
    type: object
    scope: ["$focus", "reachable"]
    updates_focus: extend
    prepositions: [at]
    default: "$focus"
options:
  peek:
    type: boolean
    description: "Render prose without changing focus"
    effects:
      - { phase: focus-update, action: skip }
```

The dispatcher recognizes a small vocabulary of *lifecycle
phases* — points between parse and emit where an option can
attach a `skip` or `replace` action. The vocabulary is declared
in `api/command.ts` (`COMMAND_PHASES`, `HOOKABLE_PHASES`,
`REPLACE_HANDLERS`, `IMPLEMENTED_REPLACE_HANDLERS`, `PhaseEffect`,
`validatePhaseEffect`, `collectPhaseEffects`, `consumePhaseEffects`).
Today `focus-update` is the only hookable phase; `validate`,
`confirm-prompt`, `dispatch`, and `emit-scene` are documented
placeholders that the schema accepts but the dispatcher throws
against until their substrate lands.

When the dispatcher's positional-arg loop hits the focus-update
site, it consults `consumePhaseEffects('focus-update', model,
optionDefs)`. If any active option declares
`{phase: 'focus-update', action: 'skip'}` and is truthy on the
bound model, the focus-update step is bypassed. Pronoun memory
still updates; only the focus chain push is held back.

`LookController.execute` is unchanged — it renders the prose
body and emits the existing Scene the same way it always has.
The "peek doesn't change focus" semantic is the dispatcher's
job, not the controller's.

The generalization (a phase taxonomy plus an option-side
`effects:` declaration) lets future flags reuse the substrate
without inventing new schema fields:

- `--async` → `{phase: 'dispatch', action: 'replace', with: 'deferred-dispatch'}`
- `--explain` / `--dry-run` → `{phase: 'dispatch', action: 'replace', with: 'explain-plan'}`
- `--force` → `{phase: 'confirm-prompt', action: 'skip'}`
- `--quiet` → `{phase: 'emit-scene', action: 'skip'}`

Each lands by making its target phase hookable, not by adding a
new YAML field. See `docs/subsystems/command-routing.md` for the
dispatcher details.

## Client stuff registry

A single Zustand slice on `useStore`:

```ts
interface StuffMetadata {
  stuffId: string;
  displayName: string;
  primaryKeyword?: string;
}

interface StuffRegistrySlice {
  stuffRegistry: Map<string, StuffMetadata>;
  upsertStuffMetadata: (records: StuffMetadata[]) => void;
}
```

**Populated** by every subscription consumer the client owns.
When the wire client receives an `subscription-result` or
`subscription-delta` envelope, it walks every record and
calls `useStore.getState().upsertStuffMetadata([...records])`
before dispatching to widget handlers. Nested ref-shape fields
(currently just `contents`; future `equipped`, `inventory`,
etc.) are recursively walked so the registry picks up every
stuff-id mentioned anywhere in the subscription payload.

**Merge semantics**: fields present in the new record
overwrite; fields absent leave existing values intact. A ref-
only delta does not clobber detail data; a detail delta
upgrades a previously ref-only entry.

**Read by**: `MmlRenderer.commandFor()` at click-resolution
time. The renderer reads the registry directly from the global
store snapshot (`useStore.getState().stuffRegistry.get(stuffId)`)
— not via a React subscription, since the renderer just needs
the snapshot at render time. Re-renders happen naturally when
the parent (terminal, card body) re-renders.

**No eviction in v1.** Sessions are bounded; the registry is
cheap memory. The "forgotten ref leads to broken click" failure
mode (which eviction would create) is more painful than the
"registry grows unbounded" trade-off (which it prevents).

**The registry is a side-effect cache for rendering metadata,
not a source of truth for client logic.** Widgets that need live
state subscribe for it; they do not query the registry. The
registry's only legitimate reader is rendering paths that need
a per-stuff lookup (currently: `MmlRenderer.commandFor`). If a
widget reaches for the registry to answer "what's in this
container" or "is this thing visible," that's the on-ramp to a
client-side shadow model — stop and have that conversation
explicitly rather than slipping into it by accumulation.

## MML identity-tag rendering

`MmlRenderer.commandFor()` extends to four identity tags:

```ts
case 'item':
case 'name':
case 'location':
case 'object': {
  const stuffId = node.attrs['stuff-id'];
  if (stuffId) {
    const meta = useStore.getState().stuffRegistry.get(stuffId);
    if (meta?.primaryKeyword) return `look ${meta.primaryKeyword}`;
  }
  return `look ${node.label}`;  // label fallback
}
```

**Click target** is `look <primaryKeyword>` when the registry
hits, falling back to `look <node.label>` when the registry
misses or the stuff has no primary keyword. Pedagogically this
matters: `look thermometer` is what the player would type.
Showing them that command on hover and sending it on click
teaches the typed-command surface; sending an opaque `stuff-id`
would not.

**Hover preview** rides the existing `onCommandPreview` surface
unchanged.

`<direction>` and `<speech>` remain non-actionable (no
`commandFor` branch). `<exit>` continues to emit `go <dir>`.

**MML identity tags carry `stuff-id` only.** Per the architectural
rule this build establishes, do not add per-stuff attributes to
`<item>` / `<name>` / `<location>` / `<object>` beyond
`stuff-id`. New per-stuff metadata is a projection field on a
subscription, not a tag attribute.

## Shared UI components and theme tokens

The card composes from a small **shared** primitive set under
`packages/client/src/components/ui/`, not card-private styled
divs. Three rules govern it:

1. **Reusable primitives, not bespoke JSX.** Future cockpit
   widgets (inventory, self-state strip, group windows) compose
   from the same surface — and so does the layout-MML library
   the [message-rendering-slate](../slates/client/message-rendering-slate.md)
   schedules for its Wave 2. When that lands, its `<table>` /
   `<list>` / `<field>` tags map onto these same React
   components, so the subscription-driven rendering path and the
   message-rendered path converge on one DOM shape. The card
   does not block on that library; it ships its own
   subscription-record → React-component path today.

2. **Semantic DOM = the flatten-linear-labeled floor.** Every
   primitive renders the real HTML element: `<List>` is a `<ul>`
   / `<ol>`, `<EntityName>` is a `<button>`, `<Button>` is a
   `<button>`. No ARIA props are needed to fake what the
   platform already announces. Visual-only `<div>` grids are
   the smell to avoid.

3. **Theme tokens; no hex literals.** All color / spacing / font
   values come from `tokens.ts` — semantic names (`surface`,
   `fg`, `accent`, `border`, `sectionLabel`) that a theme can
   swap wholesale. There is **no** `<color>` or `<size>` MML
   tag; coloring is a stylesheet rule keyed off semantic markup
   (the principle from the message-rendering slate).

| Primitive | Role | Renders |
|---|---|---|
| `<List>` / `<ListItem>` | semantic sequence | `<ul>` / `<ol>` + `<li>` |
| `<EntityName>` | clickable name carrying `stuff-id` | `<button data-stuff-id="...">` |
| `<Button>` | action target with `primary` / `action` / `ghost` variants | `<button>` |
| `tokens` | semantic theme values (color / space / font / radius) | `as const` exports |

### `stuff-id` is double duty: interactivity and styling

`<EntityName>` emits a `data-stuff-id` attribute on the rendered
button. The same attribute drives **two** layers from one source:

- **Interactivity** — the click target resolution layer maps
  `stuffId` (via the stuff registry's `primaryKeyword`) to the
  command this affordance sends. `MmlRenderer.commandFor`
  applies the same registry-then-label fallback for identity
  tags; the card mirrors it for contents-list rows and multi-
  focus rows via the parent's `onSendCommand` sink.
- **Styling** — a future theme stylesheet selects on
  `[data-stuff-id]` against the viewer's social-graph bucket
  (friend / foe / self) to colour the name. The
  [social-graph slate](../slates/engine/social-graph-slate.md) +
  [message-rendering slate](../slates/client/message-rendering-slate.md)
  describe the bucket model. The attribute is emitted today;
  bucket selectors land when that subsystem does, without any
  card changes.

One attribute, two duties — that's the slate's economy. **There
is no `<color>` or `<size>` MML tag**, and no per-tag color
attribute; coloring is always a stylesheet rule keyed off
semantic markup.

### Multi-focus rows: groups, eventually

Per [grouping.md](./grouping.md), the multi-
cardinality `$focus` result is in principle a **group** — `focus
friends` resolves a group via `GroupApi`; the card renders its
members. v1 has neither `GroupApi` nor friend/foe bucketing, so
the row shape is just "a list of styled names" — and that's the
shape it stays. When `GroupApi` lands, the card resolves the
group server-side via the same `$focus` subscription and the row
component (`<EntityName>` already carrying `stuff-id`) absorbs
the bucket selector without further work.

## Reconnect behavior

⭐⭐ **Cards do not replay, because the client never opened them.**

On `connection-established` the wire client replays the one
subscription it owns — `chrome: 'self'`, the widget shelf — and nothing
else. The CARD set is server state on the `CardRegistry`, keyed by
`Interactive`; a reconnect that lands on the same Interactive still has
its cards, and one that does not is a new session whose arrangement
`PlayerMixin.enter` applies.

⚠ That is a real simplification over the predecessor, which replayed
every subscription's stored spec and had to reconcile the results
against a client-side card set. The failure it removes is the one that
was found live: a result arriving after the client's own unsubscribe —
which React's double-mount produces on **every dev page load** — looked
like an unknown handle and was adopted as a spurious card.

⚠ A `card-opened` for an instance the client already knows is an
idempotent overwrite, so a duplicated push cannot fork the set.

## What ships unbuilt

⚠ **Rewritten against the tree.** The predecessor's list still named
*mobile responsiveness* and *a tab strip* as unbuilt; both had shipped.
A stale hatch is worse than no hatch — it tells a reader the surface
does not exist when it does, and the wiki-search hatch in this same
build was written from exactly that kind of stale table.

- **A card the server pushes for a reason other than a command.** The
  arrangement resolver and the prompt substrate are the only two
  non-command pushes, and both are server code by construction. An
  authored or pack-shipped card would be a third tier and wants a
  resolution order across all three — a design conversation, not a
  map edit.
- **A third LIVE row.** `subject` and `stock` are the two, and adding
  another means either an existing wake or building one. `who` is the worked
  example of why: a presence wake means every login poking every open
  `who`, which is real cost for a list one click refreshes.
- **A card the player can create.** The catalogue is code; a player's
  *arrangement* (which cards, in what order) is clientState. There is
  no `client-card open <query>` and there must not be — the client
  supplies an identity, never a query.
- **Multi-card / split view inside one card.** One card, one body.
- **Persistent pins across reconnects** — for a card about a thing. A
  pin on a subject card is a statement about a MOMENT (*keep the card
  about Bob open even though Bob walked out*); an ARRANGEMENT is a
  statement about a workspace and is durable, and since the
  client-surface build it records each workspace card's `pinned`, size
  and place. Cards stay per-Interactive in memory; a new Interactive
  gets the active arrangement and nothing else, so `client-layout save`
  is the player's answer for keeping a workspace.
- **Animated card transitions.**
- **Per-fact revelation gating beyond visible.** Each property is
  either in the detail field-set or not surfaced; per-fact provenance
  (which act revealed this, at what fidelity) ships with the
  perception subsystem.
- **Accumulate-per-card body.** Latest-only — each resolve replaces the
  snapshot. The union of percepts across `look` / `measure` / `appraise`
  waits for the revelation-condition spine.
- **Display-flag vocabulary on `find`** (`--bare`, `--with vitals`),
  **`find --focus`**, and **pinned `find` results as a card.** `find`
  renders to the terminal.
- **Shift-click alternative on multi-row.** Plain click sends
  `look <that>`.
- **Right-click context menus on MML affordances.**
- **An admin / author projection on a card** — no `templatePath` /
  `mixins` / `containerPath` on the wire. When admin needs arrive they
  land with verified substrate rather than client-side speculation.
- **Channel stylesheets, `<color>` / `<size>` / heavy layout tags.**
  The core stays semantic.

## ⭐⭐ What the LIVE DRIVE found that the suite could not

Four defects, driven at 1440×900 and 390×844. None was visible to any
test, and two share the shape this program keeps hitting: **a rule
implemented in one of two paths silently does nothing in the other, and
a test on the path that has it passes.**

1. ⚠⚠ **Two cards of one kind rendered the SAME pin command.** `who`
   and `who --here` are different commands, so different cards — but
   both controls read `client-card pin who`, and the server resolved
   the catalogue name first and acted on whichever it found. **Two
   controls, identical labels, acting on one thing.** Fixed by making
   the card's ref its KEY (quoted when it contains whitespace, or
   `--here` binds as an option of `cockpit`), and by resolving the key
   first server-side. *A control that does not act on the card it is on
   is worse than a missing one.*
2. ⚠⚠ **The phone ignored both feed filters.** `shell.result` and the
   named-view filter lived inside `CardFeed` — the DESKTOP rail — so the
   inline stack honoured neither. The per-viewport override's *entire
   payoff* is on the phone, and the phone was the path that ignored it.
   Both paths call `visibleCards` now, and a source guard asserts they
   still do rather than re-deriving it.
3. ⚠ **The news card was unreachable by command.** `press` carried
   `requiresPublisher` at VERB level, so a player holding no publishing
   position was refused *"there is nobody you can press as"* for a bare
   `press` — a publishing answer to a reading question. The gate moved
   to the `post` / `edit` / `retract` subcommands; `PressApi.publish`'s
   own `EmploymentApi.mayPublishAs` entitlement was doing the real work
   all along. `press` also left `AuthorMixin`'s contribution list for
   the ordinary one — contributed only there, the news was a surface an
   ordinary player could not ask for at all.
4. ⚠ **`cms` and `studio` did not exist as verbs.** A command YAML that
   nothing CONTRIBUTES is not reachable, whatever the catalogue says.
   They join the author suite beside `git`.

⭐ **And three things the drive CONFIRMED** that only driving could:
the arrangement really does apply on login (a cold reload into `build`
comes up with the editor and the git panel); the live card really does
carry no timestamp and no refresh while every static card does; and the action row really does show `register terminal` on the
TPA terminal rather than `cast · defend · destruct` on everything.

### ⚠ One finding for the reader, outside this build

At 390px a long unbroken **monospace command echo** (`settings set
shell.result.mobile terminal`) forces the terminal's row past the
viewport, and the terminal's own `overflow-x: auto` scrolls the prose
out of reach. It is not the ICB trap — `documentElement.scrollWidth`
stays 390 — and it is not this build: `Terminal.tsx`, `TabStrip.tsx`
and `primitives.ts` are untouched by the branch, and a `clear` restores
a 390px terminal exactly. Any long command does it. Recorded here
because it is a real phone problem that a card-surface reader will hit
while checking these findings.

### ⚠ Recorded, not closed

- **`chat on` does not wake an open rail.** Firing from
  `SubjectCatalogue` was tried and reverted (it breaks
  persist-then-fire). The card push is the obvious new seam — `chat on`
  could open or touch a card, and the push would be the wake — but the
  rail is not a card, so this stays recorded rather than half-wired.
  **Do not re-try the reverted seam.**
- **`HERE` rows render `something` — and the requirements' framing of
  WHY is wrong.** They say two visibility gates disagree:
  `Container.contents` keeps a child on `PerceptionApi.perceives`, then
  `projectFields` re-points `displayName` through
  `describeFor`, whose `canSeeGate` says no.

  ⭐ What the tree shows is that they answer **different questions**.
  `perceives` is the **concealment** gate (*is it hidden from you*);
  `canSeeGate` is the **light** gate (`VisionModality.canSee` → the
  perceived band against `REQUIRED_BAND_FOR_DETAIL`). `LookController`
  applies **exactly the same pair**, so the card and the prose agree by
  construction — both would say `something` in the same conditions.

  So the likely defect is not gate arbitration but the **light band of
  ordinary rooms**, which is a light-model question rather than a
  perception one. Recorded here rather than fixed, because the next act
  is to read the band at the room the report came from — and if lit
  rooms also render `something`, the fix is in the light seeding and
  this framing was the thing that was wrong.
- **The radial's `stuffId` on transcript nouns.** Fourteen emitters
  interpolate `getName()` / `getPresentation()` into `Mml.compose`,
  which produces escaped TEXT rather than an identity-bearing tag, so
  the radial has nothing to hook. Most are confirmations and greetings
  where a radial would be meaningless; the handful that name a real
  world object want `Mml.thing` / `Mml.actor`. Bounded and recorded
  rather than swept, per the plan's own instruction not to open the tag
  vocabulary over it.

## Known future considerations

Flag-don't-fix; just record so future debugging knows the
substrate's choices.

### Per-viewer presentation isn't modeled on the client

Disguise / recognition will eventually want different
`displayName` / `primaryKeyword` per observer. The substrate
already projects per-viewer (each subscription's `viewer` is the
holder's Interactive, so wire payloads are already viewer-
specific). The single client-side `stuffRegistry` slice assumes
one viewer per session, which is true for v1's player-only
client; admin spectating, multi-viewer surfaces, or any "see
this through another's eyes" feature will need to revisit the
registry's keying. Likely shape: a `viewerId` axis on the Map
key, or a per-viewer sub-slice that the renderer routes through.

### Last-writer-wins on conflicting records

Two subscriptions could ship records with different `displayName`
for the same stuff-id — legitimately (under per-viewer
projection, recognition state shifting between subscribes) or as
a bug. Today's merge ("fields present overwrite; absent stay")
accepts the first case silently and provides no signal for the
second. Worth knowing when debugging "why does this thing's
name suddenly differ from what I expected." A future contention-
detection pass could log when an upsert overwrites a non-empty
field with a different value; today the registry is intentionally
quiet.

### Eviction policy upgrade path

Sessions are bounded today, so the never-evict policy is fine.
When sessions get long (long-running NPC tutors, persistent
classroom sessions, etc.), eviction will need a strategy (LRU,
reference-counted by active subscriptions, or session-cap). The
upgrade is clean: consumers only call `Map.get`, so any eviction
policy lands behind the existing read shape without changing
call sites. The decision point is when the registry footprint
crosses whatever profiling threshold makes it the next
optimization candidate.

## Build history

Several substrate shapes shifted during MR iteration. Recording
them here so future debugging knows the substrate's choices
weren't always the obvious ones:

- **The forums build (`55e8cf644b..e8969598d3`, 2026-12)** — Chat and Post open no room card
  unasked: `CardRegistry.open` declines a forced arrival's `here` card when
  the stage is a page (W12b; the page question moved onto
  `SaxonbergClient.stageIsPage()` at the last master merge).

- **Canonical-kind registry retired.** The build initially
  shipped a server-side `SubscriptionApi.registerKind` /
  `CanonicalKindSpec` registry that let clients subscribe by
  name (`'me.focus'`). The registry was a pure server-side
  macro over the wire — same bytes, alias-only — so it was
  demolished in favor of clients sending the raw spec
  (`subscribeMql(spec)`). The substrate's `focusDependent` /
  `locationDependent` flags are now part of the request,
  not derived from a registered kind.
- **`me.location` subscription landed.** Added as a second
  client-issued subscription to drive the breadcrumb root
  (separate from the focused-thing body). Required adding
  `locationDependent` to the substrate's `SubscribeRequest`
  shape and firing `FieldChangedEvent { field: 'container' }`
  from `Containable.setContainer`.
- **`primaryKeyword` descriptor relocated.** Originally on
  `Stuff.subscribableFields` with an inline mixin gate
  (`MixinApi.isPerceptible`); moved onto
  `PerceptibleMixin.subscribableFields` per the rule "mixin-
  gated renders go on the mixin that owns the gate."
- **`getMarkupLong` relocated, augmenter pipeline added.**
  Originally on `Detailed` interface/impl with `VisibleMixin`
  duck-typing into it. The method moved to `VisibleMixin` and
  the wrap-detail-keys logic became the first
  `MarkupAugmenter` contribution. Substrate added: the
  `MarkupAugmenter` type + `augmentMarkup` helper in
  `api/mml.ts` and the `MixinApi.getAllMarkupAugmenters`
  prototype-chain walker. Future contributors (exit-direction
  auto-link, language gating, spoiler hide) plug in via
  `static markupAugmenters` on their mixin.
- **`skip_focus_when_option` retired in favor of phase
  effects.** Originally a single-purpose YAML field on
  positional args; replaced by the dispatcher's phase /
  effects vocabulary in `api/command.ts`. The `look --peek`
  YAML now declares
  `effects: [{phase: 'focus-update', action: 'skip'}]`.
- **Unified breadcrumb.** Two parallel strips (top focus
  breadcrumb + in-body detail trail) collapsed into a single
  strip: root + trail + detail segments. The in-body
  `DetailTrail` was deleted.
- **First-delivery auto-paint.** The original spec said "focus
  changes clear the body; explicit `look` paints." On a fresh
  session that left the card sitting on the placeholder until
  the player typed `look`. First-delivery auto-paint elides
  the cold-start step without changing the focus-shift-clears
  rule.
- **Admin extras removed.** Originally shipped as forward-
  compatible scaffolding (template-path + mixins + container-
  path display, `clone` / `reload` / `eval` buttons). Removed
  because the substrate doesn't project the fields and the
  auth slice has no `isAdmin` flag — the scaffolding was
  permanent dead code. Future admin needs land with verified
  substrate.

Commit range: `41240c7..HEAD` on the `inspection` branch.

### The card-surface build (`build/card-surface`)

The wave that turned the inspection *pane* into the card *surface*. What
it retired is the majority of it:

- **The focus signal.** `usePaneFeed`'s focus-watching effect,
  `openSubjectPane`, the `inspect` and `location` catalogue rows, and
  the App-level paint/clear policy with its client-side verb peek. The
  lesson paint/clear taught — *focus is a pointer; look is the verb that
  paints* — is now taught by `look` minting a card, which is stronger.
- **The five holds** (`CardHold`, `HOLD_WAKES_ON`, `evaluateHold`,
  `anySubject`, `emitReleased`, `MqlSubscriptionReleasedEnvelope` and
  its four spatial reasons), for one relevance window plus `pinned`.
- **The switcher** (`PaneSwitch` / `PaneTab` / `PaneSlot`, `rightPane`),
  and with it `WhoPane` / `NewsTickerPane` / `WikiPane` as hand-written
  surfaces with their own data paths. Their row-rendering knowledge was
  **salvaged** into `CardBodies`; what died is the pane shell, its 360px
  chrome and its tab.
- **The CMS's own four-tab mode bar** (`CmsSurface`) — a second
  switcher, in the second column, for the same expired reason.
- **The client's husk `setInterval`**, so there is exactly one clock.
- **`pushed: true`**, because the distinction it drew disappeared: the
  client never opens a card, so every `card-opened` is a push.

Two things were changed AGAINST the plan and are recorded where they
live: the inspection card ships **live** (the plan's table said static
while its driving script drove "the one live card"), and the
`shell.result` filter keys on **`meta.carded`** rather than on the topic
`shell.result` (the per-card prose audit falsified decision 10's
premise).

### ⭐⭐ The second half of the same branch (`fda6aeacc..HEAD`)

The substrate above was driven and the verdict was *"we're clearly not
on the same page as far as the experience we're trying to create."* The
model was wrong in **shape**, not merely buggy, and the correction is
the more important half of the branch. Twelve commits, and everything
above already reads as the corrected model — this note exists so a
reader who remembers the first version knows what moved and why.

What the model is, stated once:

- The **terminal is the ground-level record of proof** that things
  happened. Filterable; several views over segments of the record.
- **Cards are structured views into the same events** — where tables
  and interactive forms belong. Also a feed, also carvable by filter.
- The whole thing is about **managing attention**.

Four things changed, each of which had a symptom nobody could see from
a green suite:

1. **The feed became a LOG.** Dedup-on-command meant asking twice
   changed nothing visible, and the suppressed prose made it look like
   the command had done nothing at all. Only `singleton` rows reuse now.
2. **Liveness moved onto attention.** `demoteLive` — newest card holds
   the subscription, everything behind it is a snapshot. (Superseded by
   per-card liveness in the client-surface build, below.)
3. **Inspection collapsed to ONE row.** `place` folded into `subject`;
   the four things you can look at are `StuffKind`s of the subject.
4. **`meta.carded` became a fact.** It carries the card's `instanceId`,
   stamped only after an open returned one.

Plus the substrate fix all of it stands on: **subject-bound
subscriptions**, perception-gated on every re-resolve.

⚠ **What ships unbuilt, restated for this half:** no tables, no forms,
no interactive cards — the widest gap between the stated vision and what
ships, and additive on top of this substrate. Fixed tabs rather than
tags. And on the self card, actor-afforded verbs render as the entire
verb list, which wants the `+N more` cap the composition row already
has.

### The client-surface build (`build/client-surface`, 2026-10-31)

The card set became a placed workspace rather than a pure log. What
moved, all recorded above where it now lives:

- **Liveness is per card** — placed, pinned or role cards subscribe;
  flowing cards are snapshots. `demoteLive` and newest-holds are deleted.
  No placed-card cap (B1).
- **Shape and place are server state** — `size` / `sizeBefore` /
  `placed` (units) / `minimized` / `role` on `CardState`, the
  `card-arranged` envelope, and `client-card` growing `close`, `grow`,
  `shrink`, `minimize`, `restore`, `move`, `place`, `unplace` and
  `unpin` through one `arrange` door.
- **Subject cards are keyed on the subject while open** (#50) and the
  room card is the `here` role, rebinding as you move (#53/#92).
- **Two new kinds**: `terminal` (a filtered view of the frame store
  with its own bar; the primary is a role) and `settings`.
- **Arrangements are `ArrangementCard[]`** in units, and never record
  the subject or `here` card.
- **`look`'s segments ride `card-opened` / `card-touched`**, and the
  inspection card renders them (`InspectionBody`).
- **The `#<stuffId>` seed is perception-gated** for a player, so card
  links send `<verb> #<id>` and name exactly one thing.
- **The Recent trail** holds displaced cards and husks; a chip re-runs
  the card's command.

See `docs/plans/client-surface-plan.md` (D4–D8, D10, B1, B11–B16,
B22–B23) until it is retired at the sweep.

## Pitfalls

Antipatterns that matter inside this subsystem only (moved from [antipatterns.md](../antipatterns.md), which indexes them with every other entry).

### A RELATIVE query backing a subscription about a THING
> **ap** · reach `local:card-surface` · guard `judgment` · caught `drive` · live
> **Rule:** Don't back a subscription about a thing with a relative query (here, $focus) — anchor to the subject id behind the perception gate.

**Don't** back a long-lived, wake-driven view of a *particular subject*
with a query that re-answers against the asker:

```ts
// WRONG — a card about the room you are in
{ query: 'here', cardinality: 'one', locationDependent: true }
```

**Do** anchor it to the subject's id and re-gate perception on every
re-resolve:

```ts
{ query: '$subject', cardinality: 'one', needsSubject: true }
// → resolveSubjectBound(subjectId, viewer):
//     found = StuffApi.findById(subjectId)
//     return PerceptionApi.perceives(viewer, found) ? [found] : []
```

`here`, `$focus`, `person` and friends are **relative**: they name a
relationship to whoever is asking, not a thing. That is exactly right
for a one-shot read and exactly wrong for anything that re-resolves,
because every wake re-points the answer at the asker's *current*
situation.

⚠⚠ **The failure looks like the feature working.** The card-surface
build shipped a room card on `here`. Walking out of the lounge changed
the lounge's own contents (you left), which woke the card, which
re-answered `here` — the bar. The lounge card silently *became* the bar
card: same instance, same header position, new content, no error and no
envelope out of place. And dropping the `locationDependent` wake did not
fix it, because the subject's own contents were enough to trigger a
re-resolve.

⭐ The tell is a **subscription whose query contains a pronoun**. If the
view is titled after a thing, its query may not be phrased from the
viewer.

⚠ The same trap has a second head one layer up: a **refresh command**
is a relative reference too. A card about Dave's Bar whose refresh
re-issues bare `look` refreshes to wherever you are now. Anything that
re-derives a subject's content must be anchored to that subject — the
query *and* the command.

⚠ And do not reach for an `#<stuffId>` MQL seed to fix it. That seed is
authoring-tier and **ungated**, so the view would answer for anything
whose id the viewer had ever seen on a frame. The id must be resolved
behind the perception gate, every time — a `stuffId` is not a
capability.

See [card-surface.md § Subject-bound subscriptions](./card-surface.md)
and [mql-subscription.md](./mql-subscription.md).
