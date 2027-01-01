# Aether devices — the phone, apps and hosts, the battery, the lock

What lets a person reach past the room: a **tuner** they carry, the **apps**
it runs, the **battery** it runs on, and the **title** that makes it theirs.
Built by the aether-devices build (2026-11); the design is
[aether-devices-slate](../slates/engine/aether-devices-slate.md).

> ⭐⭐ **Since the Exchange build (MR !742) apps live on a person's LINE, not
> on a device** — and the line is the character's own state. A phone, the
> implant, the headset and the travel card are *carriers*
> (`LineCarrierMixin`) that show the line; the person hosts their apps and
> holds their aether credentials themselves (`HasLineMixin` over
> `AetherHostMixin` + `CredentialWalletMixin` on `Avatar`, persisted with the
> body and forked to its shade by the `Line` slice), and `apps` is the
> person's verb. Where this document describes a device hosting apps,
> lending their verbs (`lendHostedApps`) or a person hosting their own wallet,
> read [exchange.md](./exchange.md) — those are retired. The tuning rule, the
> battery, held-never-silent and ownership-as-the-lock below are unchanged.

## The one job

The aether exists so that chat, DMs and emotes work at a distance, and so
that nobody is ever stranded. A **place carries what is expressed in it**
(arcane-science rule 1): an emote in a room reaches everyone there, NPCs
included, with no device and no sense. Reaching *past* the room needs a
tuner at both ends.

Two promises replace "DMs always work": nobody is stranded without a way
to ask for help, and a social player never meets a mechanic that stops them
talking unless they walk into one. A message that cannot go is **held,
never lost** (below).

## Perceiving, hosting, transmitting — three mixins

| mixin | what it says | composed by |
|---|---|---|
| `AetherMixin` (`lib/message/Aether.ts`) | *this body can perceive the aether once something tunes it* — the gated sense; `_grantsModalities` `verbal-esp`, `emotive-esp` | `Avatar` |
| `AetherHostMixin` (`lib/augmentation/AetherHost.ts`) | *this thing hosts aether software* — the live apps and the persisted installed list | `Avatar` (their wallet, calendar, forums), `Phone`, `AetherImplant` (and so the headset) |
| `CommsMixin` (`lib/comms/Comms.ts`) | *this person talks at a distance, and things wait for them* | `Avatar` only — ⚠ never `Character`: no NPC ever talks at a distance |

`MixinApi.isAetherHost` asks *hosts software*; *tuned* is
`MixinApi.isActive(x, 'AetherMixin')` or the sensorium.

## Tuners — who confers the sense

The acquired conferral leg (`collectAugmentConferralNames`) asks **every
augment the body bears**: slot occupants (a seated implant, a phone in a
hand) and carried ones — a carried device's `environment` verbs sit on its
bearer's recency stack (`CommandGiver.getCommandSources('environment')`),
kept exact on every move, so that stack is the record of what the body
bears. ⚠ A carried augment with no `environment` verb is invisible to the
leg; every device today is an aether host and affords `apps`.

An augment can say **why it is not working** — `conferralRefusal()`:

| reason | when |
|---|---|
| `not-borne` | nobody carries it |
| `off` | switched off (`switch phone off`) |
| `packed` | its bearer holds it `packed` (a rucksack on the back) — `hand` and `ready` tune |
| `dead` | its battery is empty |
| `not-yours` | it is `ownerLocked` and its title is somebody else's |

