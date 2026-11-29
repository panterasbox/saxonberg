# The Exchange — your line, the app store, credentials on the line

**Status:** shipped by the Exchange build (MR !742). Seeded by
[aether-devices-slate](../slates/engine/aether-devices-slate.md) § 12.

The Exchange is the in-game phone company and app store in one. Every player
has a **line** there: the apps they've installed, the licenses they've bought,
and every aether credential an institution has issued them. A phone, the
guest's implant, the headset or a travel card is only a **carrier** — a window
onto the line. Lose the phone, buy another, and everything is still there.

## The pieces

| piece | where | what it is |
|---|---|---|
| `AetherLine` | `platform/idea/AetherLine.ts`, row `/platform/idea/line` | the line: `CredentialWalletMixin(AetherHostMixin(Idea))` — the ONE host of a person's apps and holder of their credentials; the floor (`floorApps`); the purchase; renewal |
| `HasLineMixin` | `lib/augmentation/HasLine.ts`, on `Avatar` | a person has a line and reaches it through what they bear: `getLine`, `openLine`, `lineReach(reader)`, `lineShownTo(reader)`, `appRefusal(app)`, `tunedByNature` |
| `LineCarrierMixin` | `lib/augmentation/LineCarrier.ts`, on `Phone`, `AetherImplant` (`Headset`), `TravelCard` | borne, this shows its bearer's line: `manifestsAs` (`known` · `read` · `none`), `lineRefusalFor(bearer, reader)` |
| `LineReach` | `lib/augmentation/LineReach.ts` | how the line reaches a person for one reader: `through` (every working carrier — never a pick), `byNature`, `blocked`; words the refusal, the `which` heading and mark, and who earns a royalty (`makers`) |
| `LineKeeperMixin` | `lib/augmentation/LineKeeper.ts` | the kernel protocol the Exchange answers (the `TravelNode` precedent): `readLine` / `fileLine` / `closeLine`, `worksRefusal`, `sell` |
| `ExchangeWorks` | `packages/content/exchange/src/idea/ExchangeWorks.ts`, row `/system/exchange/idea/works` | the one keeper: the register of lines (`/system/exchange/lines/<key>`, kind `line`, filed through `DocumentApi.saveToRegister` — you file, you do not hold the pen), the works' up/down state, the sale |
| `MessagesApp`, `WalletApp`, `ForumsApp`, `CalendarApp`, `BroadcastApp`, `BankApp` | `platform/idea/` | an app's verbs are declared by its class (§ 12.6) |
| `LicenseCredential` | `lib/credential/Credential.ts`, kind `license` | the licenses a line holds — owned, or a subscription paid through a game second |

The kernel keeps the shapes (carriers, apps, the `apps` verb, the reach); the
pack keeps the record and the sale. With no keeper standing — no `exchange`
pack, or the setting `exchange.worksPath` unset — a line is a **session line**:
free apps install, a priced one is refused `no-exchange`, nothing is filed,
and `dm` never notices.

## How an app's verb reaches a person

1. The line serves one person (`AetherHostMixin.getAppUser`). Hosting an app
   pushes its `self` verbs onto that person's command line, once — no device
   lends anything.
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

- **Issuing** writes the line directly — the Exchange issues, no carrier is
  needed: the bank's account link, the TPA's `register`, a lock's key, a
  license. Each issue files the line (`keep` / `keepSoon`).
- **Presenting** needs a carrier: the line joins the `~person` pool only while
  `lineReach(null).ok()`, so a door's keychain check and a till's payment link
  find it exactly then. A reader a restricted carrier shows the line to names
  itself — the TPA fare sets `Charge.reader`, and the travel card shows the
  line to a travel node and to nothing else.
- A lent travel card rides on the **borrower's** clearance: clearance is on
  the line of whoever bears the card.
- ⚠ The pin-tumbler keychain entry beside the brass `Key` is a known duplicate,
  kept as the owner ruled; the locks build retires it with aether locks.
- NPCs have no line: their payment is the physical house card.

## Installing is buying

A listing (`content/apps/<key>.yaml`, kind `app-listing`) names its App row,
and — for a paid one — its `price` (z), `license` (`owned` · `subscription`,
default `free`), `termDays` and `publisher` (a Business row).

`apps install <app>`: `quoteInstall` (every refusal before any money moves —
unknown, `no-exchange`, `app-unaffordable`) → the price question (`--yes`
skips it) → `ExchangeWorks.sell` → the license → install → file.

**The split** — one charge from the buyer's payment credential (coin cannot
cross the aether): the publisher's operating account takes the main leg; the
Exchange's cut is `min(price, cutBase + floor(price × cutRate))`; the makers'
royalty `floor(cut × royaltyRate)` is divided equally among the corpos whose
carriers the line reached the buyer through, into each maker's treasury at
the Exchange's own bank. A makerless carrier earns nothing; the share stays
with the Exchange. ⚠ The rates (`exchange.cutBase` 1, `exchange.cutRate`
0.15, `exchange.royaltyRate` 0.5) are placeholders: no paid app ships.

**Licenses.** Uninstalling keeps one, so reinstalling is free. A subscription
past its term is tried ONCE for renewal (at login, at `apps`, and at the first
app verb after it falls due), through `now + term` — no charge for time away;
failing, it lapses: installed, refusing, and `apps install` renews it.

**The floor.** Messages and the Wallet (`floorApps` on the line row) can't be
uninstalled. Calendar and Forums are preinstalled and removable, and listed
so they can come back.

## Bank apps

`BankApp` names its institution (`bank: goodkin`). Installed, `bank balance`,
`statement` and `transfer` answer for that bank from anywhere; cash, `open`,
`borrow` and `book` stay at the counter (*There's no bank here.*).
`BankingApi.bankFor(word, counter)` decides: a bank named `at <bank>`, else the
counter here, else the one bank app; two apps and no name refuse `bank-which`
— `bank` never picks between two banks. Goodkin's app is two rows in
`corpo-goodkin`; a second bank's is two more.

## `which`

`which` lists your apps in their own section headed by how your line reaches
you (*Your line, through your Hollis Pal*), greyed with its mark (*dead —
charge it*) when nothing shows it. `which --verb dm` answers *dm — Messages,
on your line, through your Hollis Pal*; a shade's reads *by nature*. `which
<carrier>` names what it is and what it carries.

## Persistence

The line's record is the Exchange's `line` document, never the body's
snapshot — a shade never persists, and a line its subscriber could edit would
be a forged license. `openLine` restores it (the floor always comes back);
every changing act files it; `Avatar.save()` files it too, as the backstop. A
guest's line and a circle's wire body's are session lines (`lineKey()` is
`null`). The works' up/down state is not persisted: a restart brings them up.

## Deferred

The Exchange's Terms as a posted document · a corpo publishing a PAID app ·
a credential kind made of rows · cutting a line, delisting an app (and the
criterion, appeal and tier owed with them) · the works on the grid · aether
locks and the fob · the message-frame tooltip · an app degrading on a carrier
that cannot show it · `wallet grant`. See aether-devices-slate § 12.
