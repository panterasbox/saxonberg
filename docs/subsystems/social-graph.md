# Social-graph subsystem — attention: people, news, the inbox

The layer the [contacts](./contacts.md) bucket *storage* was always a
means to: **attention management**. In a busy social space, recognition
isn't just *who do I know* — it is *whose attention do I spend*. Two
halves, over one shared resolution primitive:

1. **Display lensing** — a per-viewer occupant block when rendering a
   room: friends boosted and full-named, strangers collapsed into
   density-aware, similarity-grouped counts. The "a 200-player tavern
   renders as a manageable scene" thesis.
2. **Notification policy** — per-*group* rules (keyed on any `GroupRef`,
   not just contacts) for whether a person's presence (entering / leaving
   the game, dropping / reconnecting) and messages surface to the player
   (`show` / `silent`), resolved by a strict ordered rule list, rate-
   limited, and delivered as an **ordinary inline message frame** (no
   separate notification surface — see "Presence frames" below).

Beside *whose* attention stands *what for*: **the inbox** holds what the game
told a player, the phone's list what their apps did, and one verb, `notify`,
sets how each kind of news, app and feed reaches them (§ The inbox, § `notify`
over what).

Both halves above call **one** `viewer.resolveNotifyRule(person)` primitive
(the F2 viewer face on `NotifyPolicyMixin`).
The store is a `NotifyPolicyMixin` per-character rule list — the
structural sibling of `_contacts`. The player surface is one dedicated
verb, `notify`, plus a thin client settings card over it.

Seeded by
[social-graph-slate.md](../slates/engine/social-graph-slate.md);
builds on [contacts.md](./contacts.md),
[grouping.md](./grouping.md) (the `GroupApi`/`GroupRef` policy subject),
[belief.md](./belief.md) (`describeFor` / `salientFeatures`),
[messaging.md](./messaging.md) (the Scene composer),
[message-rendering.md](./message-rendering.md) (the theme palette + MML),
[shell-environment.md](./shell-environment.md) (`social.verbosity`).

## Module layout

| Concept | Home |
|---|---|
| Value objects (`NotifyRule`, surfaces, `PaletteToken`, `RESERVED`) | `lib/social/NotifyRule.ts` |
| Store mixin (`NotifyPolicyMixin`, `social.verbosity` schema) | `lib/social/NotifyPolicy.ts` |
| Gated dev-facing face | `api/social.ts` (`SocialApi`) |
| Hot-reloadable logic singleton | `platform/idea/api/SocialLogic.ts` (`/platform/idea/api/social`) |
| The `notify` verb | `cmd/social/people/notify.yaml` + one controller per subcommand over `platform/idea/cmd/social/people/notify/NotifyControllerBase.ts` (`NotifyList`/`Show`/`Set`/`Move`/`Remove`; `Level` and `Forward` over `NotifyReachControllerBase`) |
| A kind of news (`NewsKind`) | `lib/social/NewsKind.ts` over the `news` rows (`<root>/news/<name>`) |
| An entry (`Notice`), an app's declared notifications (`AppNotifications`) | `lib/social/Notice.ts`, `lib/social/AppNotifications.ts` |
| The two lists' stores | `notice` and `news-mark` documents under a home, kept by `SocialLogic` |
| The counts, the open card | `platform/idea/source/InboxSource.ts`, `platform/idea/source/NotificationsSource.ts` |
| Presence events | `PlayerMixin.enter` / `PlayerMixin.onLinkdead` (+ `setLeaveIntent`), `lib/events.ts` (`PlayerLoggedIn`/`PlayerLoggedOut`/`PlayerReconnected`/`PlayerDisconnected`) |
| Country of origin | `lib/connection/HasInteractive.ts` (`getConnectionCountry`, the read side); capture writes `Interactive.recordOrigin` directly from `backend/Application.ts` (the backend layer, not the mudlib, owns the `geoip-lite` import and the raw request) |
| Client settings panel | `components/settings/SocialNotificationsPanel.tsx` (presence frames render inline — no bespoke client component) |

No new module category: `SocialApi`/`SocialLogic` mirror the
`RecognitionLogic` and `RenownApi`/`RenownLogic`
Api↔logic-singleton split verbatim. All real logic lives in
module-private free functions in `SocialLogic.ts` (the `RenownLogic`
discipline — public-to-public self-calls would trip the `FromModule`
gate); each public method carries
`@CallSecurity(FromModule('/api/social#SocialApi'))`.

## The rule store — `NotifyPolicyMixin`

`NotifyPolicyMixin` is composed onto `Character` at the same site as
`ContactsMixin`, so every Avatar carries it natively; NPCs opt in
explicitly. It is **pure storage** — no resolution:

```ts
export interface NotifyPolicy {
  notifyRules(): readonly NotifyRule[];          // stored order
  upsertNotifyRule(rule: NotifyRule): void;      // by groupRef, in place or append
  removeNotifyRule(groupRef: GroupRef): boolean;
  reorderNotifyRule(groupRef, anchor, where: 'above'|'below'): boolean;
}
static fieldMeta: FieldMeta = {
  _notifyRules: { persistent: true },
};
_notifyRules: NotifyRule[] = [];
```

Persisted as plain JSON via the Hydrator, the `_contacts` precedent
(legacy-tolerant `= []` default). The 50-rule soft cap is **not** here —
it's enforced at `notify` set-time, mirroring how Contacts keeps storage
dumb.

One `NotifyRule` row carries both the display treatment and the
notification surface, plus a single theme-palette `color`:

```ts
interface NotifyRule {
  groupRef: GroupRef;
  nameRendering: 'name' | 'feature-string' | 'count-only' | 'hidden';
  boostInDense: boolean;
  onConnect:    'show' | 'silent';   // arrivals: login / reconnect
  onDisconnect: 'show' | 'silent';   // departures: logout / disconnect
  onMessage:    'full' | 'summary' | 'silent';
  color: PaletteToken;        // a named token, never raw hex
}
```

The **global** `social.verbosity` dial (`minimal` | `standard` |
`verbose`, default `standard`) is the one piece that *is* a setting —
declared as `static settings` **on the mixin** (schema-on-owner, see
[shell-environment.md](./shell-environment.md)), not on the
`EnvironmentMixin` substrate. A dynamic ordered list of arbitrary refs
can't live in a settings keyspace, so the rule list is its own store.