| tuner | who has it |
|---|---|
| **phone** (`platform/thing/Phone.ts`) | every new player — the starting kit, a bound Hollis Pal in a pocket; sold at the general store |
| **implant** | guests only (a guest's phone would leak into the economy); always on, no battery |
| **headset** | the implant worn; sold at the general store |
| **smartwatch** (`platform/thing/Smartwatch.ts`) | the testbed only; tunes the wrist it is worn on (in a hand it is `not-borne`), runs on a battery, and dead it is a dark screen |
| **by nature** | a shade (every shade is the shade species, `AetherMixin` innate) or a born-attuned species; their own host — derived (`isOwnAetherHost()`: the sense active and no borne device conferring it), never declared |

A circle body gets no tuner: the holodeck forces no decision on its user.

## Apps

An app is an `App` (`platform/idea/App.ts`) — an incorporeal `Idea` bound
to its host for life. Rows live under `/platform/idea/app/`: `messages`,
`forums`, `wallet`, `calendar`, `clock`, `rodney`. An app's **key** is its row's
last segment.

- `installApp(path)` is the **one** way software gets onto a host: clone the
  row, host it, record it in `installedApps`. Idempotent by path.
- `installedApps` persists; `setInstalledApps` reconciles the live set, so a
  host stands its apps up at birth (template phase) and after a reboot
  (restore phase).
- ⭐ **An installed app is a per-person instance, and may keep state**
  (broadcast W7). It declares persistent `runtimeState` fields as any Stuff
  does; the host's `captureSlice` nests them under `apps`, keyed by row path,
  beside `installedApps`, and `hydrateSlice` gives them back once the apps are
  re-hosted ([exchange.md](./exchange.md) § Persistence). Uninstall destructs
  the instance and forgets it all, after asking `App.releaseForUninstall()`
  (which may refuse). `RodneyApp` keeps the whole stream
  ([livestream.md](./livestream.md)).
- ⭐ **The app store is documents a pack PUBLISHES**, never a search of
  the template table (stream arrival, 2026-11-24 — the owner: *"template
  paths aren't what make an app an app"*). A pack ships
  `documents/apps/<key>.app-listing.yaml` (kind `app-listing`, `app: <App row>`); the
  listing is named by the shortest unique suffix of its path — its leaf
  while one pack lists that word, more of the path when two do (paths W4:
  the kind's `unique` was dropped, so two packs may each list one word;
  `AppStore.lookup` answers a shared word with every path, and `apps
  install` refuses `app-ambiguous` naming them). `AppStore` (`platform/idea/AppStore.ts`, a
  `DocumentCatalogue`, reached as `TemplateApi.appStore()`) reads them;
  `AetherHostMixin.availableApps()` is async over it. `offersApps` (the
  per-device offer list) is deleted. Shipped listings: `messages`,
  `wallet`, `calendar`, `clock`, `forums`, `rodney`.
- ⭐ **An installed app's verbs are its person's** (the Exchange build
  retired device lending — `CommandLogic.lendHostedApps` is gone): apps live
  on the person's line, `apps install rodney` puts `program` and `rodney` on
  their command line, and whether a verb RUNS is asked at the match — does a
  carrier show the line (`HasLineMixin.appRefusal`). See
  [exchange.md](./exchange.md) § How an app's verb reaches a person.
- **Messages** does nothing by itself: it is what the person's comms looks
  for on the host that tunes them. No Messages, no `dm`.
- The wallet, calendar and forums are installed on the **person**, every
  login, and are not listed by `apps`.

`apps` (`platform/cmd/device/apps.yaml`) — `apps`, `apps install <app>`,
`apps uninstall <app>`, each with an optional `on <device>`. Afforded by the
host through `environment`, so it reaches whoever bears a device; a
person's own host is never in its own container chain.

- ⭐ **The hooks an app has**: `onRestored` (the record is back; nobody is
  connected yet), `onPersonActed`, `onClientFact`, and `onReached` — the
  person may be reachable now where they were not: they came in, woke, finished
  an act, or a phone was readied, switched on or charged. An app that owes
  somebody something tries again there (the Clock, the Calendar). ⭐ An app
  whose hook fails breaks neither its person's command nor the other apps: it is
  a diagnostic at the app's row (`AetherHost.toldTo`).
- **The Clock** (`ClockApp`, `platform/idea/app/clock`) is on every line and
  removable, as the Calendar is. ⭐ What either keeps is the app's own state, kept
  while it is installed: the timers and alarms ([timepieces.md](./timepieces.md)),
  the entries and follows ([calendar.md](./calendar.md)).

## How a carrier tells you

An app with something to say (an alarm, a timer) asks the person's line,
`HasLine.alert(notice)`. It goes to ONE carrier, by what it answers
(`LineCarrier.alertsFor(bearer)`, the class's to say):

| `alertsFor` | what happens | whose |
|---|---|---|
| `felt` | a tap on the body: *Your watch taps at your wrist: 07:00.*, or from one that is carried, *Your phone buzzes against you: 07:00.* It wakes its bearer, and nobody else can tell | a smartwatch; a phone on `vibrate` |
| `sound` | *Your phone rings: 07:00.* An alarm is a sound from there (`loudnessDb`, a shout by default) to everyone in earshot, *A phone rings.*, and wakes them by the shipped rules; a timer's chime is only for whose it is | a phone, `aloud` |
| `known` | the line and nothing else: on the screen, or in the mind | an implant, a headset, a shade; a phone on `silent` |

`felt` comes before `sound`, so a watch on the wrist answers for the phone in
the pocket. The phone's is its bearer's setting, **`phone.alerts`** (`aloud`,
`vibrate`, `silent`), declared on `HasLineMixin`. A silent screen and a sleeper is
not telling anybody: the app still owes it.

## Held, never silent

`CommsMixin.sendOrHold(commandText)` is the one question the send verbs
(`dm`, `reply`, a `chat` post, an emote to someone elsewhere) ask. `null`
means go; otherwise the **typed line** is kept in `heldOutbound` (capped at
50) and the refusal names the fix — *a phone does*, *ready it*, *switch it
on*, *charge it*, *that phone runs only for its owner*, *`apps install
messages`*.

Arriving: `CommsMixin.filterMessage` asks `missesFrame` **before** the sense
gate, and a frame over the aether (`verbal-esp`, `emotive-esp`) that cannot
be taken now is dropped. A message is not lost by it: `tell` keeps each one on
the recipient's phone list as it is sent (§ The phone's list), and `broadcast`
keeps one for whoever could not be shown it. A channel's line is in the
channel's history; a distant emote is missed.

The flush has no event of its own: any frame the person receives, and
`enter`, checks whether something can move, says how many notifications
waited, then re-runs the held lines as typed (*"Sending what you held:
`dm bob hi`"*). The typed lines ride the person's snapshot.

**Reading needs sight.** A host's `manifestsAs` is `known` (an implant —
straight to the mind) or `read` (a phone's screen). A `read` host shows
nothing that arrives while the person is unconscious or cannot see.

## The phone's list

What every app told the person, Messages first: `notifications`, and
`messages` for the messages alone. ⭐ The list is the **line's**: entries are
`notice` documents under the person's home (`/home/<key>/phone/<n>`), written
while nobody is there to read them, so a lost phone loses nothing. Reading it
takes a carrier that works, and the refusal is the line's own (`lineReach`).

An app files one with `App.notify(key, facts)`. The host's
`HasLine.takeNotification` admits only an app it hosts, for itself
(`SocialApi.notification` files it): an app nobody installed has no path to
anybody. The words are the app **row's**, read at the act: its
`notifications` map names, for each key, the reason row that words it (under
the app's own root), the command clicking it `runs`, and `when` it is sent if
no code sends it — `restored`, `reached`, `{ acted: <verb> }`,
`{ client: <key> }` (`lib/social/AppNotifications.ts`). A pack's app defaults
to a `line` at most; louder is the person's choice (`notify level`). An app
uninstalled and put back has forgotten what was chosen for it. ⭐ A map that does
not read declares nothing, and its author is told once each time the row loads or
goes live; the two choices that are the person's (`_notifyLevel`,
`_forwardedSince`) are `neverAuthored`, so no row and no edit of one states them.

An entry shown in full as it arrives is filed read, and shown costs one use of
the battery; one that could not be shown is unread, and *"3 notifications
waited for you."* when the line can show again. Uninstalling an app clears
its entries (`SocialApi.clearApp`).

⭐ **A message is filed as it is sent.** `CommsMixin.tell` files one entry for
each recipient, read when their screen showed it. So a `dm` reaches a **contact**
who is signed out ([comms.md](./comms.md)), and `messages` always holds the whole
of what was said to you. A business may message a character
(`SocialApi.message`: a decided application, a vacated seat, a wage it cannot
pay, a lapsed run); such an entry has a sender's words and no cohort, so `reply`
never answers one. A calendar reminder nobody could show you is filed as missed
and never told late. Asleep with only a screen to read, both lists are refused
in the shipped `aether-asleep` words.

### The home screen

`HasLineMixin.homeScreen()` is what whatever shows the line looks like from the
inside: the first working carrier's own name, what the apps said, then every
installed app as a tile with its unread count, in the order `apps` prints. An
app's row may name the one command that `opens` it; one that names none offers
the verbs its class gives its person. With no working carrier it is the refusal
and its fix, and nothing else. The answer is a plain description
(`AppScreen` in `@saxonberg/types`), so any screen may draw it; the
notifications card's Phone tab does ([card-surface.md](./card-surface.md)).

## The battery and the charger

`BatteryMixin` (`lib/supply/Battery.ts`) keeps a `battery` reserve in **Wh**
on the shared `Reserve`. Nothing runs on a timer; it settles when read for
an act:

- **draw** — `standbyW` while on and drawn by a live body, which the thing
  itself names (`drawnBy`: whoever bears a phone switched on, whoever wears a
  watch). Each settles in its once-a-game-second conferral check; a new drawer
  starts fresh, so an offline body drew nothing;
- **charge** — resting on anything that answers the kernel `Powered` shape:
  `min(acceptW, availablePowerW)` × powered seconds since the stamp; no
  online bound, so a phone on a charger fills while its owner is away;
- **use** — `useWh` per message sent or read through it.

A battery restored from nowhere keeps its stamp; one lifted off a charger
settles across where it was. ⭐ The gap is read off the supply's
**trajectory** at `acceptW`, never off what the meter reads at the visit (the
`Powered` contract), and a battery **never settles from limbo** — it, or what
it rests on, with no container (a room's reset re-seating its charger): it
keeps its stamp and the settle after it lands charges the whole gap. Both were
found by the drive, a phone on a dorm charger that gained nothing while its
owner was away.

The **charger** (`/system/energy/thing/Charger`, row
`/system/energy/thing/charger`) is `GridPowered` plus an `on` surface; it
supplies only while it sits in a place. Duncan Hall's dorms are on the grid
(the University Avenue node) and every dorm room has one. Nobody is billed
for charging. ⚠ No lounge charger: a non-persistent room destroys an owned
good left in it when it is evicted.

`GridPoweredMixin` drops its cached premises on `onMoved`, so a charger
bought at the store is powered by the dorm it is carried to.

## Ownership is the lock

A phone row may be `ownerLocked`: it runs only for whoever holds its title
(`stampedOwner()`); an unstamped one runs for whoever bears it (a circle
cannot stamp a title). A stolen phone is a brick.

A title can be **bound** (`stampChattel(owner, { bound: true })`): the
starter phone's is. `ChattelLogic.transfer` refuses a bound title — the one
chokepoint every transfer passes — and `Stock.buyFrom`, `shelf consign` and
repossession refuse or skip one before any money moves. `title transfer
<good> to <player>` hands on an unbound good's title, with the recipient's
consent.

## Brands

Phone brands are corpos' marks (`BrandedMixin`): **Hollis Pal** (the
starter; sold), **Aevex Meridian** (sold, dear). Vionne's mark, **Vionne
Soir**, is a brand row with no phone yet: a phone row nothing reaches is
content no player can meet (`lint:reachability`), so it waits for lineage
to choose it. Messages carries no brand. Lineage will choose the
starting brand (lineage-slate).

## What the player sees

- `look phone` — on or off, the apps it runs, the charge (*reads 82%*, *is
  dead*), and *bound to you* / *yours* / *not yours*; the brand line.
- The status bar's **AETHER** row (default-pinned) — `aetherState` on the
  `self` card: `tuned 80%`, `tuned`, `packed`, `off`, `dead`, `not yours`,
  `no Messages`, `no tuner`; poked when the word changes.

## Deferred seams

- ~~An app's verbs on its `app-listing` document~~ — decided the other way by
  aether-devices-slate § 12.6: an app's verbs are declared by its CLASS
  (`MessagesApp`, `BankApp`, …). Retired by the Exchange build.
- The app store's economics and publishing — shipped by the Exchange build
  (paid listings, licenses, the split); player publishing, delisting and
  device compatibility stay in
  [aether-devices-slate](../slates/engine/aether-devices-slate.md) § 12.9.
- An app that WITHDRAWS its verbs while its device cannot work (the owner:
  maybe for some apps, not now) — today every app keeps lending, and the
  device says why not.
- The phone as a held, watchable screen (display-manifestation-slate).
- A power state on the implant — `conferralRefusal()` is where it answers
  (the epoch build).
- A second carried tuner — the signal to lift the tuning rule out of
  `Phone`'s body.
- Modes, the camera, the map app; metered billing for a charger; battery
  wear; blindness as a condition (meets `receptionRefusal` unchanged).
- The lounge charger and arcana's `ManaCharger`, once owned goods survive a
  non-persistent room's eviction.

## History

- **The inbox build (2026-12)** — what arrives is no longer held and replayed: the line keeps a list, any app
  may file on it, and the home screen shows it.
- **The aether-devices build** (`build/aether-devices`, MR !615, 2026-11-18/19) — waves W1–W10
  as above. Its blocking drive (`packages/wire/tests/aether-devices.dirty.wire.test.ts`, 21 steps)
  took seventeen runs and found thirteen defects no unit test could, among them: authored row
  fields never applied (not declared persistent); a phone that rests on its charger as a
  **placement host**, not a container; the move core stamping the placement after `onMoved`; a
  room's reset re-seating its charger mid-gap (→ never settle from limbo, the gap off the
  trajectory); **every `Switchable` restored in its row's state** (a kernel capture fix, see
  [persistence.md](./persistence.md)); and a glass starter phone that broke when dropped (both
  phones are rubber). The record was the retired plan's § Drive record — `git log
  b8b0fb71d^..07760516f` has each fix. The browser walk is `e2e/tests/aether-devices-walk.spec.ts`;
  the soak drive `packages/wire/tests/aether-devices.soak.wire.test.ts`.
- **Stream arrival** (MR !655, 2026-11-24) — an installed app lends its verbs to its device's bearer
  (`CommandLogic.lendHostedApps` + the dispatcher's pass-over and the `aether-*` refusal rows),
  closing the first deferred seam; the app store became `app-listing` documents a pack publishes
  (`AppStore`, `TemplateApi.appStore()`), `offersApps` deleted; the first lending app is
  **Broadcast** (`program` + `rodney`; renamed **Rodney**, and the stream's host, by the broadcast
  build's review — [livestream.md](./livestream.md) § History).
- **Sleep build (2026-11-30, MR !756).** Asleep, a phone (`manifestsAs: read`) holds both ways — the send refusal gains `asleep` (`reasons/aether/aether-asleep.yaml`); an implant, a worn headset or attunement sends and receives. `AETHER_MODALITIES` and `AETHER_MESSAGE_TOPICS` live on `lib/message/Aether.ts`. See [sleep.md](./sleep.md).
