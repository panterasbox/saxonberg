# The Exchange — your line, the app store, credentials on the line

**Status:** shipped by the Exchange build (MR !742). Seeded by
[aether-devices-slate](../slates/engine/aether-devices-slate.md) § 12.

The Exchange is the in-game phone company and app store in one. Every player
has a **line**: the apps they've installed, the licenses they've bought, and
every aether credential an institution has issued them. ⭐ The line is the
**character's own state** — held on the body and persisted with it, like
contacts — not a record kept anywhere else. A phone, the guest's implant, the
headset or a travel card is only a **carrier** — a window onto the line. Lose
the phone, buy another, and everything is still there.

## The pieces

| piece | where | what it is |
|---|---|---|
| `HasLineMixin` | `lib/augmentation/HasLine.ts`, on `Avatar` over `AetherHostMixin` + `CredentialWalletMixin` | the person IS the line: hosts their apps, holds their credentials; `openLine`, `lineReach(reader)`, `presentCredential(kind, reader)`, `appRefusal(app)`, `tunedByNature`; the purchase (`quoteInstall` / `install` / `uninstall`) and renewal (`renewDue`); the fork slice `Line` |
| `LineCarrierMixin` | `lib/augmentation/LineCarrier.ts`, on `Phone`, `AetherImplant` (`Headset`), `TravelCard` | borne, this shows its bearer's line: `manifestsAs` (`known` · `read` · `none`), `lineRefusalFor(bearer, reader)` |
| `LineReach` | `lib/augmentation/LineReach.ts` | how the line reaches a person for one reader: `through` (every working carrier — never a pick), `byNature`, `blocked`; words the refusal, the `which` heading and mark, and who earns a royalty (`makers`) |
| `AppWorksMixin` | `lib/augmentation/AppWorks.ts` | the kernel shape the Exchange's works answer (the `TravelNode` precedent): `worksRefusal`, `sell` |
| `Exchange` | `packages/content/exchange/source/idea/Exchange.ts`, row `/system/exchange/idea/exchange` | ONE object: the Exchange is a `Business` (its cut lands on its own operating account) composing `AppWorksMixin` — up/down state, and the sale (the split below) |
| `MessagesApp`, `WalletApp`, `ForumsApp`, `CalendarApp`, `ClockApp`, `BooksApp`, `RodneyApp`, `BankApp`, `PowerApp` | `platform/idea/` | an app's verbs are declared by its class (§ 12.6); `PowerApp` is a utility's (`power` — Terminus Power's, free; [energy.md](./energy.md)) |
| `LicenseCredential` | `lib/credential/Credential.ts`, kind `license` | the licenses a person holds — owned, or a subscription paid through a game second |
| `App.floor` | `platform/idea/App.ts`, authored on the app row | a floor app (`isFloor()`) can't be uninstalled |
| an app's own state | `platform/idea/App.ts`; the instance the line hosts | ⭐ an installed app is a per-person instance (the line clones the row and owns it), so an app that keeps something declares persistent `runtimeState` fields as any Stuff does — no record, no key; the line saves them (§ Persistence). Rodney is the first: the whole stream is its ([livestream.md](./livestream.md)) |
| `App.onRestored()` · `onPersonActed(verb)` · `onClientFact(key)` | `lib/augmentation/AetherHosted.ts` (`@hook`s, no-op defaults); raised by `AetherHost.notifyAppsRestored` / `notifyAppsActed` / `notifyAppsClientFact` | ⭐ the line's lifecycle notices (broadcast D60): the person's code (its `onRestored`, `setClientState`, `CommandGiver`) calls ONE generic line method and names no app. Restore is raised once the whole record is back, never from `hydrateSlice` — an app that re-arms may save its host. Rodney is the listener (the outro re-arm, the overlay's verb and client facts) |
| `App.releaseForUninstall()` | `platform/idea/App.ts` (`@hook`, default `null`) | asked by `HasLineMixin.uninstall` before the instance is destructed: refuse with a reason row (Rodney on air → `app-on-air`), or let go of what the app keeps OUTSIDE its instance (Rodney revokes its two tokens). Not `onDestruct` — a body leaving the world destructs its apps too |

The kernel keeps the line, the shapes (carriers, apps, the `apps` verb, the
reach) and the persistence; the pack keeps the works and the sale. With no
works standing — no `exchange` pack, or the setting `exchange.worksPath`
unset — free apps install and uninstall as ever, a priced one is refused
`no-exchange`, and `dm` never notices.

## How an app's verb reaches a person

1. The person hosts their own apps. Hosting an app pushes its `self` verbs
   onto that person's command line, once — no device lends anything. ⛔ An app
   has one host for life, and only that host may say so (`AetherHosted.setHost`):
   whose app it is decides who may read what it keeps and set what it does, so an
   app asks `isHostedBy(person)`, never an id or the host's own list.
2. Whether the verb **runs** is asked at the match (`CommandGiver`'s pass-over):
   `HasLineMixin.appRefusal(app)` — does a carrier show the line (the most
   fixable blocked carrier is named: *Calendar can't reach your line: your
   Hollis Pal is dead. Charge it.*), are the Exchange's works up, is the
   license good (`license-lapsed`).
3. ⭐ **Messages rides the field** (`ridesField: true` on its row, `App`): it is
   never gated there. Its verbs ask the person's comms (`sendOrHold`), which
   HOLDS a line that cannot go and sends it when a carrier shows the line again
   — held, never silent. The works going down never stops a `dm`.
4. Every working carrier shows a message and spends one battery use (§ 12.1:
   *an honest cost of carrying two*). A screen-only reach needs sight; an
   implant, or a body tuned by nature, knows it straight.

The carriers are DERIVED, as borne augments are: what the body's slots hold,
plus the carried goods on its recency stack (every good lends `ring` outward).

## Credentials

- **Issuing** writes the person directly (`ensureCredential`) — the Exchange
  issues, no carrier is needed: the bank's account link, the TPA's
  `register`, a lock's key, a license. It persists with the body.
- **Presenting** needs a carrier, and is asked explicitly:
  `presentCredential(kind, reader)` answers the credential only while
  `lineReach(reader).ok()` — a dead phone's keychain opens no door. Every
  reader asks it: a lock (`presentCredential('key', null)`), a till's payment
  scan, the TPA node (`presentCredential('travel', node)`). A reader a
  restricted carrier shows the line to names itself — the TPA fare sets
  `Charge.reader`, and the travel card shows the line to a travel node and to
  nothing else. The `~person` pool is not involved.
- A lent travel card rides on the **borrower's** clearance: clearance is the
  credential of whoever bears the card.
- ⚠ The pin-tumbler keychain entry beside the brass `Key` is a known duplicate,
  kept as the owner ruled; the locks build retires it with aether locks.
- NPCs have no line: their payment is the physical house card.

## Installing is buying

A listing (`documents/apps/<key>.app-listing.yaml`, kind `app-listing`) names its App row,
and — for a paid one — its `price` (z), `license` (`owned` · `subscription`,
default `free`), `termDays` and `publisher` (a Business row).

⭐ **A listing is named by its path** (paths W4). Two packs may each list a
`clock`: `apps install clock` then refuses `app-ambiguous` — *"clock names
more than one app: /platform/apps/clock, /trade/ice/apps/clock. Give the
path."* — and `apps install ice/apps/clock` (any trailing part that names one
alone, or the whole path) installs it (`AppStore.lookup` over
`DocumentCatalogue.pathNamed`, asked before the app-name rule). A **license
is keyed by the listing's path**, so the two clocks are two licenses; every
place a listing is printed (`apps`, `wallet`, the lapsed line, the sale's
memo) prints the shortest unique suffix of its path among the store's
listings (`GrammarApi.shortestSuffix`) — the word while it is unique.

`apps install <app>`: `quoteInstall` (every refusal before any money moves —
unknown, `shade-cannot-spend`, `no-exchange`, `app-unaffordable`) → the price
question (`--yes` skips it) → the license **claimed** (granted before the
sale, put back — revoked, or the prior one restored — if the sale is
refused, money-sweep D3) → `Exchange.sell` → install → the body captured at
once (a license never trails the ledger). ⭐ **The price said yes to is the
price paid** (#191): `install(path, confirmed)` carries the quoted amount,
and a listing whose price moved since the prompt answers `PriceMoved` with
the new quote — nothing bought, the controller asks again. The works are
**found again** wherever money is about to move (an install, a renewal),
never trusted from the reference taken at login.

**The split** — one charge from the buyer's payment credential (coin cannot
cross the aether): the publisher's operating account takes the main leg; the
Exchange's cut is `min(price, cutBase + floor(price × cutRate))`; the makers'
royalty `floor(cut × royaltyRate)` is divided equally among the corpos whose
carriers the line reached the buyer through, into each maker's treasury at
the Exchange's own bank. A makerless carrier earns nothing; the share stays
with the Exchange. ⚠ The rates (`exchange.cutBase` 1, `exchange.cutRate`
0.15, `exchange.royaltyRate` 0.5) are placeholders: no paid app ships.

**Licenses.** `apps uninstall` names an app by its full row path, so two
roots sharing a leaf are two apps (`uninstall`/`uninstallApp` take full
paths); the line's mutators are gated to its writers. Uninstalling keeps
a license, so reinstalling is free. A subscription
past its term is tried ONCE for renewal (at login, at `apps`, and at the first
app verb after it falls due), through `now + term` — no charge for time away;
failing, it lapses: installed, refusing, and `apps install` renews it. A
renewal is captured at once, like an install.

**A shade cannot spend** (R8): a priced install is refused
`shade-cannot-spend`, and its renewals are not attempted — a subscription
reads lapsed until the character has a body again.

**The floor.** Messages and the Wallet are floor apps (`floor: true` on the
app row) and can't be uninstalled (`app-floor`). The default apps are
authored on the body's row — `PrimaryAvatar.yaml` installs six: Messages, Wallet,
Calendar, Clock, Forums and Books; the shade and sandbox wire-body rows install the
floor. The four that are no floor are removable, and listed so they can come back.

## Bank apps

`BankApp` names its institution (`bank: goodkin`). Installed, `bank balance`,
`statement` and `transfer` answer for that bank from anywhere; cash, `open`,
`borrow` and `book` stay at the counter (*There's no bank here.*).
`BankingApi.bankFor(word, counter)` decides: a bank named `at <bank>`, else the
counter here, else the one bank app; two apps and no name refuse `bank-which`
— `bank` never picks between two banks. A bank app answers for its bank
only when the line holds its license and the works are up; otherwise its
own refusal is what `bankFor` answers. Goodkin's app is two rows in
`corpo-goodkin`; a second bank's is two more.

## `which`

`which` lists your apps in their own section headed by how your line reaches
you (*Your line, through your Hollis Pal*), grayed with its mark (*dead —
charge it*) when nothing shows it. `which --verb dm` answers *dm — Messages,
on your line, through your Hollis Pal*; a shade's reads *by nature*. `which
<carrier>` names what it is and what it carries.

## Persistence

The line is the body's own state: `installedApps` (`AetherHostMixin`) and
`credentials` (`CredentialWalletMixin`) are persistent fields, captured into
the body's snapshot (`holder_snapshots`) with everything else and
materialized on the next body — the apps re-hosted from the list. A paid
install, a renewal, `setLicenseTerm` and an uninstall capture at once (so a
restart never hands an uninstalled app back).

⭐ **What an app keeps rides the line too** (broadcast W7, D46/D54).
`AetherHostMixin.captureSlice` answers `{ fields: { installedApps }, apps }`
— the apps slice (`AppsSlice`, beside `FixturesSlice`): each hosted app's
persistent fields, keyed by its row path, read through the capture seam's
`CaptureContext.runtimeFields`; an app with no persistent field writes no
entry, and a host with no stateful app writes no map. At restore the field
pass re-hosts the apps from `installedApps` first, then `hydrateSlice` gives
each its fields back; an entry whose app is no longer installed is skipped
with a warning. Uninstalling destructs the instance, so what it kept is gone
and a reinstall starts empty. ⭐ State nobody else may read is not a plain field: a field of an app is read by whoever holds
the app, so Books keeps its list in a hard-private map behind a gated getter that the person's record alone passes
([texts.md](./texts.md) § *The phone*). ⚠ The fork slice `Line` carries the installed
list and not what an app keeps: a shade's Rodney is a fresh, offline one. An app
that has something to send along composes `ForkableMixin` and answers its own
fork slices, which ride `Line` under its row path: the Calendar sends what is
followed on it, and none of its entries
([calendar.md](./calendar.md)). `openLine` (at
loadout) finds the works, relinks the payment credential from the person's
accounts, and runs any renewal due.

⭐ **Another body of the same character** — the shade, a circle's wire body —
gets the line by the fork slice `Line` (`forkSlice_Line` / `mergeSlice_Line`:
the installed list and the credentials), the way contacts travel. Nothing
merges back: what the shade does to its apps stays with the shade. The
works' up/down state is not persisted: a restart brings them up.

## History

W1–W7 built the line as a separate object (`AetherLine`, an Idea filed as the
Exchange's `line` document through a `LineKeeper` register), and gated
presenting by which objects sat in the `~person` reach pool. Review retired
both (W9). The owner: *"the account means the character."* Carrying a slice
of a character's state across bodies is a general problem the identity
snapshot and the fork slices already solve, so it got no feature-specific
persistence path; and the carrier rule is a **check** asked where a
credential is presented, not an object layout — *"working around UX issues
with architectural solutions."*

Review also merged the pack's two rows into one. The Exchange had been a
plain `Business` plus an `ExchangeWorks` that pointed back at it through an
`authority` field. That shape was copied from the TPA, where the network's
nodes really are separate things placed in the world. The Exchange's works
are its own state, so the Business that takes the cut now IS the works
(`Exchange`, a `Business` subclass, as `CarrierBusiness` is).

## Deferred

The Exchange's Terms as a posted document · a corpo publishing a PAID app ·
a credential kind made of rows · cutting a line, delisting an app (and the
criterion, appeal and tier owed with them) · the works on the grid · aether
locks and the fob · the message-frame tooltip · an app degrading on a carrier
that cannot show it · `wallet grant`. See aether-devices-slate § 12. A shade's kept books wait on a fork slice of `BooksApp`'s own.