## Policy subject — any `GroupRef`

Policy attaches to a **`GroupRef`** (grouping.md), not a bare contacts
label. The `GroupApi` facade already unifies three group kinds behind
one ref shape — **a group kept at a path** (`/home/<you>/groups/fighter-guild`), **MQL**
(`mql:…`), and **contacts** (`contacts:<pid>:<label>`) — so "notify me of
all Fighter Guild logins" is the *same* mechanism as "boost my friends."
⭐ **At the verb boundary a subject is a relation of yours, never a ref**
(naming overhaul D-B9): `notify ~friends …`, `notify ~fighter-guild …`,
`notify ~party …`. The holder that answers the name says which durable
group it stands for (`Relating.groupRefOf` — a contact list answers
`contacts:<me>:<label>`, a resident group its managed ref), and THAT is
what the rule stores; matching (`matchesRule`, `ruleFor`) is unchanged.
A typed `contacts:` / `mql:` / `party:` ref, a bare word, and
a built-in relation (`~peers` is no durable group) are refused with the
relation spelling. The settings card's projection carries each rule's
typed `subject` beside its `groupRef`, and the card's commands use the
subject.

### The reserved baseline (virtual until edited)

Four reserved identifiers seed a sensible default order without any
stored rows:

```
foes  →  friends  →  …custom…  →  strangers  →  everyone-else
```

`foes`/`friends` normalize to `contacts:<me>:<id>`; `everyone-else` and
`strangers` are **bare pseudo-subjects** (not `GroupApi` refs).
`effectiveRuleList(viewer)` splices the player's stored rules into this
baseline: a reserved label only **materializes** a stored row once the
player edits or reorders it; otherwise it resolves at its baseline
position with baseline defaults. Baseline field defaults and a custom
rule's neutral color are read from the **`AppSettings`** keyspace
(`social.baselineRules` / `social.defaultColor`), with a code-side
literal fallback for pre-warm reads — never code constants
(the `RenownLogic.receptionWindowS` precedent). `strangers` precedes the
always-true `everyone-else` catch-all so a person you have not met
resolves to `strangers` and one you have falls to `everyone-else`.

## The shared primitive — `ruleFor`, strict ordered first-match

```ts
viewer.resolveNotifyRule(person, { excludeMql? }): Promise<ResolvedRule>
```

Walks the effective list top-to-bottom and returns the **first** rule
whose group contains the person — allow or deny, full stop.
`matchesRule` dispatches: `strangers` → `!metInPerson` (species build,
2026-12 — it was `!recognizes`; a name learned only from a channel
introduction does not make someone an acquaintance, so a channel-only name
is still a stranger here: `metInPerson` is a `met`/`told` record, the person
holding a `met` record of you, or a contact — [belief.md](./belief.md));
`everyone-else` → always true (the tail); any other ref →
`GroupApi.isMember(personDurableId, ref)` (covers the normalized
`friends`/`foes` contacts refs, managed groups, and MQL). The person's
durable key is `playerId` for an Avatar, else `templatePath` (NPCs).

⭐ **Somebody veiled gets the rule a stranger gets** (sweep-2 D232): under a
disguise that hides who they are, only `strangers` and `everyone-else` are asked.
A group they are in would say who is under the hood by its color, by their place
in `look`, or by telling the reader at all.

**Authority is positional** — list order *is* the precedence. A `foes`
deny placed *above* a broad allow mutes that person regardless; a
force-allow above a broad mute always fires. There is no priority
integer and no lock flag. This single walk replaces both prior conflict
rules ("max salience," "lowest priority wins").

`ruleFor` feeds **two** consumers — the display formatter and the login
fan-out — and neither reimplements it. That "one resolution, two
consumers" contract is the spine of the build.

## Display lensing — the per-viewer occupant block

`viewer.composeOccupants(occupants, roomSize): Promise<Mml>`
is the formatter — a sibling of `describeFor` *one
cardinality up*: `describe` names one target viewer-aware; the formatter
orders / groups / collapses a *collection* and composes **through**
`describe` per named occupant (never re-implements naming).
`LookController.lookAtLocation` calls it at the single existing
`Mml.list(...)` occupant seam, so both `look` and arrival (which reuses
`look` via `forceCommand`) route through one chokepoint; non-organism
loose contents stay on the plain `Container.getLooseContents` path.

### Density tiers + verbosity

`roomSize` (renderable-organism count) drives the four-tier table; the
viewer's `social.verbosity` modulates it (`minimal` shifts one tier more
aggressive, `verbose` disables collapse via a `-1` level):

- **`<10`** — every occupant rendered fully.
- **`10–30`** — `everyone-else` named; `strangers` as feature-strings.
- **`30–100`** — `strangers` aggregated to similarity-grouped counts;
  `everyone-else` named; `boostInDense` rules lifted above.
- **`>100`** — only boosted rules named; the rest as grouped counts /
  `(N others present)`.

A `boostInDense` occupant is always lifted and full-named (carrying its
rule's `color` as an MML `<name … color="amber">` attribute the client
theme maps via the stylesheet cascade); a `hidden`-render rule is
dropped.

### Similarity grouping

Collapsible occupants group by the tuple **(species, most-distinctive
worn feature)** — species via `OrganismMixin.getSpecies`, the worn
feature parsed out of `salientFeatures` (compose *through*
the shipped primitive, never re-derive). A group needs a shared tuple
**and** ≥2 members to read as a count line ("12 dwarves in red robes");
lone occupants and incomplete tuples fall to the generic "(N others
present)" bucket.

### The aggregate stays targetable

A collapsed line is **not** a dead string: it's a `mudq:` MML `<link>`
handle carrying its room-scope MQL seed (`dwarves in red robes` /
`others`). **What v1 ships is the painted seed only** — the seed is
present and tested, but the four richer client interactions it's meant
to feed ([client-shell.md](./client-shell.md) hover→command-bar
preview, expand-on-pull, the [inspection-card](./card-surface.md)
drill-in roster, and the [prompt.md](./prompt.md) `mqlMany` verb-time
pick-list) are **not yet wired client-side** (`mudq:` renders as an
inert painted span); that wiring is a deferred seam. The principle
still holds — collapse is a display lens, never a targeting wall:
ordinals / feature-filters / post-`look` pronoun memory already resolve
the collapsed occupants against the live room scope by *typing*, with
or without the click affordances. (The seed is also not yet
percent-encoded — raw spaces — which lands with the click handler.)

