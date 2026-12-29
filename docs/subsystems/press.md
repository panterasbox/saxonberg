# Press (publishers, releases, the news ticker)

**What publishers put out, and who gets to read it.** A *release* is one
item — a code change, an operator decision, a scheduled downtime, an
in-world announcement — published **by an organization**, carried live on
the news ticker to everyone signed in, and (when the operator lists the
publisher) readable on the start screen by somebody who has never signed
in at all.

Deliberately **not** the forums ([forums.md](./forums.md), a two-way
*deliberation* substrate): a release is one-directional, low-interaction,
chronological — closer in spirit to the OOC Twitch relay
([streaming.md](./streaming.md)) and the presence relay's
`self.group` frame ([social-graph.md](./social-graph.md)).

Source of truth for this subsystem.

> **Renamed from `bulletin.md`.** The `bulletins` collection retired when
> releases moved into the document tree, and a `Bulletin` class standing
> over a store that no longer exists is exactly the half-migration that
> misleads the next reader — so the vocabulary went with it. The rename
> inventory is at the foot of this doc.

---

## ⭐ The three decisions worth knowing before reading the code

### 1. A publisher is an organization

Publishing is a **hat an organization wears**, beside the Business hat
that trades. `PublisherMixin` requires `OrganizationMixin` on its base, so
a publisher always has a chart — positions, holders, an appointing
authority ([employment.md](./employment.md)). A newspaper, when one
exists, is an organization that trades *and* publishes: one entity, both
mixins.

### 2. The appointing authority appoints. The position publishes.

```
mayPublishAs(principal, org) = holdsPublishingPosition(principal, org)
```

Full stop. **Holding an organization's appointing authority is not an
alternate route to publishing through it.** A President has no
press-secretary powers; they appoint a press secretary. An earlier draft
had `holdsAuthority(...) OR holdsPublishingPosition(...)`, which collapsed
two different powers into one — the explicit negative (a committee member
holding no publishing position is **refused**) is the first test in the
publisher suite for that reason.