Cost is bounded — display resolves `ruleFor` once per *visible occupant
in one room* (room-size bounded), once per render; MQL refs are valid
display subjects, evaluated once per render.

## Notification policy — the presence fan-out

`Events.PlayerLoggedIn` / `PlayerLoggedOut` were emitted but had **no
buffer-relay consumer**. This build supplies one, and refines the event
taxonomy into **four player-level transitions, each gated on having a
character in the world** (a bare welcome-screen socket and the
OAuth/user layer never surface):

| Event | Fires from | Meaning |
|---|---|---|
| `PlayerLoggedIn` | `PlayerMixin.enter` (fresh instance) | a character entered the game |
| `PlayerReconnected` | `PlayerMixin.enter` (instance survived linkdead) | a connection returned to a still-in-world body |
| `PlayerDisconnected` | `PlayerMixin.onLinkdead` (no leave intent) | the last socket dropped involuntarily (linkdead); the body lingers |
| `PlayerLoggedOut` | `PlayerMixin.onLinkdead` (leave intent set) | a deliberate sign-out / switch-character |

The fresh-vs-reconnect split keys on a transient per-instance
`sessionActive` flag (set in `enter`, surviving the linkdead window — a
real logout destructs the instance, so the next session starts fresh).
The drop-vs-logout split keys on a transient `leaveIntent` flag: the
client closes the socket with the **`INTENTIONAL_LEAVE_CLOSE_CODE`**
(4000) on a deliberate teardown, threaded `Backend.handleWebSocketClose`
→ `Application.handleUserDisconnect(socketId, intentional)` →
`PlayerMixin.setLeaveIntent` before the linkdead edge fires. A raw drop leaves
the flag unset. The relay's only non-test consumer of these events is
itself, so the taxonomy is free to be precise.

⭐ `PresenceRelay` (an eager Idea, the platform pack's `boot:`) **holds the
four subscriptions** and the rate limiter below, and hands each transition to
both consumers: `SocialLogic.relayPresence` (this relay) and
`PresenceLogic.relayRoster` (the "Who's Online" card). Neither logic holds
state, so a hot reload of either keeps being told and hears nothing twice
(sweep-2 W7). `relayPresence`:

1. Resolves the acting Avatar; tells every online viewer
   (`PlayerApi.connectedAvatars()`, skipping the actor).
2. `ruleFor(viewer, actor, { excludeMql: true })` — first match.
3. Arrivals (`loggedIn` / `reconnected`) read `rule.onConnect`;
   departures (`loggedOut` / `disconnected`) read `rule.onDisconnect`.
   `silent` → skip. The two policy directions cover all four events; the
   rendered line names the specific transition. A second window on somebody
   already here is a `reconnected` nobody is told of (sweep-2 D186).
4. **Rate-limit** per `(actor, viewer, event)` via an in-memory
   `Map<string, number>` window on `PresenceRelay` (60 s; transient, nothing persisted —
   the `RenownLogic.receptionSeen` precedent; cadence is mechanism, so a
   code constant rather than an AppSettings dial). A flapping connection
   is dropped within the window.
5. Sends a `session.presence` frame:
   `MessageApi.scene(viewer).topic(...).toSelf(body, payload).send()` —
   the line viewer-aware (`Mml.actor`), tinted **inline** by the rule
   `color` (a `<highlight>` wrap, mirroring `styleMessageForImpl`).
   Arrivals append "from `<country>`" when the origin resolved (below).

This is **global presence** — surfaced wherever the viewer is — and is
the only substantive new wiring. **Room movement is not a notification
event**: enter/leave stays the existing ungated movement line, with no
per-bucket knob.

### Customizing the line — `social.presenceFormat`

The presence line is **author-owned**: a per-character **Liquid template**
held in the `social.presenceFormat` setting (schema-on-mixin on
`NotifyPolicyMixin`, so it persists on the avatar like any setting). The
relay renders it per-viewer through `ProseApi.format` (Mml-aware, so the
late-bound `who` ref stays viewer-aware and clickable), then tints the
result inline by the matched rule's `color`. A syntactically broken
template never silences the notice — it falls back to the shipped default.

The variable context (the documented extension seam — `PRESENCE_VARS` in
`NotifyRule.ts`) is where future fields graft on (player level, guild,
pronouns, time-of-day) with no plumbing change:

| Variable | Meaning |
|---|---|
| `who` | the actor by the rule `who` has (`composeRosterRow`): whoever the reader recognizes is named wherever they stand; a stranger, and anybody veiled, reads as a look reads them (clickable) |
| `action` | the default phrase ("entered the game" / "reconnected" / …) |
| `event` | the raw key (`loggedIn` / `reconnected` / `loggedOut` / `disconnected`) |
| `category` | `arrival` or `departure` |
| `is_arrival` | boolean |
| `country` | country of origin (arrivals, when resolved), else null |

Default: `{{ who }} has {{ action }}{% if country %} from {{ country }}{% endif %}.`
Set it via `settings set social.presenceFormat "<template>"` (quote it so
the Liquid `{{ … }}` survives the command tokenizer — `settings set`
strips the wrapping quotes on store) or the Social card's "presence line"
field. The pushed `social.rules` projection carries the current value so
the card shows + edits it; writes route back through the same `settings`
command (the buttons-preview-their-command contract).

### Bounds + privacy

Cost is `O(online viewers × rules × isMember)`. It's bounded because (a)
the default surface for non-contacts is `silent` (only bucketed
non-silent rules emit), and (b) **MQL refs are excluded as notification
subjects** (`excludeMql` skips `parseRef.source === 'mql'`) — a live
membership query per login is the expensive case; MQL refs stay valid
*display* subjects. No persisted reverse index; a persisted reverse index
is the deferred Layer-2 if the online set grows large.

The fan-out runs as **substrate code** (no command context): the match
comes from the *viewer's own* rule list under the viewer's identity, and
the pushed frame carries only the actor ref / surface / color — never the
rule list or who-policied-whom. This matches the owner-only
`ContactsGroupProvider` boundary; policying a group never leaks the
viewer's rules to its members or to third parties.

### The MQL display-vs-notification split

| Ref kind | Display subject | Notification subject |
|---|---|---|
| `contacts:` / a group's path | yes | yes (cheap roster lookup) |
| `mql:` | yes (once per render) | **no** (excluded — too costly per login) |

## The `notify` verb

The attention-rule list is owned by a **new dedicated verb** — *not*
`contacts` (your private lists) and *not* `group` (managed-group admin).
A `notify` rule is your **private lens over any group**, owner-private
like contacts but with an arbitrary `GroupRef` subject.

```
notify                          # everything that reaches you, in five groups
notify level <name> <level>     # how a kind, an app, a feed or your log does
notify forward <name> on|off    # an app's or a feed's lines, in your inbox too
notify show <ref>               # show one rule
notify set <ref> --login <s> --disconnect <s> --message <s> \
       --render <s> --boost --no-boost --color <s>
                                # set fields (typed options)
notify move <ref> --above <ref> # reorder above another (order = precedence)
notify move <ref> --below <ref> # reorder below another
notify remove <ref>             # drop the rule (group falls to the tail)
```

⭐ Each act is its own word (controller-liquidity W7b): the ref-first
forms (`notify <ref>`, `notify <ref> --login …`, `notify <ref> --above …`,
`notify <ref> --remove`) decided the act from which flags were present,
and are gone. `notify set <ref>` with no field is refused, naming them.

The set-fields are typed **options**, not positional `k=v`: the command
framework forbids an optional `<ref>` positional followed by a greedy
assignment positional (a greedy arg is implicitly required + last), so an
optional ref + free-form `k=v` is structurally illegal.

The controllers are thin callers over `NotifyControllerBase`: it normalizes the typed `<ref>`
(bare label → `contacts:<me>:<label>`; refs containing `:` and the bare
pseudo-subjects pass through), builds the field patch from whichever typed
options were provided (validating each value against its vocabulary).
`--login` / `--disconnect` take `show|silent` (a presence frame in the
buffer, or nothing — `--login` covers arrivals, `--disconnect` covers
departures); `--message` takes `full|summary|silent`; `--render` takes
`name|feature-string|count-only|hidden`; `--boost` / `--no-boost` are
the boolean flag pair; `--color` takes a palette token. It then enforces
the **50-rule soft cap** at set-time with a friendly rejection, and
dispatches
to `viewer.{setNotifyRule,clearNotifyRule,moveNotifyRule,effectiveNotifyRules}`. A `silent`
surface *is* the mute, so allow and deny share the verb. The global
verbosity dial stays the settings verb
(`settings set social.verbosity standard|minimal|verbose`).

## Client surfaces

### Presence frames render inline (no separate surface)

A presence frame rides the ordinary `MessageFrame` channel (no new wire
type) on `topic === 'session.presence'` and renders **inline in the
message buffer like any other scene frame** — there is no toast / queue /
overlay. (An early iteration routed a `banner` surface into a dismissable
`NotificationQueue.tsx` toast stack; that was deliberately removed —
presence is "a simple message frame," not a new client notification
category. The client just lets the frame fall through to the normal
per-topic / catch-all append.) The line is tinted **server-side** by the
rule `color` (a `<highlight>` wrap the `MmlRenderer` resolves through
`tokens.palette` — a named token, not hex, the same palette the boosted
room name and the message highlight use, so a theme swap re-tints every
social highlight in one edit). The structured `SocialNotificationPayload`
(`{kind, event, actor, color, country?}`) rides along for any future
structured consumer.

### ⭐ The toast — for what you set to pop up, never for presence

Presence stays an inline line (above). What toasts is anything a person has
set to `toast`: an ordinary frame carrying the `attention:toast` tag, which the
client's `Toast` shows (bottom right, every session of the body) while the
terminal shows the same line. No envelope and no wire type of its own. A click
opens what it is about, by the frame's `opens` (a command line, and the channel
or post it is), its channel, or the conversation it is in.

## ⭐ The inbox — what the game told you

Four ways reach a player, sorted by one rule. About **you**: the **inbox** (the
game, to the player) or the **phone's list** (your apps, to your character;
[aether-devices.md § The phone's list](./aether-devices.md)). For **anyone
interested**: a **feed**, a read-only channel you join ([chat.md § Feeds](./chat.md)).
Only explaining **what just happened**: the session **log**
([messaging.md § MudlogApi](./messaging.md)).

### One store

An entry is a `notice` document (`filed: kept`, keeper `SocialLogic`) under a
home, in one of two folders: `inbox/<n>` and `phone/<n>`. It stores the reason
row that words it and the **facts** that row needs, never a sentence, so the
terminal, the toast and the card always say the same words, and a reworded row
rewords what is already filed. Private as a home is, written while its owner is
away, `wipedWithAccounts`. Each folder keeps **500**; a **read** entry
drops after **30 days**, an unread one waits. An entry whose row is gone is left
out and recorded as a diagnostic.

⭐ **Who goes when a list is over**: the oldest entry read; with none read, the
oldest of whichever source holds the most (an app, a message's sender, a feed, a
kind of news), so no app and no sender pushes out what somebody else said
unread. It is done in the filing's own turn, whoever is or is not there, and a
list is read for it only when it could be over: one whose numbers have not
reached 500 is not, and one read once is known to take so many more
(`InboxRegistry` remembers how many).

⭐ **A spoiler stays folded.** A kept text holds the literal `<spoiler level>` its
writer typed (`Mml.flatten(body, 'folded')`), everything else in it plain text,
and it is folded again when it is worded; an excerpt leaves out what it covers.

⭐ **A line taken out is taken out here.** An entry that quotes a channel line (a
forwarded copy, a mention's excerpt) carries on its card the act that said it
(`line`); `SocialApi.retractLine` finds them by that key and replaces the words
([moderation.md § Delete is a retraction](./moderation.md)).

⭐ **An account's news** (`scope: account`: court, standing) is filed under the
home of the account's Compact character and carries the user id on its card, so
it is found from any character and read once for all of them. An account with no
character has no home: nothing is filed, and a diagnostic says so.

### A kind of news is a row

`<root>/news/<name>` (kind `news`, `NewsKind`): the `name` that `notify level`
takes, its `order` in the list, whose it is (`scope`), its `default` level,
whether the sign-in screen gives each entry's `line` or a `count` (in the words
`counted` lists), whether an account held at the door is told (`atDoor`), the
reason rows that may word it (`words`) and the code that may file it
(`producers`). The platform ships `mentions` · `replies` · `followed` · `court` ·
`bills` · `standing` · `headlines` · `security`. A new kind is a row and its
reasons; nothing about filing or arriving changes.

**`SocialApi.notice(recipient, { kind, reason, facts, … })`** is the one door, and
it refuses unless: a module calls (never an eval, a script or a controller); a
**pack ships** the kind, so a document somebody saved at a path they hold opens
nothing; the row names the caller among its `producers`, under the row's own
root (a mixin named there, `…#CommsMixin`, files only as itself); the reason is
one of its `words`; and the recipient is of its scope. The row is read at every
filing. Past the gate nothing is thrown at the producer: its act is done, and a
failure to tell is a diagnostic.

Then, in order: an NPC, a guest and the sender themself are told nothing; so is
somebody who blocks the sender, and somebody who may not read the entry's
`place` (a private place asks the person's body, so an absent person fails
closed). A followed thread keeps one unread entry, restamped. Whoever is
playing hears it at once as they set the kind; a line said in full is filed
**read** (unread again if it could not be said after all), a counted kind stays unread. ⭐ Playing is `HasInteractive.isAttended`:
a connection a person is at. An agent's (an access token opened it) is not one,
nor one whose client has not been given its body's world yet, at sign-in or as it
crosses to another body, since it throws away what it is sent before that. `HasLine.canBeShown` asks the same question, so nothing
counts as heard or read because an agent is connected.

⭐ **A hood holds afterwards** (sweep-2 D211). Entries name their sender as the
reader knows them now, by `from`; one written under a disguise that hides who its
sender is has no `from`, no `cohort` and no `dm:` place, and goes on naming them as
the line did: a home's owner reads their own documents, so an entry never holds what
its line withheld. The producer still hands the sender over (`veiled` beside `from`),
and the block and ignore rules are asked before anything is filed. What a channel or
a post names it names on purpose, so only a direct message or a broadcast can be
veiled ([comms.md](./comms.md)).

⭐ **Somebody inside a circle is told like anybody.** They are asked, and told, by the
body they left (`isAttended`, its apps and levels, its line), which passes what it is
sent to the one they wear; only their subscriptions, the bell and the card, are the
worn body's. Word from inside reaches out the same way
([sandbox.md](./sandbox.md) § Comm-seam inventory). ⭐ **One person never stops the
rest**: each is asked, told and counted by themself, and a failure is a diagnostic.

⭐ **`once`** is for an act that may be finished twice (a bill's enactment, tried again
after a crash): the entry is filed at a key made of what it tells of, and a second
telling finds it there and tells nobody.

⭐ **A mute is never asked**: a mention reaches you in a muted channel.

⭐ **Two more doors file an inbox entry.** `SocialApi.forwarded` (the channels
alone) files a forwarded feed's line: an entry of no kind, with `via` in its
place. `SocialApi.message` (hiring, contracts) files on the **phone's** list, as
the Messages app: from a house, or from whoever posted a run. A message keeps
its words as they were sent, a person's or a house's.

### What waits on you

*Waiting on you* is **read, never filed**: `EmploymentApi.waitingOn` (one count of
the applications you decide) and `CourtApi.waitingOn` (a case filed on your
hold; for the jury pool, each contested case) answer from the records
themselves at every sign-in, every `inbox` and every refresh of the open card.
So it cannot outlast the thing it is about, and reading it does not clear it.
It is never on the phone: no dead battery hides a duty. ⚠ Hires are found by
the authority they await, so that read grows with the world's waiting
applications, not the person's.

### The sign-in screen's releases

A headline (`press post … --at-sign-in`) and a security alert
(`--kind security`) are **releases**, read off `PressApi.onSignIn` and written
for nobody when one goes out ([press.md § The sign-in screen](./press.md)).
What an account has seen is one record, `news-mark`: `headlinesSeenAt`, so a
headline is shown once per account, and `alertsRead`, which only
`inbox read <#>` adds to. An unread alert heads the inbox, stands outside the
500, survives `inbox read all`, and has no level to turn down. Neither is shown
to an account younger than it.

⭐ **An alert's number does not move while it is in front of you.** Alerts leave
the list as they are read, so the ones last printed to a person (the sign-in
screen, or `inbox`) are remembered in memory: a read one keeps its number, what
follows keeps its own, and the count starts again at the next `inbox`. An alert
told as it goes up is opened by its **path** (`inbox read <path>`), which names it
whatever has come since.

### Arriving

`SubjectSubscriber.tellArrival` → `SocialLogic.arrival` is one call from
`PlayerMixin.enter`, told to the **connection** that arrived and no other. First, what
is in force (a reboot counting down, each act on the account), and an estate that
passed: settled only while the connection is there, and said as it is settled,
since nothing keeps that line. Then what time has decided is settled: what the
apps owe, claims and bills past their windows. What that files is held and
counted, not printed beside the screen. Then:

```
While you were away

Waiting on you
  3 applications are waiting for you. (`house applications`)

News
  ! Security: Change your Twitch password if you reused it here. (`inbox read 1`)
  The Consumer House carried your bill 7.
  2 mentions, 1 reply. (`inbox`)
  3 new notifications on your phone: Messages 2, Calendar 1. (`notifications`)

Headlines
  Week 52: what changed (`press`)
```

At most eight entries in full, alerts first, then newest first; at most three
headlines; an empty part is left out, and with nothing to say nothing prints. A
line told in full is read; a count is not a reading. Another window or a
reconnect hears only what is new since (`PlayerMixin.arrivalToldAtMs`). A session's end forgets it, though the body may have to stay (`endSession`), so the
next sign-in is told everything unread. A connection
that crossed into a circle or out of a death has arrived already; one an access
token opened hears no screen and marks nothing read. An account held at the
door has no body: `SocialApi.doorNotices` answers what waits, then the unread
news of the kinds that say `atDoor`.

### The verbs and the counts

`inbox` lists what waits, then the entries, newest first, numbered, the unread
marked `●`; `inbox read <#> | all` marks (`social/people/inbox.yaml`, contributed
by `SubjectSubscriberMixin`, innate). An app a person forwards has its entries
here too, as the same documents: read in either list, read in both. The list, its
marks and its counts answer the person's own act alone
(`SecurityPolicies.TheirOwnAct`), as do `reachSettings` and, on their comms, whom
a message is for and everything that sends in their name ([comms.md](./comms.md)).

**`InboxSource`** pushes only counts (`InboxState`): `unread` in the inbox, how
many name you (`mentions`), `phone`, `total` (both lists, a forwarded entry
counted once: the bell's number) and `alerts`. The server opens it at session
entry and `SocialLogic` pokes it after every filing and read. The lists
themselves reach the client only while the `notifications` card is open, by
`NotificationsSource` ([card-surface.md](./card-surface.md)).

⭐ **Offline fan-out reads records.** A mention or reply to an offline
person files by identity path; the offline FOLLOWERS of a thread, the
away members a `@channel` names and the followers who forward a feed are the
follower record each follow writes (forums.md § Known gaps — never a walk of
loaded bodies). An offline follower of a private subject waits on the person
handle ([person-targeting-slate § 3](../slates/engine/person-targeting-slate.md)).
Email and Discord push are nowhere at alpha (ruled).

## ⭐ `notify` over what

Bare `notify` prints five groups: People (the rules above), Game (the kinds),
Apps, Feeds, Log; a group with nothing in it is left out.

- **`notify level <name> toast|line|quiet`**. `toast` prints a line and pops up,
  `line` prints it, `quiet` prints nothing and still keeps it where it waits.
  The choice is stored where the thing is, by path: a kind's in
  `NotifyPolicyMixin._newsLevels`, an app's on the app instance
  (`App.setNotifyLevel`, gone when it is uninstalled), a feed's on the person's
  follow of it. `notify level log <level>` is `NotifyPolicyMixin._logLevel`: a
  line under it is told and kept, and does not print.
- **`notify forward <app or feed> on|off`**. An app's is resolved at the read
  (its entries since `forwardedSince`); a feed's is a flag on the follow record,
  which is how a follower who is away is found when a line is posted.
- ⭐ **One naming rule** (`SocialLogic.resolveReach`): `log` and `security` have
  fixed answers and win a tie; then a kind by its name, an app that declares a
  notification, a feed the person follows. Anything with a `/` is a path. Two
  things by one word are refused, both named; a word left out is answered with
  what it needs.
- ⭐ Only the `notify` verb's controllers may set a level or a forward: a person's
  own act is not enough, since an app runs inside it. A pack's app defaults to
  a `line` at most, whatever its row asks for.
- Levels are not `settings`: that verb would be a second door to them. A person's
  other bodies (a circle's, a shade) take their rules, levels and feeds at the
  mint, and nothing comes back.

### The settings card

`SocialNotificationsPanel.tsx` ("Social / Notifications", reachable from
the `AccountMenu` and the notifications card's gear, toggled via a
`socialPanelOpen` store flag) is a **thin front over `notify`**, in its five
groups:

- **Reads** the server-pushed `clientState['social.rules']` projection
  (`SocialRulesState` in `@saxonberg/types`) reactively. After every
  mutation — and on a bare `notify` list — the controller calls
  `host.pushClientStateUpdate('social.rules', projection)` (the
  style-overlay precedent; skipped for an NPC host with no connected
  Interactive). `social.rules` is **not** a persisted client-state key —
  a pure push cache. The rule store stays the single source of truth; the
  card never writes it directly. At every open the card issues a bare
  `notify` to ask for it again: what reaches you moves with no `notify` typed.
- **Every control previews its command** (the global "buttons preview
  their command in the command bar" contract): hovering a control
  previews the equivalent `notify …` via `onCommandPreview`, and
  committing issues it via `onCommandClick` — the same path the command
  bar uses. Controls are option buttons + color swatches (one command per
  button), so the contract is exact and testable.
- **Reorder is up/down buttons** (order = precedence): "up" issues
  `notify move <ref> --above <prev>`, "down" issues `notify move <ref>
  --below <next>`. Drag-to-reorder is the ideal, but fiddly in this stack and an
  extra dependency; the up/down buttons issue the same `--above`/`--below`
  and the server's ordered store is authoritative, so the projection's
  next push reconciles the order.
- An "add group" input resolves a typed ref to a default rule
  (`notify set <ref> --render name`, a default-preserving create), and a global
  `social.verbosity` control issues the `settings set` command.

## Country of origin

Arrivals (`loggedIn` / `reconnected`) gain a "from `<country>`" tail when
the connecting player's country resolves. The capture is a v1 slice of
the [connection-origin slate](../slates/platform/connection-origin-slate.md):

- **Capture** at the WS handshake (`WebSocketService.handleUpgrade`):
  the client IP (first hop of `X-Forwarded-For`, else
  `socket.remoteAddress`) is threaded `Backend.handleWebSocketConnect` →
  `Application.handleUserConnect` → `ConnectionApi.recordOrigin`, which
  derives the country via the offline **`geoip-lite`** dataset
  (`Intl.DisplayNames` for the ISO→name render) and stashes
  `{ ip, country }` **transiently on the `Interactive`** (in-memory only;
  never persisted — the PII posture).
- **Expose**, privilege-split: the body's own `getConnectionCountry()`
  (`HasInteractiveMixin`; a parked body answers through the one worn) returns
  **country only** (broadly readable); the raw IP never leaves the
  connection layer (the developer-gated IP read stays deferred).
- The relay reads `actor.getConnectionCountry()` for arrivals only (a
  departure has no origin). It resolves to nothing on **localhost /
  private IPs** — so the country line only appears against real remote
  connections. For local testing, set the **`DEV_GEO_COUNTRY`** env var
  (e.g. `DEV_GEO_COUNTRY=Germany`): an unresolved IP then reads as that
  country. Dev-only — production has real client IPs.

City/region, the developer-gated IP read, and any persisted "last-seen
country" remain deferred to the slate.

## The inspection surface — three kinds of fact, and the disclosure model

(Graduated from the social-inspection slate, 2026-09 — the design behind
`who`, `score` (which absorbed `profile` in the first-hour build) and
`privacy.showStatus`.)

There are **three different kinds of fact about a person**, with three
owners and three privacy semantics — which is why `score <who>` shows each
by its own rule rather than one sheet for everyone:

| layer | examples | owner | privacy |
|---|---|---|---|
| **identity facts** | name-as-presented, species-as-presented, country, account age, online/idle | the person | the disclosure dial below; country exempt — always public |
| **measured standing** | renown, influence (play/make/fund), competence, traits | the world, derived | the person's `privacy.*` setting per kind (below); traits self-only |
| **private opinion** | your regard for them, your contacts label | *the observer* | always the observer's; never on the subject's card |

**The disclosure model** is not a set of hide-flags:

1. **Presence is a public fact.** Online means on the `who` list, always;
   there is no "appear offline." Hiding your *existence* is a
   privileged, conditional capability (concealment), never a setting.
2. **Fidelity is per (observer, observed) pair.** What a viewer sees is a
   function of the relationship — introduced, in contacts, shared group
   — over a baseline: a stranger sees *a tall stranger — from Brazil*; the
   introduced see *Duncan — from Brazil*. The recognition lens, applied to
   the roster and the card.
3. **Privacy is what you offer without friction.** A setting is the
   *floor* of disclosure — never "nobody," never a per-field boolean — a
   per-attribute threshold naming the tier that unlocks it (`anyone` /
   `introduced+` / `contacts+`). Raising one person above the floor is an
   *act*, which is what `introduce` already is: the model in miniature.
4. **Country is exempt** — pinned at maximum, non-overridable, because
   the game's political premise makes it load-bearing.

⭐ **What others see is the person's own setting** (privacy-holes,
2026-12): `privacy.history` (private), `privacy.competence` (public),
`privacy.standing` (private), `privacy.renown` (public), each `public` ·
`contacts` · `private` · `list:<name>`, on `PrivacyMixin` and fronted by
the `privacy` verb ([shell-environment.md § `privacy.*`](./shell-environment.md)).
The read asks the subject (`showsTo`), so `score`, `chronicle`,
`competence` and `eval` agree. **The card**
(`ProfileLogic.composeCard`) asks the target per section: history gates
the prologue and deeds **beside** recognition (a second condition, not a
replacement); competence and renown each by their kind; the bio stays
recognition-gated only. ⚠ Standing on another's card is not added — no
surface lists it. `privacy.showStatus` stays here with its two values
and its reader `statusForViewer`; it folds into `PrivacyMixin` if the
vocabularies are ever reconciled. *"Is this person my contact"* is
`Contacts.keepsContact` ([contacts.md](./contacts.md)), which replaced
`ProfileLogic`'s module-private copy.

### `score` — one verb reads any character (first-hour, 2026-12)

`profile` is retired outright (no alias); `ScoreController` renders what
`viewer.composeProfileCard(target)` composes (`ProfileLogic.composeCard`),
and decides nothing.

- **`score`** (or `score me`) — your own sheet: a header naming your
  **Compact character** (*— your Compact character*, or on another body
  *Ana speaks for your account in the Compact*), the card, **the glance**,
  and your standing.
- **The glance** (`ProfileGlance`) is four lines, each a read of a system
  that already says it: **Body** (`Creature.bodyWords()`,
  [exertion.md](./exertion.md)); **Carrying** (what each hand holds, each
  `Carrying.carriedHolders()` holder with a count of what the subject sees
  in it, the load word from `LoadBearing.burdenBand()` —
  [carrying.md](./carrying.md), [encumbrance.md](./encumbrance.md));
  **Money** (`BankingApi.cashOnHand` and each account's balance by its
  bank's name — [banking.md](./banking.md)); **Work** (active employments
  as *position at place*, then Compact offices by title).
- **`score <who>`** — another character's card with exactly `profile`'s
  disclosure above; no glance and no standing, which are yours alone.
- ⭐ **The author's read.** An **authored character** (a subject with no
  player — checked first, so a player is never read this way) shows its
  whole sheet, glance included, to a viewer who may `write-template` at
  the place it stands in — the holder of the title **covering** that
  place, not of any ancestor — with a first line naming the extent
  (`ParcelApi.coveringParcelOf`). Wizardry alone grants nothing. The
  money reads keep their own audiences whatever the sheet decided: a
  player's coin and balances answer only to that player.

## A flagged deferral

1. **Message-restyle live wiring (Phase 3b).**
   `viewer.styleMessageFrom(speaker, body)` is implemented and
   unit-tested — it applies the first-match `onMessage` surface (`full` /
   `summary` → highlight in the rule color, `silent` → notification
   suppression only, **never** feed-filtering) and is late-bound
   per-recipient. But it is **not yet consulted by the live message
   path**. The clean per-recipient seam (`SensorMixin.onMessage` is a
   framework template method; the speech producers compose one
   multi-recipient `Scene`) would need a sync contacts-fast-path to clear
   the multi-recipient `async ruleFor` wall — deferred rather than forced
   here. `summary` currently renders like `full` (no clean per-recipient
   aggregation hook yet). A future `filterMessage`-shadow or late-bound
   producer-side wrapper calls `styleMessageFor` at the compose seam.

## Non-goals (this build)

- **Contacts/notify-rule membership is a private attention lens, never
  a reputation input.** A bucket or a `notify` rule is unilateral
  self-declaration and carries no objective signal about anyone but its
  owner — it shapes how *you* see the world (verbosity, notifications),
  never another player's standing. Renown aggregates only over
  objective `Group`s (`GroupApi`); `RenownLogic` never reads contacts or
  `ContactsGroupProvider`.
- **Message filtering / moderation** — a `foes` policy governs display
  de-emphasis + notification suppression only; dropping speech from a
  feed is a comms concern (comms-slate).
  ⭐ *Since moderation go-live:* dropping is shipped, as two reserved
  contact lists rather than a `foes` policy — `contacts ignore` (the frame never
  arrives) and `contacts block` (the sender cannot reach you past the room, and is
  told what a stranger would be told). See [contacts.md](./contacts.md) and
  [moderation.md](./moderation.md); a `foes` rule still only de-emphasizes.
- **Mutual / consent friending** — bucketing stays unilateral + private.
- **`onProximity` / `onActivity` / movement notifications** — v1 covers
  presence (login / logout / reconnect / disconnect) + message.
- **MQL refs as notification subjects** — display only.
- **Raw / custom highlight colors** — named theme-palette tokens only.
- **Account-level bucket federation across characters** — per-character
  v1 (Wave 4).

## Related

- [contacts.md](./contacts.md) — the bucket storage substrate
  (`ContactsMixin`, `_contacts`) the rule store is a sibling of; the
  `contacts:<pid>:<label>` ref the reserved `friends`/`foes` normalize to.
- [grouping.md](./grouping.md) — the `GroupApi` facade + `GroupRef` shape
  (the policy subject) + the owner-only `ContactsGroupProvider` boundary.
- [belief.md](./belief.md) — `describeFor` / `salientFeatures`
  (the compose-through primitives).
- [messaging.md](./messaging.md) — the Scene composer + sensor routing the
  presence frame rides; [message-rendering.md](./message-rendering.md) —
  the theme palette + MML the `color` token resolves through.
- [shell-environment.md](./shell-environment.md) — the `social.verbosity`
  settings keyspace; [app-settings.md](./app-settings.md) — the
  deployment-default baseline-rule seeds.
- [client-shell.md](./client-shell.md) — the frame / store pattern
  presence frames render through + the command-bar preview
  contract; [card-surface.md](./card-surface.md) — the drill-in
  roster; [prompt.md](./prompt.md) — `mqlMany` verb-time disambiguation.
- [social-graph-slate.md](../slates/engine/social-graph-slate.md) — the
  seeding slate (Wave 3 shipped here).

## History

- **The inbox build (2026-12).** Four told-once marks (hiring, the court, the
  floor, contracts) and their sign-in doors, the login digest, the comms' held
  inbound list and the estate's live lines were replaced by one store and one
  arrival; `lint:told-marks` holds the marks at 0. What code cites as *the
  inbox build, Dn*: **D1** one store, two folders · **D2** forwarding is resolved
  at the read for an app, filed at the post for a feed · **D3** an account's
  entries, by key · **D4** headlines by a cursor, alerts until read · **D5** a
  kind is a row, an entry stores facts · **D6** the producer gate · **D7** an app
  files only as itself · **D8** every message is filed as it is sent · **D9** what
  waits is a read · **D10** arrival is one call · **D12** where a level is kept,
  and the naming rule · **D13** live delivery obeys the level · **D14** standing
  news · **D15** the sign-in screen is the executive's · **D16** the session log ·
  **D17** who may name a log line's reader · **D18** a broken command's reference ·
  **D19** a channel only its holder posts on · **D20** an institution speaks on its
  own feed · **D21** a feed is followed by joining · **D25** private on the air ·
  **D26** the phone's home screen.
- **The forums build (2026-12, `5d2cfc333f..a16104467e`).** The inbox
  (`notice` documents, `SocialApi.notice`, `InboxSource`, `inbox` /
  `inbox read`, the login digest) and the toast's return for notices.
Built as social-graph Wave 3 (commits `d84b0688`..`123f5172`, merged
2026-06). Three design→implementation shifts worth recording, since the
plan and requirements (now retired) described the earlier shape:

- **Display formatter resolves eagerly per-viewer, not late-bound.** The
  plan modeled the occupant block as a synchronous late-bound
  `{ toMml(viewer) }` fragment. `ruleFor` is **async** (membership rides
  `GroupApi.isMember`) and MML `toString(viewer)` is synchronous, so the
  formatter instead resolves eagerly for the single known viewer at the
  `look`/arrival seam (both are single-recipient). Late-binding for a
  future multi-recipient enter-broadcast is deferred.
- **`notify` set-fields are typed `--options`, not positional `k=v`.** A
  greedy positional is implicitly required and must be last, so it can't
  follow the optional `<ref>` — the `k=v` grammar the plan showed could
  not load. See the *The `notify` verb* section.
- **Message restyle is method-complete but unwired (Phase 3b).**
  `styleMessageFor` exists and is tested; wiring it into the
  multi-recipient speech path hits the same async-`ruleFor`/sync-render
  wall and wants a sync contacts-fast-path — deferred.

- **Privacy holes** (`6a8386634f..HEAD`, 2026-12, W5) — measured standing
  and history on the card follow the subject's `privacy.*`; the card stops
  showing a recognized player's prologue and deeds by default.

## ⭐ Idleness — the project standard

> **You are idle when you have not sent a command.** Not when the socket
> is quiet, not when a heartbeat lapses, not when a widget says so.

`Interactive.lastInputAt` is stamped by `touchInput()` at the
**`CommandGiver` dispatch tail** — so it advances on every dispatched
command and on nothing else. Because every clickable in the cockpit
sends a command, **clicks count automatically**; there is no separate
click signal to keep in step, and there must never be one.

`PresenceLogic` derives the status by comparing that stamp against the
configurable `social.idleAfter`. There is **no stored idle flag and no
per-player timer** — idleness is derive-on-read like every other
standing in this codebase.

⚠ **Do not introduce a second clock.** Anything that needs "is this
player paying attention" — presence rows, the notification widget,
idle-eviction, away summaries — reads this one. A subsystem that starts
tracking its own activity signal will disagree with `who` the first
time the two are computed a second apart, and the disagreement will be
invisible.

### ⚠ Attention is idleness; a cockpit mode is only *where* you are looking

The cockpit's mode axis (`chat · play · watch · build · govern`) is a
declared intent, not a measurement: a player can sit in `play` while
away from the keyboard, or work in `build` while glancing at the
terminal rail constantly. So the division of labour is fixed:

| Question | Answered by |
|---|---|
| Is this player paying attention at all? | `lastInputAt` — **the truth** |
| *Which surface* counts as the one they are watching? | the cockpit mode |

A consumer that used mode as a proxy for attention would mute a player
who is actively working and alert one who has walked away.

## Roster rows across the sandbox boundary

`target.presenceStatus()` and `viewer.composeRosterRow(target)` route through
`SecurityApi.projectAcross` (see
[call-security.md](./call-security.md)). A roster row IS the per-viewer
projection of a person — the same category as naming — and `who` from
inside a circle composes one for every online person, all of them
field-resident. Un-apertured the verb simply threw.

The presence relay resolves its delivery target through
`SandboxApi.activeBodyFor`: rules stay on the registry avatar, delivery
follows the live body. See [sandbox.md](./sandbox.md).