⭐ This *strengthens* the offices doctrine rather than straining it.
Power lives entirely at the **appointment** step — the Compact's press
office is appointed by the committee over `/compact`, which the executive
(the Prime Minister's) holds — and publishing is earned the way anyone
earns it. (⛔ There is no committee backstop: no office holder sits on
every committee — wizard-axis cleanup D18, 2026-11-05.) **Nothing in the
publish path consults an office at all**, the Prime Minister's included.

Its honest consequence: **an organization with no comms director publishes
nothing**, and its appointing authority's first act is to appoint one
(possibly themselves). That is correct behaviour, and it is the gazette slate's own
*"a locality with no gazette is a fact about that locality."*

### 3. A release lives in the document tree, not a system collection

The sort rule ([legal-code-slate](../slates/society/legal-code-slate.md)):
*collections cut across jurisdictions and are queried by system; the tree
is place / owner / division of labor — **would you query it across all
jurisdictions?*** Releases fail that cleanly. **You read a publisher's
feed.** Nobody queries releases globally — even the front page reads a
short enumerated list of publishers, each by prefix. They are owner-scoped
content with a place: a municipality's press releases are the
municipality's.

So a release is a `StoredDocument` (`kind: 'release'`) at
`<feedPath>/<id>` ([document-store.md](./document-store.md)), **owned by
the publisher organization** rather than by the person who typed it.

---

## `PublisherMixin`

`lib/press/Publisher.ts`. Composed at the concrete class, over
`OrganizationMixin` (the `MountableMixin`-requires-`Slotted` idiom — the
base constraint makes applying it to a non-organization a compile error).

| field | what it declares |
|---|---|
| (`name`) | the masthead a reader sees is the organization's own `name` — no second field (idea-rows D14); falls back to the org path so a byline is never blank |
| `realm` | `ooc` (operator) vs `world` (in-fiction). ⚠ **A release derives this** and cannot supply one |
| `visibility` | the default reach — `public` \| `members`. A release may narrow it, never widen it |
| `feedPath` | the document-tree branch its releases live under |
| `publishingPositions` | which positions may publish. **Empty = any position**, the small-shop case — not a wildcard for outsiders |

⚠ **`ReleaseVisibility` is ordered most-public-first**
(`['public', 'members']`) and that order is **load-bearing**: the clamp is
a `max` over the ordinal, so an inverted list serves members-only releases
publicly. ⚠ An unauthored or misspelled `visibility` coerces to the
**narrow** end.

`obj/Organization.ts` is the concrete instanceable organization — a
ministry, a press office, a registry — composing
`PublisherMixin(OrganizationMixin(Idea))`. It is
what a template's `class:` names; **nothing instances `/lib/`**.

## The entitlement — `publisher.allowsPublishingBy(principal)`

Exactly *does the principal hold a non-exited position at this
organization whose key is in `publishingPositions`* (empty ⇒ any
position). It lives on `EmploymentApi` rather than the press face because
it reads the **one holder-resolution path**
(`holdersByPositionImpl`, [employment.md](./employment.md)) — routing it
through a press logic singleton would mean either a thin wrapper or a
cross-logic import, both banned. That shared path is also why the
quit/fired suppression exists **once**: an explicit exit is never
resurrected by the authored roster, here or anywhere.

Fails closed on an organization that does not publish, one whose path does
not resolve, and a principal with no durable identity.

## `Release`

`lib/press/Release.ts` — a **value object** over the stored document's
`data`, not a `Document` of its own.

Stored: `releaseId`, `kind`, MML `headline` + `body`, `author` (the acting
author's durable `templatePath` — a stored identity string, **not** an
`AuthoringEvent`), `publishedAtS` (the **game-clock** second it was published — the kind's `dated` trait, naming-overhaul A3), `publishedAtMs` (the same moment in **wall time**, epoch ms, stamped at publish for the readers outside the fiction — front-page-sources D14b; `0` on a release published before the stamp, which then shows no date there) / `expiresAt` (epoch-ms; `0` = never), `pinned`, `retracted` (a **soft** delete — the
document stays, the window drops it), the optional `visibility` narrowing
(`null` = inherit) and `source` (a `repost`'s provenance line).

⭐ **A release dates nothing it announces** (front-page-sources W8 —
superseding D17's `eventOn`/`eventAt`/`eventZone` and the `eventAt` card
key). When an event HAPPENS is an entry on the **publisher's calendar** —
the one calendar ([calendar.md](./calendar.md)), kept as the `calendar`
document at `<publisher>/calendar`, owned by the organization, written
through `DocumentApi.saveCalendar` (filing transport `calendar`, gated to
`PressLogic`). See *The publisher's calendar* below.

**Derived, never stored:**

- `getPublisher()` — the document's `owner`.
- `getRealm()` — the publisher's realm. ⚠ One source, so it cannot drift,
  and nobody can claim to speak in-fiction on an operator's feed.
- `getVisibility()` —
  `max_restrictive(publisher.visibility, own ?? publisher.visibility)`.
  A max over a two-value ordinal, so it is total and monotone and **the
  non-widening direction is a consequence of the shape** rather than a
  check that can be forgotten. Applied on *read*, so a publisher that
  later opens up never retroactively widens a release that asked to be
  narrow — and one that narrows re-clamps everything it has published.

⚠ **`Release.publishedByOwner(release)`** — *is this actually a release?*
The tree is a **shared store**, so `kind: 'release'` is a tag anyone who
can write a document can apply. Every read of the release set filters on
this: the owner must resolve to a live publisher AND the document must sit
under that publisher's own feed branch. Without it, a document written
through the ordinary `DocumentApi.save` path — by whoever owns the
covering branch — would ride the ticker as a release, and the publishing
check would stop being the only way in.

## ⚠⚠ The write transport is an ownership bypass

`DocumentApi.save` gates on self-home / covering zone / slice-walk, which
admits the **parcel owner** — not the comms director. Making every comms
director a landowner is obviously wrong, so the press path writes through
**`DocumentApi.saveRelease`**, which stamps an owner that gate would never
admit (the `PersistableApi`-routes-capture-as-the-owning-principal
precedent).

Four things keep it narrow, and every one is load-bearing:

1. **Gated to one module** — `PressLogic`, and nothing else. ⚠ The gate
   lives on the **Api static**, not the logic method: every logic method's
   caller is its own Api face, so a policy there would name `DocumentApi`
   and narrow nothing (the `CompactApi.assignOffice` →
   `OfficeController` precedent).
2. **No caller-supplied owner.** It takes the publisher and derives one,
   so there is no parameter to lie in.
3. **Refuses a path outside that publisher's own feed branch.**
4. **Pins the `kind`**, so it cannot write anything else.

`mayPublishAs` sits in front of it. Authorship still records the *person*:
the transport appends a provenance row keyed on the path — the publisher
owns the document, a person wrote it.

## The surface — `PressApi` / `PressLogic`

The gated Api↔logic-singleton pair (`api/press.ts`,
`platform/idea/api/PressLogic.ts` at `/platform/idea/api/press`). The Api is a thin forwarding
shell ending in `SecurityApi.decorateApiClass`; the logic is `@internal
@Unshadowable extends ApiLogic` with every method gated
`FromModule('/api/press#PressApi')`, all real work in module-private
`*Impl` free functions.

- `publish(req)` → `Release`. The **author** derives from the execution
  context, never caller-supplied; the **publisher** is named by the caller
  and checked with `mayPublishAs` **before anything is minted or
  persisted**, so a refusal writes nothing at all. ⚠ There is no `realm`
  field on the request.
- `edit(releaseId, patch)` / `retract(releaseId)` — change-only-what-you-pass;
  retract is soft.
- `recent(limit?)` — the live ticker window.
- `archive(query)` — the paged history (`realm`/`kind` filters +
  `before`/`limit`): ⭐ one ordered read by the release's catalogue card,
  `DocumentApi.findByKey('release', 'date', {max: before − 1,
  order: 'desc', limit: limit × 4})`, newest first off the index; the
  realm/kind/retraction/`publishedByOwner` filter runs over that page
  (realm derives from the live publisher, so it cannot be a key — hence
  the ×4 over-fetch). Never the whole kind.
- loading one release by id (`edit`, `retract`, a permalink) reads the
  board's cache, else `findByKey('release', 'releaseId', {eq})`.
- ⭐ `pressRoom(limit?)` → `PublicReleaseRow[]` — the **anonymous** read.
- ⭐ `publicArchive({ before, limit })` → `PublicReleaseRow[]` — the
  anonymous archive: the same ordered `findByKey('release', 'date', …)`
  read `archive` does, through the press room's own two filters
  (placement, then `public`) — one `publicRowOf` serves both.
- ⭐ `calendarOf(publisherPath)` → `Agenda` — a publisher's calendar,
  read by anyone (its document, read by path; none is no entry yet);
  `calendar-no-holder` for a path that is no live publisher.
- ⭐ `amendCalendar(publisherPath, { add } | { remove })` → `Agenda` —
  `press post --as`'s rule (`allowsPublishingBy` on the acting author, else
  `calendar-not-yours`), then the `Agenda` judges the words, then
  `saveCalendar` writes; every refusal is thrown before anything is stored.
- ⭐ `comingUp(nowMs, limit)` → `FrontEvent[]` — *Coming up*'s rows from
  the `press.frontPage` publishers' calendars: every wall occurrence after
  now (a weekly entry's next), merged soonest first, at most four. A timed
  occurrence has passed when its instant is behind now; a date-only one
  when its date has ended EVERYWHERE (the following midnight at UTC−12),
  so a visitor never loses today's event to a server ahead of them (D18).
  The front route merges these with the featured program's
  (`StreamApi.comingUp`).
- `holdsAnyPublishingPosition(principal)` — the affordance-level boolean
  behind `requiresPublisher`. ⚠ It **selects nothing**, which is what
  keeps it from being the banned pick-a-publisher helper: that shape turns
  a refusal into a downgrade.
- ⭐ `onSignIn()` → `Release[]` — what is on the sign-in screen now, newest
  first, whoever has seen it; `SocialLogic`'s alone to read.
- `toRow(release)` → `ReleaseRow` — the pure projection shared by the
  frame fan-out and the session-establish window.
- `boot()` — a warm/activation seam for call-site symmetry; the board
  warms via its manifest `onCreate` and the fan-out is inline, so
  there is no event tap to install.

**`PressBoard`** (`obj/PressBoard.ts`, manifest-registered at
`/platform/idea/PressBoard`) is a warm cache **over the tree** owning the window
semantics — `recentWindow()` = pins-first then `date`-desc,
excluding retracted and expired, the pin block capped at `press.maxPins`
and the whole window at `press.tickerWindow`; and `onSignIn()`, the sign-in
screen's, whatever their age. Soft-retracted releases stay
cached (reachable by id) and drop out of the window. ⭐ Its warm is **three
reads** by the card — `pinned` eq true, `signIn` above zero, and the newest
`date` descending, the first and last over-fetching their caps ×4 so filtered
rows do not shorten the window — never a read of every release. It stays on
the boot list because `PressApi.recent()` is read synchronously at
session entry.

A release's card declares four keys (its kind declaration, `/platform/kinds/paper/release`): `date`
(the order, from the `dated` trait), `pinned` (the ticker's pins), `signIn` (what is on the sign-in screen) and `releaseId` (the load by
id) — each derived from the release's data on write
([document-store.md](./document-store.md)). The document store's
`callUp` (an in-game reader naming a release by a word) searches the
newest 200 by the same ordered read.

## Publishing — the `press` verb

`cmd/system/press.yaml` + `cmd/system/press-read.yaml`, one controller per
form over `PressControllerBase` (controller-liquidity W7a). Subcommands
`post` / `edit <id>` / `retract <id>` (`PressPost`/`PressEdit`/
`PressRetractController`), with bare `press <headline>` falling through to
`post`; bare `press` alone is the read (`PressReadController`, its own
no-arg shape in `press-read.yaml`, ungated, opens the `news` card).

- `--as <organization>` — **required and never defaulted.** Which masthead
  something goes out under is the author's statement; picking one for them
  would turn a refusal ("you hold no publishing position anywhere") into a
  silent downgrade ("...so here is the one you do hold").
- `--visibility` — narrows only.
- `--kind` — `changelog | decision | event | notice | repost | security`.
- `--at-sign-in` — § The sign-in screen.
- `--source` — where a `repost`'s substance came from.
- `--pin`, `--expires` (the view's `type: duration` — `2h` / `7d` / `1h30m`; a bare number is refused, a duration names its unit).
- ⛔ No `--on` / `--at` / `--zone` (retired by W8): date an event with
  `calendar add <date> [<time>] <what> --zone <iana> --as <publisher>`.
- ⚠ **No `--realm`.** Derived.
- ⭐ **A headline's quotes are syntax** (`PressControllerBase.headlineOf`,
  `post` and `edit`). The binder keeps a trailing greedy field's source
  slice verbatim — free text, where quotes are content (`say "no"`) — so
  `press post "Office hours" …` stored `"Office hours"` with its marks and
  the front page showed them. A headline is a title: one matching pair
  around the whole of it is removed; an interior quote (`Mayor says "no"`)
  is kept. The Gazette's `prints` beat and the blood bank's notice both
  post quoted headlines, and now publish them bare.

### ⚠ `requiresPublisher`, and the break it fixes

The verb is gated by **`requiresPublisher`**, not `requiresAuthor`, and
the swap is a fix rather than a tidy-up.

`AccessApi.isAuthor` *was* membership of the `core` group — **which
`seedCoreGroup()` created EMPTY** (both are gone since content packs
wave 3; the reasoning below is why the verb never leaned on them). `WIZARD_PLAYER_IDS` seeds `wizards`,
not `core`, and the only code path that adds anyone is a dev/test
provisioning helper. So on every fresh box *nobody* is an author, **the
founder included**, and the shipped gate refused the verb outright.

The affordance was never the barrier — `AuthorMixin` rides
`Shell`, so every Avatar already carries the contribution. The
**validator** was.

## ⭐ The sign-in screen

Two forms of a release reach every player as they arrive
([social-graph.md § Arriving](./social-graph.md)):

- **`--at-sign-in`** — its headline, shown once per account.
- **`--kind security`** — an **alert**: on the screen at every sign-in until each
  person reads it by its number in their inbox. It cannot be turned down.

⭐ **They are the Office of the Prime Minister's and the press office's alone.** A
publisher may use the screen when its row says `signInScreen: true` **and** lies under
`/compact/executive/organization/`; anybody else, the Treasury and the Ministry of
Trade included, is refused `press-sign-in-executive` or `press-alert-executive`. The
place alone would admit every ministry, and the field alone anybody who can write a
row. Both are asked at the post and at the edit; the read asks the place again.

A release holds `signInSinceMs`: the real moment it was **put** on the screen,
`0` when it is not there. One put there by `press edit` is therefore new to
everybody who came in since it was published. An alert is on the screen while it is
one; made into another kind it leaves. `press retract` takes either off.
`PressBoard` keeps those few releases warm (found by the card's `signIn` key), and
**nothing is written per player** when one goes out. `SocialApi.onSignInChanged`
tells whoever is playing at once.

## The publisher's calendar (front-page-sources W8)

A publishing organization keeps **the one calendar**
([calendar.md](./calendar.md)) — the Office's dated events are wall-clock
entries on it, and the front page's *Coming up* reads the calendars of
the `press.frontPage` publishers (plus the featured program's).

- **Where it lives:** the `calendar` document at `<publisher template
  path>/calendar`, kind `calendar` (`filed: calendar`), owned by the
  organization. ⚠ An Organization is a template singleton with no runtime
  store, and `lint:instanceable` inv. 15 keeps `PersistableMixin` off a
  non-container, so the calendar is a document it owns — the release's own
  pattern. It survives a restart and the nightly reset like every declared
  document.
- **Who writes:** `calendar add|delete … --as <publisher>` — the same rule
  as `press post --as`: a publishing position (`calendar-not-yours`
  otherwise). Holding the appointing authority does not count.
- **Who reads:** anyone (`calendar --as <publisher>`); it is the
  organization's public schedule, so the press room's visibility filter has
  nothing to filter.

## Reading it — four surfaces

1. **The live window — the `publication.press` frame.** On
   publish/edit/retract, `fanFeedImpl` fans a `ReleaseFeedFrame`
   (`upsert` / `remove`) to every online interactive over
   `PlayerApi.getAllAvatars()` (skip destroyed/linkdead, per-viewer
   `try/catch`). The fan is **inline** inside the mutators, and the
   payload is composed **once** — OOC-public, identical for every viewer,
   no per-viewer lensing — except a body carrying an embed, rendered per
   subscriber (§ A release writes rich). The current window is also delivered at
   session-establish: `Avatar.enter()` folds
   `PressApi.recent().map(PressApi.toRow)` into
   `ConnectionEstablishedPayload.releaseWindow`.
2. **The archive — `GET /api/press/archive`** (`requireAuth`).
   `?before=&limit=&realm=&kind=`, realm/kind validated (400 on a bad
   value), rows projected via `toRow`.
3. ⭐ **The press room — `GET /api/press/releases`** (**anonymous**).
4. ⭐ **The public archive — `GET /api/press/public?before=&beforeId=&limit=`**
   (**anonymous**, front-page-sources D15): `publicArchive`, paged in
   `(publishedAt desc, releaseId desc)` order strictly after the cursor
   (the last row's `publishedAt` + `releaseId`, so rows sharing a second
   are neither skipped nor repeated); any other query key → 400; no
   cookie. Members-only releases never appear. ⭐ **A short page is the
   end**: the filters run after the ordered read, so it reads batches of
   100 by `date` (`below` the cursor — `$lt`) until the page is full or the
   store is exhausted, and reads a second whole (`eq`) wherever a batch
   cuts one — the front page's *Older* is offered exactly on a full page. Its own route for the press room's own reason below: the
   signed-in archive is untouched, and an anonymous contract is not a flag.
5. ⭐ **One release's page — `GET /api/press/release/:id`** (**anonymous**,
   front-page): `PressApi.publicRelease`, judged by the public archive's own
   rule. A release that does not exist and one that is members-only answer
   the same 404. The front page shows it at `?notice=<id>`.

### ⭐ A release writes rich (forums build, W9 · W9b)

A release body is written in the **article dialect** and **stamped
`rich`** at publish and at edit (`PressLogic.stampBody` → `WikiApi.stamp`,
which admits `PressLogic`): headings, lists, `@name` mentions, `[[…]]`
references, a bare web address as a web reference, and the `{{law:…}}` ·
`{{help:…}}` · `{{poll:…}}` embeds ([wiki.md § Two more
entries](./wiki.md)); a typed `<mention>` or `<link>` is text; an ambiguous
`@name` refuses the publish and nothing is written. A mention in a release
**notifies nobody** (no ruling makes a release a notifying surface).

**Per reader only when it must be.** A body with no embed is its stamp —
one row for every reader, as before. A body WITH an embed is rendered per
reader, because an embed's target answers to its own read rule (*not
available to you*): `PressApi.rowFor(release, reader?)` (gated to
`PressFeedSource`, `PressReadController` and the network boundary) —
`PressFeedSource` renders an embed-bearing upsert per subscriber; `press
read`, the signed-in archive route and the anonymous press room / public
archive render too, the last two with nobody acting (so a poll embed
there shows no vote buttons). ⚠ There is **no press editor** this build
(`press post` has no compose prompt; the body is `--body`) — deferred.

### ⭐ The anonymous press room

Its own route rather than a flag on the archive: a route whose entire
contract is *"public, anonymous, no credentials"* is much harder to widen
by accident than a boolean on a route that also serves authenticated
readers. The handler reads no session, sets no cookie, and touches neither
`req.user` nor any cookie header.

⚠ **It rejects paging (`before` → 400)** rather than ignoring it. A
silently-ignored cursor is the shape of a future accidental widening. A
press room is not an archive; it serves the window.

⚠ **Two independent filters.** *Placement* — is this publisher named in
`press.frontPage`? — and *permission* — is this release publicly visible?
They are different questions and stay separately applied. A publisher can
be public and off the front page; a listed publisher can still have a
members-only release. Collapsing them makes placement imply permission.

⚠ **`PublicReleaseRow` is a standalone interface**, not a `Pick<>` of the
authenticated row and not an extension of it: structural sharing is how a
field added later leaks to the open internet without anyone noticing. Its
key set is frozen and asserted as frozen. **No `author`** — the
organization is the speaker, not the person who typed it — and **no
`expiresAt`**, which is operational metadata rather than press-room
content. ⭐ **Its date is wall time** (`publishedAtMs`, present only when
the release was stamped — D14b): the anonymous row carries **no
game-calendar date** (`publishedOn` is the in-game row's), because a
stranger cannot read *Oneday, 1 Arienle 1*. The in-game ticker, archive
and news card stay on the game calendar. The front page asks for
`?limit=6`: it shows five, and a sixth offers *Every notice*.

⚠ **No CORS change is needed and none should be made.** The app-wide
policy is single-origin with `credentials: true`, already covering
same-origin production and 5173→2010 dev; `requireAuthApi` is per-route,
never app-wide. A single-origin credentialed policy cannot have an origin
appended without reasoning about the credentialed routes it also governs.

## The client

- **`front/Latest.tsx`** — the front page's *From the Office of the Prime
  Minister*: the newest **five**, each the wall-clock publish date in the
  visitor's zone (*Nov 28*; none for an unstamped release — D14b) and its
  headline, opening the release's own page (`front/Notice.tsx`,
  `?notice=<id>`); *Every notice* opens `?archive` (`front/Archive.tsx`,
  which pages `/api/press/public`). Renders nothing when empty. ⭐ The
  week's release notes are posted here by hand, with the `notes` skill
  (`press post … --kind changelog`). See
  client-shell.md § The front door.
- **`NewsTickerCard`** — the post-login ticker on the client-owned third
  `rightCard` tab (`inspect | who | news`). The store `feed`/`feedOrder`
  slice mirrors the roster slice; `orderFeed` mirrors the server's display
  ordering so incrementally-`upsert`ed frames land deterministically,
  while the **authoritative semantics** (pin cap, expiry/retract
  filtering, window length) stay server-only.

Wire types in `@saxonberg/types`: `ReleaseRow`, `PublicReleaseRow`,
`ReleaseFeedFrame`, `ReleaseRealm`, `ReleaseKind`,
`ConnectionEstablishedPayload.releaseWindow`.

## Configuration

AppSettings ([app-settings.md](./app-settings.md), seeded from
`config/app-settings.yaml`, read via `AppApi`, no code defaults):
`press.tickerWindow`, `press.maxPins`, `press.headlineMaxLength`,
`press.bodyMaxLength`, and:

⚠ **`press.frontPage`** — which publisher organizations the anonymous
press room shows, as a **comma-separated** list of organization paths
(`AppApi.setting()` returns a `string`; there is no array type). An entry
that does not resolve is **skipped and logged**: a typo would otherwise
empty the front page with no signal, and "looking deliberate while empty"
is precisely this surface's failure mode.

**No publisher catalogue.** The list is short and enumerated, so each
entry is resolved by path; a warm catalogue would be machinery with no
query to serve.

## The seeded publishers

| path | realm | visibility | appointing authority | feed |
|---|---|---|---|---|
| `/compact/executive/organization/press` | `ooc` | `public` | `{kind: committee, parcel: /compact}` | `/compact/executive/organization/press/feed` |
| `/compact/executive/organization/prime-minister` | `world` | `public` | `{kind: office, office: prime-minister}` | `/compact/executive/feed` |

⭐ **The front page speaks with one voice** (front-page-sources D14):
`press.frontPage` ships as `/compact/executive/organization/prime-minister` alone, and the Office of
the Prime Minister is `public` so its notices can reach a stranger. The
Compact press office's releases and the Gazette's price notices stay in
the game and leave the front page; the Office may repost them (`--kind
repost --source …`). ⚠ `settings` seed merge-missing: a world seeded
before this keeps its old value until an operator runs `config
press.frontPage /compact/executive/organization/prime-minister`.

Both ship **unfilled**, which is the design (decision 2). ⚠ The Compact's
**committee** authority is load-bearing: only `office` carries a vacancy
rule (a vacant executive seat's duties rest with the Prime Minister), and
the committee over `/compact` is the executive's, so the Prime Minister
can appoint on a cold box; any other authority there would be one nobody
could satisfy.

⚠ The Office of the Prime Minister also ships with nothing to announce —
no legislature, no bills, no policy — so its releases are whatever is
written in character. **Cold start is content, not mechanism**: no NPC
outlet, no seeded demo release, no synthetic floor.

### ⚠ A press office is not a newsroom

Both seeded publishers are **institutional communications shops**, and
their position labels are the tell: *"speaking for the Compact"*,
*"speaking for the Prime Minister"*. A newsroom role is never labelled
with the name of its subject.

So the roster here is `communications-director` (and, at the executive,
a `press-secretary` reporting to it) — **not** an editor in chief. That
is doctrine, not taste: **the state aggregates, never reports.** The
state may cite; only a publisher may claim. It is the rule that struck
the herald seat from the gazette slate's Wave 1. Putting an editor in
chief on a government press office would be the state standing up a
newsroom and calling its own output journalism, which is precisely the
failure the rule exists to prevent.

The newsroom roster belongs to a **different organization that does not
exist yet** — the vocation in
[journalism-slate](../slates/society/journalism-slate.md), the one that makes
transparency actual rather than declared. Its shape when it lands:

```
publisher → editor-in-chief → editor → reporter
```

...with `publishingPositions` most likely stopping short of `reporter`
(a reporter *files*; an editor *publishes*), and `reportsTo` finally
carrying a chain deeper than the two links the executive uses today.

⚠ **A vocabulary collision to expect there.** This subsystem uses
"publisher" to mean *a thing that publishes* — `PublisherMixin`,
`publishingPositions`, `getFeedPath`. In journalism **Publisher is a
job**: the business side, the person who hires the editor in chief. So a
newspaper will be a `Publisher` (mixin) whose positions include a
`publisher` (role). Awkward, and deliberately left alone — the two live
in different namespaces, and the mixin's meaning is already load-bearing
across `/compact/executive/organization/press`, the executive, and any future organization that
publishes without being a news outlet at all.

## Non-goals

- **No threading / replies / reactions / voting** — two-way deliberation
  is the forums' job ([forums.md](./forums.md)).
- **No active delivery** — no badges, pokes, or `lastSeenAt`.
- **No edit trail** — edits are in place.
- **Not wired to the provenance ledger** as *authorship of a release*:
  `author` is a stored identity string. (The write transport does append
  a provenance row keyed on the document path.)
- **Not MQL-queryable** — a platform feed, not in-world Stuff.
- **No subscription, push, byline, credibility track record or paywall** —
  that is the press build ([journalism-slate](../slates/society/journalism-slate.md)).
- **No permalinks, `og:` tags, RSS or email**, and no panterasbox.com
  consumer — the surface is the start screen.

## The rename inventory (from `bulletin`)

| from | to |
|---|---|
| `lib/bulletin/` | `lib/press/` |
| `lib/bulletin/Bulletin.ts` | **deleted** — a release is a `StoredDocument` |
| `obj/BulletinBoard.ts` @ `/platform/thing/BulletinBoard` | `obj/PressBoard.ts` @ `/platform/idea/PressBoard` |
| `api/bulletin.ts` / `BulletinApi` | `api/press.ts` / `PressApi` |
| `platform/idea/api/BulletinLogic.ts` @ `/platform/idea/api/bulletin` | `platform/idea/api/PressLogic.ts` @ `/platform/idea/api/press` |
| `backend/BulletinRoutes.ts` | `backend/PressRoutes.ts` |
| `cmd/system/bulletin.yaml` + `BulletinController` | `cmd/system/press.yaml` + the `Press*Controller`s |
| `BulletinRow` / `BulletinFeedFrame` | `ReleaseRow` / `ReleaseFeedFrame` |
| `ConnectionEstablishedPayload.bulletinWindow` | `.releaseWindow` |
| Topic `publication.press` | `publication.press` |
| AppSettings `bulletin.*` | `press.*` |
| the `bulletins` collection | **retired** — the tree |

⚠ Two carry **stored state**, and the choice was deliberate rather than
incidental: the seeded **Topic** the client subscribes to by name, and the
**AppSettings keys** (renaming leaves orphan `app_settings` rows — unread,
harmless, untidy). `NewsTickerCard` keeps its name: it is a ticker, not a
bulletin.

## The Gazette prints the index (economic bootstrap, 2026-09)

Nothing new in the substrate. The terminus pack ships a second publisher,
**the Terminus Gazette** (`/world/terminus/city/gazette`: an `Organization`
with the publisher fields, `realm: world`, `visibility: public`, an
`editor` seat in `publishingPositions`, the committee over
`/world/terminus` appointing) with an NPC editor on its roster whose
`prints` beat (`lib/behavior/prints.ts`) runs `press post "Prices: the
basket stands at … against a base of one hundred" --as
/world/terminus/city/gazette --kind notice` once every
`press.indexEditionGameHours` of GAME time. (`press.frontPage` listed the
Gazette until front-page-sources; the front page now stocks the Office of
the Prime Minister alone, which may repost an edition.) ⭐ The state aggregates, never reports —
`reserve` prints the same index to the Governor; the paper prints it to
everyone. See [credit.md](./credit.md).

⚠ **The print is the first brain verb dispatched NON-forced.** Every
other beat runs `forceCommand`, and a forced frame is unattributable by
design (`ExecutionContextApi.getActingAuthor` returns null on any forced
frame — the stamp keeps a driven act off a player's name), while a
release derives its author from the frame and fails closed without one.
The editor's beat is their own act, so `prints` calls `executeCommand`
and the release carries Hesper Quill as its author. The editor is a
terminus class (`src/city/gazette/agent/Editor`) that affords the platform
`press` view on self: a `Cast` with the platform bundle finds the
crafting `press` first (the verb-collision rule — the paper's chart is
the instrument here, not a machine).

## Cross-references

[employment.md](./employment.md) (the organization chart a publisher wears
its hat over; `mayPublishAs`),
[document-store.md](./document-store.md) (the `release` kind + the named
write transport + the four-namespace taxonomy),
[parcel.md](./parcel.md) (the `/compact` title),
[governance.md](./governance.md) (offices and their vacancy rule),
[access.md](./access.md) (title over an extent, `heldExtents` — and why
the author tier that once lived there was never the gate here), [social-graph.md](./social-graph.md) (the roster-frame fan
precedent), [topics.md](./topics.md) (the session-establish snapshot
seam), [forums.md](./forums.md) (the `{text, fields}` body side-channel),
[help.md](./help.md) (the read-only REST data-API precedent),
[app-settings.md](./app-settings.md),
[client-shell.md](./client-shell.md) (the start screen),
[message-rendering.md](./message-rendering.md).

## Blood-economy build — every Business may keep a masthead

Since the blood-economy build, `BusinessEntity` composes `PublisherMixin`
(it did not before — only `OrganizationEntity` did). A business publishes
iff it authors a `feedPath` and the principal holds one of its
`publishingPositions`; `EmploymentLogic.mayPublishAsImpl` fails closed on
an empty feed, so a business with no masthead publishes nothing. The blood
window's registrar posts a shortage `notice` to the window's feed through
the shipped `press` verb. See `employment.md`, `blood.md`.

## Who may change a release

Publish, edit and retract ask the same thing: a publishing position at the
release's OWN publisher (`requirePublishingPosition`). `requiresPublisher` on
the `press` view only says whether you hold one anywhere.

## History

- 2026-12 — the forums build (`458ffa75b6`, `9ed67226ab`): release bodies
  stamped `rich`; `PressApi.rowFor` renders an embed-bearing release per
  reader.
- 2026-11-09 — documents path identity: the press reads releases by key
  (`date` newest first, `pinned`, `releaseId`) over the one
  wildcard index; no `listOfKind('release')` remains. See git log for the
  `reqs/documents-path-identity` branch.
